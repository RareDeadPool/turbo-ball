import * as THREE from 'three';

/**
 * Owns the primary PerspectiveCamera and viewport aspect updates.
 * Kept decoupled from gameplay entities; future follow/broadcast modes can drive
 * setPose() or update() without coupling physics or match state to Three.js.
 */
export class Camera {
  constructor(config) {
    this.config = config;

    this.instance = new THREE.PerspectiveCamera(
      config.fov,
      1,
      config.near,
      config.far,
    );

    this.target = new THREE.Vector3(
      config.initialTarget.x,
      config.initialTarget.y,
      config.initialTarget.z,
    );

    this.instance.position.set(
      config.initialPosition.x,
      config.initialPosition.y,
      config.initialPosition.z,
    );
    this.instance.lookAt(this.target);
  }

  getCamera() {
    return this.instance;
  }

  setPose(position, target) {
    if (position) {
      this.instance.position.set(position.x, position.y, position.z);
    }
    if (target) {
      this.target.set(target.x, target.y, target.z);
    }
    this.instance.lookAt(this.target);
  }

  resize({ aspect }) {
    this.instance.aspect = aspect;
    this.instance.updateProjectionMatrix();
  }

  update(_dt) {
    // Reserved for camera behaviors (follow cam, ball cam, transitions).
  }

  dispose() {
    // PerspectiveCamera allocates no GPU resources that require explicit disposal.
  }
}
