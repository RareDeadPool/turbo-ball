/**
 * Jitter-absorbing Snapshot Interpolation Buffer for smooth multiplayer rendering
 * even under packet jitter (20–80ms) or occasional dropped packets.
 *
 * Renders slightly behind real-time (`renderDelayMs`, default 75ms) so every frame
 * interpolates cleanly between two authoritative server snapshots, with clamped
 * velocity extrapolation (up to 120ms) if a packet arrives late.
 */
function slerpQuat(a, b, t) {
  let ax = a[0], ay = a[1], az = a[2], aw = a[3];
  let bx = b[0], by = b[1], bz = b[2], bw = b[3];
  let dot = ax * bx + ay * by + az * bz + aw * bw;
  if (dot < 0) {
    dot = -dot;
    bx = -bx; by = -by; bz = -bz; bw = -bw;
  }
  if (dot > 0.9995) {
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t;
    const z = az + (bz - az) * t;
    const w = aw + (bw - aw) * t;
    const inv = 1 / (Math.hypot(x, y, z, w) || 1);
    return [x * inv, y * inv, z * inv, w * inv];
  }
  const theta0 = Math.acos(Math.max(-1, Math.min(1, dot)));
  const sin0 = Math.sin(theta0);
  const wA = Math.sin((1 - t) * theta0) / sin0;
  const wB = Math.sin(t * theta0) / sin0;
  return [ax * wA + bx * wB, ay * wA + by * wB, az * wA + bz * wB, aw * wA + bw * wB];
}

const lerp = (a, b, t) => a + (b - a) * t;

export class SnapshotBuffer {
  constructor({ renderDelayMs = 75, maxSnapshots = 16, maxExtrapMs = 120 } = {}) {
    this.renderDelayMs = renderDelayMs;
    this.maxSnapshots = maxSnapshots;
    this.maxExtrapMs = maxExtrapMs;
    this._buffer = []; // [{ tMs, snap }]
    this._serverOffsetMs = null;
  }

  clear() {
    this._buffer.length = 0;
    this._serverOffsetMs = null;
  }

  push(snap, nowMs = performance.now()) {
    const stamp = typeof snap.ts === 'number' ? snap.ts : nowMs;
    // Smooth clock-offset estimator when server timestamps are provided
    const rawOffset = nowMs - stamp;
    if (this._serverOffsetMs === null) this._serverOffsetMs = rawOffset;
    else this._serverOffsetMs += (rawOffset - this._serverOffsetMs) * 0.08;

    const tMs = stamp + this._serverOffsetMs;
    const prev = this._buffer[this._buffer.length - 1];
    if (prev && tMs <= prev.tMs) return;

    this._buffer.push({ tMs, snap });
    while (this._buffer.length > this.maxSnapshots) {
      this._buffer.shift();
    }
  }

  /** Returns an interpolated snapshot at `nowMs - renderDelayMs` (or null if empty). */
  sample(nowMs = performance.now()) {
    const n = this._buffer.length;
    if (n === 0) return null;
    if (n === 1) return this._buffer[0].snap;

    const renderTime = nowMs - this.renderDelayMs;
    const oldest = this._buffer[0];
    const newest = this._buffer[n - 1];

    if (renderTime <= oldest.tMs) return oldest.snap;

    // Clamped velocity extrapolation when a packet is delayed
    if (renderTime >= newest.tMs) {
      const extraMs = Math.min(this.maxExtrapMs, renderTime - newest.tMs);
      if (extraMs <= 1) return newest.snap;
      const dt = extraMs / 1000;
      const s = newest.snap;
      const ball = [...s.ball];
      ball[0] += ball[7] * dt;
      ball[1] = Math.max(2.0, ball[1] + ball[8] * dt);
      ball[2] += ball[9] * dt;
      const cars = s.cars.map((c) => ({
        ...c,
        p: [c.p[0] + c.v[0] * dt, c.p[1] + c.v[1] * dt, c.p[2] + c.v[2] * dt],
      }));
      return { ...s, ball, cars };
    }

    // Locate bracketing snapshots [a, b]
    let a = oldest;
    let b = newest;
    for (let i = 0; i < n - 1; i++) {
      if (this._buffer[i].tMs <= renderTime && this._buffer[i + 1].tMs >= renderTime) {
        a = this._buffer[i];
        b = this._buffer[i + 1];
        break;
      }
    }

    const span = Math.max(1, b.tMs - a.tMs);
    const t = Math.max(0, Math.min(1, (renderTime - a.tMs) / span));

    const bDist = Math.hypot(b.snap.ball[0] - a.snap.ball[0], b.snap.ball[2] - a.snap.ball[2]);
    const ball = bDist > 18
      ? b.snap.ball
      : [
          lerp(a.snap.ball[0], b.snap.ball[0], t),
          lerp(a.snap.ball[1], b.snap.ball[1], t),
          lerp(a.snap.ball[2], b.snap.ball[2], t),
          ...slerpQuat(a.snap.ball.slice(3, 7), b.snap.ball.slice(3, 7), t),
          lerp(a.snap.ball[7], b.snap.ball[7], t),
          lerp(a.snap.ball[8], b.snap.ball[8], t),
          lerp(a.snap.ball[9], b.snap.ball[9], t),
          b.snap.ball[10] ?? 0,
          b.snap.ball[11] ?? 0,
          b.snap.ball[12] ?? 0,
        ];

    const aCarMap = new Map(a.snap.cars.map((c) => [c.id, c]));
    const cars = b.snap.cars.map((bc) => {
      const ac = aCarMap.get(bc.id);
      if (!ac) return bc;
      const dist = Math.hypot(bc.p[0] - ac.p[0], bc.p[2] - ac.p[2]);
      if (dist > 14) return bc;
      return {
        ...bc,
        p: [lerp(ac.p[0], bc.p[0], t), lerp(ac.p[1], bc.p[1], t), lerp(ac.p[2], bc.p[2], t)],
        q: slerpQuat(ac.q, bc.q, t),
        v: [lerp(ac.v[0], bc.v[0], t), lerp(ac.v[1], bc.v[1], t), lerp(ac.v[2], bc.v[2], t)],
        sa: lerp(ac.sa ?? 0, bc.sa ?? 0, t),
      };
    });

    return { ...b.snap, ball, cars };
  }
}
