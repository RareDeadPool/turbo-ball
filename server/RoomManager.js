import crypto from 'node:crypto';
import { BOT_NAMES } from '../src/game/SpawnFormations.js';
import { InMemoryClusterAdapter } from './ClusterAdapter.js';
import { MatchWorkerPool } from './WorkerPool.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ALLOWED_MODES = new Set(['1v1', '2v2']);
const ALLOWED_DURATIONS = new Set([120, 180, 300]);
const ALLOWED_DIFFICULTIES = new Set(['rookie', 'pro', 'allstar']);
const MAX_CLIENTS_PER_NODE = Number(process.env.MAX_CLIENTS_PER_NODE || 5000);
const MAX_MATCHES_PER_NODE = Number(process.env.MAX_MATCHES_PER_NODE || 1000);
const SLOW_CLIENT_BUFFER_BYTES = 64 * 1024;

function sanitizeName(raw, fallback) {
  const cleaned = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9 _-]/g, '')
    .slice(0, 14);
  return cleaned || fallback;
}

function sendJson(ws, payload, { droppable = false } = {}) {
  if (!ws || ws.readyState !== 1) return;
  // Backpressure guard: drop non-critical snapshots if client socket is congested
  if (droppable && ws.bufferedAmount > SLOW_CLIENT_BUFFER_BYTES) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Socket closed mid-send
  }
}

/**
 * Horizontally scalable room & matchmaking coordinator:
 * - Offloads Rapier 3D match simulations onto dedicated worker threads (`MatchWorkerPool`)
 * - Uses O(1) Map-backed queues via pluggable `ClusterAdapter` (Redis/NATS swap-ready)
 * - Coalesces public stats broadcasts (1s timer — eliminates O(N^2) connect storms)
 * - Drops congested snapshots per-socket & enforces configurable node capacity caps
 */
export class RoomManager {
  constructor({ adapter = new InMemoryClusterAdapter(), workerPool = new MatchWorkerPool() } = {}) {
    this.adapter = adapter;
    this.pool = workerPool;
    this.clients = new Map();
    this.parties = adapter.parties;
    this.matches = new Map(); // matchId -> { id, kind, partyCode, mode, clientIds: Set<string>, starting }

    this._statsDirty = false;
    this._statsTimer = setInterval(() => {
      if (!this._statsDirty) return;
      this._statsDirty = false;
      this._flushPublicStats();
    }, 1000);
  }

  registerClient(ws) {
    if (this.clients.size >= MAX_CLIENTS_PER_NODE) {
      sendJson(ws, { type: 'error', message: 'Region server is at capacity. Please retry shortly.' });
      try { ws.close(1013, 'Capacity limit'); } catch { /* ignore */ }
      return null;
    }

    const id = `p_${crypto.randomBytes(4).toString('hex')}`;
    const client = {
      id,
      name: `DRIVER_${id.slice(2, 6).toUpperCase()}`,
      carId: 'terminator',
      accentColor: '#38bdf8',
      ws,
      roomCode: null,
      queueMode: null,
      matchId: null,
    };
    this.clients.set(id, client);
    sendJson(ws, { type: 'welcome', id, name: client.name, stats: this.getPublicStats() });
    this._markStatsDirty();
    return client;
  }

  handleDisconnect(clientId) {
    const client = this.clients.get(clientId);
    if (!client) return;
    this._removeFromQueue(client);
    this._leaveParty(client, false);
    this._leaveMatch(client);
    this.clients.delete(clientId);
    this._markStatsDirty();
  }

  getPublicStats() {
    return {
      online: this.clients.size,
      matches: this.matches.size,
      workers: this.pool.workerCount,
      queues: {
        '1v1': this.adapter.queueSize('1v1'),
        '2v2': this.adapter.queueSize('2v2'),
      },
    };
  }

  _markStatsDirty() {
    this._statsDirty = true;
  }

  _flushPublicStats() {
    if (this.clients.size === 0) return;
    const raw = JSON.stringify({ type: 'stats', stats: this.getPublicStats() });
    for (const c of this.clients.values()) {
      if (c.ws?.readyState === 1 && c.ws.bufferedAmount <= SLOW_CLIENT_BUFFER_BYTES) {
        try { c.ws.send(raw); } catch { /* ignore */ }
      }
    }
  }

  broadcastPublicStats() {
    this._markStatsDirty();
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
        this._markStatsDirty();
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
          this.pool.sendInput(client.matchId, client.id, {
            controls: msg.controls,
            jumpSeq: msg.jumpSeq,
          });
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

    this.adapter.enqueue(mode, client.id);
    client.queueMode = mode;

    const needed = mode === '2v2' ? 4 : 2;
    this._broadcastQueueStatus(mode);
    this._markStatsDirty();

    if (this.adapter.queueSize(mode) >= needed) {
      const matchedIds = this.adapter.popBatch(mode, needed);
      const matchedClients = matchedIds.map((id) => this.clients.get(id)).filter(Boolean);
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
      this._markStatsDirty();
    }
  }

  _startQueuedWithBots(client) {
    const mode = client.queueMode;
    if (!mode) return;
    const needed = mode === '2v2' ? 4 : 2;
    const groupIds = this.adapter.popBatch(mode, needed);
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
    this._markStatsDirty();
  }

  _removeFromQueue(client) {
    if (!client.queueMode) return;
    const mode = client.queueMode;
    this.adapter.dequeue(mode, client.id);
    client.queueMode = null;
    this._broadcastQueueStatus(mode);
  }

  _broadcastQueueStatus(mode) {
    const ids = this.adapter.listQueueIds(mode);
    const count = ids.length;
    const needed = mode === '2v2' ? 4 : 2;
    const startedAt = this.adapter.oldestEnqueuedAt(mode);
    for (const id of ids) {
      const c = this.clients.get(id);
      if (c) {
        sendJson(c.ws, { type: 'queue:status', active: true, mode, count, needed, startedAt });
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
      members: [{ id: client.id, team: 'blue', ready: true }],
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
    this._markStatsDirty();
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
            accentColor: c?.accentColor ?? '#38bdf8',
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

  _launchMatch({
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
    if (this.matches.size >= MAX_MATCHES_PER_NODE) {
      const targets = humanClients ?? [...(blueHumans ?? []), ...(orangeHumans ?? [])];
      for (const c of targets) {
        sendJson(c.ws, { type: 'error', message: 'All arena servers are currently full. Try again shortly.' });
      }
      if (partyCode && this.parties.has(partyCode)) {
        this.parties.get(partyCode).inMatch = false;
      }
      return;
    }

    const maxPerTeam = mode === '2v2' ? 2 : 1;
    const blues = blueHumans ? [...blueHumans] : [];
    const oranges = orangeHumans ? [...orangeHumans] : [];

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
        accentColor: team === 'blue' ? '#38bdf8' : '#ff5a00',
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
      clientIds: new Set(allHumans.map((c) => c.id)),
      ready: false,
    };
    this.matches.set(matchId, matchEntry);
    for (const c of allHumans) c.matchId = matchId;

    this.pool.createMatch(
      matchId,
      { mode, durationSeconds, difficulty, roster },
      {
        onReady: (manifest) => {
          if (!this.matches.has(matchId) || matchEntry.clientIds.size === 0) {
            this.pool.disposeMatch(matchId);
            this.matches.delete(matchId);
            return;
          }
          matchEntry.ready = true;
          for (const cid of matchEntry.clientIds) {
            const c = this.clients.get(cid);
            if (!c) continue;
            const you = manifest.find((r) => r.clientId === cid);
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
        },
        onSnapshot: (snap) => {
          if (!matchEntry.ready) return;
          // Serialize once per match & drop only for congested sockets
          const raw = JSON.stringify(snap);
          const hasEvents = Array.isArray(snap.events) && snap.events.length > 0;
          for (const cid of matchEntry.clientIds) {
            const c = this.clients.get(cid);
            if (!c || c.ws?.readyState !== 1) continue;
            if (!hasEvents && c.ws.bufferedAmount > SLOW_CLIENT_BUFFER_BYTES) continue;
            try { c.ws.send(raw); } catch { /* ignore */ }
          }
        },
        onMatchEnd: () => {
          if (partyCode && this.parties.has(partyCode)) {
            this.parties.get(partyCode).inMatch = false;
          }
        },
        onError: (err) => {
          console.error(`[RoomManager] Match ${matchId} worker error:`, err);
          for (const cid of matchEntry.clientIds) {
            const c = this.clients.get(cid);
            if (c) {
              c.matchId = null;
              sendJson(c.ws, { type: 'error', message: 'Match simulation crashed and was reset.' });
            }
          }
          this.matches.delete(matchId);
          if (partyCode && this.parties.has(partyCode)) {
            this.parties.get(partyCode).inMatch = false;
            this._broadcastParty(partyCode);
          }
          this._markStatsDirty();
        },
      },
    );
  }

  _leaveMatch(client) {
    const matchId = client.matchId;
    if (!matchId) return;
    client.matchId = null;
    const match = this.matches.get(matchId);
    if (!match) return;
    match.clientIds.delete(client.id);

    if (match.clientIds.size === 0) {
      this.pool.disposeMatch(matchId);
      this.matches.delete(matchId);
      if (match.partyCode && this.parties.has(match.partyCode)) {
        this.parties.get(match.partyCode).inMatch = false;
        this._broadcastParty(match.partyCode);
      }
      this._markStatsDirty();
    } else {
      this.pool.convertClientToBot(matchId, client.id, `[BOT] ${client.name.slice(0, 8)}`);
    }
  }

  async dispose() {
    clearInterval(this._statsTimer);
    for (const mid of [...this.matches.keys()]) {
      this.pool.disposeMatch(mid);
    }
    this.matches.clear();
    await this.pool.close();
  }
}
