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
 * INTERCEPTOR — Ultra-Low Cyber-Wedge Supercar.
 * Razor-flat 80s hypercar wedge, wide front air dam, recessed slit LEDs, side scoop intakes,
 * louvered rear decklid over glowing core, full-width cyber taillight bar & twin central thrusters.
 */
export function buildInterceptor(config = {}) {
  const mats = initRigMaterials(config);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const wedge = profileGeo(1.98, (s) => {
    s.moveTo(-2.22, -0.24); s.lineTo(-1.82, -0.34);
    s.absarc(-1.32, -0.34, 0.44, Math.PI, 0, true);
    s.lineTo(0.96, -0.34); s.absarc(1.4, -0.34, 0.42, Math.PI, 0, true);
    s.lineTo(2.26, -0.26); s.lineTo(2.26, -0.02);
    s.lineTo(0.76, 0.2); s.lineTo(-0.34, 0.46);
    s.lineTo(-2.22, 0.26); s.closePath();
  }, 0.055);

  const paintMesh = new THREE.Mesh(mergeParts([
    wedge,
    boxGeo(1.92, 0.06, 0.26, 0, 0.34, -2.06, 0.22),
  ]));
  bodyGroup.add(paintMesh);

  const glassMesh = new THREE.Mesh(profileGeo(1.46, (s) => {
    s.moveTo(0.84, 0.19); s.lineTo(-0.18, 0.48); s.lineTo(-0.96, 0.42); s.lineTo(-1.32, 0.24); s.closePath();
  }, 0.025), mats.glass);
  bodyGroup.add(glassMesh);

  const dark = [
    ...buildFrontSplitter({ width: 2.12, y: -0.3, z: 2.22, depth: 0.32, mats }),
    ...buildRearDiffuser({ width: 1.88, y: -0.29, z: -2.14, fins: 6, mats }),
    boxGeo(1.86, 0.18, 0.08, 0, -0.14, 2.24),
  ];
  const wells = [boxGeo(1.7, 0.07, 4.15, 0, -0.34, 0)];
  for (const sx of [-1, 1]) {
    dark.push(boxGeo(0.24, 0.22, 0.72, sx * 0.94, 0.0, -0.25)); // deep cyber side scoop
    for (const z of [-1.32, 1.4]) {
      wells.push(boxGeo(0.45, 0.56, 0.92, sx * 0.76, -0.2, z));
    }
  }
  // Louvered rear decklid over glowing engine core
  for (let i = 0; i < 6; i++) {
    dark.push(boxGeo(1.18, 0.025, 0.12, 0, 0.38 - i * 0.025, -1.02 - i * 0.16, -0.18));
  }
  const core = new THREE.Mesh(boxGeo(0.92, 0.08, 0.85, 0, 0.26, -1.42), mats.accentMat);
  bodyGroup.add(core);

  addMerged(wells, mats.wellLiner, bodyGroup, { castShadow: false });
  addMerged(dark, mats.matteDark, bodyGroup);

  // Recessed slit LED headlights & full-width cyber taillight bar
  for (const hx of [-0.62, 0.62]) {
    bodyGroup.add(buildRecessedLight({ w: 0.44, h: 0.06, pos: [hx, -0.02, 2.27], mats }));
  }
  bodyGroup.add(buildRecessedLight({ w: 1.72, h: 0.065, pos: [0, 0.12, -2.23], rotY: Math.PI, mats, isRear: true }));

  addMerged([
    boxGeo(0.03, 0.04, 1.9, -1.0, -0.24, 0.04),
    boxGeo(0.03, 0.04, 1.9, 1.0, -0.24, 0.04),
  ], mats.accentMat, bodyGroup);

  const thrusters = [{ x: -0.28, y: 0.0, z: -2.28 }, { x: 0.28, y: 0.0, z: -2.28 }];
  for (const t of thrusters) {
    bodyGroup.add(buildJetTurbine({ pos: [t.x, t.y, t.z + 0.26], radius: 0.155, length: 0.56, mats }));
  }

  const wheelSpecs = [
    { name: 'FL', x: -1.02, y: -0.34, z: 1.4, radius: 0.38, width: 0.36 },
    { name: 'FR', x: 1.02, y: -0.34, z: 1.4, radius: 0.38, width: 0.36 },
    { name: 'RL', x: -1.04, y: -0.34, z: -1.32, radius: 0.4, width: 0.42 },
    { name: 'RR', x: 1.04, y: -0.34, z: -1.32, radius: 0.4, width: 0.42 },
  ];

  return finalizeArsenalRig({
    id: 'interceptor', root, bodyGroup, paintableMeshes: [paintMesh], wheelSpecs, thrusters, mats, config,
  });
}
