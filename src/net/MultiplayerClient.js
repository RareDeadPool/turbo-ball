/**
 * Hybrid Multiplayer Client for TurboBall:
 * 1. Dedicated WebSocket backend (`server/index.js`) — used automatically when
 *    `VITE_MP_SERVER_URL` is configured, a custom `SRV` URL is entered, or
 *    same-origin `/ws` / local `:8787/ws` is reachable.
 * 2. Browser-native WebRTC P2P (`P2PMultiplayerClient` via PeerJS + headless
 *    `server/SimMatch.js`) — used automatically on static hosts (Vercel,
 *    Netlify, GitHub Pages, Cloudflare Pages) or whenever no WS backend is
 *    available, so Party with Friends and Random Online work out of the box
 *    with zero separate server to deploy.
 */
export function normalizeServerUrl(raw = '') {
  let s = String(raw ?? '').trim();
  if (!s) return '';
  if (/^https:\/\//i.test(s)) s = 'wss://' + s.slice(8);
  else if (/^http:\/\//i.test(s)) s = 'ws://' + s.slice(7);
  else if (!/^wss?:\/\//i.test(s)) {
    const isLocal = /^(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(s);
    s = `${isLocal ? 'ws' : 'wss'}://${s}`;
  }
  try {
    const u = new URL(s);
    if (!u.pathname || u.pathname === '/') u.pathname = '/ws';
    return u.toString();
  } catch {
    return s;
  }
}

export function isKnownStaticHost() {
  if (typeof window === 'undefined') return false;
  return /\.(vercel\.app|netlify\.app|github\.io|pages\.dev)$/i.test(window.location.hostname);
}

export function resolveDefaultServerUrl(customUrl = '') {
  const custom = normalizeServerUrl(customUrl);
  if (custom) return custom;
  const envUrl = normalizeServerUrl(import.meta.env?.VITE_MP_SERVER_URL || '');
  if (envUrl) return envUrl;
  if (typeof window === 'undefined') return 'ws://localhost:8787/ws';
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

function getCandidateUrls(customUrl = '') {
  const primary = resolveDefaultServerUrl(customUrl);
  const candidates = [primary];
  const hasExplicit = Boolean(
    normalizeServerUrl(customUrl) || normalizeServerUrl(import.meta.env?.VITE_MP_SERVER_URL || ''),
  );
  if (!hasExplicit && typeof window !== 'undefined') {
    const host = window.location.hostname;
    const isLocalOrLan =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
    if (isLocalOrLan && window.location.port !== '8787') {
      const alt = `ws://${host}:8787/ws`;
      if (!candidates.includes(alt)) candidates.push(alt);
    }
  }
  return candidates;
}

export class MultiplayerClient {
  constructor() {
    this.transport = null; // 'ws' | 'p2p' | null
    this.ws = null;
    this._p2p = null;
    this._p2pUnsubs = [];
    this._p2pModulePromise = null;
    this.clientId = null;
    this.connected = false;
    this.connecting = false;
    this.serverUrl = '';
    this.pingMs = null;
    this.publicStats = { online: 0, matches: 0, queues: { '1v1': 0, '2v2': 0 } };
    this._listeners = new Map();
    this._pingTimer = null;
    this._manualClose = false;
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

  _tryConnectOnce(targetUrl) {
    return new Promise((resolve) => {
      let settled = false;
      let hadError = false;
      const done = (ok, errText = null) => {
        if (settled) return;
        settled = true;
        resolve({ ok, errText, url: targetUrl });
      };

      let ws;
      try {
        ws = new WebSocket(targetUrl);
      } catch (err) {
        done(false, err?.message || 'Invalid server URL');
        return;
      }
      this.ws = ws;

      const timeout = setTimeout(() => {
        if (!this.connected && this.ws === ws) {
          try { ws.close(); } catch { /* ignore */ }
          done(false, `Timed out connecting to ${targetUrl}`);
        }
      }, 4500);

      ws.addEventListener('open', () => {
        if (this.ws !== ws) return;
        clearTimeout(timeout);
        this.transport = 'ws';
        this.connecting = false;
        this.connected = true;
        this.serverUrl = targetUrl;
        this._startPing();
        this._emit('status', { connected: true, connecting: false, transport: 'ws', url: targetUrl });
        done(true, null);
      });

      ws.addEventListener('message', (ev) => {
        let msg;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        this._handleMessage(msg);
      });

      ws.addEventListener('error', () => {
        hadError = true;
      });

      ws.addEventListener('close', () => {
        clearTimeout(timeout);
        if (this.ws !== ws) return;
        this._stopPing();
        const wasConnected = this.connected;
        this.connected = false;
        this.ws = null;
        this.clientId = null;
        this.pingMs = null;
        if (!settled) {
          done(false, hadError ? `Could not reach ${targetUrl}` : `Connection closed (${targetUrl})`);
          return;
        }
        if (wasConnected && !this._manualClose) {
          this.connecting = false;
          this.transport = null;
          this._emit('status', {
            connected: false,
            connecting: false,
            transport: 'ws',
            error: 'Disconnected from server',
          });
        }
      });
    });
  }

  async _ensureP2PClient() {
    if (this._p2p) return this._p2p;
    if (!this._p2pModulePromise) {
      this._p2pModulePromise = import('./P2PMultiplayerClient.js');
    }
    const { P2PMultiplayerClient } = await this._p2pModulePromise;
    const p2p = new P2PMultiplayerClient();
    const events = [
      'status',
      'welcome',
      'ping',
      'stats',
      'queue',
      'party',
      'partyClosed',
      'returnedToLobby',
      'matchStart',
      'matchLeft',
      'snap',
      'error',
    ];
    this._p2pUnsubs = events.map((ev) =>
      p2p.on(ev, (payload) => {
        if (this.transport !== 'p2p') return;
        if (ev === 'status') {
          this.connected = Boolean(payload?.connected);
          this.connecting = Boolean(payload?.connecting);
          this.serverUrl = payload?.url || p2p.serverUrl;
        } else if (ev === 'welcome') {
          this.clientId = p2p.clientId;
          this.publicStats = p2p.publicStats;
        } else if (ev === 'ping') {
          this.pingMs = p2p.pingMs;
        } else if (ev === 'stats') {
          this.publicStats = payload;
        }
        this._emit(ev, payload);
      }),
    );
    this._p2p = p2p;
    return p2p;
  }

  async _connectP2P() {
    this.transport = 'p2p';
    this.connecting = true;
    this.serverUrl = 'p2p://peerjs';
    let p2p;
    try {
      p2p = await this._ensureP2PClient();
    } catch (err) {
      this.connecting = false;
      this.connected = false;
      this.transport = null;
      this._emit('status', {
        connected: false,
        connecting: false,
        transport: 'p2p',
        error: err?.message || 'Could not load P2P multiplayer module.',
      });
      return false;
    }
    const ok = await p2p.connect();
    if (ok) {
      this.transport = 'p2p';
      this.connected = true;
      this.connecting = false;
      this.clientId = p2p.clientId;
      this.serverUrl = p2p.serverUrl;
      this.pingMs = p2p.pingMs;
      this.publicStats = p2p.publicStats;
    } else {
      this.connected = false;
      this.connecting = false;
    }
    return ok;
  }

  async connect(customUrl = '') {
    const hasExplicit = Boolean(
      normalizeServerUrl(customUrl) || normalizeServerUrl(import.meta.env?.VITE_MP_SERVER_URL || ''),
    );

    if (!hasExplicit && this.transport === 'p2p' && this._p2p?.connected) {
      return true;
    }

    const candidates = getCandidateUrls(customUrl);
    if (
      this.transport === 'ws' &&
      this.connected &&
      candidates.includes(this.serverUrl) &&
      this.ws?.readyState === WebSocket.OPEN
    ) {
      return true;
    }

    if (this.connecting && (this.transport === 'p2p' || candidates[0] === this.serverUrl)) {
      return new Promise((resolve) => {
        const off = this.on('status', (s) => {
          if (s.connected || s.error) {
            off();
            resolve(Boolean(s.connected));
          }
        });
      });
    }

    this.disconnect();
    this._manualClose = false;

    // On static hosts (Vercel, Netlify, etc.) without an explicit WS server URL,
    // go straight to built-in WebRTC P2P — zero failed /ws requests, zero red error!
    if (!hasExplicit && isKnownStaticHost()) {
      return this._connectP2P();
    }

    this.serverUrl = candidates[0];
    this.connecting = true;
    this.transport = 'ws';
    this._emit('status', { connected: false, connecting: true, transport: 'ws', url: candidates[0] });

    let lastErr = null;
    for (const url of candidates) {
      if (this._manualClose) {
        this.connecting = false;
        return false;
      }
      this.serverUrl = url;
      const res = await this._tryConnectOnce(url);
      if (res.ok) return true;
      lastErr = res.errText;
    }

    // If no custom server URL was explicitly requested, automatically fall back to P2P
    if (!hasExplicit && !this._manualClose) {
      return this._connectP2P();
    }

    this.connecting = false;
    this.transport = null;
    this._emit('status', {
      connected: false,
      connecting: false,
      transport: 'ws',
      url: this.serverUrl,
      error: lastErr || `Server not found at ${this.serverUrl}`,
    });
    return false;
  }

  disconnect() {
    this._manualClose = true;
    this._stopPing();
    if (this.ws) {
      try { this.ws.close(); } catch { /* ignore */ }
      this.ws = null;
    }
    if (this._p2p) {
      this._p2p.disconnect();
    }
    this.connected = false;
    this.connecting = false;
    this.clientId = null;
    this.pingMs = null;
    this.transport = null;
  }

  _startPing() {
    this._stopPing();
    this._pingTimer = setInterval(() => {
      this._send({ type: 'ping', t: performance.now() });
    }, 3000);
    this._send({ type: 'ping', t: performance.now() });
  }

  _stopPing() {
    if (this._pingTimer) {
      clearInterval(this._pingTimer);
      this._pingTimer = null;
    }
  }

  _send(payload) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  _handleMessage(msg) {
    switch (msg.type) {
      case 'welcome':
        this.clientId = msg.id;
        if (msg.stats) this.publicStats = msg.stats;
        this._emit('welcome', msg);
        this._emit('stats', this.publicStats);
        break;
      case 'pong':
        if (typeof msg.t === 'number') {
          this.pingMs = Math.max(1, Math.round(performance.now() - msg.t));
          this._emit('ping', this.pingMs);
        }
        break;
      case 'stats':
        if (msg.stats) {
          this.publicStats = msg.stats;
          this._emit('stats', this.publicStats);
        }
        break;
      case 'queue:status':
        this._emit('queue', msg);
        break;
      case 'party:update':
        this._emit('party', msg.party);
        break;
      case 'party:closed':
        this._emit('partyClosed', msg);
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
  }

  setProfile({ name, carId, accentColor }) {
    if (this.transport === 'p2p') return this._p2p?.setProfile({ name, carId, accentColor }) ?? false;
    return this._send({ type: 'profile', name, carId, accentColor });
  }

  joinQueue(mode) {
    if (this.transport === 'p2p') return this._p2p?.joinQueue(mode) ?? false;
    return this._send({ type: 'queue:join', mode });
  }

  leaveQueue() {
    if (this.transport === 'p2p') return this._p2p?.leaveQueue() ?? false;
    return this._send({ type: 'queue:leave' });
  }

  fillQueueWithBots() {
    if (this.transport === 'p2p') return this._p2p?.fillQueueWithBots() ?? false;
    return this._send({ type: 'queue:fill_bots' });
  }

  createParty(opts = {}) {
    if (this.transport === 'p2p') return this._p2p?.createParty(opts) ?? false;
    return this._send({ type: 'party:create', ...opts });
  }

  joinParty(code) {
    if (this.transport === 'p2p') return this._p2p?.joinParty(code) ?? false;
    return this._send({ type: 'party:join', code });
  }

  leaveParty() {
    if (this.transport === 'p2p') return this._p2p?.leaveParty() ?? false;
    return this._send({ type: 'party:leave' });
  }

  updateParty(patch) {
    if (this.transport === 'p2p') return this._p2p?.updateParty(patch) ?? false;
    return this._send({ type: 'party:update', ...patch });
  }

  setTeam(team) {
    if (this.transport === 'p2p') return this._p2p?.setTeam(team) ?? false;
    return this._send({ type: 'party:team', team });
  }

  setReady(ready) {
    if (this.transport === 'p2p') return this._p2p?.setReady(ready) ?? false;
    return this._send({ type: 'party:ready', ready });
  }

  kickPlayer(targetId) {
    if (this.transport === 'p2p') return this._p2p?.kickPlayer(targetId) ?? false;
    return this._send({ type: 'party:kick', targetId });
  }

  startPartyMatch() {
    if (this.transport === 'p2p') return this._p2p?.startPartyMatch() ?? false;
    return this._send({ type: 'party:start' });
  }

  returnToParty() {
    if (this.transport === 'p2p') return this._p2p?.returnToParty() ?? false;
    return this._send({ type: 'party:return' });
  }

  sendInput(controls, jumpSeq) {
    if (this.transport === 'p2p') return this._p2p?.sendInput(controls, jumpSeq) ?? false;
    return this._send({ type: 'input', controls, jumpSeq });
  }

  leaveMatch() {
    if (this.transport === 'p2p') return this._p2p?.leaveMatch() ?? false;
    return this._send({ type: 'match:leave' });
  }
}
