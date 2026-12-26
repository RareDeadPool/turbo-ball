import crypto from 'node:crypto';
import { BOT_NAMES } from '../src/game/SpawnFormations.js';
import { SimMatch } from './SimMatch.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ALLOWED_MODES = new Set(['1v1', '2v2']);
const ALLOWED_DURATIONS = new Set([120, 180, 300]);
const ALLOWED_DIFFICULTIES = new Set(['rookie', 'pro', 'allstar']);

function sanitizeName(raw, fallback) {
  const cleaned = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9 _-]/g, '')
    .slice(0, 14);
  return cleaned || fallback;
}

function sendJson(ws, payload) {
  if (!ws || ws.readyState !== 1) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Socket closed mid-send
  }
}

/**
 * Coordinates both TurboBall multiplayer flows:
 * 1) Random Online Matchmaking queues (1v1 / 2v2, with optional fill-with-bots)
 * 2) Private Party rooms with friends (shareable 6-char code, teams, host controls, ready check)
 */
export class RoomManager {
  constructor() {
    this.clients = new Map(); // clientId -> { id, name, carId, accentColor, ws, roomCode, queueMode, joinedAt }
    this.parties = new Map(); // code -> party object
    this.matches = new Map(); // matchId -> { id, kind, partyCode, sim, clientIds: Set<string>, mode }
    this.queues = {
      '1v1': [], // clientId[]
      '2v2': [],
    };
    this._queueStartedAt = { '1v1': 0, '2v2': 0 };
  }

  registerClient(ws) {
    const id = `p_${crypto.randomBytes(4).toString('hex')}`;
    const client = {
      id,
      name: `DRIVER_${id.slice(2, 6).toUpperCase()}`,
      carId: 'terminator',
      accentColor: '#00e5ff',
      ws,
      roomCode: null,
      queueMode: null,
      matchId: null,
    };
    this.clients.set(id, client);
    sendJson(ws, { type: 'welcome', id, name: client.name, stats: this.getPublicStats() });
    this.broadcastPublicStats();
    return client;
  }

  handleDisconnect(clientId) {
    const client = this.clients.get(clientId);
    if (!client) return;
    this._removeFromQueue(client);
    this._leaveParty(client, false);
    this._leaveMatch(client);
    this.clients.delete(clientId);
    this.broadcastPublicStats();
  }

  getPublicStats() {
    return {
      online: this.clients.size,
      matches: this.matches.size,
      queues: {
        '1v1': this.queues['1v1'].length,
        '2v2': this.queues['2v2'].length,
      },
    };
  }

  broadcastPublicStats() {
    const payload = { type: 'stats', stats: this.getPublicStats() };
    for (const c of this.clients.values()) {
      sendJson(c.ws, payload);
    }
  }

  handleMessage(clientId, msg) {
    const client = this.clients.get(clientId);
    if (!client || !msg || typeof msg !== 'object') return;

    switch (msg.type) {
      case 'ping':
        sendJson(client.ws, { type: 'pong', t: msg.t });
        break;
      case 'profile':
        if (msg.name !== undefined) client.name = sanitizeName(msg.name, client.name);
        if (typeof msg.carId === 'string' && msg.carId.length <= 24) client.carId = msg.carId;
        if (typeof msg.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.accentColor)) {
          client.accentColor = msg.accentColor;
        }
        if (client.roomCode) this._broadcastParty(client.roomCode);
        break;

      // ---------- 1. RANDOM ONLINE MATCHMAKING ----------
      case 'queue:join':
        this._joinQueue(client, msg.mode);
        break;
      case 'queue:leave':
        this._removeFromQueue(client);
        sendJson(client.ws, { type: 'queue:status', active: false });
        this.broadcastPublicStats();
        break;
      case 'queue:fill_bots':
        this._startQueuedWithBots(client);
        break;

      // ---------- 2. PRIVATE PARTY WITH FRIENDS ----------
      case 'party:create':
        this._createParty(client, msg);
        break;
      case 'party:join':
        this._joinParty(client, msg.code);
        break;
      case 'party:leave':
        this._leaveParty(client, true);
        break;
      case 'party:update':
        this._updateParty(client, msg);
        break;
      case 'party:team':
        this._setMemberTeam(client, msg.team);
        break;
      case 'party:ready':
        this._setMemberReady(client, Boolean(msg.ready));
        break;
      case 'party:kick':
        this._kickMember(client, msg.targetId);
        break;
      case 'party:start':
        this._startPartyMatch(client);
        break;
      case 'party:return':
        this._returnToParty(client);
        break;

      // ---------- 3. LIVE MATCH INPUT / EXIT ----------
      case 'input':
        if (client.matchId) {
          const m = this.matches.get(client.matchId);
          m?.sim?.applyClientInput(client.id, msg);
        }
        break;
      case 'match:leave':
        this._leaveMatch(client);
        sendJson(client.ws, { type: 'match:left' });
        break;
      default:
        break;
    }
  }

  _joinQueue(client, rawMode) {
    const mode = ALLOWED_MODES.has(rawMode) ? rawMode : '1v1';
    this._leaveParty(client, false);
    this._leaveMatch(client);
    this._removeFromQueue(client);

    const q = this.queues[mode];
    if (q.length === 0) this._queueStartedAt[mode] = Date.now();
    q.push(client.id);
    client.queueMode = mode;

    const needed = mode === '2v2' ? 4 : 2;
    this._broadcastQueueStatus(mode);
    this.broadcastPublicStats();

    if (q.length >= needed) {
      const matchedIds = q.splice(0, needed);
      const matchedClients = matchedIds
        .map((id) => this.clients.get(id))
        .filter(Boolean);
      for (const mc of matchedClients) mc.queueMode = null;
      this._launchMatch({
        kind: 'quick',
        partyCode: null,
        mode,
        durationSeconds: 180,
        difficulty: 'pro',
        humanClients: matchedClients,
        fillBots: false,
      });
      this.broadcastPublicStats();
    }
  }

  _startQueuedWithBots(client) {
    const mode = client.queueMode;
    if (!mode) return;
    const q = this.queues[mode];
    const needed = mode === '2v2' ? 4 : 2;
    const groupIds = q.splice(0, needed);
    const group = groupIds.map((id) => this.clients.get(id)).filter(Boolean);
    for (const c of group) c.queueMode = null;
    if (group.length === 0) return;

    this._launchMatch({
      kind: 'quick',
      partyCode: null,
      mode,
      durationSeconds: 180,
      difficulty: 'pro',
      humanClients: group,
      fillBots: true,
    });
    this.broadcastPublicStats();
  }

  _removeFromQueue(client) {
    if (!client.queueMode) return;
    const mode = client.queueMode;
    const q = this.queues[mode];
    const idx = q.indexOf(client.id);
    if (idx !== -1) q.splice(idx, 1);
    client.queueMode = null;
    this._broadcastQueueStatus(mode);
  }

  _broadcastQueueStatus(mode) {
    const q = this.queues[mode];
    const needed = mode === '2v2' ? 4 : 2;
    for (const id of q) {
      const c = this.clients.get(id);
      if (c) {
        sendJson(c.ws, {
          type: 'queue:status',
          active: true,
          mode,
          count: q.length,
          needed,
          startedAt: this._queueStartedAt[mode],
        });
      }
    }
  }

  _generateCode() {
    for (let attempt = 0; attempt < 24; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
      }
      if (!this.parties.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  _createParty(client, opts = {}) {
    this._removeFromQueue(client);
    this._leaveParty(client, false);
    this._leaveMatch(client);

    const code = this._generateCode();
    const mode = ALLOWED_MODES.has(opts.mode) ? opts.mode : '2v2';
    const durationSeconds = ALLOWED_DURATIONS.has(opts.durationSeconds) ? opts.durationSeconds : 180;
    const difficulty = ALLOWED_DIFFICULTIES.has(opts.difficulty) ? opts.difficulty : 'pro';

    const party = {
      code,
      hostId: client.id,
      mode,
      durationSeconds,
      difficulty,
      fillBots: opts.fillBots !== false,
      inMatch: false,
      members: [
        { id: client.id, team: 'blue', ready: true },
      ],
    };
    this.parties.set(code, party);
    client.roomCode = code;
    this._broadcastParty(code);
  }

  _joinParty(client, rawCode) {
    const code = String(rawCode ?? '').trim().toUpperCase().replace(/^TB-/, '').replace(/[^A-Z0-9]/g, '');
    const party = this.parties.get(code);
    if (!party) {
      sendJson(client.ws, { type: 'error', message: `Party code "${code || '---'}" not found.` });
      return;
    }
    if (party.inMatch) {
      sendJson(client.ws, { type: 'error', message: 'That party is currently in a live match.' });
      return;
    }
    const maxPlayers = party.mode === '2v2' ? 4 : 2;
    if (party.members.some((m) => m.id === client.id)) {
      this._broadcastParty(code);
      return;
    }
    if (party.members.length >= maxPlayers) {
      sendJson(client.ws, { type: 'error', message: `Party ${code} is full (${maxPlayers}/${maxPlayers}).` });
      return;
    }

    this._removeFromQueue(client);
    this._leaveParty(client, false);
    this._leaveMatch(client);

    const blueCount = party.members.filter((m) => m.team === 'blue').length;
    const orangeCount = party.members.filter((m) => m.team === 'orange').length;
    party.members.push({
      id: client.id,
      team: blueCount <= orangeCount ? 'blue' : 'orange',
      ready: false,
    });
    client.roomCode = code;
    this._broadcastParty(code);
  }

  _leaveParty(client, notifySelf = true) {
    const code = client.roomCode;
    if (!code) return;
    client.roomCode = null;
    const party = this.parties.get(code);
    if (!party) return;

    party.members = party.members.filter((m) => m.id !== client.id);
    if (notifySelf) sendJson(client.ws, { type: 'party:closed' });

    if (party.members.length === 0) {
      this.parties.delete(code);
      return;
    }
    if (party.hostId === client.id) {
      party.hostId = party.members[0].id;
      party.members[0].ready = true;
    }
    this._broadcastParty(code);
  }

  _updateParty(client, msg) {
    const party = this.parties.get(client.roomCode);
    if (!party || party.hostId !== client.id) return;

    if (ALLOWED_MODES.has(msg.mode)) {
      party.mode = msg.mode;
      const maxPerTeam = party.mode === '2v2' ? 2 : 1;
      // Re-balance gracefully when switching 2v2 -> 1v1
      if (party.mode === '1v1') {
        let b = 0;
        let o = 0;
        for (const m of party.members) {
          if (m.team === 'blue' && b < maxPerTeam) b += 1;
          else if (m.team === 'orange' && o < maxPerTeam) o += 1;
          else if (b < maxPerTeam) { m.team = 'blue'; b += 1; }
          else { m.team = 'orange'; o += 1; }
        }
      }
    }
    if (ALLOWED_DURATIONS.has(Number(msg.durationSeconds))) {
      party.durationSeconds = Number(msg.durationSeconds);
    }
    if (ALLOWED_DIFFICULTIES.has(msg.difficulty)) {
      party.difficulty = msg.difficulty;
    }
    if (typeof msg.fillBots === 'boolean') {
      party.fillBots = msg.fillBots;
    }
    this._broadcastParty(party.code);
  }

  _setMemberTeam(client, team) {
    const party = this.parties.get(client.roomCode);
    if (!party || (team !== 'blue' && team !== 'orange')) return;
    const member = party.members.find((m) => m.id === client.id);
    if (!member || member.team === team) return;

    const maxPerTeam = party.mode === '2v2' ? 2 : 1;
    if (party.members.filter((m) => m.team === team).length >= maxPerTeam) {
      sendJson(client.ws, { type: 'error', message: `${team.toUpperCase()} team is full.` });
      return;
    }
    member.team = team;
    this._broadcastParty(party.code);
  }

  _setMemberReady(client, ready) {
    const party = this.parties.get(client.roomCode);
    if (!party) return;
    const member = party.members.find((m) => m.id === client.id);
    if (!member) return;
    member.ready = ready;
    this._broadcastParty(party.code);
  }

  _kickMember(client, targetId) {
    const party = this.parties.get(client.roomCode);
    if (!party || party.hostId !== client.id || targetId === client.id) return;
    const target = this.clients.get(targetId);
    if (!target || target.roomCode !== party.code) return;
    target.roomCode = null;
    party.members = party.members.filter((m) => m.id !== targetId);
    sendJson(target.ws, { type: 'party:closed', reason: 'Removed by party host.' });
    this._broadcastParty(party.code);
  }

  _startPartyMatch(client) {
    const party = this.parties.get(client.roomCode);
    if (!party || party.hostId !== client.id || party.inMatch) return;

    const maxPerTeam = party.mode === '2v2' ? 2 : 1;
    const blueHumans = party.members.filter((m) => m.team === 'blue').map((m) => this.clients.get(m.id)).filter(Boolean);
    const orangeHumans = party.members.filter((m) => m.team === 'orange').map((m) => this.clients.get(m.id)).filter(Boolean);

    if (!party.fillBots && (blueHumans.length < maxPerTeam || orangeHumans.length < maxPerTeam)) {
      sendJson(client.ws, {
        type: 'error',
        message: 'Enable Bot Fill or wait for more players before starting.',
      });
      return;
    }

    party.inMatch = true;
    this._launchMatch({
      kind: 'party',
      partyCode: party.code,
      mode: party.mode,
      durationSeconds: party.durationSeconds,
      difficulty: party.difficulty,
      blueHumans,
      orangeHumans,
      fillBots: party.fillBots,
    });
    this._broadcastParty(party.code);
    this.broadcastPublicStats();
  }

  _returnToParty(client) {
    const code = client.roomCode;
    if (client.matchId) this._leaveMatch(client);
    if (!code || !this.parties.has(code)) {
      sendJson(client.ws, { type: 'party:closed' });
      return;
    }
    const party = this.parties.get(code);
    party.inMatch = false;
    sendJson(client.ws, { type: 'party:return' });
    this._broadcastParty(code);
  }

  _broadcastParty(code) {
    const party = this.parties.get(code);
    if (!party) return;
    const payload = {
      type: 'party:update',
      party: {
        code: party.code,
        hostId: party.hostId,
        mode: party.mode,
        durationSeconds: party.durationSeconds,
        difficulty: party.difficulty,
        fillBots: party.fillBots,
        inMatch: party.inMatch,
        maxPlayers: party.mode === '2v2' ? 4 : 2,
        members: party.members.map((m) => {
          const c = this.clients.get(m.id);
          return {
            id: m.id,
            name: c?.name ?? 'DRIVER',
            carId: c?.carId ?? 'terminator',
            accentColor: c?.accentColor ?? '#00e5ff',
            team: m.team,
            ready: Boolean(m.ready),
            isHost: m.id === party.hostId,
          };
        }),
      },
    };
    for (const m of party.members) {
      const c = this.clients.get(m.id);
      if (c) sendJson(c.ws, payload);
    }
  }

  async _launchMatch({
    kind,
    partyCode,
    mode,
    durationSeconds,
    difficulty,
    humanClients = null,
    blueHumans = null,
    orangeHumans = null,
    fillBots = true,
  }) {
    const maxPerTeam = mode === '2v2' ? 2 : 1;
    let blues = blueHumans ? [...blueHumans] : [];
    let oranges = orangeHumans ? [...orangeHumans] : [];

    if (humanClients) {
      humanClients.forEach((c, idx) => {
        if (idx % 2 === 0 && blues.length < maxPerTeam) blues.push(c);
        else if (oranges.length < maxPerTeam) oranges.push(c);
        else blues.push(c);
      });
    }

    const roster = [];
    let botIdx = 0;
    const pushHuman = (c, team, slotIdx) => {
      roster.push({
        id: `mp_${team}_${slotIdx}_${c.id.slice(2, 6)}`,
        name: c.name,
        team,
        isBot: false,
        clientId: c.id,
        carId: c.carId,
        accentColor: c.accentColor,
      });
    };
    const pushBot = (team, slotIdx) => {
      roster.push({
        id: `mp_bot_${team}_${slotIdx}`,
        name: BOT_NAMES[botIdx++ % BOT_NAMES.length],
        team,
        isBot: true,
        clientId: null,
        carId: null,
        accentColor: team === 'blue' ? '#4ec0ff' : '#ffa247',
      });
    };

    blues.forEach((c, i) => pushHuman(c, 'blue', i));
    if (fillBots) while (blues.length + roster.filter((r) => r.team === 'blue' && r.isBot).length < maxPerTeam) pushBot('blue', botIdx);
    oranges.forEach((c, i) => pushHuman(c, 'orange', i));
    if (fillBots) while (oranges.length + roster.filter((r) => r.team === 'orange' && r.isBot).length < maxPerTeam) pushBot('orange', botIdx);

    const allHumans = [...blues, ...oranges];
    const matchId = `m_${crypto.randomBytes(4).toString('hex')}`;
    const matchEntry = {
      id: matchId,
      kind,
      partyCode,
      mode,
      sim: null,
      clientIds: new Set(allHumans.map((c) => c.id)),
    };
    this.matches.set(matchId, matchEntry);

    for (const c of allHumans) c.matchId = matchId;

    const sim = new SimMatch({
      mode,
      durationSeconds,
      difficulty,
      roster,
      onSnapshot: (snap) => {
        for (const cid of matchEntry.clientIds) {
          const c = this.clients.get(cid);
          if (c) sendJson(c.ws, snap);
        }
      },
      onMatchEnd: () => {
        if (partyCode && this.parties.has(partyCode)) {
          this.parties.get(partyCode).inMatch = false;
        }
      },
    });
    matchEntry.sim = sim;
    await sim.init();

    // Verify match wasn't cancelled while WASM initialized
    if (!this.matches.has(matchId) || matchEntry.clientIds.size === 0) {
      sim.dispose();
      this.matches.delete(matchId);
      return;
    }

    const manifest = sim.getRosterManifest();
    for (const c of allHumans) {
      const you = manifest.find((r) => r.clientId === c.id);
      sendJson(c.ws, {
        type: 'match:start',
        matchId,
        kind,
        partyCode,
        mode,
        durationSeconds,
        youId: you?.id ?? null,
        youTeam: you?.team ?? 'blue',
        roster: manifest,
      });
    }
  }

  _leaveMatch(client) {
    const matchId = client.matchId;
    if (!matchId) return;
    client.matchId = null;
    const match = this.matches.get(matchId);
    if (!match) return;
    match.clientIds.delete(client.id);

    if (match.clientIds.size === 0) {
      match.sim?.dispose();
      this.matches.delete(matchId);
      if (match.partyCode && this.parties.has(match.partyCode)) {
        this.parties.get(match.partyCode).inMatch = false;
        this._broadcastParty(match.partyCode);
      }
      this.broadcastPublicStats();
    } else {
      match.sim?.convertClientToBot(client.id, `[BOT] ${client.name.slice(0, 8)}`);
    }
  }
}
