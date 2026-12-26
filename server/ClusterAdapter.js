/**
 * Cluster State & Matchmaker Adapter contract for scaling TurboBall across regions/pods.
 *
 * Local single-node deployments use `InMemoryClusterAdapter`.
 * For 1M concurrent players (~250k-500k active matches), swap this implementation with a
 * Redis Streams / NATS JetStream + Agones Match Allocation adapter without touching RoomManager.
 */
export class InMemoryClusterAdapter {
  constructor() {
    this.queues = {
      '1v1': new Map(), // clientId -> { id, enqueuedAt }
      '2v2': new Map(),
    };
    this.parties = new Map(); // code -> party
  }

  enqueue(mode, clientId) {
    const q = this.queues[mode];
    if (!q) return 0;
    q.set(clientId, { id: clientId, enqueuedAt: Date.now() });
    return q.size;
  }

  dequeue(mode, clientId) {
    const q = this.queues[mode];
    if (!q) return false;
    return q.delete(clientId);
  }

  queueSize(mode) {
    return this.queues[mode]?.size ?? 0;
  }

  popBatch(mode, count) {
    const q = this.queues[mode];
    if (!q || q.size === 0) return [];
    const batch = [];
    for (const key of q.keys()) {
      batch.push(key);
      q.delete(key);
      if (batch.length >= count) break;
    }
    return batch;
  }

  listQueueIds(mode) {
    const q = this.queues[mode];
    return q ? [...q.keys()] : [];
  }

  oldestEnqueuedAt(mode) {
    const q = this.queues[mode];
    if (!q || q.size === 0) return Date.now();
    const first = q.values().next().value;
    return first?.enqueuedAt ?? Date.now();
  }
}
