import { isCoarsePointer } from './MobileOptimizer.js';

const BOOST_CIRCUMFERENCE = 2 * Math.PI * 28;
const DEADZONE = 0.12;
const JOY_MAX_RADIUS = 52;
const DOUBLE_TAP_MS = 300;

/**
 * Multi-touch native-feeling landscape controls using independent pointerId tracking:
 * - Left dynamic virtual joystick (drives & steers on ground; pitches & yaws in air)
 * - Right thumb arc: large JUMP / FLIP button (double-tap within 300ms triggers directional dodge),
 *   companion BOOST button with embedded live circular boost ring, and compact RECENTER cam pill
 * - Haptics via navigator.vibrate(15) where supported
 * - Supports mode: 'auto' | 'on' | 'off', plus opacity & scale customization for desktop testing
 */
export class TouchControls {
  constructor(rootEl, { onJump = () => {}, onRecenter = () => {} } = {}) {
    this.root = rootEl;
    this.onJump = onJump;
    this.onRecenter = onRecenter;

    this.mode = 'auto'; // 'auto' | 'on' | 'off'
    this._seenTouch = false;
    this.active = false;
    this.visible = false;

    // Independent pointer IDs so left & right thumbs never cancel each other
    this._joyId = null;
    this._joyOrigin = { x: 0, y: 0 };
    this._joyVec = { x: 0, y: 0 }; // normalized -1..1
    this._boostId = null;
    this._jumpId = null;
    this._lastJumpTapMs = 0;

    this._onFirstTouch = () => {
      if (!this._seenTouch) {
        this._seenTouch = true;
        this.refreshVisibility();
      }
    };
    window.addEventListener('touchstart', this._onFirstTouch, { passive: true, once: true });

    this._buildDOM();
    this._bindEvents();
    this.refreshVisibility();
  }

  _buildDOM() {
    this.el = document.createElement('div');
    this.el.className = 'tb-touch-layer';
    this.el.innerHTML = `
      <!-- Left dynamic joystick touch zone -->
      <div class="tb-joy-zone" id="tb-joy-zone">
        <div class="tb-joy-base" id="tb-joy-base">
          <div class="tb-joy-ring"></div>
          <div class="tb-joy-nub" id="tb-joy-nub"></div>
        </div>
      </div>

      <!-- Right ergonomic thumb arc -->
      <div class="tb-action-arc">
        <button type="button" class="tb-cam-pill" id="tb-t-cam" aria-label="Recenter Camera">RECENTER</button>

        <button type="button" class="tb-boost-btn" id="tb-t-boost" aria-label="Boost">
          <svg class="tb-t-ring" viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r="28" class="tb-t-ring-bg" />
            <circle cx="32" cy="32" r="28" class="tb-t-ring-fill" id="tb-t-boost-ring"
              stroke-dasharray="${BOOST_CIRCUMFERENCE.toFixed(2)}"
              stroke-dashoffset="${(BOOST_CIRCUMFERENCE * 0.5).toFixed(2)}" />
          </svg>
          <span class="tb-boost-lbl">BOOST</span>
          <strong class="tb-boost-num" id="tb-t-boost-num">50</strong>
        </button>

        <button type="button" class="tb-jump-btn is-ready" id="tb-t-jump" aria-label="Jump or Double-Tap Flip">
          <span class="tb-jump-ring" aria-hidden="true"></span>
          <strong>JUMP</strong>
          <small>×2 FLIP</small>
        </button>
      </div>
    `;

    this.joyZone = this.el.querySelector('#tb-joy-zone');
    this.joyBase = this.el.querySelector('#tb-joy-base');
    this.joyNub = this.el.querySelector('#tb-joy-nub');
    this.boostBtn = this.el.querySelector('#tb-t-boost');
    this.boostRing = this.el.querySelector('#tb-t-boost-ring');
    this.boostNum = this.el.querySelector('#tb-t-boost-num');
    this.jumpBtn = this.el.querySelector('#tb-t-jump');
    this.camBtn = this.el.querySelector('#tb-t-cam');

    this.root.appendChild(this.el);
  }

  _bindEvents() {
    this._onJoyDown = (e) => {
      if (this._joyId !== null) return;
      e.preventDefault();
      this._joyId = e.pointerId;
      this.joyZone.setPointerCapture?.(e.pointerId);
      const rect = this.joyZone.getBoundingClientRect();
      this._joyOrigin = {
        x: Math.max(58, Math.min(rect.width - 58, e.clientX - rect.left)),
        y: Math.max(58, Math.min(rect.height - 58, e.clientY - rect.top)),
      };
      this.joyBase.style.left = `${this._joyOrigin.x}px`;
      this.joyBase.style.top = `${this._joyOrigin.y}px`;
      this.joyBase.classList.add('is-active');
      this._updateJoystick(e.clientX - rect.left, e.clientY - rect.top);
    };

    this._onJoyMove = (e) => {
      if (e.pointerId !== this._joyId) return;
      e.preventDefault();
      const rect = this.joyZone.getBoundingClientRect();
      this._updateJoystick(e.clientX - rect.left, e.clientY - rect.top);
    };

    this._onJoyUp = (e) => {
      if (e.pointerId !== this._joyId) return;
      this._joyId = null;
      this._joyVec = { x: 0, y: 0 };
      this.joyNub.style.transform = 'translate(-50%, -50%)';
      this.joyBase.classList.remove('is-active');
      this.joyBase.style.left = '';
      this.joyBase.style.top = '';
    };

    this.joyZone.addEventListener('pointerdown', this._onJoyDown);
    this.joyZone.addEventListener('pointermove', this._onJoyMove);
    this.joyZone.addEventListener('pointerup', this._onJoyUp);
    this.joyZone.addEventListener('pointercancel', this._onJoyUp);

    // Independent Boost pointer
    this._onBoostDown = (e) => {
      e.preventDefault();
      this._boostId = e.pointerId;
      this.boostBtn.setPointerCapture?.(e.pointerId);
      this.boostBtn.classList.add('is-pressed');
      navigator.vibrate?.(10);
    };
    this._onBoostUp = (e) => {
      if (e.pointerId !== this._boostId) return;
      this._boostId = null;
      this.boostBtn.classList.remove('is-pressed');
    };
    this.boostBtn.addEventListener('pointerdown', this._onBoostDown);
    this.boostBtn.addEventListener('pointerup', this._onBoostUp);
    this.boostBtn.addEventListener('pointercancel', this._onBoostUp);

    // Independent Jump / Double-Tap Flip pointer
    this._onJumpDown = (e) => {
      e.preventDefault();
      this._jumpId = e.pointerId;
      this.jumpBtn.setPointerCapture?.(e.pointerId);
      this.jumpBtn.classList.add('is-pressed');
      const now = performance.now();
      const isDoubleTap = now - this._lastJumpTapMs <= DOUBLE_TAP_MS;
      this._lastJumpTapMs = now;
      navigator.vibrate?.(isDoubleTap ? [12, 18, 12] : 15);
      this.onJump(isDoubleTap);
    };
    this._onJumpUp = (e) => {
      if (e.pointerId !== this._jumpId) return;
      this._jumpId = null;
      this.jumpBtn.classList.remove('is-pressed');
    };
    this.jumpBtn.addEventListener('pointerdown', this._onJumpDown);
    this.jumpBtn.addEventListener('pointerup', this._onJumpUp);
    this.jumpBtn.addEventListener('pointercancel', this._onJumpUp);

    // Recenter Camera pill
    this._onCamDown = (e) => {
      e.preventDefault();
      navigator.vibrate?.(8);
      this.onRecenter();
    };
    this.camBtn.addEventListener('pointerdown', this._onCamDown);
  }

  _updateJoystick(localX, localY) {
    let dx = localX - this._joyOrigin.x;
    let dy = localY - this._joyOrigin.y;
    const dist = Math.hypot(dx, dy);
    if (dist > JOY_MAX_RADIUS) {
      dx = (dx / dist) * JOY_MAX_RADIUS;
      dy = (dy / dist) * JOY_MAX_RADIUS;
    }
    this.joyNub.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px))`;

    const nx = dx / JOY_MAX_RADIUS;
    const ny = -dy / JOY_MAX_RADIUS; // up = positive throttle
    const mag = Math.hypot(nx, ny);
    if (mag < DEADZONE) {
      this._joyVec = { x: 0, y: 0 };
      return;
    }
    const scaled = (mag - DEADZONE) / (1 - DEADZONE);
    this._joyVec = {
      x: Math.max(-1, Math.min(1, (nx / mag) * scaled)),
      y: Math.max(-1, Math.min(1, (ny / mag) * scaled)),
    };
  }

  setConfig({ mode, opacity, scale } = {}) {
    if (mode !== undefined) this.mode = mode;
    if (opacity !== undefined) this.el.style.setProperty('--tc-opacity', String(Math.max(0.35, Math.min(1, opacity))));
    if (scale !== undefined) this.el.style.setProperty('--tc-scale', String(Math.max(0.75, Math.min(1.3, scale))));
    this.refreshVisibility();
  }

  setGameplayActive(active) {
    this.active = Boolean(active);
    if (!this.active) this.resetInputs();
    this.refreshVisibility();
  }

  isTouchEnabled() {
    if (this.mode === 'on') return true;
    if (this.mode === 'off') return false;
    return isCoarsePointer() || this._seenTouch;
  }

  refreshVisibility() {
    const enabled = this.isTouchEnabled();
    this.root.classList.toggle('is-touch-ui', enabled);
    this.visible = enabled && this.active;
    this.el.classList.toggle('is-visible', this.visible);
  }

  /** Merges multi-touch state into desktop InputManager snapshot without breaking keyboard inputs. */
  mergeIntoControls(base = {}) {
    if (!this.visible) return base;
    const jx = this._joyVec.x;
    const jy = this._joyVec.y;
    const boosting = this._boostId !== null;
    const out = { ...base };

    if (Math.abs(jx) > 0.01) {
      out.analogSteer = jx;
      if (jx < -0.1) out.steerLeft = true;
      if (jx > 0.1) out.steerRight = true;
    }
    if (Math.abs(jy) > 0.01) {
      out.analogThrottle = jy;
      if (jy > 0.12) out.accelerate = true;
      if (jy < -0.18) out.brake = true;
    }
    if (boosting) out.boost = true;
    return out;
  }

  updateHud({ boost = 100, dodgeReady = true } = {}) {
    if (!this.visible) return;
    const clamped = Math.max(0, Math.min(100, Math.round(boost)));
    this.boostNum.textContent = String(clamped);
    this.boostRing.style.strokeDashoffset = (BOOST_CIRCUMFERENCE * (1 - clamped / 100)).toFixed(2);
    this.jumpBtn.classList.toggle('is-ready', Boolean(dodgeReady));
  }

  resetInputs() {
    this._joyId = null;
    this._boostId = null;
    this._jumpId = null;
    this._joyVec = { x: 0, y: 0 };
    this.joyNub.style.transform = 'translate(-50%, -50%)';
    this.joyBase.classList.remove('is-active');
    this.boostBtn.classList.remove('is-pressed');
    this.jumpBtn.classList.remove('is-pressed');
  }

  dispose() {
    window.removeEventListener('touchstart', this._onFirstTouch);
    this.joyZone.removeEventListener('pointerdown', this._onJoyDown);
    this.joyZone.removeEventListener('pointermove', this._onJoyMove);
    this.joyZone.removeEventListener('pointerup', this._onJoyUp);
    this.joyZone.removeEventListener('pointercancel', this._onJoyUp);
    this.boostBtn.removeEventListener('pointerdown', this._onBoostDown);
    this.boostBtn.removeEventListener('pointerup', this._onBoostUp);
    this.boostBtn.removeEventListener('pointercancel', this._onBoostUp);
    this.jumpBtn.removeEventListener('pointerdown', this._onJumpDown);
    this.jumpBtn.removeEventListener('pointerup', this._onJumpUp);
    this.jumpBtn.removeEventListener('pointercancel', this._onJumpUp);
    this.camBtn.removeEventListener('pointerdown', this._onCamDown);
    this.el?.remove();
  }
}
