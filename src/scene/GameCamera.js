import * as THREE from 'three';

/**
 * Third-person chase camera with:
 * - Free mouse-look camera orbit (drag left/right mouse OR click to pointer-lock look!)
 * - Mouse scroll wheel zoom (8m .. 22m)
 * - Smooth auto-recenter back behind the car/ball after 1.8s idle
 * - Velocity-aware positioning, speed/boost FOV surge, decaying impact shake
 * - Rock-steady world-up horizon during 360° flips
 */
export class GameCamera {
  constructor(camera, config) {
    this.camera = camera;
    this.config = config;
    this.baseFov = config.fov;
    this.target = new THREE.Vector3();
    this.desiredPos = new THREE.Vector3();
    this.desiredLook = new THREE.Vector3();
    this.direction = new THREE.Vector3(0, 0, -1);
    this._carForward = new THREE.Vector3();
    this._carUp = new THREE.Vector3();
    this._offsetVec = new THREE.Vector3();
    this._shakeOffset = new THREE.Vector3();
    this._shakeStrength = 0;
    this._currentFov = config.fov;
    this.ballCam = true;
    this.snap = true;

    // Interactive mouse-look state
    this.mouseActive = true;
    this.mouseYaw = 0;
    this.mousePitch = 0; // Positive tilts camera higher looking down at car
    this.zoomDistance = config.chase.distance;
    this._dragging = false;
    this._idleTimer = 0;
    this._lastX = 0;
    this._lastY = 0;
    this._domElement = null;

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onWheel = this._onWheel.bind(this);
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
    domElement.addEventListener('contextmenu', this._onContextMenu);
  }

  setMouseLookEnabled(enabled) {
    this.mouseActive = Boolean(enabled);
    if (!this.mouseActive) {
      this._dragging = false;
    }
  }

  setBallCam(enabled) {
    this.ballCam = Boolean(enabled);
  }

  addShake(intensity = 0.4) {
    this._shakeStrength = Math.min(1.25, Math.max(this._shakeStrength, intensity));
  }

  reset() {
    this.snap = true;
    this._shakeStrength = 0;
    this.mouseYaw = 0;
    this.mousePitch = 0;
    this.zoomDistance = this.config.chase.distance;
    this._idleTimer = 0;
    this._currentFov = this.baseFov;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  update(dt, carPos, carQuat, ballPos, arena, { speed = 0, isBoosting = false, isFlipping = false, velocity = null } = {}) {
    const c = this.config.chase;
    this._carForward.set(0, 0, 1).applyQuaternion(carQuat);
    this._carUp.set(0, 1, 0).applyQuaternion(carQuat);

    // Smoothly auto-recenter mouse look after 1.8s of no mouse input
    if (!this._dragging) {
      this._idleTimer += dt;
      if (this._idleTimer > 1.8) {
        const recenter = 1 - Math.exp(-3.2 * dt);
        this.mouseYaw *= 1 - recenter;
        this.mousePitch *= 1 - recenter;
      }
    }

    if (this.ballCam) {
      const dx = ballPos.x - carPos.x;
      const dz = ballPos.z - carPos.z;
      if (dx * dx + dz * dz > 4) {
        this.direction.set(dx, 0, dz).normalize();
      } else if (!isFlipping && this._carUp.y > 0.35) {
        this.direction.copy(this._carForward).setY(0).normalize();
      }
      this.desiredLook.lerpVectors(carPos, ballPos, 0.5);
      this.desiredLook.y = Math.max(1.8, this.desiredLook.y);
    } else {
      if (isFlipping || this._carUp.y <= 0.35) {
        if (velocity && Math.hypot(velocity.x, velocity.z) > 4) {
          this.direction.set(velocity.x, 0, velocity.z).normalize();
        }
      } else {
        this.direction.copy(this._carForward).setY(0);
        if (this.direction.lengthSq() > 0.01) this.direction.normalize();
      }
      this.desiredLook.copy(carPos).addScaledVector(this.direction, c.lookAhead + 4);
      this.desiredLook.y += 1.5;
    }

    // When player moves mouse, focus target tighter on the car so you can admire all 360° angles!
    const mouseAmt = Math.min(1, (Math.abs(this.mouseYaw) + Math.abs(this.mousePitch)) * 1.6);
    if (mouseAmt > 0.05) {
      this.desiredLook.lerp(carPos, mouseAmt * 0.88);
      this.desiredLook.y = Math.max(carPos.y + 0.8, this.desiredLook.y);
    }

    // Apply mouse yaw & pitch around the car heading
    const boostPull = isBoosting ? 1.35 : 0;
    const speedPull = Math.min(1.5, speed / 34);
    const baseDist = this.zoomDistance + boostPull + speedPull;
    const basePitch = Math.atan2(c.height + (isFlipping ? 0.5 : 0), baseDist);
    const finalPitch = THREE.MathUtils.clamp(basePitch + this.mousePitch, 0.06, 1.25);

    const cosYaw = Math.cos(this.mouseYaw);
    const sinYaw = Math.sin(this.mouseYaw);
    const backX = -this.direction.x;
    const backZ = -this.direction.z;
    const rotX = backX * cosYaw - backZ * sinYaw;
    const rotZ = backX * sinYaw + backZ * cosYaw;

    const horizDist = Math.cos(finalPitch) * baseDist;
    const vertDist = Math.sin(finalPitch) * baseDist;
    this._offsetVec.set(rotX * horizDist, vertDist, rotZ * horizDist);

    this.desiredPos.copy(carPos).add(this._offsetVec);

    const maxX = arena.width * 0.5 - c.margin;
    const maxZ = arena.length * 0.5 - c.margin;
    this.desiredPos.x = THREE.MathUtils.clamp(this.desiredPos.x, -maxX, maxX);
    this.desiredPos.z = THREE.MathUtils.clamp(this.desiredPos.z, -maxZ, maxZ);
    this.desiredPos.y = THREE.MathUtils.clamp(this.desiredPos.y, 1.4, arena.height - 2.0);

    const alpha = this.snap ? 1 : 1 - Math.exp(-(this._dragging ? 18 : c.damping) * dt);
    this.camera.position.lerp(this.desiredPos, alpha);
    this.target.lerp(this.desiredLook, alpha);

    // Speed- and boost-responsive FOV
    const targetFov = this.baseFov + Math.min(9.5, (speed / 46) * 9.5) + (isBoosting ? 2.8 : 0);
    const fovAlpha = this.snap ? 1 : 1 - Math.exp(-6.5 * dt);
    this._currentFov += (targetFov - this._currentFov) * fovAlpha;
    if (Math.abs(this.camera.fov - this._currentFov) > 0.02) {
      this.camera.fov = this._currentFov;
      this.camera.updateProjectionMatrix();
    }

    if (this._shakeStrength > 0.005) {
      this._shakeOffset.set(
        (Math.random() - 0.5) * 2 * this._shakeStrength,
        (Math.random() - 0.5) * 1.6 * this._shakeStrength,
        (Math.random() - 0.5) * 1.4 * this._shakeStrength,
      );
      this.camera.position.add(this._shakeOffset);
      this._shakeStrength *= Math.exp(-7.5 * dt);
    } else {
      this._shakeStrength = 0;
    }

    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.target);
    this.snap = false;
  }

  dispose() {
    if (!this._domElement) return;
    this._domElement.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointermove', this._onPointerMove);
    this._domElement.removeEventListener('wheel', this._onWheel);
    this._domElement.removeEventListener('contextmenu', this._onContextMenu);
    this._domElement = null;
  }

  _onPointerDown(event) {
    if (!this.mouseActive) return;
    this._dragging = true;
    this._idleTimer = 0;
    this._lastX = event.clientX;
    this._lastY = event.clientY;
  }

  _onPointerUp() {
    this._dragging = false;
  }

  _onPointerMove(event) {
    if (!this.mouseActive) return;
    const isLocked = document.pointerLockElement === this._domElement;
    if (!this._dragging && !isLocked) return;

    const dx = isLocked ? event.movementX : event.clientX - this._lastX;
    const dy = isLocked ? event.movementY : event.clientY - this._lastY;
    this._lastX = event.clientX;
    this._lastY = event.clientY;

    this._idleTimer = 0;
    const sensitivity = 0.0055;
    this.mouseYaw += dx * sensitivity;
    this.mousePitch = THREE.MathUtils.clamp(this.mousePitch + dy * sensitivity, -0.32, 0.92);
  }

  _onWheel(event) {
    if (!this.mouseActive) return;
    this._idleTimer = 0;
    this.zoomDistance = THREE.MathUtils.clamp(this.zoomDistance + event.deltaY * 0.012, 7.5, 22.0);
  }
}
