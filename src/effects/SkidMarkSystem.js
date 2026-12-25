import * as THREE from 'three';

/**
 * Pooled fading tire skid-mark decals aligned to actual wheel contact points & surface normals.
 */
const MAX_SKIDS = 240;

export class SkidMarkSystem {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'skid-mark-system';

    const geo = new THREE.PlaneGeometry(0.36, 0.95);
    geo.rotateX(-Math.PI * 0.5);
    const mat = new THREE.MeshBasicMaterial({
      color: '#111418',
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_SKIDS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    this._ages = new Float32Array(MAX_SKIDS);
    this._cursor = 0;
    this._dummy = new THREE.Object3D();
    this._up = new THREE.Vector3(0, 1, 0);
    this._normal = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._basis = new THREE.Matrix4();

    for (let i = 0; i < MAX_SKIDS; i++) {
      this._ages[i] = 999;
      this._dummy.position.set(0, -100, 0);
      this._dummy.scale.setScalar(0);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.mesh);
  }

  stamp(contact, forwardVec) {
    if (!contact) return;
    const idx = this._cursor;
    this._cursor = (this._cursor + 1) % MAX_SKIDS;
    this._ages[idx] = 0;

    this._normal.set(contact.nx, contact.ny, contact.nz).normalize();
    this._fwd.set(forwardVec.x, forwardVec.y, forwardVec.z);
    // Project forward onto contact plane
    this._fwd.addScaledVector(this._normal, -this._fwd.dot(this._normal));
    if (this._fwd.lengthSq() < 1e-4) this._fwd.set(0, 0, 1);
    else this._fwd.normalize();
    this._right.crossVectors(this._normal, this._fwd).normalize();

    this._basis.makeBasis(this._right, this._normal, this._fwd);
    this._dummy.position.set(
      contact.x + this._normal.x * 0.03,
      contact.y + this._normal.y * 0.03,
      contact.z + this._normal.z * 0.03,
    );
    this._dummy.quaternion.setFromRotationMatrix(this._basis);
    this._dummy.scale.set(1, 1, 1);
    this._dummy.updateMatrix();
    this.mesh.setMatrixAt(idx, this._dummy.matrix);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    for (let i = 0; i < MAX_SKIDS; i++) {
      this._ages[i] = 999;
      this._dummy.position.set(0, -100, 0);
      this._dummy.scale.setScalar(0);
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  update(dt) {
    let dirty = false;
    const maxLife = 6.5;
    for (let i = 0; i < MAX_SKIDS; i++) {
      if (this._ages[i] >= maxLife) continue;
      this._ages[i] += dt;
      if (this._ages[i] >= maxLife) {
        this._dummy.position.set(0, -100, 0);
        this._dummy.scale.setScalar(0);
        this._dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this._dummy.matrix);
        dirty = true;
      }
    }
    if (dirty) this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
