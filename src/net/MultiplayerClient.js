/**
 * Lightweight WebSocket client for TurboBall Multiplayer:
 * - Normalizes pasted server URLs (https://host -> wss://host/ws, http://host -> ws://host/ws).
 * - Connects automatically to `VITE_MP_SERVER_URL`, saved custom server URL,
 *   or same-origin `/ws` (plus local/LAN `:8787/ws` fallback during dev/static testing).
 * - Emits one clean status error per failed connection (no duplicate error/close flashes).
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
  const hasExplicit = Boolean(normalizeServerUrl(customUrl) || normalizeServerUrl(import.meta.env?.VITE_MP_SERVER_URL || ''));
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
    this.ws = null;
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
      }, 6000);

      ws.addEventListener('open', () => {
        if (this.ws !== ws) return;
        clearTimeout(timeout);
        this.connecting = false;
        this.connected = true;
        this.serverUrl = targetUrl;
        this._startPing();
        this._emit('status', { connected: true, connecting: false, url: targetUrl });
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
          this._emit('status', { connected: false, connecting: false, error: 'Disconnected from server' });
        }
      });
    });
  }

  async connect(customUrl = '') {
    const candidates = getCandidateUrls(customUrl);
    if (this.connected && candidates.includes(this.serverUrl) && this.ws?.readyState === WebSocket.OPEN) {
      return true;
    }
    if (this.connecting && candidates[0] === this.serverUrl) {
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
    this.serverUrl = candidates[0];
    this.connecting = true;
    this._emit('status', { connected: false, connecting: true, url: candidates[0] });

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

    this.connecting = false;
    const hasExplicit = Boolean(normalizeServerUrl(customUrl) || normalizeServerUrl(import.meta.env?.VITE_MP_SERVER_URL || ''));
    const staticHost = !hasExplicit && isKnownStaticHost();
    const error = staticHost
      ? 'Live multiplayer server is not hosted on Vercel/static hosting. Paste your Render/Railway WebSocket URL (wss://.../ws) below — or play vs Bots.'
      : (lastErr || `Server not found at ${this.serverUrl}`);
    this._emit('status', {
      connected: false,
      connecting: false,
      url: this.serverUrl,
      staticHost,
      error,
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
    this.connected = false;
    this.connecting = false;
    this.clientId = null;
    this.pingMs = null;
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
    return this._send({ type: 'profile', name, carId, accentColor });
  }

  joinQueue(mode) {
    return this._send({ type: 'queue:join', mode });
  }

  leaveQueue() {
    return this._send({ type: 'queue:leave' });
  }

  fillQueueWithBots() {
    return this._send({ type: 'queue:fill_bots' });
  }

  createParty(opts = {}) {
    return this._send({ type: 'party:create', ...opts });
  }

  joinParty(code) {
    return this._send({ type: 'party:join', code });
  }

  leaveParty() {
    return this._send({ type: 'party:leave' });
  }

  updateParty(patch) {
    return this._send({ type: 'party:update', ...patch });
  }

  setTeam(team) {
    return this._send({ type: 'party:team', team });
  }

  setReady(ready) {
    return this._send({ type: 'party:ready', ready });
  }

  kickPlayer(targetId) {
    return this._send({ type: 'party:kick', targetId });
  }

  startPartyMatch() {
    return this._send({ type: 'party:start' });
  }

  returnToParty() {
    return this._send({ type: 'party:return' });
  }

  sendInput(controls, jumpSeq) {
    return this._send({ type: 'input', controls, jumpSeq });
  }

  leaveMatch() {
    return this._send({ type: 'match:leave' });
  }
}
