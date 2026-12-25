import * as THREE from 'three';

/**
 * Third-person damped chase camera for Metro Dome.
 * Supports Ball Cam (frames car + ball + opposing goal) and Car Cam (follows car heading),
 * clamped comfortably inside the 24m enclosed dome.
 */
export class GameCamera {
  constructor(camera, config) {
    this.camera = camera;
    this.config = config;
    this.target = new THREE.Vector3();
    this.desiredPos = new THREE.Vector3();
    this.desiredLook = new THREE.Vector3();
    this.direction = new THREE.Vector3(0, 0, -1);
    this._carForward = new THREE.Vector3();
    this.ballCam = true;
    this.snap = true;

    camera.fov = config.fov;
    camera.updateProjectionMatrix();
  }

  setBallCam(enabled) {
    this.ballCam = Boolean(enabled);
  }

  reset() {
    this.snap = true;
  }

  update(dt, carPos, carQuat, ballPos, arena) {
    const c = this.config.chase;
    this._carForward.set(0, 0, 1).applyQuaternion(carQuat);

    if (this.ballCam) {
      const dx = ballPos.x - carPos.x;
      const dz = ballPos.z - carPos.z;
      const distSq = dx * dx + dz * dz;
      if (distSq > 4) {
        this.direction.set(dx, 0, dz).normalize();
      } else {
        this.direction.copy(this._carForward).setY(0).normalize();
      }
      this.desiredLook.lerpVectors(carPos, ballPos, 0.52);
      this.desiredLook.y = Math.max(1.8, this.desiredLook.y);
    } else {
      this.direction.copy(this._carForward).setY(0);
      if (this.direction.lengthSq() < 0.01) {
        this.direction.set(0, 0, -1);
      } else {
        this.direction.normalize();
      }
      this.desiredLook.copy(carPos).addScaledVector(this.direction, c.lookAhead + 4);
      this.desiredLook.y += 1.5;
    }

    this.desiredPos.copy(carPos).addScaledVector(this.direction, -c.distance);
    this.desiredPos.y += c.height;

    const maxX = arena.width * 0.5 - c.margin;
    const maxZ = arena.length * 0.5 - c.margin;
    this.desiredPos.x = THREE.MathUtils.clamp(this.desiredPos.x, -maxX, maxX);
    this.desiredPos.z = THREE.MathUtils.clamp(this.desiredPos.z, -maxZ, maxZ);
    this.desiredPos.y = THREE.MathUtils.clamp(this.desiredPos.y, 2.2, arena.height - 2.2);

    const alpha = this.snap ? 1 : 1 - Math.exp(-c.damping * dt);
    this.camera.position.lerp(this.desiredPos, alpha);
    this.target.lerp(this.desiredLook, alpha);
    this.camera.lookAt(this.target);
    this.snap = false;
  }
}
