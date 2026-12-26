import * as THREE from 'three';
import {
  addMerged,
  boxGeo,
  buildFrontSplitter,
  buildJetTurbine,
  buildRearDiffuser,
  buildRecessedLight,
  mergeParts,
  profileGeo,
} from '../CarPartsLibrary.js';
import { finalizeArsenalRig, initRigMaterials } from '../rigHelper.js';

/**
 * PHANTOM — Wide-Haunch Futuristic Street Coupe.
 * Dramatic sculpted pontoon fenders, sharp split front carbon splitter, sweeping curved glass
 * canopy, side aero vents, split dual-fin rear spoiler & twin recessed afterburners.
 */
export function buildPhantom(config = {}) {
  const mats = initRigMaterials(config);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const coreBody = profileGeo(1.68, (s) => {
    s.moveTo(-2.2, -0.26); s.lineTo(2.16, -0.3);
    s.quadraticCurveTo(2.28, -0.1, 2.2, 0.08);
    s.quadraticCurveTo(1.22, 0.28, 0.58, 0.34);
    s.lineTo(-0.32, 0.54); s.lineTo(-1.86, 0.32);
    s.lineTo(-2.24, 0.14); s.closePath();
  }, 0.07);

  // Sculpted wide pontoon fenders flanking nose & rear haunches!
  const pontoonL = profileGeo(0.42, (s) => {
    s.moveTo(-2.0, -0.26); s.absarc(-1.34, -0.28, 0.48, Math.PI, 0, true);
    s.lineTo(0.92, -0.3); s.absarc(1.38, -0.28, 0.48, Math.PI, 0, true);
    s.lineTo(2.06, -0.24); s.quadraticCurveTo(1.4, 0.26, 0.72, 0.16);
    s.lineTo(-0.42, 0.12); s.quadraticCurveTo(-1.34, 0.34, -2.04, 0.18); s.closePath();
  }, 0.06);
  pontoonL.translate(-0.88, 0, 0);
  const pontoonR = pontoonL.clone().translate(1.76, 0, 0);

  // Split dual-fin rear aero spoiler wings
  const paintMesh = new THREE.Mesh(mergeParts([
    coreBody, pontoonL, pontoonR,
    boxGeo(0.64, 0.055, 0.32, -0.58, 0.52, -2.02, 0.22, 0, -0.12),
    boxGeo(0.64, 0.055, 0.32, 0.58, 0.52, -2.02, 0.22, 0, 0.12),
  ]));
  bodyGroup.add(paintMesh);

  const glassMesh = new THREE.Mesh(profileGeo(1.24, (s) => {
    s.moveTo(0.76, 0.28); s.quadraticCurveTo(-0.08, 0.62, -0.88, 0.48);
    s.lineTo(-1.46, 0.26); s.closePath();
  }, 0.03), mats.glass);
  bodyGroup.add(glassMesh);

  const dark = [
    ...buildFrontSplitter({ width: 2.1, y: -0.32, z: 2.18, depth: 0.38, mats }),
    ...buildRearDiffuser({ width: 1.84, y: -0.3, z: -2.14, fins: 6, mats }),
    // Split fin wing pylons
    boxGeo(0.06, 0.26, 0.24, -0.58, 0.4, -1.96),
    boxGeo(0.06, 0.26, 0.24, 0.58, 0.4, -1.96),
    boxGeo(0.06, 0.24, 0.4, -0.92, 0.52, -2.02),
    boxGeo(0.06, 0.24, 0.4, 0.92, 0.52, -2.02),
  ];
  const wells = [boxGeo(1.74, 0.07, 4.05, 0, -0.35, 0)];
  for (const sx of [-1, 1]) {
    dark.push(boxGeo(0.14, 0.24, 0.72, sx * 0.98, 0.0, -0.18)); // side aero vent
    for (const z of [-1.34, 1.38]) wells.push(boxGeo(0.46, 0.6, 0.98, sx * 0.78, -0.2, z));
  }
  addMerged(wells, mats.wellLiner, bodyGroup, { castShadow: false });
  addMerged(dark, mats.matteDark, bodyGroup);

  addMerged([
    boxGeo(0.03, 0.045, 1.72, -1.08, -0.2, 0.0),
    boxGeo(0.03, 0.045, 1.72, 1.08, -0.2, 0.0),
  ], mats.accentMat, bodyGroup);

  for (const hx of [-0.74, 0.74]) {
    bodyGroup.add(buildRecessedLight({ w: 0.36, h: 0.08, pos: [hx, 0.02, 2.22], mats }));
  }
  for (const tx of [-0.64, 0.64]) {
    bodyGroup.add(buildRecessedLight({ w: 0.42, h: 0.08, pos: [tx, 0.12, -2.22], rotY: Math.PI, mats, isRear: true }));
  }

  const thrusters = [{ x: -0.34, y: 0.04, z: -2.28 }, { x: 0.34, y: 0.04, z: -2.28 }];
  for (const t of thrusters) {
    bodyGroup.add(buildJetTurbine({ pos: [t.x, t.y, t.z + 0.26], radius: 0.18, length: 0.62, mats }));
  }

  const wheelSpecs = [
    { name: 'FL', x: -1.04, y: -0.32, z: 1.38, radius: 0.4, width: 0.36 },
    { name: 'FR', x: 1.04, y: -0.32, z: 1.38, radius: 0.4, width: 0.36 },
    { name: 'RL', x: -1.06, y: -0.32, z: -1.34, radius: 0.43, width: 0.42 },
    { name: 'RR', x: 1.06, y: -0.32, z: -1.34, radius: 0.43, width: 0.42 },
  ];

  return finalizeArsenalRig({
    id: 'phantom', root, bodyGroup, paintableMeshes: [paintMesh], wheelSpecs, thrusters, mats, config,
  });
}
