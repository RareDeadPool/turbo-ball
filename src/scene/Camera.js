import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * Owns the primary PerspectiveCamera, viewport aspect updates, and optional OrbitControls
 * for inspecting the stadium while driving/chase modes are inactive.
 */
export class Camera {
  constructor(config) {
    this.config = config;
    this.controls = null;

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

    this.resetPose();
  }

  getCamera() {
    return this.instance;
  }

  attachOrbitControls(domElement) {
    if (!domElement || !this.config.orbit?.enabled || this.controls) {
      return;
    }

    this.controls = new OrbitControls(this.instance, domElement);
    this.controls.enableDamping = this.config.orbit.enableDamping ?? true;
    this.controls.dampingFactor = this.config.orbit.dampingFactor ?? 0.08;
    this.controls.maxPolarAngle = this.config.orbit.maxPolarAngle ?? Math.PI / 2.1;
    this.controls.minDistance = this.config.orbit.minDistance ?? 8;
    this.controls.maxDistance = this.config.orbit.maxDistance ?? 220;
    this.controls.target.copy(this.target);
    this.controls.update();
  }

  setOrbitEnabled(enabled) {
    if (this.controls) {
      this.controls.enabled = enabled;
    }
  }

  setPose(position, target) {
    if (position) {
      this.instance.position.set(position.x, position.y, position.z);
    }
    if (target) {
      this.target.set(target.x, target.y, target.z);
      if (this.controls) {
        this.controls.target.copy(this.target);
      }
    }
    this.instance.lookAt(this.target);
    if (this.controls) {
      this.controls.update();
    }
  }

  resetPose() {
    this.setPose(this.config.initialPosition, this.config.initialTarget);
  }

  resize({ aspect }) {
    this.instance.aspect = aspect;
    this.instance.updateProjectionMatrix();
  }

  update(_dt) {
    if (this.controls && this.controls.enabled) {
      this.controls.update();
    }
  }

  dispose() {
    if (this.controls) {
      this.controls.dispose();
      this.controls = null;
    }
  }
}
