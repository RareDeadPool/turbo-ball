import os from 'node:os';
import { Worker } from 'node:worker_threads';

/**
 * Multi-core Worker Thread Pool balancing authoritative Rapier physics matches
 * across CPU cores with crash isolation and least-loaded scheduling.
 *
 * `TURBOBALL_WORKERS` env var controls worker count (default: 1 in dev, up to CPU-1 in prod).
 */
export class MatchWorkerPool {
  constructor({ workerCount = null } = {}) {
    const envCount = Number(process.env.TURBOBALL_WORKERS || 0);
    const defaultCount = process.env.NODE_ENV === 'production'
      ? Math.max(1, Math.min(8, (os.cpus()?.length || 2) - 1))
      : 1;
    this.workerCount = Math.max(1, envCount > 0 ? envCount : (workerCount ?? defaultCount));
    this.workers = []; // [{ worker, load, matches: Set<string> }]
    this.matchToWorker = new Map(); // matchId -> slot
    this.handlers = new Map(); // matchId -> { onReady, onSnapshot, onMatchEnd, onError }
    this._closed = false;
  }

  _ensureWorkers() {
    if (this.workers.length > 0 || this._closed) return;
    const workerUrl = new URL('./MatchWorker.js', import.meta.url);
    for (let i = 0; i < this.workerCount; i++) {
      this._spawnSlot(workerUrl);
    }
  }

  _spawnSlot(workerUrl) {
    const worker = new Worker(workerUrl);
    const slot = { worker, load: 0, matches: new Set() };
    this.workers.push(slot);

    worker.on('message', (msg) => {
      const h = this.handlers.get(msg.matchId);
      if (!h) return;
      if (msg.type === 'ready') h.onReady?.(msg.roster);
      else if (msg.type === 'snap') h.onSnapshot?.(msg.snap);
      else if (msg.type === 'matchEnd') h.onMatchEnd?.(msg.summary);
      else if (msg.type === 'error') h.onError?.(new Error(msg.error));
    });

    worker.on('error', (err) => {
      for (const mid of [...slot.matches]) {
        const h = this.handlers.get(mid);
        h?.onError?.(err);
        this.matchToWorker.delete(mid);
        this.handlers.delete(mid);
      }
      slot.matches.clear();
      slot.load = 0;
    });

    worker.on('exit', () => {
      const idx = this.workers.indexOf(slot);
      if (idx !== -1) this.workers.splice(idx, 1);
      if (!this._closed) {
        this._spawnSlot(workerUrl);
      }
    });

    return slot;
  }

  _pickLeastLoaded() {
    this._ensureWorkers();
    let best = this.workers[0];
    for (let i = 1; i < this.workers.length; i++) {
      if (this.workers[i].load < best.load) best = this.workers[i];
    }
    return best;
  }

  get activeMatchCount() {
    return this.matchToWorker.size;
  }

  createMatch(matchId, options, handlers) {
    if (this._closed) return;
    const slot = this._pickLeastLoaded();
    slot.load += 1;
    slot.matches.add(matchId);
    this.matchToWorker.set(matchId, slot);
    this.handlers.set(matchId, handlers);
    slot.worker.postMessage({ type: 'create', matchId, options });
  }

  sendInput(matchId, clientId, payload) {
    const slot = this.matchToWorker.get(matchId);
    slot?.worker.postMessage({ type: 'input', matchId, clientId, payload });
  }

  convertClientToBot(matchId, clientId, label) {
    const slot = this.matchToWorker.get(matchId);
    slot?.worker.postMessage({ type: 'botTakeover', matchId, clientId, label });
  }

  disposeMatch(matchId) {
    const slot = this.matchToWorker.get(matchId);
    if (!slot) return;
    slot.worker.postMessage({ type: 'dispose', matchId });
    slot.matches.delete(matchId);
    slot.load = Math.max(0, slot.load - 1);
    this.matchToWorker.delete(matchId);
    this.handlers.delete(matchId);
  }

  async close() {
    this._closed = true;
    const list = [...this.workers];
    this.workers.length = 0;
    this.matchToWorker.clear();
    this.handlers.clear();
    await Promise.all(list.map((s) => s.worker.terminate().catch(() => {})));
  }
}
