import * as THREE from 'three';

/**
 * Goal celebration flash light and expanding shockwave ring.
 * Call trigger(end) with +1 (+Z / teamA goal) or -1 (-Z / teamB goal).
 */
export class GoalEffects {
  constructor(config) {
    this.config = config;
    this.group = new THREE.Group();
    this.group.name = 'goal-effects';
    this.time = 1;

    this.light = new THREE.PointLight('#ffffff', 0, 45, 0);
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1, 64),
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.ring.visible = false;
    this.group.add(this.light, this.ring);
  }

  trigger(end) {
    const color = end > 0 ? this.config.colors.teamA : this.config.colors.teamB;
    const z = (end * this.config.field.length) / 2;
    this.light.color.set(color);
    this.ring.material.color.set(color);
    this.light.position.set(0, 4, z);
    this.ring.position.set(0, 3, z - end * 0.5);
    this.time = 0;
  }

  update(dt) {
    this.time = Math.min(1, this.time + dt / 1.2);
    const fade = 1 - this.time;
    this.light.intensity = 3 * fade;
    this.ring.visible = fade > 0;
    this.ring.scale.setScalar(1 + this.time * 9);
    this.ring.material.opacity = fade * 0.8;
  }

  dispose() {
    this.ring.geometry.dispose();
    this.ring.material.dispose();
    this.light.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
