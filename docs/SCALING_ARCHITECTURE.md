# TurboBall — 1,000,000 Concurrent Player Scaling Architecture

> **Engineering reality check:** No single Node.js process or Vite dev server can physically simulate 1,000,000 concurrent players. Achieving 1M CCU without lag requires separating **stateless edge gateways**, **distributed matchmaking/party state**, and **horizontally autoscaled regional physics simulation workers**.

## Implemented Foundations (In This Repo)
1. **Multi-Core Worker Thread Isolation ([server/WorkerPool.js](../server/WorkerPool.js), [server/MatchWorker.js](../server/MatchWorker.js))**
   - Authoritative Rapier 3D `SimMatch` loops run off the main WebSocket thread via `worker_threads` with least-loaded scheduling and crash isolation.
   - Controlled via `TURBOBALL_WORKERS` (default `1` in dev, `min(8, CPUs - 1)` when `NODE_ENV=production`).
2. **O(1) Queues & Broadcast Coalescing ([server/ClusterAdapter.js](../server/ClusterAdapter.js), [server/RoomManager.js](../server/RoomManager.js))**
   - Replaced `O(N)` `Array.splice` queue management with `Map`-backed `InMemoryClusterAdapter`.
   - Public server stats broadcast on a **1-second coalesced timer** instead of per-connection fan-out (eliminates `O(N^2)` connect storms).
3. **Slow-Client Backpressure & Load Shedding ([server/RoomManager.js](../server/RoomManager.js))**
   - Drops non-critical snapshots if a client's `ws.bufferedAmount > 64 KB` so one laggy connection never stalls RAM or other players.
   - Enforces configurable `MAX_CLIENTS_PER_NODE` (default `5000`) and `MAX_MATCHES_PER_NODE` (default `1000`) caps.
4. **Client Jitter & Packet-Loss Smoothing ([src/net/SnapshotBuffer.js](../src/net/SnapshotBuffer.js))**
   - Renders `75 ms` behind server timestamps with linear + quaternion `slerp` interpolation and clamped `120 ms` velocity extrapolation — eliminates micro-stutter under `20–80 ms` jitter.

## Production Topology for 1M Concurrent Players (~250k–500k Matches)

```mermaid
flowchart LR
    C["1M Browser Clients<br/>(CDN Assets + SnapshotBuffer)"] --> E["Anycast Edge / GeoDNS<br/>(Cloudflare / Regional LB)"]
    E --> G["Stateless WS Gateway Fleet<br/>(20–50 pods × 25k–50k WS each)"]
    G <--> R["Redis Cluster / NATS JetStream<br/>(Queues, Parties, Match Routing)"]
    R <--> M["Agones / K8s Matchmaker<br/>(Regional Fleet Autoscaler)"]
    G <--> W["Rapier 3D Game Server Pods<br/>(~2,500–5,000 pods × 8–16 workers)"]
```

## Capacity & Bandwidth Math (2v2 Matches @ 30 Hz Snapshots)
- **Snapshot payload:** ~`480–650 B` JSON (or ~`160 B` binary FlatBuffers/DataView at scale)
- **Per-player egress:** ~`19 KB/s` JSON (~`5 KB/s` binary) → **1M CCU ≈ 5 GB/s binary** split across regional edges
- **Simulation CPU:** ~`0.4–0.9 ms` per 60 Hz match tick (10–25 matches per dedicated vCPU) → **250k 2v2 matches ≈ 10k–25k vCPUs** across regional Kubernetes/Agones clusters
- **Static assets:** `.glb` cars, ball, textures, and WASM served via immutable HTTP cache from a global CDN (zero origin game-server bandwidth)

## Swapping to Global Scale (Next Infrastructure Steps)
1. Replace `InMemoryClusterAdapter` with a Redis/NATS-backed adapter sharing matchmaking queues and 6-char party codes across gateway pods.
2. Switch `SimMatch` snapshots from JSON to fixed-layout binary `ArrayBuffer` frames (`DataView`, ~3.5× lower bandwidth and GC).
3. Containerize `npm run server` with **Agones** (or Fly Machines / GameLift) to allocate one dedicated match worker per regional fleet pod.
4. For competitive low-latency feel across continents, add WebTransport (UDP-like datagrams) alongside WebSockets fallback.
