/**
 * Animation loop with clamped delta time and a fixed-timestep physics accumulator.
 *
 * Lifecycle per frame:
 * 1. Drain fixed-step accumulator via onFixedUpdate(fixedTimeStep), capped at maxSubSteps.
 * 2. Run per-frame non-physics updates via onUpdate(frameDelta).
 * 3. Render via onRender(interpolationAlpha).
 */
export class GameLoop {
  constructor({
    fixedTimeStep = 1 / 60,
    maxSubSteps = 5,
    maxFrameDelta = 0.1,
    onFixedUpdate = () => {},
    onUpdate = () => {},
    onRender = () => {},
  } = {}) {
    this.fixedTimeStep = fixedTimeStep;
    this.maxSubSteps = maxSubSteps;
    this.maxFrameDelta = maxFrameDelta;

    this.onFixedUpdate = onFixedUpdate;
    this.onUpdate = onUpdate;
    this.onRender = onRender;

    this._running = false;
    this._rafId = null;
    this._lastTimestamp = 0;
    this._accumulator = 0;
    this._frameCount = 0;
    this._fixedStepCount = 0;
    this._elapsedTime = 0;
    this._hold = 0;
    this._timeScale = 1.0;

    this._tick = this._tick.bind(this);
  }

  get isRunning() {
    return this._running;
  }

  get frameCount() {
    return this._frameCount;
  }

  get fixedStepCount() {
    return this._fixedStepCount;
  }

  get elapsedTime() {
    return this._elapsedTime;
  }

  start() {
    if (this._running) {
      return;
    }

    this._running = true;
    this._lastTimestamp = performance.now();
    this._rafId = requestAnimationFrame(this._tick);
  }

  stop() {
    if (!this._running) {
      return;
    }

    this._running = false;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  /** Briefly freezes simulation for impact feel; rendering continues. */
  hitStop(seconds) {
    this._hold = seconds;
  }

  /** Scales fixed physics stepping speed (e.g. 0.38 for slow-mo goal celebrations). */
  setTimeScale(scale = 1.0) {
    this._timeScale = Math.max(0, Math.min(2.0, scale));
  }

  resetTiming() {
    this._accumulator = 0;
    this._hold = 0;
    this._timeScale = 1.0;
    this._lastTimestamp = performance.now();
  }

  dispose() {
    this.stop();
    this.onFixedUpdate = () => {};
    this.onUpdate = () => {};
    this.onRender = () => {};
  }

  _tick(timestamp) {
    if (!this._running) {
      return;
    }

    this._rafId = requestAnimationFrame(this._tick);

    const rawDelta = (timestamp - this._lastTimestamp) / 1000;
    this._lastTimestamp = timestamp;

    // Clamp large frame gaps (e.g. tab switch or debugger pause) to avoid physics spirals.
    const frameDelta = Math.min(Math.max(rawDelta, 0), this.maxFrameDelta);
    this._elapsedTime += frameDelta;
    if (this._hold > 0) this._hold -= frameDelta;
    else this._accumulator += frameDelta * this._timeScale;

    let steps = 0;
    while (this._accumulator >= this.fixedTimeStep && steps < this.maxSubSteps) {
      this.onFixedUpdate(this.fixedTimeStep);
      this._accumulator -= this.fixedTimeStep;
      this._fixedStepCount += 1;
      steps += 1;
    }

    // Discard excess accumulated time if we hit maxSubSteps to stay responsive.
    if (steps === this.maxSubSteps && this._accumulator >= this.fixedTimeStep) {
      this._accumulator = 0;
    }

    const alpha = this._accumulator / this.fixedTimeStep;

    this.onUpdate(frameDelta);
    this.onRender(alpha);
    this._frameCount += 1;
  }
}
