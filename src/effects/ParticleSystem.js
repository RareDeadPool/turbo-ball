import * as THREE from 'three';

/**
 * Pooled single-draw-call InstancedMesh particle system for TurboBall feedback:
 * boost exhaust sparks/plume, drift tire smoke, landing dust, ball impact sparks,
 * high-speed ball trails, and goal explosion bursts.
 *
 * Zero per-frame heap allocations inside update().
 */
const MAX_PARTICLES = 420;

export class ParticleSystem {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'particle-system';

    const geo = new THREE.IcosahedronGeometry(0.24, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    this._pool = new Array(MAX_PARTICLES);
    this._cursor = 0;
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this._pool[i] = {
        active: false,
        x: 0, y: -50, z: 0,
        vx: 0, vy: 0, vz: 0,
        age: 0, life: 1,
        startScale: 1, endScale: 0,
        gravity: 0,
      };
      this._dummy.position.set(0, -50, 0);
      this._dummy.scale.setScalar(0);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
      this.mesh.setColorAt(i, this._color.set('#ffffff'));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.group.add(this.mesh);
  }

  emit({
    x, y, z,
    vx = 0, vy = 0, vz = 0,
    color = '#ffb238',
    life = 0.45,
    startScale = 0.7,
    endScale = 0.05,
    gravity = 0,
  }) {
    const p = this._pool[this._cursor];
    this._cursor = (this._cursor + 1) % MAX_PARTICLES;

    p.active = true;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.age = 0;
    p.life = Math.max(0.05, life);
    p.startScale = startScale;
    p.endScale = endScale;
    p.gravity = gravity;

    this._color.set(color);
    this.mesh.setColorAt(this._cursor === 0 ? MAX_PARTICLES - 1 : this._cursor - 1, this._color);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  burst(origin, { count = 16, speed = 10, color = '#ffb238', life = 0.55, startScale = 0.9, gravity = -8 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const el = (Math.random() - 0.15) * Math.PI;
      const spd = speed * (0.4 + Math.random() * 0.7);
      this.emit({
        x: origin.x,
        y: origin.y,
        z: origin.z,
        vx: Math.cos(a) * Math.cos(el) * spd,
        vy: Math.abs(Math.sin(el) * spd) + 1.5,
        vz: Math.sin(a) * Math.cos(el) * spd,
        color,
        life: life * (0.65 + Math.random() * 0.6),
        startScale: startScale * (0.6 + Math.random() * 0.7),
        endScale: 0.02,
        gravity,
      });
    }
  }

  update(dt) {
    let anyChanged = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this._pool[i];
      if (!p.active) continue;
      anyChanged = true;

      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this._dummy.position.set(0, -50, 0);
        this._dummy.scale.setScalar(0);
        this._dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }

      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const t = p.age / p.life;
      const s = p.startScale + (p.endScale - p.startScale) * t;
      this._dummy.position.set(p.x, p.y, p.z);
      this._dummy.scale.setScalar(Math.max(0.001, s));
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
    }

    if (anyChanged) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
