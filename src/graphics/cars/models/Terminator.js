import * as THREE from 'three';
import {
  addMerged,
  boxGeo,
  buildFrontSplitter,
  buildGTWing,
  buildJetTurbine,
  buildRearDiffuser,
  buildRecessedLight,
  cylGeo,
  mergeParts,
  profileGeo,
} from '../CarPartsLibrary.js';
import { finalizeArsenalRig, initRigMaterials } from '../rigHelper.js';

/**
 * TERMINATOR — Armored Muscle Fastback.
 * Deeply creased fastback silhouette, wide riveted armor window frames, dual hood louvers,
 * recessed quad projector headlights, chunky widebody arches & twin rear-deck jet turbines.
 */
export function buildTerminator(config = {}) {
  const mats = initRigMaterials(config);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const mainShell = profileGeo(1.88, (s) => {
    s.moveTo(-2.18, -0.3); s.lineTo(-1.84, -0.36);
    s.absarc(-1.36, -0.36, 0.5, Math.PI, 0, true);
    s.lineTo(0.88, -0.38); s.absarc(1.38, -0.36, 0.5, Math.PI, 0, true);
    s.lineTo(2.22, -0.3); s.lineTo(2.25, 0.08);
    s.quadraticCurveTo(1.3, 0.24, 0.54, 0.25); s.lineTo(-1.46, 0.22);
    s.lineTo(-2.22, 0.34); s.closePath();
  }, 0.065);

  const paintMesh = new THREE.Mesh(mergeParts([
    mainShell,
    profileGeo(1.36, (s) => {
      s.moveTo(0.14, 0.61); s.quadraticCurveTo(-0.35, 0.74, -0.76, 0.62);
      s.lineTo(-0.72, 0.56); s.lineTo(0.1, 0.56); s.closePath();
    }, 0.032),
    boxGeo(0.66, 0.1, 1.32, 0, 0.23, 1.18, 0.05),
    boxGeo(1.84, 0.065, 0.32, 0, 0.4, -2.1, 0.28),
  ]));
  bodyGroup.add(paintMesh);

  // Recessed tinted ballistic glass cabin
  const glassMesh = new THREE.Mesh(profileGeo(1.3, (s) => {
    s.moveTo(0.56, 0.2); s.lineTo(0.12, 0.61);
    s.quadraticCurveTo(-0.35, 0.69, -0.74, 0.61); s.lineTo(-1.58, 0.21); s.closePath();
  }, 0.025), mats.glass);
  bodyGroup.add(glassMesh);

  // Dark wheel-well cavities, armored flares, louvers, splitter & rear diffuser
  const wells = [boxGeo(1.56, 0.08, 4.1, 0, -0.37, 0)];
  const dark = [
    ...buildFrontSplitter({ width: 2.02, y: -0.32, z: 2.18, depth: 0.36, mats }),
    ...buildRearDiffuser({ width: 1.72, y: -0.31, z: -2.14, fins: 5, mats }),
    boxGeo(1.66, 0.32, 0.08, 0, -0.09, 2.25),
    boxGeo(0.11, 0.12, 1.78, -0.96, -0.34, 0),
    boxGeo(0.11, 0.12, 1.78, 0.96, -0.34, 0),
  ];
  const steel = [];

  for (const x of [-0.96, 0.96]) {
    const sx = Math.sign(x);
    for (const z of [-1.36, 1.38]) {
      dark.push(new THREE.TorusGeometry(0.51, 0.1, 10, 22, Math.PI).scale(1.15, 1, 1.85).rotateY(Math.PI / 2).translate(x, -0.34, z));
      wells.push(new THREE.CylinderGeometry(0.49, 0.49, 0.48, 18, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(sx * 0.78, -0.33, z));
      wells.push(boxGeo(0.05, 0.62, 1.0, sx * 0.58, -0.22, z));
      for (let i = 0; i <= 5; i++) {
        const a = (i / 5) * Math.PI;
        steel.push(cylGeo(0.022, 0.022, 0.06, x + sx * 0.1, -0.34 + Math.sin(a) * 0.55, z + Math.cos(a) * 0.55, 'x', 6));
      }
    }
    // Thick riveted window armor frames
    dark.push(
      boxGeo(0.09, 0.085, 0.68, sx * 0.71, 0.41, 0.34, 0.74),
      boxGeo(0.09, 0.08, 1.62, sx * 0.71, 0.24, -0.5),
      boxGeo(0.09, 0.44, 0.09, sx * 0.71, 0.43, -0.42),
    );
    for (let z = -1.25; z <= 0.48; z += 0.16) {
      steel.push(cylGeo(0.022, 0.022, 0.065, sx * 0.755, 0.24, z, 'x', 6));
    }
  }
  // Hood louvers
  for (const hx of [-0.21, 0.21]) {
    dark.push(boxGeo(0.24, 0.024, 0.54, hx, 0.29, 1.2, 0.05));
    for (let i = 0; i < 6; i++) steel.push(boxGeo(0.23, 0.018, 0.028, hx, 0.305, 1.0 + i * 0.085));
  }
  // Rear window louvers
  for (let i = 0; i < 4; i++) dark.push(boxGeo(1.26, 0.025, 0.12, 0, 0.52 - i * 0.08, -0.82 - i * 0.18, -0.18));

  addMerged(wells, mats.wellLiner, bodyGroup, { castShadow: false });
  addMerged(dark, mats.matteDark, bodyGroup);
  addMerged(steel, mats.steel, bodyGroup);

  // Quad recessed projector headlights & taillights
  for (const hx of [-0.66, -0.46, 0.46, 0.66]) {
    bodyGroup.add(buildRecessedLight({ w: 0.14, h: 0.12, pos: [hx, -0.07, 2.27], mats }));
  }
  for (const tx of [-0.56, 0.56]) {
    bodyGroup.add(buildRecessedLight({ w: 0.52, h: 0.09, pos: [tx, 0.14, -2.23], rotY: Math.PI, mats, isRear: true }));
  }
  bodyGroup.add(buildRecessedLight({ w: 0.22, h: 0.07, pos: [0, 0.12, -2.23], rotY: Math.PI, mats, isReverse: true }));

  // Side accent trim strips
  addMerged([
    boxGeo(0.035, 0.045, 1.64, -0.96, -0.23, 0),
    boxGeo(0.035, 0.045, 1.64, 0.96, -0.23, 0),
  ], mats.accentMat, bodyGroup);

  // Twin rear-deck jet turbines
  const thrusters = [{ x: -0.36, y: 0.42, z: -2.28 }, { x: 0.36, y: 0.42, z: -2.28 }];
  for (const t of thrusters) {
    bodyGroup.add(buildJetTurbine({ pos: [t.x, t.y, t.z + 0.3], radius: 0.18, length: 0.68, mats }));
  }
  bodyGroup.add(buildGTWing({ width: 1.88, y: 0.36, z: -2.08, height: 0.28, mats, paintMat: paintMesh.material }));

  const wheelSpecs = [
    { name: 'FL', x: -1.0, y: -0.32, z: 1.38, radius: 0.402, width: 0.36 },
    { name: 'FR', x: 1.0, y: -0.32, z: 1.38, radius: 0.402, width: 0.36 },
    { name: 'RL', x: -1.02, y: -0.32, z: -1.36, radius: 0.402, width: 0.39 },
    { name: 'RR', x: 1.02, y: -0.32, z: -1.36, radius: 0.402, width: 0.39 },
  ];

  return finalizeArsenalRig({
    id: 'terminator', root, bodyGroup, paintableMeshes: [paintMesh], wheelSpecs, thrusters, mats, config,
  });
}
