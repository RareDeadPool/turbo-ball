import * as THREE from 'three';

/**
 * Prominent free mouse-look third-person camera (no Ball Cam / Car Cam fighting):
 * - Click arena canvas to engage Pointer Lock for smooth TPS mouse POV (Esc releases cursor).
 * - Click-and-drag fallback works automatically whenever Pointer Lock isn't active.
 * - Calm, damped world-space mouse yaw/pitch with spike clamping (never whips on fast swipes).
 * - Stays where you look (no forced auto-recenter); press V to smoothly recenter behind the car.
 * - Scroll wheel zooms cleanly between 8m and 20m; subtle speed FOV & impact shake preserved.
 */
export class GameCamera {
  constructor(camera, config, { onPointerLockChange = () => {} } = {}) {
    this.camera = camera;
    this.config = config;
    this.baseFov = config.fov;
    this.sensitivityScale = config.mouseSensitivity ?? 1.0;
    this.onPointerLockChange = onPointerLockChange;

    this.target = new THREE.Vector3();
    this.desiredPos = new THREE.Vector3();
    this.desiredLook = new THREE.Vector3();
    this._carForward = new THREE.Vector3();
    this._viewForward = new THREE.Vector3();
    this._shakeOffset = new THREE.Vector3();
    this._shakeStrength = 0;
    this._currentFov = config.fov;
    this.ballCam = false; // Removed Ball Cam / Car Cam modes — kept false for caller safety
    this.snap = true;

    // World-space free mouse camera angles
    this.mouseActive = false;
    this.pointerLocked = false;
    this.viewYaw = Math.PI; // Facing -Z by default
    this.targetYaw = Math.PI;
    this.viewPitch = 0.28; // Slightly elevated TPS angle looking over the roof
    this.targetPitch = 0.28;
    this.zoomDistance = config.chase.distance;
    this.targetZoom = config.chase.distance;

    this._dragging = false;
    this._dragPointerId = null;
    this._lastX = 0;
    this._lastY = 0;
    this._domElement = null;

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onWheel = this._onWheel.bind(this);
    this._onPointerLockChange = this._onPointerLockChange.bind(this);
    this._onContextMenu = (e) => e.preventDefault();

    camera.fov = config.fov;
    camera.updateProjectionMatrix();
  }

  attachMouseLook(domElement) {
    if (!domElement || this._domElement) return;
    this._domElement = domElement;
    domElement.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointermove', this._onPointerMove);
    domElement.addEventListener('wheel', this._onWheel, { passive: true });
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    domElement.addEventListener('contextmenu', this._onContextMenu);
  }

  setMouseLookEnabled(enabled) {
    this.mouseActive = Boolean(enabled);
    if (!this.mouseActive) {
      this._dragging = false;
      this._dragPointerId = null;
      this.releasePointerLock();
    }
  }

  /** Applies calm, spike-clamped yaw/pitch delta from desktop mouse or mobile free-look button. */
  applyLookDelta(rawDx, rawDy, sensMultiplier = 1.0) {
    const dx = Math.max(-80, Math.min(80, rawDx));
    const dy = Math.max(-80, Math.min(80, rawDy));
    const sens = 0.0022 * this.sensitivityScale * sensMultiplier;
    this.targetYaw -= dx * sens;
    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * sens, -0.08, 0.92);
  }

  setSensitivity(scale = 1.0) {
    this.sensitivityScale = THREE.MathUtils.clamp(Number(scale) || 1.0, 0.25, 2.5);
  }

  releasePointerLock() {
    if (this._domElement && document.pointerLockElement === this._domElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // Safe ignore
      }
    }
  }

  setBallCam() {
    // Ball Cam / Car Cam intentionally disabled in favor of pure mouse-look POV
    this.ballCam = false;
  }

  recenterBehindCar(carQuat = null) {
    if (carQuat) {
      this._carForward.set(0, 0, 1).applyQuaternion(carQuat);
      this.targetYaw = Math.atan2(this._carForward.x, this._carForward.z);
    }
    this.targetPitch = 0.28;
  }

  addShake(intensity = 0.4) {
    this._shakeStrength = Math.min(0.85, Math.max(this._shakeStrength, intensity * 0.7));
  }

  reset(carQuat = null) {
    this.snap = true;
    this._shakeStrength = 0;
    if (carQuat) {
      this._carForward.set(0, 0, 1).applyQuaternion(carQuat);
      const yaw = Math.atan2(this._carForward.x, this._carForward.z);
      this.targetYaw = yaw;
      this.viewYaw = yaw;
    } else {
      this.targetYaw = Math.PI;
      this.viewYaw = Math.PI;
    }
    this.targetPitch = 0.28;
    this.viewPitch = 0.28;
    this.targetZoom = this.config.chase.distance;
    this.zoomDistance = this.config.chase.distance;
    this._currentFov = this.baseFov;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  update(dt, carPos, _carQuat, _ballPos, arena, { speed = 0, isBoosting = false } = {}) {
    const c = this.config.chase;

    // Smooth angle & zoom damping eliminates hand jitter and sudden camera whip
    const angleBlend = this.snap ? 1 : 1 - Math.exp(-15 * dt);
    const yawDiff = Math.atan2(Math.sin(this.targetYaw - this.viewYaw), Math.cos(this.targetYaw - this.viewYaw));
    this.viewYaw += yawDiff * angleBlend;
    this.viewPitch += (this.targetPitch - this.viewPitch) * angleBlend;
    this.zoomDistance += (this.targetZoom - this.zoomDistance) * (this.snap ? 1 : 1 - Math.exp(-10 * dt));

    const boostPull = isBoosting ? 1.15 : 0;
    const speedPull = Math.min(1.2, speed / 38);
    const dist = this.zoomDistance + boostPull + speedPull;

    const sinY = Math.sin(this.viewYaw);
    const cosY = Math.cos(this.viewYaw);
    const cosP = Math.cos(this.viewPitch);
    const sinP = Math.sin(this.viewPitch);

    // Camera sits behind view direction (-viewForward) elevated by pitch
    this.desiredPos.set(
      carPos.x - sinY * cosP * dist,
      carPos.y + 1.3 + sinP * dist,
      carPos.z - cosY * cosP * dist,
    );

    // Keep camera smoothly inside arena dome walls
    const maxX = arena.width * 0.5 - c.margin;
    const maxZ = arena.length * 0.5 - c.margin;
    this.desiredPos.x = THREE.MathUtils.clamp(this.desiredPos.x, -maxX, maxX);
    this.desiredPos.z = THREE.MathUtils.clamp(this.desiredPos.z, -maxZ, maxZ);
    this.desiredPos.y = THREE.MathUtils.clamp(this.desiredPos.y, 1.35, arena.height - 2.0);

    // Look slightly ahead along the player's mouse view ray for crisp tactical field awareness
    this._viewForward.set(sinY, 0, cosY);
    this.desiredLook.set(
      carPos.x + this._viewForward.x * 4.2,
      carPos.y + 1.55 - sinP * 1.4,
      carPos.z + this._viewForward.z * 4.2,
    );

    const followAlpha = this.snap ? 1 : 1 - Math.exp(-14 * dt);
    this.camera.position.lerp(this.desiredPos, followAlpha);
    this.target.lerp(this.desiredLook, followAlpha);

    // Gentle speed/boost FOV expansion
    const targetFov = this.baseFov + Math.min(7.5, (speed / 48) * 7.5) + (isBoosting ? 2.0 : 0);
    const fovAlpha = this.snap ? 1 : 1 - Math.exp(-6.0 * dt);
    this._currentFov += (targetFov - this._currentFov) * fovAlpha;
    if (Math.abs(this.camera.fov - this._currentFov) > 0.02) {
      this.camera.fov = this._currentFov;
      this.camera.updateProjectionMatrix();
    }

    if (this._shakeStrength > 0.005) {
      this._shakeOffset.set(
        (Math.random() - 0.5) * 1.6 * this._shakeStrength,
        (Math.random() - 0.5) * 1.2 * this._shakeStrength,
        (Math.random() - 0.5) * 1.2 * this._shakeStrength,
      );
      this.camera.position.add(this._shakeOffset);
      this._shakeStrength *= Math.exp(-8.5 * dt);
    } else {
      this._shakeStrength = 0;
    }

    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.target);
    this.snap = false;
  }

  dispose() {
    if (!this._domElement) return;
    this.releasePointerLock();
    this._domElement.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointermove', this._onPointerMove);
    this._domElement.removeEventListener('wheel', this._onWheel);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    this._domElement.removeEventListener('contextmenu', this._onContextMenu);
    this._domElement = null;
  }

  _onPointerLockChange() {
    this.pointerLocked = Boolean(this._domElement && document.pointerLockElement === this._domElement);
    this.onPointerLockChange(this.pointerLocked);
  }

  _onPointerDown(event) {
    if (!this.mouseActive) return;
    if (this._dragPointerId !== null) return;
    this._dragging = true;
    this._dragPointerId = event.pointerId;
    this._lastX = event.clientX;
    this._lastY = event.clientY;
    // Engage Pointer Lock only on desktop mouse left-click (skip on touchscreens)
    if (event.pointerType === 'mouse' && event.button === 0 && document.pointerLockElement !== this._domElement) {
      try {
        const res = this._domElement?.requestPointerLock?.();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {
        // Fallback drag orbit stays active seamlessly
      }
    }
  }

  _onPointerUp(event) {
    if (this._dragPointerId !== null && event.pointerId !== this._dragPointerId) return;
    this._dragging = false;
    this._dragPointerId = null;
  }

  _onPointerMove(event) {
    if (!this.mouseActive) return;
    const isLocked = document.pointerLockElement === this._domElement;
    if (!isLocked && (!this._dragging || event.pointerId !== this._dragPointerId)) return;

    const rawDx = isLocked ? event.movementX : event.clientX - this._lastX;
    const rawDy = isLocked ? event.movementY : event.clientY - this._lastY;
    this._lastX = event.clientX;
    this._lastY = event.clientY;

    this.applyLookDelta(rawDx, rawDy, event.pointerType === 'touch' ? 1.85 : 1.0);
  }

  _onWheel(event) {
    if (!this.mouseActive) return;
    this.targetZoom = THREE.MathUtils.clamp(this.targetZoom + event.deltaY * 0.008, 8.0, 20.0);
  }
}
