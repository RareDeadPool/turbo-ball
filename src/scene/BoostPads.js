import * as THREE from 'three';
import { disposeObject } from '../utils/disposeObject.js';

/**
 * Visible floor boost pads (6 large corner/midfield orbs + 28 small flush hex pads)
 * featuring scuffed bolted cast-iron housings & scorched dirt rim decals where pads meet turf.
 * Static housings & dirt rims are batched into 3 InstancedMeshes to keep draw calls low.
 */
export class BoostPads {
  constructor(padSpecs, materials) {
    this.group = new THREE.Group();
    this.group.name = 'boost-pads';
    this._entries = new Map();
    this._elapsed = 0;

    const hexBaseGeoLarge = new THREE.CylinderGeometry(1.48, 1.7, 0.17, 6);
    const hexRingGeoLarge = new THREE.TorusGeometry(0.98, 0.11, 10, 6);
    const orbGeoLarge = new THREE.OctahedronGeometry(0.62, 1);

    const hexBaseGeoSmall = new THREE.CylinderGeometry(0.86, 0.99, 0.1, 6);
    const coreGeoSmall = new THREE.CylinderGeometry(0.54, 0.54, 0.12, 6);

    const rimGeo = new THREE.PlaneGeometry(1, 1);
    rimGeo.rotateX(-Math.PI * 0.5);

    const largeSpecs = padSpecs.filter((s) => s.type === 'large');
    const smallSpecs = padSpecs.filter((s) => s.type !== 'large');
    const dummy = new THREE.Object3D();

    // 1. Batched scuffed cast-iron large housings
    if (largeSpecs.length > 0) {
      const largeBases = new THREE.InstancedMesh(hexBaseGeoLarge, materials.boostMetal, largeSpecs.length);
      largeBases.receiveShadow = true;
      largeBases.castShadow = true;
      largeSpecs.forEach((s, i) => {
        dummy.position.set(s.position.x, 0.085, s.position.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        largeBases.setMatrixAt(i, dummy.matrix);
      });
      largeBases.instanceMatrix.needsUpdate = true;
      this.group.add(largeBases);
    }

    // 2. Batched scuffed cast-iron small housings
    if (smallSpecs.length > 0) {
      const smallBases = new THREE.InstancedMesh(hexBaseGeoSmall, materials.boostMetal, smallSpecs.length);
      smallBases.receiveShadow = true;
      smallSpecs.forEach((s, i) => {
        dummy.position.set(s.position.x, 0.05, s.position.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        smallBases.setMatrixAt(i, dummy.matrix);
      });
      smallBases.instanceMatrix.needsUpdate = true;
      this.group.add(smallBases);
    }

    // 3. Batched scorched soot/mud rim decals where boost pads meet grass
    if (materials.boostScorch && padSpecs.length > 0) {
      const rims = new THREE.InstancedMesh(rimGeo, materials.boostScorch, padSpecs.length);
      rims.renderOrder = 1;
      padSpecs.forEach((s, i) => {
        const sc = s.type === 'large' ? 4.8 : 2.85;
        dummy.position.set(s.position.x, 0.018, s.position.z);
        dummy.rotation.set(0, (i * 0.7) % Math.PI, 0);
        dummy.scale.set(sc, 1, sc);
        dummy.updateMatrix();
        rims.setMatrixAt(i, dummy.matrix);
      });
      rims.instanceMatrix.needsUpdate = true;
      this.group.add(rims);
    }

    for (const spec of padSpecs) {
      const node = new THREE.Group();
      node.name = spec.id;
      node.position.set(spec.position.x, 0.02, spec.position.z);

      if (spec.type === 'large') {
        const ring = new THREE.Mesh(hexRingGeoLarge, materials.boostGlow);
        ring.rotation.x = Math.PI * 0.5;
        ring.position.y = 0.18;
        node.add(ring);

        const orb = new THREE.Mesh(orbGeoLarge, materials.boostGlow);
        orb.position.y = 1.05;
        orb.castShadow = true;
        node.add(orb);

        this._entries.set(spec.id, { spec, node, indicator: orb, ring, active: true, materials });
      } else {
        const core = new THREE.Mesh(coreGeoSmall, materials.boostGlow);
        core.position.y = 0.055;
        node.add(core);

        this._entries.set(spec.id, { spec, node, indicator: core, ring: null, active: true, materials });
      }

      this.group.add(node);
    }
  }

  setPadActive(padId, active) {
    const entry = this._entries.get(padId);
    if (!entry || entry.active === active) return;
    entry.active = active;

    if (entry.spec.type === 'large') {
      entry.indicator.visible = active;
      entry.ring.material = active ? entry.materials.boostGlow : entry.materials.boostDim;
    } else {
      entry.indicator.material = active ? entry.materials.boostGlow : entry.materials.boostDim;
    }
  }

  update(dt) {
    this._elapsed += dt;
    let idx = 0;
    for (const entry of this._entries.values()) {
      if (entry.spec.type === 'large' && entry.active) {
        entry.indicator.rotation.y = this._elapsed * 1.9 + idx * 0.7;
        entry.indicator.position.y = 1.05 + Math.sin(this._elapsed * 3.2 + idx) * 0.16;
      }
      idx += 1;
    }
  }

  dispose() {
    disposeObject(this.group);
    this.group.clear();
    this._entries.clear();
  }
}
