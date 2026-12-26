import * as THREE from 'three';
import {
  addMerged,
  boxGeo,
  buildGTWing,
  buildJetTurbine,
  buildRecessedLight,
  buildV8Engine,
  buildWishboneSuspension,
  cylGeo,
  mergeParts,
  profileGeo,
} from '../CarPartsLibrary.js';
import { finalizeArsenalRig, initRigMaterials } from '../rigHelper.js';

/**
 * APEX-X — Agile Open-Wheel Stunt Buggy.
 * Forward-leaning wedge nose with front bull-bumper, exposed front & rear wishbone coilover
 * suspension, sculpted side pods, dark slanted windshield, exposed rear V8 + tall GT wing.
 */
export function buildApexX(config = {}) {
  const mats = initRigMaterials(config);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const hull = profileGeo(1.18, (s) => {
    s.moveTo(-1.82, -0.2); s.lineTo(1.86, -0.24);
    s.lineTo(2.12, -0.06); s.lineTo(1.22, 0.24);
    s.lineTo(0.2, 0.56); s.lineTo(-0.76, 0.62);
    s.lineTo(-1.58, 0.36); s.lineTo(-1.98, 0.08); s.closePath();
  }, 0.06);

  const leftPod = profileGeo(0.38, (s) => {
    s.moveTo(-1.1, -0.24); s.lineTo(0.85, -0.22); s.lineTo(0.45, 0.16); s.lineTo(-1.05, 0.24); s.closePath();
  }, 0.045);
  leftPod.translate(-0.74, 0, -0.08);
  const rightPod = leftPod.clone().translate(1.48, 0, 0);

  const paintMesh = new THREE.Mesh(mergeParts([hull, leftPod, rightPod]));
  bodyGroup.add(paintMesh);

  const glassMesh = new THREE.Mesh(profileGeo(1.04, (s) => {
    s.moveTo(0.92, 0.22); s.lineTo(0.18, 0.58); s.lineTo(-0.56, 0.58); s.lineTo(-0.62, 0.28); s.closePath();
  }, 0.03), mats.glass);
  bodyGroup.add(glassMesh);

  // Exposed double-wishbone coilover suspension at all 4 corners!
  for (const sx of [-1, 1]) {
    bodyGroup.add(buildWishboneSuspension({ startX: 0.45, endX: 0.96, hubY: -0.26, z: 1.44, mats }));
    bodyGroup.add(buildWishboneSuspension({ startX: 0.48, endX: 1.0, hubY: -0.22, z: -1.32, mats }));
  }

  // Front tubular bull-bumper & roof scoop
  const steel = [
    boxGeo(1.02, 0.08, 0.12, 0, -0.24, 2.2),
    cylGeo(0.035, 0.035, 0.52, -0.34, -0.06, 2.12, 'y', 8),
    cylGeo(0.035, 0.035, 0.52, 0.34, -0.06, 2.12, 'y', 8),
    boxGeo(0.76, 0.06, 0.08, 0, 0.16, 2.02),
    boxGeo(0.05, 0.18, 0.68, -0.78, 0.08, 0.08, 0, 0.25),
    boxGeo(0.05, 0.18, 0.68, 0.78, 0.08, 0.08, 0, -0.25),
  ];
  const dark = [
    boxGeo(1.08, 0.08, 3.6, 0, -0.3, 0),
    boxGeo(0.46, 0.14, 0.52, 0, 0.64, -0.36), // roof air intake
  ];
  addMerged(steel, mats.steel, bodyGroup);
  addMerged(dark, mats.matteDark, bodyGroup);
  addMerged([
    boxGeo(0.04, 0.05, 1.38, -0.92, -0.06, -0.08),
    boxGeo(0.04, 0.05, 1.38, 0.92, -0.06, -0.08),
  ], mats.accentMat, bodyGroup);

  // Exposed rear V8 engine + twin angled exhaust turbines
  bodyGroup.add(buildV8Engine({ pos: [0, 0.26, -1.18], scale: 0.92, mats, blower: false, headers: true }));
  const thrusters = [{ x: -0.34, y: 0.28, z: -2.14 }, { x: 0.34, y: 0.28, z: -2.14 }];
  for (const t of thrusters) {
    bodyGroup.add(buildJetTurbine({ pos: [t.x, t.y, t.z + 0.28], radius: 0.165, length: 0.6, mats }));
  }

  for (const hx of [-0.34, 0.34]) {
    bodyGroup.add(buildRecessedLight({ w: 0.22, h: 0.1, pos: [hx, 0.0, 2.08], mats }));
  }
  for (const tx of [-0.42, 0.42]) {
    bodyGroup.add(buildRecessedLight({ w: 0.26, h: 0.08, pos: [tx, 0.04, -1.96], rotY: Math.PI, mats, isRear: true }));
  }

  // Tall aggressive stunt GT rear wing
  bodyGroup.add(buildGTWing({ width: 1.94, y: 0.34, z: -1.86, height: 0.62, mats }));

  const wheelSpecs = [
    { name: 'FL', x: -1.04, y: -0.26, z: 1.44, radius: 0.38, width: 0.34 },
    { name: 'FR', x: 1.04, y: -0.26, z: 1.44, radius: 0.38, width: 0.34 },
    { name: 'RL', x: -1.08, y: -0.22, z: -1.32, radius: 0.47, width: 0.44 },
    { name: 'RR', x: 1.08, y: -0.22, z: -1.32, radius: 0.47, width: 0.44 },
  ];

  return finalizeArsenalRig({
    id: 'apex-x', root, bodyGroup, paintableMeshes: [paintMesh], wheelSpecs, thrusters, mats, config,
  });
}
