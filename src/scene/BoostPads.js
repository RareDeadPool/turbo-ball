import * as THREE from 'three';
import { disposeObject } from '../utils/disposeObject.js';

/**
 * Visible floor boost pads (6 large corner/midfield orbs + 28 small flush hex pads).
 * Driven directly from ArenaGeometry.getBoostPadSpecs() so visuals align with Rapier sensors.
 */
export class BoostPads {
  constructor(padSpecs, materials) {
    this.group = new THREE.Group();
    this.group.name = 'boost-pads';
    this._entries = new Map();
    this._elapsed = 0;

    const hexBaseGeoLarge = new THREE.CylinderGeometry(1.45, 1.65, 0.16, 6);
    const hexRingGeoLarge = new THREE.TorusGeometry(0.98, 0.11, 10, 6);
    const orbGeoLarge = new THREE.OctahedronGeometry(0.62, 1);

    const hexBaseGeoSmall = new THREE.CylinderGeometry(0.84, 0.96, 0.1, 6);
    const coreGeoSmall = new THREE.CylinderGeometry(0.54, 0.54, 0.12, 6);

    for (const spec of padSpecs) {
      const node = new THREE.Group();
      node.name = spec.id;
      node.position.set(spec.position.x, 0.02, spec.position.z);

      if (spec.type === 'large') {
        const base = new THREE.Mesh(hexBaseGeoLarge, materials.boostMetal);
        base.position.y = 0.08;
        base.receiveShadow = true;
        node.add(base);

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
        const base = new THREE.Mesh(hexBaseGeoSmall, materials.boostMetal);
        base.position.y = 0.04;
        base.receiveShadow = true;
        node.add(base);

        const core = new THREE.Mesh(coreGeoSmall, materials.boostGlow);
        core.position.y = 0.05;
        node.add(core);

        this._entries.set(spec.id, { spec, node, indicator: core, ring: null, active: true, materials });
      }

      this.group.add(node);
    }
  }

  setPadActive(padId, active) {
    const entry = this._entries.get(padId);
    if (!entry || entry.active === active) {
      return;
    }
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
