import * as THREE from 'three';
import { createSkyDome, createBuildingTexture } from './ArenaTextures.js';
import { disposeObject } from '../utils/disposeObject.js';

/**
 * Golden-hour hazy sky dome and batched metropolitan skyscraper skyline
 * visible outside the transparent hexagonal Metro Dome enclosure.
 */
export class CitySkyline {
  constructor(config, sunDirection) {
    this.group = new THREE.Group();
    this.group.name = 'city-skyline';
    this._beaconInst = null;
    this._beaconMatrices = [];
    this._elapsed = 0;

    this.skyDome = createSkyDome(config.colors, sunDirection);
    this.group.add(this.skyDome);

    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(410, 48),
      new THREE.MeshStandardMaterial({ color: '#585650', roughness: 0.96, metalness: 0.04 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.35;
    this.group.add(ground);

    const buildingMats = [0, 1, 2].map((variant) => {
      const map = createBuildingTexture(variant, config.quality.anisotropy);
      return new THREE.MeshStandardMaterial({ map, roughness: 0.3, metalness: 0.62 });
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: '#343c47',
      roughness: 0.45,
      metalness: 0.72,
    });
    const beaconMat = new THREE.MeshBasicMaterial({ color: '#ff3b3b' });

    const variantBuckets = [[], [], []];
    const crownMatrices = [];
    const upY = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();

    const pushMat = (bucket, x, y, z, w, h, d, ry = 0) => {
      pos.set(x, y, z);
      quat.setFromAxisAngle(upY, ry);
      scale.set(w, h, d);
      bucket.push(new THREE.Matrix4().compose(pos, quat, scale));
    };

    const count = 42;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + 0.08;
      const seed = Math.sin(i * 19.37 + 1.1) * 43758.5453;
      const frac = seed - Math.floor(seed);
      const frac2 = (Math.sin(i * 41.73 + 3.4) * 19234.12) % 1;
      const f2 = frac2 < 0 ? frac2 + 1 : frac2;

      const dist = 128 + frac * 120;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist * 1.18;
      const w = 16 + f2 * 22;
      const d = 16 + frac * 22;
      const h = 58 + Math.pow(f2, 0.85) * 145;
      const ry = angle + (frac - 0.5) * 0.35;

      pushMat(variantBuckets[i % 3], x, h * 0.5 - 0.5, z, w, h, d, ry);
      if (h > 95) {
        const crownH = 12 + frac * 18;
        pushMat(crownMatrices, x, h + crownH * 0.5 - 0.5, z, w * 0.66, crownH, d * 0.66, ry);
        pushMat(this._beaconMatrices, x, h + crownH + 1.2, z, 1, 1, 1, 0);
      }
    }

    // Hero twin skyline landmarks visible through the curved side roof arch gap
    for (const [tx, tz, tw, td, th] of [
      [-135, -24, 24, 20, 178],
      [-125, 18, 22, 22, 204],
      [135, -10, 26, 20, 172],
      [128, 32, 20, 18, 158],
    ]) {
      pushMat(variantBuckets[0], tx, th * 0.5 - 0.5, tz, tw, th, td, 0);
      pushMat(crownMatrices, tx, th + 13, tz, 1.4, 26, 1.4, 0);
      pushMat(this._beaconMatrices, tx, th + 26.5, tz, 1.2, 1.2, 1.2, 0);
    }

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    variantBuckets.forEach((mats, idx) => {
      if (mats.length === 0) return;
      const inst = new THREE.InstancedMesh(boxGeo, buildingMats[idx], mats.length);
      for (let i = 0; i < mats.length; i++) inst.setMatrixAt(i, mats[i]);
      inst.instanceMatrix.needsUpdate = true;
      this.group.add(inst);
    });

    if (crownMatrices.length > 0) {
      const crowns = new THREE.InstancedMesh(boxGeo, capMat, crownMatrices.length);
      for (let i = 0; i < crownMatrices.length; i++) crowns.setMatrixAt(i, crownMatrices[i]);
      crowns.instanceMatrix.needsUpdate = true;
      this.group.add(crowns);
    }

    if (this._beaconMatrices.length > 0) {
      this._beaconInst = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.65, 8, 8),
        beaconMat,
        this._beaconMatrices.length,
      );
      for (let i = 0; i < this._beaconMatrices.length; i++) {
        this._beaconInst.setMatrixAt(i, this._beaconMatrices[i]);
      }
      this._beaconInst.instanceMatrix.needsUpdate = true;
      this.group.add(this._beaconInst);
    }
  }

  update(dt) {
    this._elapsed += dt;
    if (this._beaconInst) {
      this._beaconInst.visible = Math.sin(this._elapsed * 2.8) > 0.1;
    }
  }

  dispose() {
    disposeObject(this.group);
    this.group.clear();
  }
}
