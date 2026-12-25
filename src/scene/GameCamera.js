import * as THREE from 'three';

/**
 * Third-person chase camera with velocity-aware positioning, speed-responsive FOV,
 * decaying impact shake, boost pullback, horizon stability during front flips,
 * and dome-boundary collision clamping.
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
    this._shakeOffset = new THREE.Vector3();
    this._shakeStrength = 0;
    this._currentFov = config.fov;
    this.ballCam = true;
    this.snap = true;

    camera.fov = config.fov;
    camera.updateProjectionMatrix();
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
    this._currentFov = this.baseFov;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  update(dt, carPos, carQuat, ballPos, arena, { speed = 0, isBoosting = false, isFlipping = false, velocity = null } = {}) {
    const c = this.config.chase;
    this._carForward.set(0, 0, 1).applyQuaternion(carQuat);
    this._carUp.set(0, 1, 0).applyQuaternion(carQuat);

    if (this.ballCam) {
      const dx = ballPos.x - carPos.x;
      const dz = ballPos.z - carPos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > 4) {
        this.direction.set(dx, 0, dz).normalize();
      } else if (!isFlipping && this._carUp.y > 0.35) {
        this.direction.copy(this._carForward).setY(0).normalize();
      }
      this.desiredLook.lerpVectors(carPos, ballPos, 0.5);
      this.desiredLook.y = Math.max(1.8, this.desiredLook.y);
    } else {
      // Keep horizon rock-steady during front flips by holding heading / horizontal velocity.
      if (isFlipping || this._carUp.y <= 0.35) {
        if (velocity && Math.hypot(velocity.x, velocity.z) > 4) {
          this.direction.set(velocity.x, 0, velocity.z).normalize();
        }
      } else {
        this.direction.copy(this._carForward).setY(0);
        if (this.direction.lengthSq() > 0.01) {
          this.direction.normalize();
        }
      }
      this.desiredLook.copy(carPos).addScaledVector(this.direction, c.lookAhead + 4);
      this.desiredLook.y += 1.5;
    }

    // Slight pullback when boosting or moving near top speed.
    const boostPull = isBoosting ? 1.4 : 0;
    const speedPull = Math.min(1.6, speed / 34);
    this.desiredPos.copy(carPos).addScaledVector(this.direction, -(c.distance + boostPull + speedPull));
    this.desiredPos.y += c.height + (isFlipping ? 0.55 : 0);

    const maxX = arena.width * 0.5 - c.margin;
    const maxZ = arena.length * 0.5 - c.margin;
    this.desiredPos.x = THREE.MathUtils.clamp(this.desiredPos.x, -maxX, maxX);
    this.desiredPos.z = THREE.MathUtils.clamp(this.desiredPos.z, -maxZ, maxZ);
    this.desiredPos.y = THREE.MathUtils.clamp(this.desiredPos.y, 2.2, arena.height - 2.2);

    const alpha = this.snap ? 1 : 1 - Math.exp(-c.damping * dt);
    this.camera.position.lerp(this.desiredPos, alpha);
    this.target.lerp(this.desiredLook, alpha);

    // Speed- and boost-responsive FOV.
    const targetFov = this.baseFov + Math.min(9, (speed / 46) * 9) + (isBoosting ? 2.5 : 0);
    const fovAlpha = this.snap ? 1 : 1 - Math.exp(-6.5 * dt);
    this._currentFov += (targetFov - this._currentFov) * fovAlpha;
    if (Math.abs(this.camera.fov - this._currentFov) > 0.02) {
      this.camera.fov = this._currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Subtle decaying impact camera shake (never alters persistent orientation).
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

    // Stable world-up horizon even when car flips upside-down.
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.target);
    this.snap = false;
  }
}
