import * as THREE from 'three';

/**
 * Damped arena-clamped chase camera following a car and looking toward the ball.
 * Attached to an existing THREE.PerspectiveCamera owned by Camera.js.
 */
export class GameCamera {
  constructor(camera, config) {
    this.camera = camera;
    this.config = config;
    this.target = new THREE.Vector3();
    this.position = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.direction = new THREE.Vector3(0, 0, 1);
    this.snap = true;

    camera.fov = config.camera.fov;
    camera.updateProjectionMatrix();
  }

  reset() {
    this.snap = true;
  }

  update(dt, car, ball) {
    const { camera: c, field, wall } = this.config;
    const toBall = this.look.subVectors(ball, car).setY(0);
    if (toBall.lengthSq() > 4) {
      this.direction.copy(toBall).normalize();
    }

    this.position.copy(car).addScaledVector(this.direction, -c.distance);
    this.position.y += c.height;

    const x = field.width / 2 - c.margin;
    const z = field.length / 2 - c.margin;
    this.position.x = THREE.MathUtils.clamp(this.position.x, -x, x);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -z, z);
    this.position.y = Math.min(this.position.y, wall.height - c.margin);

    this.look.lerpVectors(car, ball, 0.4);
    const a = this.snap ? 1 : 1 - Math.exp(-c.damping * dt);
    this.camera.position.lerp(this.position, a);
    this.target.lerp(this.look, a);
    this.camera.lookAt(this.target);
    this.snap = false;
  }
}
