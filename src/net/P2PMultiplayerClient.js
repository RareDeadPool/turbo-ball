import { Peer } from 'peerjs';
import { BOT_NAMES } from '../game/SpawnFormations.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ALLOWED_MODES = new Set(['1v1', '2v2']);
const ALLOWED_DURATIONS = new Set([120, 180, 300]);
const ALLOWED_DIFFICULTIES = new Set(['rookie', 'pro', 'allstar']);
const SLOW_CHANNEL_BUFFER_BYTES = 64 * 1024;
const PARTY_PREFIX = 'turboball-v1-party-';
const MM_PREFIX = 'turboball-v1-mm-';
const MAX_MM_SLOTS = 4;

const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

function randomHex(byteLen = 4) {
  const arr = new Uint8Array(byteLen);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < byteLen; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function randomCode(len = 6) {
  let out = '';
  const arr = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < len; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  for (let i = 0; i < len; i++) {
    out += CODE_ALPHABET[arr[i] % CODE_ALPHABET.length];
  }
  return out;
}

function sanitizeName(raw, fallback) {
  const cleaned = String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9 _-]/g, '')
    .slice(0, 14);
  return cleaned || fallback;
}

function sanitizeProfile(raw, fallbackName = 'DRIVER') {
  const name = sanitizeName(raw?.name, fallbackName);
  const carId = typeof raw?.carId === 'string' && raw.carId.length <= 24 ? raw.carId : 'terminator';
  const accentColor =
    typeof raw?.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.accentColor)
      ? raw.accentColor
      : '#38bdf8';
  return { name, carId, accentColor };
}

function buildPeerOptions() {
  const opts = {
    debug: 0,
    config: { iceServers: DEFAULT_ICE_SERVERS },
  };
  const host = import.meta.env?.VITE_PEER_HOST;
  if (host) {
    opts.host = host;
    const port = Number(import.meta.env?.VITE_PEER_PORT);
    if (Number.isFinite(port) && port > 0) opts.port = port;
    if (import.meta.env?.VITE_PEER_PATH) opts.path = import.meta.env.VITE_PEER_PATH;
    if (import.meta.env?.VITE_PEER_SECURE !== undefined) {
      opts.secure = String(import.meta.env.VITE_PEER_SECURE) !== 'false';
    }
  }
  return opts;
}

/**
 * Browser-native WebRTC P2P multiplayer transport powered by PeerJS + our
 * headless 60 Hz Rapier 3D simulation (`server/SimMatch.js`).
 *
 * Designed specifically so static hosts (Vercel / Netlify / GitHub Pages)
 * deliver real Party-with-Friends and Random Online matchmaking with zero
 * separate Render/Railway WebSocket server required.
 */
export class P2PMultiplayerClient {
  constructor() {
    this.transport = 'p2p';
    this.peer = null;
    this.hostPeer = null;
    this.clientId = null;
    this.connected = false;
    this.connecting = false;
    this.serverUrl = 'p2p://peerjs';
    this.pingMs = null;
    this.publicStats = { online: 1, matches: 0, queues: { '1v1': 0, '2v2': 0 }, p2p: true };

    this._listeners = new Map();
    this._myProfile = { name: 'DRIVER', carId: 'terminator', accentColor: '#38bdf8' };
    this._profiles = new Map(); // clientId -> profile
    this._role = 'idle'; // 'idle' | 'party-host' | 'party-guest' | 'queue-host' | 'queue-guest'
    this._guestConns = new Map(); // clientId -> DataConnection (when acting as host)
    this._connToClientId = new Map(); // conn.peer -> clientId
    this._hostConn = null; // DataConnection to host (when acting as guest)
    this._pendingDials = new Map(); // targetPeerId -> reject/resolve callbacks
    this._pingTimer = null;

    // Party state (host-authoritative)
    this._party = null;

    // Queue state (host-authoritative)
    this._queueMode = null;
    this._queueStartedAt = 0;
    this._queueEntries = []; // [{ id, conn }]
    this._queueLocked = false;
    this._queueAbort = false;

    // Authoritative simulation (host only)
    this._simMatch = null;
    this._matchId = null;
    this._matchPartyCode = null;
    this._matchHumanIds = new Set();
    this._matchReady = false;
    this._matchFinished = false;
    this._lastSnap = null;
    this._simModulePromise = null;
    this._manualClose = false;

    this._onBeforeUnload = () => this.disconnect();
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', this._onBeforeUnload);
    }
  }

  on(event, fn) {
    let set = this._listeners.get(event);
    if (!set) {
      set = new Set();
      this._listeners.set(event, set);
    }
    set.add(fn);
    return () => set.delete(fn);
  }

  _emit(event, payload) {
    const set = this._listeners.get(event);
    if (!set) return;
    for (const fn of set) fn(payload);
  }

  _updateStats() {
    const peerCount = this._role.endsWith('host') ? this._guestConns.size : this._hostConn?.open ? 1 : 0;
    const q1 = this._queueMode === '1v1' && !this._queueLocked ? this._queueEntries.length : 0;
    const q2 = this._queueMode === '2v2' && !this._queueLocked ? this._queueEntries.length : 0;
    this.publicStats = {
      online: 1 + peerCount,
      matches: this._simMatch ? 1 : 0,
      queues: { '1v1': q1, '2v2': q2 },
      p2p: true,
    };
    this._emit('stats', this.publicStats);
  }

  _openPeer(desiredId = null, timeoutMs = 7000) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let peer;
      const done = (ok, val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ok) resolve(val);
        else reject(val);
      };

      try {
        peer = desiredId ? new Peer(desiredId, buildPeerOptions()) : new Peer(buildPeerOptions());
      } catch (err) {
        done(false, err || new Error('Failed to initialize WebRTC peer.'));
        return;
      }

      const timer = setTimeout(() => {
        try { peer.destroy(); } catch { /* ignore */ }
        done(false, new Error('Timed out connecting to P2P signaling broker.'));
      }, timeoutMs);

      peer.on('open', (id) => {
        done(true, { peer, id });
      });

      peer.on('error', (err) => {
        const type = err?.type || 'unknown';
        // Check if this error belongs to an in-flight dial probe
        if (type === 'peer-unavailable') {
          const match = String(err?.message || '').match(/peer\s+([^\s]+)\s*$/i);
          const targetId = match ? match[1] : null;
          if (targetId && this._pendingDials.has(targetId)) {
            const cb = this._pendingDials.get(targetId);
            this._pendingDials.delete(targetId);
            cb.reject(err);
            return;
          }
          // Fallback: reject single pending dial if message format varies
          if (this._pendingDials.size === 1) {
            const [onlyKey, cb] = this._pendingDials.entries().next().value;
            this._pendingDials.delete(onlyKey);
            cb.reject(err);
            return;
          }
        }
        if (!settled) {
          done(false, err || new Error(`P2P signaling error (${type})`));
        }
      });
    });
  }

  _dialPeer(targetPeerId, timeoutMs = 6000) {
    return new Promise((resolve, reject) => {
      if (!this.peer || this.peer.destroyed) {
        reject(new Error('P2P peer not ready.'));
        return;
      }
      let settled = false;
      let conn;
      const cleanup = () => {
        clearTimeout(timer);
        this._pendingDials.delete(targetPeerId);
      };
      const succeed = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(conn);
      };
      const fail = (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        try { conn?.close(); } catch { /* ignore */ }
        reject(err || new Error('Could not connect to peer.'));
      };

      const timer = setTimeout(() => fail(new Error('timeout')), timeoutMs);
      this._pendingDials.set(targetPeerId, { reject: fail });

      try {
        conn = this.peer.connect(targetPeerId, { reliable: true, serialization: 'json' });
      } catch (err) {
        fail(err);
        return;
      }
      conn.on('open', succeed);
      conn.on('error', (err) => fail(err));
      conn.on('close', () => {
        if (!settled) fail(new Error('Connection closed'));
      });
    });
  }

  async connect() {
    if (this.connected && this.peer && !this.peer.destroyed && !this.peer.disconnected) {
      return true;
    }
    if (this.connecting) {
      return new Promise((resolve) => {
        const off = this.on('status', (s) => {
          if (s.connected || s.error) {
            off();
            resolve(Boolean(s.connected));
          }
        });
      });
    }

    this._manualClose = false;
    this.connecting = true;
    this._emit('status', { connected: false, connecting: true, transport: 'p2p', url: this.serverUrl });

    try {
      const id = `tb-v1-${randomHex(4)}`;
      const { peer } = await this._openPeer(id, 7500);
      if (this._manualClose) {
        try { peer.destroy(); } catch { /* ignore */ }
        this.connecting = false;
        return false;
      }

      this.peer = peer;
      this.clientId = `p_${id.slice(-8)}`;
      this.connected = true;
      this.connecting = false;
      this._profiles.set(this.clientId, { ...this._myProfile });

      peer.on('disconnected', () => {
        if (!this._manualClose && !peer.destroyed) {
          try { peer.reconnect(); } catch { /* ignore */ }
        }
      });

      this._updateStats();
      this._emit('status', { connected: true, connecting: false, transport: 'p2p', url: this.serverUrl });
      this._emit('welcome', {
        type: 'welcome',
        id: this.clientId,
        name: this._myProfile.name,
        stats: this.publicStats,
        p2p: true,
      });
      return true;
    } catch (err) {
      this.connected = false;
      this.connecting = false;
      const errMsg = `Could not reach P2P signaling broker (${err?.type || err?.message || 'offline'}). Check internet connection or click SRV to use a custom WebSocket server.`;
      this._emit('status', {
        connected: false,
        connecting: false,
        transport: 'p2p',
        url: this.serverUrl,
        error: errMsg,
      });
      return false;
    }
  }

  disconnect() {
    this._manualClose = true;
    this._queueAbort = true;
    this._stopPing();
    this._teardownSimMatch();
    this._teardownHostRole();
    this._teardownGuestConn();

    for (const [, cb] of this._pendingDials) {
      cb.reject(new Error('Disconnected'));
    }
    this._pendingDials.clear();

    if (this.peer) {
      try { this.peer.destroy(); } catch { /* ignore */ }
      this.peer = null;
    }
    this.connected = false;
    this.connecting = false;
    this.clientId = null;
    this.pingMs = null;
    this._role = 'idle';
  }

  _sendToConn(conn, payload, { droppable = false } = {}) {
    if (!conn || !conn.open) return false;
    if (droppable && (conn.dataChannel?.bufferedAmount ?? 0) > SLOW_CHANNEL_BUFFER_BYTES) {
      return false;
    }
    try {
      conn.send(payload);
      return true;
    } catch {
      return false;
    }
  }

  _startPing(conn) {
    this._stopPing();
    if (!conn) return;
    const doPing = () => this._sendToConn(conn, { type: 'ping', t: performance.now() });
    this._pingTimer = setInterval(doPing, 3000);
    doPing();
  }

  _stopPing() {
    if (this._pingTimer) {
      clearInterval(this._pingTimer);
      this._pingTimer = null;
    }
  }

  _teardownSimMatch() {
    if (this._simMatch) {
      try { this._simMatch.dispose(); } catch { /* ignore */ }
      this._simMatch = null;
    }
    this._matchId = null;
    this._matchPartyCode = null;
    this._matchHumanIds.clear();
    this._matchReady = false;
    this._matchFinished = false;
    this._lastSnap = null;
  }

  _teardownHostRole() {
    for (const conn of this._guestConns.values()) {
      try { conn.close(); } catch { /* ignore */ }
    }
    this._guestConns.clear();
    this._connToClientId.clear();
    if (this.hostPeer) {
      try { this.hostPeer.destroy(); } catch { /* ignore */ }
      this.hostPeer = null;
    }
    this._party = null;
    this._queueMode = null;
    this._queueEntries = [];
    this._queueLocked = false;
    if (this._role.endsWith('host')) this._role = 'idle';
  }

  _teardownGuestConn() {
    this._stopPing();
    this.pingMs = null;
    if (this._hostConn) {
      try { this._hostConn.close(); } catch { /* ignore */ }
      this._hostConn = null;
    }
    if (this._role.endsWith('guest')) this._role = 'idle';
  }

  // ---------------- PROFILE ----------------

  setProfile(raw) {
    const prof = sanitizeProfile(raw, this._myProfile.name);
    this._myProfile = prof;
    if (this.clientId) this._profiles.set(this.clientId, { ...prof });

    if (this._role === 'party-host' && this._party) {
      this._broadcastParty();
    } else if (this._role === 'party-guest' || this._role === 'queue-guest') {
      this._sendToConn(this._hostConn, { type: 'profile', ...prof });
    }
    return true;
  }

  // ---------------- RANDOM ONLINE MATCHMAKING ----------------

  async joinQueue(rawMode) {
    const mode = ALLOWED_MODES.has(rawMode) ? rawMode : '1v1';
    if (!this.connected) return false;

    this._queueAbort = false;
    this._teardownSimMatch();
    this._teardownHostRole();
    this._teardownGuestConn();

    const needed = mode === '2v2' ? 4 : 2;
    this._queueMode = mode;
    this._queueStartedAt = Date.now();
    this._emit('queue', {
      type: 'queue:status',
      active: true,
      mode,
      count: 1,
      needed,
      startedAt: this._queueStartedAt,
    });

    for (let slot = 0; slot < MAX_MM_SLOTS; slot++) {
      if (this._queueAbort || this._manualClose) return false;
      const slotId = `${MM_PREFIX}${mode}-${slot}`;

      // 1. First probe whether another player is already hosting this lobby slot
      let dialed = null;
      try {
        dialed = await this._dialPeer(slotId, 4200);
      } catch (err) {
        if (this._queueAbort || this._manualClose) return false;
        // If nobody holds this slot, claim it as host!
        if (err?.type === 'peer-unavailable') {
          try {
            const { peer } = await this._openPeer(slotId, 5500);
            if (this._queueAbort || this._manualClose) {
              try { peer.destroy(); } catch { /* ignore */ }
              return false;
            }
            this._setupQueueHost(peer, mode);
            return true;
          } catch (claimErr) {
            if (claimErr?.type === 'unavailable-id') {
              // Lost a race to claim this slot — dial it once immediately!
              try {
                dialed = await this._dialPeer(slotId, 4200);
              } catch {
                continue;
              }
            } else {
              continue;
            }
          }
        } else {
          continue;
        }
      }

      if (dialed) {
        const joined = await this._handshakeQueueGuest(dialed, mode);
        if (joined) return true;
        // Slot was full/in-match; probe the next slot
      }
    }

    // Fallback: create a unique overflow room host so player can always start with bots
    try {
      const { peer } = await this._openPeer(`${MM_PREFIX}${mode}-${randomHex(3)}`, 5500);
      if (this._queueAbort || this._manualClose) {
        try { peer.destroy(); } catch { /* ignore */ }
        return false;
      }
      this._setupQueueHost(peer, mode);
      return true;
    } catch (err) {
      this._emit('queue', { type: 'queue:status', active: false });
      this._emit('error', err?.message || 'Could not enter matchmaking queue.');
      return false;
    }
  }

  _setupQueueHost(hostPeer, mode) {
    this.hostPeer = hostPeer;
    this._role = 'queue-host';
    this._queueMode = mode;
    this._queueLocked = false;
    this._queueStartedAt = Date.now();
    this._queueEntries = [{ id: this.clientId, conn: null }];
    this._profiles.set(this.clientId, { ...this._myProfile });

    hostPeer.on('connection', (conn) => {
      this._handleIncomingGuestConn(conn, 'queue');
    });
    hostPeer.on('disconnected', () => {
      if (!this._manualClose && !hostPeer.destroyed) {
        try { hostPeer.reconnect(); } catch { /* ignore */ }
      }
    });

    this._broadcastQueueStatus();
    this._updateStats();
  }

  _handshakeQueueGuest(conn, mode) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (!ok) {
          try { conn.close(); } catch { /* ignore */ }
        }
        resolve(ok);
      };
      const timer = setTimeout(() => done(false), 3500);

      conn.once('close', () => done(false));
      conn.once('error', () => done(false));
      const onFirstMsg = (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'queue:full') {
          conn.off('data', onFirstMsg);
          done(false);
          return;
        }
        if (msg.type === 'queue:status') {
          conn.off('data', onFirstMsg);
          this._role = 'queue-guest';
          this._hostConn = conn;
          this._attachGuestToHostListeners(conn);
          this._startPing(conn);
          this._emit('queue', msg);
          this._updateStats();
          done(true);
        }
      };
      conn.on('data', onFirstMsg);
      this._sendToConn(conn, {
        type: 'queue:hello',
        mode,
        clientId: this.clientId,
        profile: this._myProfile,
      });
    });
  }

  _broadcastQueueStatus() {
    const mode = this._queueMode;
    if (!mode) return;
    const needed = mode === '2v2' ? 4 : 2;
    const payload = {
      type: 'queue:status',
      active: true,
      mode,
      count: this._queueEntries.length,
      needed,
      startedAt: this._queueStartedAt,
    };
    this._emit('queue', payload);
    for (const entry of this._queueEntries) {
      if (entry.conn) this._sendToConn(entry.conn, payload);
    }
    this._updateStats();
  }

  leaveQueue() {
    this._queueAbort = true;
    if (this._role === 'queue-host' && !this._simMatch) {
      this._teardownHostRole();
    } else if (this._role === 'queue-guest') {
      this._sendToConn(this._hostConn, { type: 'queue:leave' });
      this._teardownGuestConn();
    }
    this._queueMode = null;
    this._emit('queue', { type: 'queue:status', active: false });
    this._updateStats();
    return true;
  }

  fillQueueWithBots() {
    if (this._role === 'queue-host' && !this._queueLocked && this._queueMode) {
      this._queueLocked = true;
      const mode = this._queueMode;
      const ids = this._queueEntries.map((e) => e.id);
      this._launchMatch({
        kind: 'quick',
        partyCode: null,
        mode,
        durationSeconds: 180,
        difficulty: 'pro',
        humanIds: ids,
        fillBots: true,
      });
      return true;
    }
    if (this._role === 'queue-guest') {
      return this._sendToConn(this._hostConn, { type: 'queue:fill_bots' });
    }
    return false;
  }

  // ---------------- PRIVATE PARTY WITH FRIENDS ----------------

  async createParty(opts = {}) {
    if (!this.connected) return false;
    this._queueAbort = true;
    this._teardownSimMatch();
    this._teardownHostRole();
    this._teardownGuestConn();

    const mode = ALLOWED_MODES.has(opts.mode) ? opts.mode : '2v2';
    const durationSeconds = ALLOWED_DURATIONS.has(Number(opts.durationSeconds)) ? Number(opts.durationSeconds) : 180;
    const difficulty = ALLOWED_DIFFICULTIES.has(opts.difficulty) ? opts.difficulty : 'pro';

    for (let attempt = 0; attempt < 6; attempt++) {
      const code = randomCode(6);
      try {
        const { peer } = await this._openPeer(`${PARTY_PREFIX}${code}`, 6500);
        this.hostPeer = peer;
        this._role = 'party-host';
        this._profiles.set(this.clientId, { ...this._myProfile });
        this._party = {
          code,
          hostId: this.clientId,
          mode,
          durationSeconds,
          difficulty,
          fillBots: opts.fillBots !== false,
          inMatch: false,
          members: [{ id: this.clientId, team: 'blue', ready: true }],
        };

        peer.on('connection', (conn) => this._handleIncomingGuestConn(conn, 'party'));
        peer.on('disconnected', () => {
          if (!this._manualClose && !peer.destroyed) {
            try { peer.reconnect(); } catch { /* ignore */ }
          }
        });

        this._broadcastParty();
        this._updateStats();
        return true;
      } catch (err) {
        if (err?.type === 'unavailable-id') continue;
        this._emit('error', err?.message || 'Could not create P2P party.');
        return false;
      }
    }
    this._emit('error', 'Could not allocate a unique party code. Please try again.');
    return false;
  }

  async joinParty(rawCode) {
    if (!this.connected) return false;
    const code = String(rawCode ?? '').trim().toUpperCase().replace(/^TB-/, '').replace(/[^A-Z0-9]/g, '');
    if (!code) {
      this._emit('error', 'Enter a 6-character party code first.');
      return false;
    }

    this._queueAbort = true;
    this._teardownSimMatch();
    this._teardownHostRole();
    this._teardownGuestConn();

    try {
      const conn = await this._dialPeer(`${PARTY_PREFIX}${code}`, 8500);
      this._role = 'party-guest';
      this._hostConn = conn;
      this._attachGuestToHostListeners(conn);
      this._startPing(conn);
      this._sendToConn(conn, {
        type: 'party:hello',
        clientId: this.clientId,
        profile: this._myProfile,
      });
      this._updateStats();
      return true;
    } catch (err) {
      this._role = 'idle';
      this._emit('error', `Party code "${code}" not found or host is offline.`);
      return false;
    }
  }

  leaveParty() {
    if (this._role === 'party-host') {
      if (this._party) {
        for (const conn of this._guestConns.values()) {
          this._sendToConn(conn, { type: 'party:closed', reason: 'Party host closed the room.' });
        }
      }
      this._teardownSimMatch();
      this._teardownHostRole();
      this._emit('partyClosed', { type: 'party:closed' });
    } else if (this._role === 'party-guest') {
      this._sendToConn(this._hostConn, { type: 'party:leave' });
      this._teardownGuestConn();
      this._party = null;
      this._emit('partyClosed', { type: 'party:closed' });
    }
    this._updateStats();
    return true;
  }

  updateParty(patch = {}) {
    if (this._role !== 'party-host' || !this._party) return false;
    const party = this._party;
    if (ALLOWED_MODES.has(patch.mode)) {
      party.mode = patch.mode;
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
    if (ALLOWED_DURATIONS.has(Number(patch.durationSeconds))) {
      party.durationSeconds = Number(patch.durationSeconds);
    }
    if (ALLOWED_DIFFICULTIES.has(patch.difficulty)) {
      party.difficulty = patch.difficulty;
    }
    if (typeof patch.fillBots === 'boolean') {
      party.fillBots = patch.fillBots;
    }
    this._broadcastParty();
    return true;
  }

  setTeam(team) {
    if (team !== 'blue' && team !== 'orange') return false;
    if (this._role === 'party-host') return this._hostSetTeam(this.clientId, team, null);
    if (this._role === 'party-guest') return this._sendToConn(this._hostConn, { type: 'party:team', team });
    return false;
  }

  setReady(ready) {
    const val = Boolean(ready);
    if (this._role === 'party-host') return this._hostSetReady(this.clientId, val);
    if (this._role === 'party-guest') return this._sendToConn(this._hostConn, { type: 'party:ready', ready: val });
    return false;
  }

  kickPlayer(targetId) {
    if (this._role !== 'party-host' || !this._party || targetId === this.clientId) return false;
    const conn = this._guestConns.get(targetId);
    if (conn) {
      this._sendToConn(conn, { type: 'party:closed', reason: 'Removed by party host.' });
      setTimeout(() => { try { conn.close(); } catch { /* ignore */ } }, 100);
    }
    this._guestConns.delete(targetId);
    this._party.members = this._party.members.filter((m) => m.id !== targetId);
    this._broadcastParty();
    this._updateStats();
    return true;
  }

  startPartyMatch() {
    if (this._role !== 'party-host' || !this._party || this._party.inMatch) return false;
    const party = this._party;
    const maxPerTeam = party.mode === '2v2' ? 2 : 1;
    const blueHumans = party.members.filter((m) => m.team === 'blue').map((m) => m.id);
    const orangeHumans = party.members.filter((m) => m.team === 'orange').map((m) => m.id);

    if (!party.fillBots && (blueHumans.length < maxPerTeam || orangeHumans.length < maxPerTeam)) {
      this._emit('error', 'Enable Bot Fill or wait for more players before starting.');
      return false;
    }

    party.inMatch = true;
    this._broadcastParty();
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
    return true;
  }

  returnToParty() {
    if (this._role === 'party-host') {
      this._teardownSimMatch();
      if (this._party) {
        this._party.inMatch = false;
        this._broadcastParty();
      }
      this._emit('returnedToLobby', { type: 'party:return' });
      this._updateStats();
      return true;
    }
    if (this._role === 'party-guest') {
      this._sendToConn(this._hostConn, { type: 'party:return' });
      this._emit('returnedToLobby', { type: 'party:return' });
      return true;
    }
    return false;
  }

  // ---------------- MATCH INPUT / EXIT ----------------

  sendInput(controls, jumpSeq) {
    if (this._simMatch && this._matchReady) {
      this._simMatch.applyClientInput(this.clientId, { controls, jumpSeq });
      return true;
    }
    if (this._hostConn?.open) {
      return this._sendToConn(this._hostConn, { type: 'input', controls, jumpSeq });
    }
    return false;
  }

  leaveMatch() {
    if (this._role === 'party-host' || this._role === 'queue-host') {
      this._teardownSimMatch();
      if (this._party) {
        this._party.inMatch = false;
        this._broadcastParty();
      } else if (this._role === 'queue-host') {
        this._teardownHostRole();
      }
      this._emit('matchLeft', { type: 'match:left' });
      this._updateStats();
      return true;
    }
    if (this._hostConn?.open) {
      this._sendToConn(this._hostConn, { type: 'match:leave' });
      if (this._role === 'queue-guest') this._teardownGuestConn();
    }
    this._emit('matchLeft', { type: 'match:left' });
    this._updateStats();
    return true;
  }

  // ---------------- HOST INTERNAL MESSAGE ROUTING ----------------

  _handleIncomingGuestConn(conn, kind) {
    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      this._handleHostMessage(conn, kind, msg);
    });
    conn.on('close', () => this._handleGuestClosed(conn));
    conn.on('error', () => this._handleGuestClosed(conn));
  }

  _handleHostMessage(conn, kind, msg) {
    let cid = this._connToClientId.get(conn.peer);

    if (msg.type === 'ping') {
      this._sendToConn(conn, { type: 'pong', t: msg.t });
      return;
    }

    // Queue handshake
    if (kind === 'queue' && msg.type === 'queue:hello') {
      const needed = this._queueMode === '2v2' ? 4 : 2;
      if (
        this._queueLocked ||
        this._queueMode !== msg.mode ||
        this._queueEntries.length >= needed
      ) {
        this._sendToConn(conn, { type: 'queue:full' });
        setTimeout(() => { try { conn.close(); } catch { /* ignore */ } }, 100);
        return;
      }
      cid = typeof msg.clientId === 'string' ? msg.clientId : `p_${randomHex(4)}`;
      this._connToClientId.set(conn.peer, cid);
      this._guestConns.set(cid, conn);
      this._profiles.set(cid, sanitizeProfile(msg.profile, `DRIVER_${cid.slice(-4).toUpperCase()}`));
      this._queueEntries.push({ id: cid, conn });
      this._broadcastQueueStatus();

      if (this._queueEntries.length >= needed) {
        this._queueLocked = true;
        this._launchMatch({
          kind: 'quick',
          partyCode: null,
          mode: this._queueMode,
          durationSeconds: 180,
          difficulty: 'pro',
          humanIds: this._queueEntries.map((e) => e.id),
          fillBots: false,
        });
      }
      return;
    }

    // Party handshake
    if (kind === 'party' && msg.type === 'party:hello') {
      const party = this._party;
      if (!party) {
        this._sendToConn(conn, { type: 'party:closed', reason: 'Party no longer exists.' });
        setTimeout(() => { try { conn.close(); } catch { /* ignore */ } }, 100);
        return;
      }
      if (party.inMatch) {
        this._sendToConn(conn, { type: 'error', message: 'That party is currently in a live match.' });
        setTimeout(() => { try { conn.close(); } catch { /* ignore */ } }, 100);
        return;
      }
      const maxPlayers = party.mode === '2v2' ? 4 : 2;
      if (party.members.length >= maxPlayers) {
        this._sendToConn(conn, { type: 'error', message: `Party ${party.code} is full (${maxPlayers}/${maxPlayers}).` });
        setTimeout(() => { try { conn.close(); } catch { /* ignore */ } }, 100);
        return;
      }

      cid = typeof msg.clientId === 'string' ? msg.clientId : `p_${randomHex(4)}`;
      this._connToClientId.set(conn.peer, cid);
      this._guestConns.set(cid, conn);
      this._profiles.set(cid, sanitizeProfile(msg.profile, `DRIVER_${cid.slice(-4).toUpperCase()}`));

      const blueCount = party.members.filter((m) => m.team === 'blue').length;
      const orangeCount = party.members.filter((m) => m.team === 'orange').length;
      party.members.push({
        id: cid,
        team: blueCount <= orangeCount ? 'blue' : 'orange',
        ready: false,
      });
      this._broadcastParty();
      this._updateStats();
      return;
    }

    if (!cid) return;

    switch (msg.type) {
      case 'profile':
        this._profiles.set(cid, sanitizeProfile(msg, this._profiles.get(cid)?.name || 'DRIVER'));
        if (this._party) this._broadcastParty();
        break;
      case 'queue:leave':
        this._removeQueueGuest(cid);
        break;
      case 'queue:fill_bots':
        if (this._role === 'queue-host' && !this._queueLocked) this.fillQueueWithBots();
        break;
      case 'party:team':
        this._hostSetTeam(cid, msg.team, conn);
        break;
      case 'party:ready':
        this._hostSetReady(cid, Boolean(msg.ready));
        break;
      case 'party:leave':
        this._removePartyGuest(cid);
        break;
      case 'party:return':
        this._handleGuestLeaveMatch(cid);
        this._sendToConn(conn, { type: 'party:return' });
        if (this._party) {
          if (this._matchFinished || this._matchHumanIds.size <= 1) {
            this._party.inMatch = false;
          }
          this._broadcastParty();
        }
        break;
      case 'input':
        if (this._simMatch && this._matchReady) {
          this._simMatch.applyClientInput(cid, {
            controls: msg.controls,
            jumpSeq: msg.jumpSeq,
          });
        }
        break;
      case 'match:leave':
        this._handleGuestLeaveMatch(cid);
        this._sendToConn(conn, { type: 'match:left' });
        break;
      default:
        break;
    }
  }

  _hostSetTeam(cid, team, replyConn) {
    const party = this._party;
    if (!party || (team !== 'blue' && team !== 'orange')) return false;
    const member = party.members.find((m) => m.id === cid);
    if (!member || member.team === team) return false;

    const maxPerTeam = party.mode === '2v2' ? 2 : 1;
    if (party.members.filter((m) => m.team === team).length >= maxPerTeam) {
      const message = `${team.toUpperCase()} team is full.`;
      if (replyConn) this._sendToConn(replyConn, { type: 'error', message });
      else this._emit('error', message);
      return false;
    }
    member.team = team;
    this._broadcastParty();
    return true;
  }

  _hostSetReady(cid, ready) {
    const party = this._party;
    if (!party) return false;
    const member = party.members.find((m) => m.id === cid);
    if (!member) return false;
    member.ready = ready;
    this._broadcastParty();
    return true;
  }

  _handleGuestClosed(conn) {
    const cid = this._connToClientId.get(conn.peer);
    if (!cid) return;
    this._connToClientId.delete(conn.peer);
    this._guestConns.delete(cid);
    this._handleGuestLeaveMatch(cid);
    this._removeQueueGuest(cid);
    this._removePartyGuest(cid);
    this._updateStats();
  }

  _removeQueueGuest(cid) {
    if (this._role !== 'queue-host' || this._queueLocked) return;
    const prev = this._queueEntries.length;
    this._queueEntries = this._queueEntries.filter((e) => e.id !== cid);
    if (this._queueEntries.length !== prev) {
      this._broadcastQueueStatus();
    }
  }

  _removePartyGuest(cid) {
    if (!this._party) return;
    const prev = this._party.members.length;
    this._party.members = this._party.members.filter((m) => m.id !== cid);
    if (this._party.members.length !== prev) {
      this._broadcastParty();
    }
  }

  _handleGuestLeaveMatch(cid) {
    if (!this._matchHumanIds.has(cid)) return;
    this._matchHumanIds.delete(cid);
    if (this._simMatch) {
      const prof = this._profiles.get(cid);
      this._simMatch.convertClientToBot(cid, `[BOT] ${(prof?.name || 'DRIVER').slice(0, 8)}`);
    }
  }

  _broadcastParty() {
    const party = this._party;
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
          const p = this._profiles.get(m.id) || { name: 'DRIVER', carId: 'terminator', accentColor: '#38bdf8' };
          return {
            id: m.id,
            name: p.name,
            carId: p.carId,
            accentColor: p.accentColor,
            team: m.team,
            ready: Boolean(m.ready),
            isHost: m.id === party.hostId,
          };
        }),
      },
    };
    this._emit('party', payload.party);
    for (const conn of this._guestConns.values()) {
      this._sendToConn(conn, payload);
    }
  }

  // ---------------- GUEST INTERNAL MESSAGE ROUTING ----------------

  _attachGuestToHostListeners(conn) {
    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      switch (msg.type) {
        case 'pong':
          if (typeof msg.t === 'number') {
            this.pingMs = Math.max(1, Math.round(performance.now() - msg.t));
            this._emit('ping', this.pingMs);
          }
          break;
        case 'queue:status':
          this._emit('queue', msg);
          break;
        case 'party:update':
          this._party = msg.party;
          this._emit('party', msg.party);
          break;
        case 'party:closed':
          this._teardownGuestConn();
          this._party = null;
          this._emit('partyClosed', msg);
          this._updateStats();
          break;
        case 'party:return':
          this._emit('returnedToLobby', msg);
          break;
        case 'match:start':
          this._emit('matchStart', msg);
          break;
        case 'match:left':
          this._emit('matchLeft', msg);
          break;
        case 'snap':
          this._emit('snap', msg);
          break;
        case 'error':
          this._emit('error', msg.message || 'Multiplayer error');
          break;
        default:
          break;
      }
    });

    conn.on('close', () => {
      if (this._hostConn !== conn) return;
      this._teardownGuestConn();
      this._party = null;
      this._emit('queue', { type: 'queue:status', active: false });
      this._emit('partyClosed', { reason: 'Host disconnected from the room.' });
      this._emit('error', 'Host disconnected from the P2P room.');
      this._updateStats();
    });
  }

  // ---------------- HOST AUTHORITATIVE SIMULATION ----------------

  async _launchMatch({
    kind,
    partyCode,
    mode,
    durationSeconds,
    difficulty,
    humanIds = null,
    blueHumans = null,
    orangeHumans = null,
    fillBots = true,
  }) {
    this._teardownSimMatch();

    const maxPerTeam = mode === '2v2' ? 2 : 1;
    const blues = blueHumans ? [...blueHumans] : [];
    const oranges = orangeHumans ? [...orangeHumans] : [];

    if (humanIds) {
      humanIds.forEach((cid, idx) => {
        if (idx % 2 === 0 && blues.length < maxPerTeam) blues.push(cid);
        else if (oranges.length < maxPerTeam) oranges.push(cid);
        else blues.push(cid);
      });
    }

    const roster = [];
    let botIdx = 0;
    const pushHuman = (cid, team, slotIdx) => {
      const p = this._profiles.get(cid) || { name: 'DRIVER', carId: 'terminator', accentColor: '#38bdf8' };
      roster.push({
        id: `mp_${team}_${slotIdx}_${cid.slice(-4)}`,
        name: p.name,
        team,
        isBot: false,
        clientId: cid,
        carId: p.carId,
        accentColor: p.accentColor,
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

    blues.forEach((cid, i) => pushHuman(cid, 'blue', i));
    if (fillBots) {
      while (blues.length + roster.filter((r) => r.team === 'blue' && r.isBot).length < maxPerTeam) {
        pushBot('blue', botIdx);
      }
    }
    oranges.forEach((cid, i) => pushHuman(cid, 'orange', i));
    if (fillBots) {
      while (oranges.length + roster.filter((r) => r.team === 'orange' && r.isBot).length < maxPerTeam) {
        pushBot('orange', botIdx);
      }
    }

    const matchId = `p2p_${randomHex(4)}`;
    this._matchId = matchId;
    this._matchPartyCode = partyCode;
    this._matchHumanIds = new Set([...blues, ...oranges]);
    this._matchReady = false;
    this._matchFinished = false;

    try {
      if (!this._simModulePromise) {
        this._simModulePromise = import('../../server/SimMatch.js');
      }
      const { SimMatch } = await this._simModulePromise;

      const sim = new SimMatch({
        mode,
        durationSeconds,
        difficulty,
        roster,
        onSnapshot: (snap) => {
          this._lastSnap = snap;
          if (!this._matchReady || this._simMatch !== sim) return;
          this._emit('snap', snap);
          const hasEvents = Array.isArray(snap.events) && snap.events.length > 0;
          for (const cid of this._matchHumanIds) {
            if (cid === this.clientId) continue;
            const conn = this._guestConns.get(cid);
            if (conn) this._sendToConn(conn, snap, { droppable: !hasEvents });
          }
        },
        onMatchEnd: () => {
          this._matchFinished = true;
          if (this._party && this._matchPartyCode === this._party.code) {
            this._party.inMatch = false;
            this._broadcastParty();
          }
        },
      });

      this._simMatch = sim;
      await sim.init();

      if (this._simMatch !== sim) {
        sim.dispose();
        return;
      }

      const manifest = sim.getRosterManifest();
      this._matchReady = true;
      this._updateStats();

      // Send match:start to host (self) and every connected guest
      for (const cid of this._matchHumanIds) {
        const you = manifest.find((r) => r.clientId === cid);
        const startPayload = {
          type: 'match:start',
          matchId,
          kind,
          partyCode,
          mode,
          durationSeconds,
          youId: you?.id ?? null,
          youTeam: you?.team ?? 'blue',
          roster: manifest,
        };
        if (cid === this.clientId) {
          this._emit('matchStart', startPayload);
        } else {
          const conn = this._guestConns.get(cid);
          if (conn) this._sendToConn(conn, startPayload);
        }
      }

      if (this._lastSnap) {
        this._emit('snap', this._lastSnap);
        for (const cid of this._matchHumanIds) {
          if (cid === this.clientId) continue;
          const conn = this._guestConns.get(cid);
          if (conn) this._sendToConn(conn, this._lastSnap);
        }
      }
    } catch (err) {
      console.error('[P2PMultiplayerClient] Failed to launch match:', err);
      this._teardownSimMatch();
      if (this._party) {
        this._party.inMatch = false;
        this._broadcastParty();
      }
      this._emit('error', 'Failed to initialize P2P arena simulation.');
    }
  }

  dispose() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', this._onBeforeUnload);
    }
    this.disconnect();
    this._listeners.clear();
  }
}
