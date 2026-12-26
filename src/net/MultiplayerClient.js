/**
 * Lightweight WebSocket client for TurboBall Multiplayer:
 * - Connects automatically to `VITE_MP_SERVER_URL`, saved custom server URL,
 *   or same-origin `/ws` (works seamlessly with `npm run dev`, LAN `--host`, and production!).
 * - Measures live RTT ping, handles reconnects cleanly, and emits typed events.
 */
export function resolveDefaultServerUrl(customUrl = '') {
  const trimmed = String(customUrl ?? '').trim();
  if (trimmed) return trimmed;
  const envUrl = import.meta.env?.VITE_MP_SERVER_URL;
  if (envUrl && String(envUrl).trim()) return String(envUrl).trim();
  if (typeof window === 'undefined') return 'ws://localhost:8787/ws';
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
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

  async connect(customUrl = '') {
    const targetUrl = resolveDefaultServerUrl(customUrl);
    if (this.connected && this.serverUrl === targetUrl && this.ws?.readyState === WebSocket.OPEN) {
      return true;
    }
    if (this.connecting && this.serverUrl === targetUrl) {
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
    this.serverUrl = targetUrl;
    this.connecting = true;
    this._emit('status', { connected: false, connecting: true, url: targetUrl });

    return new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };

      let ws;
      try {
        ws = new WebSocket(targetUrl);
      } catch (err) {
        this.connecting = false;
        this._emit('status', { connected: false, connecting: false, error: err?.message || 'Invalid server URL' });
        done(false);
        return;
      }
      this.ws = ws;

      const timeout = setTimeout(() => {
        if (!this.connected) {
          this.connecting = false;
          this._emit('status', { connected: false, connecting: false, error: 'Connection timed out' });
          try { ws.close(); } catch { /* ignore */ }
          done(false);
        }
      }, 6500);

      ws.addEventListener('open', () => {
        this.connecting = false;
        this.connected = true;
        clearTimeout(timeout);
        this._startPing();
        this._emit('status', { connected: true, connecting: false, url: targetUrl });
        done(true);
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

      ws.addEventListener('close', () => {
        clearTimeout(timeout);
        this._stopPing();
        const wasConnected = this.connected;
        this.connecting = false;
        this.connected = false;
        this.ws = null;
        this.clientId = null;
        this.pingMs = null;
        this._emit('status', {
          connected: false,
          connecting: false,
          error: !this._manualClose && !wasConnected ? 'Server unreachable' : null,
        });
        done(false);
      });

      ws.addEventListener('error', () => {
        if (!this.connected) {
          this._emit('status', { connected: false, connecting: false, error: 'WebSocket connection failed' });
        }
      });
    });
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
