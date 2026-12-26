import { isCoarsePointer } from './MobileOptimizer.js';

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
  constructor(rootEl, { onJump = () => {}, onRecenter = () => {}, onCameraLook = () => {} } = {}) {
    this.root = rootEl;
    this.onJump = onJump;
    this.onRecenter = onRecenter;
    this.onCameraLook = onCameraLook;

    this.mode = 'auto'; // 'auto' | 'on' | 'off'
    this._seenTouch = false;
    this.active = false;
    this.visible = false;

    // Independent pointer IDs so left joystick, boost, jump & free-look eye never cancel each other
    this._joyId = null;
    this._joyOrigin = { x: 0, y: 0 };
    this._joyVec = { x: 0, y: 0 }; // normalized -1..1
    this._boostId = null;
    this._jumpId = null;
    this._lookId = null;
    this._lookLast = { x: 0, y: 0 };
    this._lastLookTapMs = 0;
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
      <!-- Boost / Supersonic edge glow pulse -->
      <div class="tb-boost-vignette" id="tb-t-vignette" aria-hidden="true"></div>

      <!-- Bottom-left AAA Pro Virtual Joystick (124x124) -->
      <div class="tb-joy-zone" id="tb-joy-zone">
        <div class="tb-joy-base" id="tb-joy-base">
          <svg class="tb-joy-svg" viewBox="0 0 124 124" fill="none" aria-hidden="true">
            <circle cx="62" cy="62" r="60" fill="rgba(8, 12, 18, 0.34)" stroke="rgba(255, 255, 255, 0.22)" stroke-width="1.5" />
            <circle cx="62" cy="62" r="36" stroke="rgba(255, 255, 255, 0.1)" stroke-width="1" stroke-dasharray="3 3" />
            <path d="M58 10L62 6L66 10" stroke="rgba(255,255,255,0.45)" stroke-width="1.5" stroke-linecap="square" />
            <path d="M58 114L62 118L66 114" stroke="rgba(255,255,255,0.45)" stroke-width="1.5" stroke-linecap="square" />
            <path d="M10 58L6 62L10 66" stroke="rgba(255,255,255,0.45)" stroke-width="1.5" stroke-linecap="square" />
            <path d="M114 58L118 62L114 66" stroke="rgba(255,255,255,0.45)" stroke-width="1.5" stroke-linecap="square" />
            <g class="tb-joy-arc" id="tb-joy-arc">
              <path d="M 32 10 A 60 60 0 0 1 92 10" stroke="#FF5A00" stroke-width="3.5" stroke-linecap="round" />
            </g>
          </svg>
          <div class="tb-joy-nub" id="tb-joy-nub">
            <div class="tb-joy-core">
              <div class="tb-joy-pip"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Bottom-right Ergonomic Thumb-Arc Action Cluster -->
      <div class="tb-action-arc">
        <!-- PUBG / CODM-style Free-Look Camera Eye Button (drag to orbit 360°, double-tap to recenter) -->
        <div class="tb-look-wrap">
          <button type="button" class="tb-look-btn" id="tb-t-look" aria-label="Drag to Move Camera">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
              <circle cx="12" cy="12" r="3" fill="currentColor" />
            </svg>
          </button>
          <span class="tb-look-lbl">LOOK</span>
        </div>

        <div class="tb-cam-wrap">
          <button type="button" class="tb-cam-btn" id="tb-t-cam" aria-label="Recenter Camera">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <circle cx="12" cy="12" r="7" />
              <circle cx="12" cy="12" r="2.2" fill="currentColor" />
              <path d="M12 2V5M12 19V22M2 12H5M19 12H22" stroke-linecap="round" />
            </svg>
          </button>
          <span class="tb-cam-lbl">CAM</span>
        </div>

        <button type="button" class="tb-boost-btn" id="tb-t-boost" aria-label="Boost">
          <svg class="tb-t-ring" viewBox="0 0 72 72" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="tbTouchBoostGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#FACC15" />
                <stop offset="100%" stop-color="#FF5A00" />
              </linearGradient>
              <mask id="tbBoostSegMask">
                <circle cx="36" cy="36" r="32" fill="none" stroke="white" stroke-width="5" stroke-dasharray="7.2 2.8" pathLength="200" />
              </mask>
            </defs>
            <circle cx="36" cy="36" r="32" stroke="rgba(255, 255, 255, 0.12)" stroke-width="4" />
            <circle cx="36" cy="36" r="32" stroke="url(#tbTouchBoostGrad)" stroke-width="4.5"
              mask="url(#tbBoostSegMask)" id="tb-t-boost-ring"
              pathLength="100" stroke-dasharray="100" stroke-dashoffset="50" />
          </svg>
          <svg class="tb-boost-flame" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M13.5 2C13.5 2 18 6.5 18 11.5C18 15.64 15.1 19.1 11.5 19.85C12.8 18.6 13.5 16.9 13.5 15C13.5 12.8 12.2 11 11 9.5C11 9.5 10.5 12.2 8.8 13.6C7.6 14.6 7 15.8 7 17.2C7 18.5 7.5 19.6 8.3 20.4C5.7 19.3 4 16.7 4 13.5C4 8.5 8.5 5 11.5 2.5L13.5 2Z" />
          </svg>
          <strong class="tb-boost-num" id="tb-t-boost-num">50</strong>
        </button>

        <button type="button" class="tb-jump-btn is-ready" id="tb-t-jump" aria-label="Jump or Double-Tap Flip">
          <span class="tb-jump-ripple" id="tb-t-ripple" aria-hidden="true"></span>
          <svg class="tb-jump-ring-svg" viewBox="0 0 78 78" fill="none" aria-hidden="true">
            <path id="tb-flip-top" d="M 10 34 A 31 31 0 0 1 68 34" stroke="#E0F2FE" stroke-width="3" stroke-linecap="round" />
            <path id="tb-flip-bot" d="M 68 44 A 31 31 0 0 1 10 44" stroke="#38BDF8" stroke-width="3" stroke-linecap="round" />
          </svg>
          <svg class="tb-jump-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">
            <path d="M6 12L12 6L18 12" />
            <path d="M6 18L12 12L18 18" stroke="#38BDF8" />
          </svg>
          <small>×2 FLIP</small>
        </button>
      </div>
    `;

    this.joyZone = this.el.querySelector('#tb-joy-zone');
    this.joyBase = this.el.querySelector('#tb-joy-base');
    this.joyNub = this.el.querySelector('#tb-joy-nub');
    this.joyArc = this.el.querySelector('#tb-joy-arc');
    this.boostBtn = this.el.querySelector('#tb-t-boost');
    this.boostRing = this.el.querySelector('#tb-t-boost-ring');
    this.boostNum = this.el.querySelector('#tb-t-boost-num');
    this.boostVignette = this.el.querySelector('#tb-t-vignette');
    this.jumpBtn = this.el.querySelector('#tb-t-jump');
    this.jumpRipple = this.el.querySelector('#tb-t-ripple');
    this.flipTop = this.el.querySelector('#tb-flip-top');
    this.flipBot = this.el.querySelector('#tb-flip-bot');
    this.lookBtn = this.el.querySelector('#tb-t-look');
    this.camBtn = this.el.querySelector('#tb-t-cam');

    this.root.appendChild(this.el);
  }

  _bindEvents() {
    this._onJoyDown = (e) => {
      if (this._joyId !== null) return;
      e.preventDefault();
      e.stopPropagation();
      this._joyId = e.pointerId;
      this.joyZone.setPointerCapture?.(e.pointerId);
      // Fixed joystick: always measure relative to the stationary disc center (never moves/re-centers).
      const baseRect = this.joyBase.getBoundingClientRect();
      this._joyOrigin = {
        x: baseRect.left + baseRect.width * 0.5,
        y: baseRect.top + baseRect.height * 0.5,
      };
      this.joyBase.classList.add('is-active');
      this._updateJoystick(e.clientX, e.clientY);
    };

    this._onJoyMove = (e) => {
      if (e.pointerId !== this._joyId) return;
      e.preventDefault();
      e.stopPropagation();
      this._updateJoystick(e.clientX, e.clientY);
    };

    this._onJoyUp = (e) => {
      if (e.pointerId !== this._joyId) return;
      this._joyId = null;
      this._joyVec = { x: 0, y: 0 };
      this.joyNub.style.transform = 'translate(-50%, -50%)';
      if (this.joyArc) this.joyArc.style.opacity = '0.3';
      this.joyBase.classList.remove('is-active');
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
      this.boostBtn.classList.add('is-boosting');
      this.boostVignette?.classList.add('is-active');
      navigator.vibrate?.(10);
    };
    this._onBoostUp = (e) => {
      if (e.pointerId !== this._boostId) return;
      this._boostId = null;
      this.boostBtn.classList.remove('is-boosting');
      this.boostVignette?.classList.remove('is-active');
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
      if (this.jumpRipple) {
        this.jumpRipple.classList.remove('is-active');
        void this.jumpRipple.offsetWidth;
        this.jumpRipple.classList.add('is-active');
      }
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

    // PUBG / CODM-style Free-Look Eye button (drag smoothly anywhere to look 360°; double-tap recenters)
    this._onLookDown = (e) => {
      if (this._lookId !== null) return;
      e.preventDefault();
      e.stopPropagation();
      this._lookId = e.pointerId;
      this._lookLast = { x: e.clientX, y: e.clientY };
      this.lookBtn.setPointerCapture?.(e.pointerId);
      this.lookBtn.classList.add('is-looking');
      const now = performance.now();
      if (now - this._lastLookTapMs <= DOUBLE_TAP_MS) {
        this.onRecenter();
      }
      this._lastLookTapMs = now;
      navigator.vibrate?.(8);
    };
    this._onLookMove = (e) => {
      if (e.pointerId !== this._lookId) return;
      e.preventDefault();
      e.stopPropagation();
      const dx = e.clientX - this._lookLast.x;
      const dy = e.clientY - this._lookLast.y;
      this._lookLast = { x: e.clientX, y: e.clientY };
      this.onCameraLook(dx, dy);
    };
    this._onLookUp = (e) => {
      if (e.pointerId !== this._lookId) return;
      this._lookId = null;
      this.lookBtn.classList.remove('is-looking');
    };
    this.lookBtn.addEventListener('pointerdown', this._onLookDown);
    this.lookBtn.addEventListener('pointermove', this._onLookMove);
    this.lookBtn.addEventListener('pointerup', this._onLookUp);
    this.lookBtn.addEventListener('pointercancel', this._onLookUp);

    // Recenter Camera pill
    this._onCamDown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      navigator.vibrate?.(8);
      this.onRecenter();
    };
    this.camBtn.addEventListener('pointerdown', this._onCamDown);
  }

  _updateJoystick(clientX, clientY) {
    let dx = clientX - this._joyOrigin.x;
    let dy = clientY - this._joyOrigin.y;
    const dist = Math.hypot(dx, dy);
    if (dist > JOY_MAX_RADIUS) {
      dx = (dx / dist) * JOY_MAX_RADIUS;
      dy = (dy / dist) * JOY_MAX_RADIUS;
    }
    this.joyNub.style.transform = `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px))`;
    if (this.joyArc) {
      const deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
      this.joyArc.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      this.joyArc.style.opacity = Math.max(0.3, Math.min(1, dist / JOY_MAX_RADIUS)).toFixed(2);
    }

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

  /**
   * Merges fixed-joystick camera-relative directional steering into InputManager controls:
   * - On ground: push joystick in ANY 360° screen direction and the car steers smoothly
   *   and drives toward that direction relative to the current camera view.
   * - Airborne / vertical: falls back smoothly to direct joystick pitch/yaw/roll.
   * Desktop keyboard inputs pass through untouched when touch joystick is idle.
   */
  mergeIntoControls(base = {}, ctx = null) {
    if (!this.visible) return base;
    const jx = this._joyVec.x;
    const jy = this._joyVec.y;
    const mag = Math.min(1, Math.hypot(jx, jy));
    const boosting = this._boostId !== null;
    const out = { ...base };

    if (mag > 0.01) {
      if (ctx?.carGrounded && ctx.carQuat && Number.isFinite(ctx.cameraYaw)) {
        const q = ctx.carQuat;
        // Local forward (+Z) rotated by car quaternion projected onto XZ
        const fx = 2 * (q.x * q.z + q.w * q.y);
        const fz = 1 - 2 * (q.x * q.x + q.y * q.y);
        const fLen = Math.hypot(fx, fz);

        if (fLen > 0.25) {
          const carFwdX = fx / fLen;
          const carFwdZ = fz / fLen;
          // Camera screen-space basis on XZ plane (matches GameCamera._viewForward)
          const camFwdX = Math.sin(ctx.cameraYaw);
          const camFwdZ = Math.cos(ctx.cameraYaw);
          const camRightX = -camFwdZ;
          const camRightZ = camFwdX;

          const desX = camFwdX * jy + camRightX * jx;
          const desZ = camFwdZ * jy + camRightZ * jx;
          const dLen = Math.hypot(desX, desZ) || 1;
          const dirX = desX / dLen;
          const dirZ = desZ / dLen;

          // Verified CarController sign: crossY > 0 => steerRight (+), crossY < 0 => steerLeft (-)
          const forwardDot = carFwdX * dirX + carFwdZ * dirZ;
          const crossY = carFwdX * dirZ - carFwdZ * dirX;
          const angleErr = Math.atan2(crossY, forwardDot);

          const steer = Math.max(-1, Math.min(1, angleErr / 0.72));
          // Always drive forward toward the joystick direction; engage handbrake for tight U-turns
          const speed = ctx.carSpeed ?? 0;
          const sharpTurn = forwardDot < -0.25 && speed > 5.0;

          out.analogThrottle = Math.max(0.28, mag);
          out.analogSteer = Math.abs(angleErr) < 0.04 ? 0 : steer;
          out.accelerate = true;
          out.brake = false;
          out.steerLeft = steer < -0.14;
          out.steerRight = steer > 0.14;
          if (sharpTurn) out.handbrake = true;
        } else {
          out.analogSteer = jx;
          out.analogThrottle = jy;
          if (jx < -0.1) out.steerLeft = true;
          if (jx > 0.1) out.steerRight = true;
          if (jy > 0.12) out.accelerate = true;
          if (jy < -0.18) out.brake = true;
        }
      } else {
        out.analogSteer = jx;
        out.analogThrottle = jy;
        if (jx < -0.1) out.steerLeft = true;
        if (jx > 0.1) out.steerRight = true;
        if (jy > 0.12) out.accelerate = true;
        if (jy < -0.18) out.brake = true;
      }
    }
    if (boosting) out.boost = true;
    return out;
  }

  updateHud({ boost = 100, dodgeReady = true } = {}) {
    if (!this.visible) return;
    const clamped = Math.max(0, Math.min(100, Math.round(boost)));
    this.boostNum.textContent = String(clamped);
    this.boostRing.style.strokeDashoffset = String(100 - clamped);
    this.jumpBtn.classList.toggle('is-ready', Boolean(dodgeReady));
    this.flipTop?.setAttribute('stroke', dodgeReady ? '#E0F2FE' : '#475569');
    this.flipBot?.setAttribute('stroke', dodgeReady ? '#38BDF8' : '#334155');
  }

  resetInputs() {
    this._joyId = null;
    this._boostId = null;
    this._jumpId = null;
    this._lookId = null;
    this._joyVec = { x: 0, y: 0 };
    this.joyNub.style.transform = 'translate(-50%, -50%)';
    if (this.joyArc) this.joyArc.style.opacity = '0.3';
    this.joyBase.classList.remove('is-active');
    this.boostBtn.classList.remove('is-boosting');
    this.boostVignette?.classList.remove('is-active');
    this.jumpBtn.classList.remove('is-pressed');
    this.lookBtn?.classList.remove('is-looking');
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
    this.lookBtn.removeEventListener('pointerdown', this._onLookDown);
    this.lookBtn.removeEventListener('pointermove', this._onLookMove);
    this.lookBtn.removeEventListener('pointerup', this._onLookUp);
    this.lookBtn.removeEventListener('pointercancel', this._onLookUp);
    this.camBtn.removeEventListener('pointerdown', this._onCamDown);
    this.el?.remove();
  }
}
