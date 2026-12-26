import * as THREE from 'three';
import {
  addMerged,
  boxGeo,
  buildGTWing,
  buildJetTurbine,
  buildRecessedLight,
  buildWishboneSuspension,
  mergeParts,
  profileGeo,
} from '../CarPartsLibrary.js';
import { finalizeArsenalRig, initRigMaterials } from '../rigHelper.js';

/**
 * VALKYRIE — Formula Hyper-Prototype.
 * Long tapered needle-nose with wide multi-element front wing, exposed open-wheel wishbones,
 * sculpted aero sidepods, fighter-jet bubble cockpit canopy & sleek twin rear jet nacelles.
 */
export function buildValkyrie(config = {}) {
  const mats = initRigMaterials(config);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Tapered needle-nose monocoque tub
  const nose = profileGeo(0.68, (s) => {
    s.moveTo(-1.92, -0.24); s.lineTo(2.14, -0.26);
    s.lineTo(2.26, -0.16); s.lineTo(0.84, 0.14);
    s.lineTo(-0.3, 0.36); s.lineTo(-1.68, 0.42);
    s.lineTo(-2.12, 0.18); s.closePath();
  }, 0.05);

  const sidepodL = profileGeo(0.54, (s) => {
    s.moveTo(-1.3, -0.24); s.lineTo(0.45, -0.24); s.lineTo(0.18, 0.12); s.lineTo(-1.26, 0.24); s.closePath();
  }, 0.05);
  sidepodL.translate(-0.66, 0, -0.15);
  const sidepodR = sidepodL.clone().translate(1.32, 0, 0);

  const paintMesh = new THREE.Mesh(mergeParts([
    nose, sidepodL, sidepodR,
    boxGeo(1.98, 0.04, 0.44, 0, -0.24, 2.08), // wide front aero wing main plane
    boxGeo(0.06, 0.34, 1.3, 0, 0.48, -1.2), // shark fin stabilizer
  ]));
  bodyGroup.add(paintMesh);

  // Sleek fighter-jet bubble cockpit canopy
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 22, 16).scale(0.95, 0.72, 2.25).translate(0, 0.26, -0.15),
    mats.glass,
  );
  bodyGroup.add(canopy);

  // Exposed open-wheel wishbones & coilovers
  for (const sx of [-1, 1]) {
    bodyGroup.add(buildWishboneSuspension({ startX: 0.3, endX: 0.96, hubY: -0.28, z: 1.48, mats }));
    bodyGroup.add(buildWishboneSuspension({ startX: 0.38, endX: 1.0, hubY: -0.26, z: -1.36, mats }));
  }

  // Multi-element front wing endplates, carbon intake ducts & aero trim
  const dark = [
    boxGeo(2.04, 0.04, 0.22, 0, -0.14, 2.02, 0.22), // upper front flap
    boxGeo(0.04, 0.22, 0.56, -1.0, -0.18, 2.06),
    boxGeo(0.04, 0.22, 0.56, 1.0, -0.18, 2.06),
    boxGeo(0.32, 0.22, 0.1, -0.66, -0.02, 0.26), // sidepod radiator intake
    boxGeo(0.32, 0.22, 0.1, 0.66, -0.02, 0.26),
    boxGeo(1.12, 0.06, 3.8, 0, -0.32, 0), // carbon floor plank
  ];
  addMerged(dark, mats.matteDark, bodyGroup);
  addMerged([
    boxGeo(0.04, 0.04, 1.65, -0.92, -0.16, -0.18),
    boxGeo(0.04, 0.04, 1.65, 0.92, -0.16, -0.18),
    boxGeo(1.98, 0.025, 0.05, 0, -0.2, 2.26),
  ], mats.accentMat, bodyGroup);

  bodyGroup.add(buildRecessedLight({ w: 0.38, h: 0.055, pos: [0, -0.1, 2.22], mats }));
  bodyGroup.add(buildRecessedLight({ w: 0.42, h: 0.08, pos: [0, 0.02, -2.14], rotY: Math.PI, mats, isRear: true }));

  // Sleek twin rear jet nacelles & low Formula wing
  const thrusters = [{ x: -0.42, y: 0.14, z: -2.28 }, { x: 0.42, y: 0.14, z: -2.28 }];
  for (const t of thrusters) {
    bodyGroup.add(buildJetTurbine({ pos: [t.x, t.y, t.z + 0.3], radius: 0.155, length: 0.72, mats }));
  }
  bodyGroup.add(buildGTWing({ width: 1.98, y: 0.24, z: -1.98, height: 0.38, mats, paintMat: paintMesh.material }));

  const wheelSpecs = [
    { name: 'FL', x: -1.04, y: -0.28, z: 1.48, radius: 0.36, width: 0.34 },
    { name: 'FR', x: 1.04, y: -0.28, z: 1.48, radius: 0.36, width: 0.34 },
    { name: 'RL', x: -1.06, y: -0.26, z: -1.36, radius: 0.41, width: 0.44 },
    { name: 'RR', x: 1.06, y: -0.26, z: -1.36, radius: 0.41, width: 0.44 },
  ];

  return finalizeArsenalRig({
    id: 'valkyrie', root, bodyGroup, paintableMeshes: [paintMesh], wheelSpecs, thrusters, mats, config,
  });
}
