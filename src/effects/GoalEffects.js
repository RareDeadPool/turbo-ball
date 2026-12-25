import * as THREE from 'three';

/**
 * Multi-layered Rocket League-style goal explosion:
 * expanding translucent shockwave dome sphere + bright ring + intense point light flash.
 */
export class GoalEffects {
  constructor(config) {
    this.config = config;
    this.group = new THREE.Group();
    this.group.name = 'goal-effects';
    this.time = 1;

    this.light = new THREE.PointLight('#ffffff', 0, 75, 0);

    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1.0, 64),
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.ring.visible = false;

    this.sphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.0, 32, 24),
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.sphere.visible = false;

    this.group.add(this.light, this.ring, this.sphere);
  }

  trigger(end) {
    const color = end > 0 ? this.config.colors.teamOrangeGlow : this.config.colors.teamBlueGlow;
    const z = (end * this.config.arena.length) / 2;
    this.light.color.set(color);
    this.ring.material.color.set(color);
    this.sphere.material.color.set(color);
    this.light.position.set(0, 4.5, z);
    this.ring.position.set(0, 4.5, z - end * 0.8);
    this.sphere.position.set(0, 3.8, z);
    this.time = 0;
  }

  update(dt) {
    this.time = Math.min(1, this.time + dt / 1.45);
    const fade = 1 - this.time;
    const easeOut = 1 - Math.pow(1 - this.time, 3);

    this.light.intensity = 6.5 * fade * fade;

    this.ring.visible = fade > 0;
    this.ring.scale.setScalar(1.4 + easeOut * 22);
    this.ring.material.opacity = fade * 0.82;

    this.sphere.visible = fade > 0;
    this.sphere.scale.setScalar(0.8 + easeOut * 18);
    this.sphere.material.opacity = fade * fade * 0.42;
  }

  dispose() {
    this.ring.geometry.dispose();
    this.ring.material.dispose();
    this.sphere.geometry.dispose();
    this.sphere.material.dispose();
    this.light.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
