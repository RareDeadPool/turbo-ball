import * as THREE from 'three';
import {
  addMerged,
  boxGeo,
  buildJetTurbine,
  buildRecessedLight,
  buildWishboneSuspension,
  cylGeo,
  mergeParts,
  profileGeo,
} from '../CarPartsLibrary.js';
import { finalizeArsenalRig, initRigMaterials } from '../rigHelper.js';

/**
 * WARHOG — Lifted Desert Brawler.
 * High-clearance coilover suspension, angled steel skid-plate & grille bar, rugged fenders,
 * armored pickup cab, twin vertical chrome exhaust stacks, rear flatbed roll-cage + pressurized
 * nitro tanks & oversized knobby tires!
 */
export function buildWarhog(config = {}) {
  const mats = initRigMaterials(config);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const truckBody = profileGeo(1.88, (s) => {
    s.moveTo(-2.12, -0.05); s.lineTo(2.14, -0.05);
    s.lineTo(2.18, 0.38); s.lineTo(0.84, 0.56);
    s.lineTo(0.32, 1.0); s.lineTo(-0.78, 1.02);
    s.lineTo(-0.92, 0.48); s.lineTo(-2.12, 0.46); s.closePath();
  }, 0.065);

  const paintMesh = new THREE.Mesh(mergeParts([
    truckBody,
    boxGeo(0.24, 0.16, 1.1, -0.96, 0.24, 1.38),
    boxGeo(0.24, 0.16, 1.1, 0.96, 0.24, 1.38),
    boxGeo(0.24, 0.16, 1.1, -0.96, 0.24, -1.32),
    boxGeo(0.24, 0.16, 1.1, 0.96, 0.24, -1.32),
  ]));
  bodyGroup.add(paintMesh);

  const glassMesh = new THREE.Mesh(mergeParts([
    boxGeo(1.5, 0.34, 0.07, 0, 0.76, 0.61, -0.78),
    boxGeo(0.06, 0.28, 0.76, -0.93, 0.76, -0.18),
    boxGeo(0.06, 0.28, 0.76, 0.93, 0.76, -0.18),
  ]), mats.glass);
  bodyGroup.add(glassMesh);

  // Lifted heavy coilover suspension visible beneath high fenders!
  for (const sx of [-1, 1]) {
    bodyGroup.add(buildWishboneSuspension({ startX: 0.4, endX: 0.98, hubY: -0.3, z: 1.38, mats }));
    bodyGroup.add(buildWishboneSuspension({ startX: 0.4, endX: 0.98, hubY: -0.3, z: -1.32, mats }));
  }

  // Steel skid plate, bull-bar, flatbed tubular roll-cage & frame rails
  const steel = [
    boxGeo(1.66, 0.08, 0.56, 0, -0.16, 2.02, -0.52), // angled skid plate
    boxGeo(1.88, 0.12, 0.14, 0, 0.12, 2.24),
    boxGeo(1.74, 0.08, 0.1, 0, 0.42, 2.18),
    // Roll cage in open flatbed behind cab
    new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(-0.76, 0.94, -0.84), new THREE.Vector3(-0.76, 0.46, -2.02)), 4, 0.04, 8, false),
    new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(0.76, 0.94, -0.84), new THREE.Vector3(0.76, 0.46, -2.02)), 4, 0.04, 8, false),
    boxGeo(1.56, 0.07, 0.07, 0, 0.94, -0.84),
    boxGeo(1.56, 0.07, 0.07, 0, 0.48, -2.0),
  ];
  const chrome = [
    // Twin vertical chrome exhaust stacks behind cab!
    cylGeo(0.065, 0.065, 1.05, -0.86, 0.72, -0.86, 'y', 12),
    cylGeo(0.065, 0.065, 1.05, 0.86, 0.72, -0.86, 'y', 12),
  ];
  const dark = [
    boxGeo(1.48, 0.34, 0.08, 0, 0.18, 2.18),
    boxGeo(1.42, 0.14, 3.85, 0, -0.16, 0),
    boxGeo(1.6, 0.08, 1.18, 0, 0.42, -1.48), // flatbed liner
  ];
  addMerged(dark, mats.matteDark, bodyGroup);
  addMerged(steel, mats.steel, bodyGroup);
  addMerged(chrome, mats.chrome, bodyGroup);

  // Pressurized twin nitro tanks sitting inside the rear flatbed!
  addMerged([
    cylGeo(0.16, 0.16, 0.9, -0.34, 0.56, -1.46, 'z', 14),
    cylGeo(0.16, 0.16, 0.9, 0.34, 0.56, -1.46, 'z', 14),
  ], mats.accentMat, bodyGroup);

  for (const hx of [-0.66, 0.66]) {
    bodyGroup.add(buildRecessedLight({ w: 0.28, h: 0.14, pos: [hx, 0.24, 2.21], mats }));
  }
  for (const tx of [-0.68, 0.68]) {
    bodyGroup.add(buildRecessedLight({ w: 0.24, h: 0.16, pos: [tx, 0.22, -2.14], rotY: Math.PI, mats, isRear: true }));
  }

  const thrusters = [{ x: -0.36, y: 0.06, z: -2.26 }, { x: 0.36, y: 0.06, z: -2.26 }];
  for (const t of thrusters) {
    bodyGroup.add(buildJetTurbine({ pos: [t.x, t.y, t.z + 0.26], radius: 0.2, length: 0.62, mats }));
  }

  // Oversized knobby off-road wheels!
  const wheelSpecs = [
    { name: 'FL', x: -1.08, y: -0.3, z: 1.38, radius: 0.52, width: 0.44 },
    { name: 'FR', x: 1.08, y: -0.3, z: 1.38, radius: 0.52, width: 0.44 },
    { name: 'RL', x: -1.08, y: -0.3, z: -1.32, radius: 0.52, width: 0.44 },
    { name: 'RR', x: 1.08, y: -0.3, z: -1.32, radius: 0.52, width: 0.44 },
  ];

  return finalizeArsenalRig({
    id: 'warhog', root, bodyGroup, paintableMeshes: [paintMesh], wheelSpecs, thrusters, mats, config,
  });
}
