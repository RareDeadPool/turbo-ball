import * as THREE from 'three';
import { createSkyDome, createBuildingTexture } from './ArenaTextures.js';
import { disposeObject } from '../utils/disposeObject.js';

/**
 * Golden-hour hazy sky dome and surrounding metropolitan skyscraper skyline
 * visible outside the transparent hexagonal Metro Dome enclosure.
 */
export class CitySkyline {
  constructor(config, sunDirection) {
    this.group = new THREE.Group();
    this.group.name = 'city-skyline';
    this._beacons = [];
    this._elapsed = 0;

    this.skyDome = createSkyDome(config.colors, sunDirection);
    this.group.add(this.skyDome);

    // Distant warm urban ground plane extending to the horizon
    const groundGeo = new THREE.CircleGeometry(410, 48);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#5a5854',
      roughness: 0.96,
      metalness: 0.05,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.35;
    ground.receiveShadow = false;
    this.group.add(ground);

    // Build 3 reusable skyscraper materials from procedural window textures
    const buildingMats = [0, 1, 2].map((variant) => {
      const map = createBuildingTexture(variant, config.quality.anisotropy);
      return new THREE.MeshStandardMaterial({
        map,
        roughness: 0.34,
        metalness: 0.55,
      });
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: '#343c47',
      roughness: 0.5,
      metalness: 0.65,
    });
    const beaconMat = new THREE.MeshBasicMaterial({ color: '#ff3b3b' });
    const beaconGeo = new THREE.SphereGeometry(0.6, 8, 8);
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);

    // Deterministic ring of modern high-rises framing the stadium skyline
    const count = 36;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + 0.08;
      const seed = Math.sin(i * 19.37 + 1.1) * 43758.5453;
      const frac = seed - Math.floor(seed);
      const frac2 = (Math.sin(i * 41.73 + 3.4) * 19234.12) % 1;
      const f2 = frac2 < 0 ? frac2 + 1 : frac2;

      const dist = 128 + frac * 115;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist * 1.18;
      const w = 16 + f2 * 20;
      const d = 16 + frac * 20;
      const h = 55 + Math.pow(f2, 0.85) * 135;

      const mat = buildingMats[i % buildingMats.length];
      const tower = new THREE.Mesh(boxGeo, mat);
      tower.scale.set(w, h, d);
      tower.position.set(x, h * 0.5 - 0.5, z);
      tower.rotation.y = angle + (frac - 0.5) * 0.35;
      this.group.add(tower);

      // Stepped architectural crown on taller skyscrapers
      if (h > 95) {
        const crownH = 12 + frac * 18;
        const crown = new THREE.Mesh(boxGeo, capMat);
        crown.scale.set(w * 0.68, crownH, d * 0.68);
        crown.position.set(x, h + crownH * 0.5 - 0.5, z);
        crown.rotation.y = tower.rotation.y;
        this.group.add(crown);

        const beacon = new THREE.Mesh(beaconGeo, beaconMat);
        beacon.position.set(x, h + crownH + 1.2, z);
        this.group.add(beacon);
        this._beacons.push(beacon);
      }
    }

    // Twin iconic landmark towers directly behind the side midfield vista (echoing skyline focus)
    for (const [tx, tz, tw, td, th] of [
      [-135, -24, 24, 20, 175],
      [-125, 18, 22, 22, 198],
      [135, -10, 26, 20, 168],
      [128, 32, 20, 18, 152],
    ]) {
      const mat = buildingMats[0];
      const main = new THREE.Mesh(boxGeo, mat);
      main.scale.set(tw, th, td);
      main.position.set(tx, th * 0.5 - 0.5, tz);
      this.group.add(main);

      const spire = new THREE.Mesh(boxGeo, capMat);
      spire.scale.set(1.2, 26, 1.2);
      spire.position.set(tx, th + 12.5, tz);
      this.group.add(spire);

      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(tx, th + 26, tz);
      this.group.add(beacon);
      this._beacons.push(beacon);
    }
  }

  update(dt) {
    this._elapsed += dt;
    const blink = Math.sin(this._elapsed * 2.8) > 0.25;
    for (let i = 0; i < this._beacons.length; i++) {
      this._beacons[i].visible = i % 2 === 0 ? blink : !blink;
    }
  }

  dispose() {
    disposeObject(this.group);
    this.group.clear();
  }
}
