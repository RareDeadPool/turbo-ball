import * as THREE from 'three';
import {
  addMerged,
  boxGeo,
  buildJetTurbine,
  buildRecessedLight,
  cylGeo,
  mergeParts,
  profileGeo,
} from '../CarPartsLibrary.js';
import { finalizeArsenalRig, initRigMaterials } from '../rigHelper.js';

/**
 * JUGGERNAUT — Heavy Armored Tactical Van (APC).
 * Imposing chamfered boxy body, heavy bull-bar grille guard, stacked quad LED headlights,
 * bolted armor side doors, rooftop wing, oversized flared arches & twin heavy rear boosters.
 */
export function buildJuggernaut(config = {}) {
  const mats = initRigMaterials(config);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const vanHull = profileGeo(1.94, (s) => {
    s.moveTo(-2.14, -0.32); s.lineTo(-1.82, -0.36);
    s.absarc(-1.3, -0.36, 0.52, Math.PI, 0, true);
    s.lineTo(0.86, -0.36); s.absarc(1.38, -0.36, 0.52, Math.PI, 0, true);
    s.lineTo(2.14, -0.32); s.lineTo(2.18, 0.34);
    s.lineTo(1.34, 0.52); s.lineTo(0.76, 1.02);
    s.lineTo(-1.98, 1.06); s.lineTo(-2.18, 0.62); s.closePath();
  }, 0.075);

  const paintMesh = new THREE.Mesh(mergeParts([
    vanHull,
    boxGeo(1.88, 0.09, 0.42, 0, 1.14, -1.96, 0.24), // rooftop wing
  ]));
  bodyGroup.add(paintMesh);

  // Recessed armored windshield & narrow side slits
  const glassMesh = new THREE.Mesh(mergeParts([
    boxGeo(1.56, 0.38, 0.08, 0, 0.76, 1.06, -0.68),
    boxGeo(0.06, 0.26, 0.88, -0.96, 0.76, 0.38),
    boxGeo(0.06, 0.26, 0.88, 0.96, 0.76, 0.38),
  ]), mats.glass);
  bodyGroup.add(glassMesh);

  // Heavy bull-bar guard, roof rails, side bolts & oversized wheel flares
  const steel = [
    boxGeo(1.92, 0.14, 0.2, 0, -0.24, 2.24),
    boxGeo(1.82, 0.1, 0.14, 0, 0.24, 2.24),
    boxGeo(0.08, 0.58, 0.12, -0.58, 0.0, 2.26),
    boxGeo(0.08, 0.58, 0.12, 0.58, 0.0, 2.26),
    // Rooftop armored rack rails
    boxGeo(0.07, 0.09, 2.38, -0.78, 1.1, -0.58),
    boxGeo(0.07, 0.09, 2.38, 0.78, 1.1, -0.58),
    // Rooftop wing struts
    boxGeo(0.08, 0.18, 0.26, -0.68, 1.06, -1.92),
    boxGeo(0.08, 0.18, 0.26, 0.68, 1.06, -1.92),
  ];
  const dark = [
    boxGeo(1.42, 0.34, 0.08, 0, 0.06, 2.18),
    boxGeo(1.98, 0.16, 0.22, 0, -0.32, -2.14),
  ];
  const wells = [boxGeo(1.62, 0.08, 4.0, 0, -0.37, 0)];
  for (const sx of [-1, 1]) {
    for (const z of [-1.3, 1.38]) {
      dark.push(new THREE.TorusGeometry(0.54, 0.12, 10, 20, Math.PI).scale(1.18, 1, 1.85).rotateY(Math.PI / 2).translate(sx * 0.96, -0.36, z));
      wells.push(boxGeo(0.46, 0.64, 1.04, sx * 0.72, -0.2, z));
    }
    // Armor door seam plates & bolts
    for (let z = -1.6; z <= 0.6; z += 0.36) {
      steel.push(cylGeo(0.028, 0.028, 0.06, sx * 0.98, 0.44, z, 'x', 6));
      steel.push(cylGeo(0.028, 0.028, 0.06, sx * 0.98, -0.04, z, 'x', 6));
    }
  }
  addMerged(wells, mats.wellLiner, bodyGroup, { castShadow: false });
  addMerged(dark, mats.matteDark, bodyGroup);
  addMerged(steel, mats.steel, bodyGroup);

  // Stacked quad LED headlights & rear armored taillights
  for (const hx of [-0.74, 0.74]) {
    bodyGroup.add(buildRecessedLight({ w: 0.22, h: 0.11, pos: [hx, 0.18, 2.21], mats }));
    bodyGroup.add(buildRecessedLight({ w: 0.22, h: 0.11, pos: [hx, 0.02, 2.21], mats }));
  }
  for (const tx of [-0.72, 0.72]) {
    bodyGroup.add(buildRecessedLight({ w: 0.26, h: 0.26, pos: [tx, 0.22, -2.17], rotY: Math.PI, mats, isRear: true }));
  }
  addMerged([
    boxGeo(0.04, 0.055, 1.56, -1.0, -0.24, 0.04),
    boxGeo(0.04, 0.055, 1.56, 1.0, -0.24, 0.04),
  ], mats.accentMat, bodyGroup);

  // Massive twin heavy-duty rear boosters
  const thrusters = [{ x: -0.44, y: 0.04, z: -2.3 }, { x: 0.44, y: 0.04, z: -2.3 }];
  for (const t of thrusters) {
    bodyGroup.add(buildJetTurbine({ pos: [t.x, t.y, t.z + 0.3], radius: 0.24, length: 0.72, mats }));
  }

  const wheelSpecs = [
    { name: 'FL', x: -1.04, y: -0.34, z: 1.38, radius: 0.45, width: 0.4 },
    { name: 'FR', x: 1.04, y: -0.34, z: 1.38, radius: 0.45, width: 0.4 },
    { name: 'RL', x: -1.06, y: -0.34, z: -1.3, radius: 0.47, width: 0.44 },
    { name: 'RR', x: 1.06, y: -0.34, z: -1.3, radius: 0.47, width: 0.44 },
  ];

  return finalizeArsenalRig({
    id: 'juggernaut', root, bodyGroup, paintableMeshes: [paintMesh], wheelSpecs, thrusters, mats, config,
  });
}
