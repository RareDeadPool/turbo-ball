import * as THREE from 'three';
import {
  addMerged,
  boxGeo,
  buildJetTurbine,
  buildRecessedLight,
  buildV8Engine,
  cylGeo,
  mergeParts,
  profileGeo,
} from '../CarPartsLibrary.js';
import { finalizeArsenalRig, initRigMaterials } from '../rigHelper.js';

/**
 * HELLFIRE — Exposed-Engine Hot Rod.
 * Classic chopped-roof cab, vertical chrome-slatted radiator grille + round pod headlights,
 * fully exposed massive V8 + supercharger blower + sweeping curved chrome side exhaust headers,
 * narrow front tires & huge wide rear drag slicks!
 */
export function buildHellfire(config = {}) {
  const mats = initRigMaterials(config);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Chopped-roof hot rod rear cab + frame rails stretching forward around open engine bay
  const cab = profileGeo(1.52, (s) => {
    s.moveTo(-2.0, -0.32); s.lineTo(0.28, -0.32);
    s.lineTo(0.28, 0.24); s.lineTo(0.06, 0.68);
    s.quadraticCurveTo(-0.55, 0.78, -1.2, 0.68);
    s.lineTo(-1.46, 0.28); s.lineTo(-2.06, 0.16); s.closePath();
  }, 0.065);

  const paintMesh = new THREE.Mesh(mergeParts([
    cab,
    // Sculpted rear teardrop fender haunches over massive drag slicks
    profileGeo(0.38, (s) => {
      s.absarc(-1.26, -0.22, 0.56, Math.PI, 0, true); s.closePath();
    }, 0.045).translate(-0.84, 0, 0),
    profileGeo(0.38, (s) => {
      s.absarc(-1.26, -0.22, 0.56, Math.PI, 0, true); s.closePath();
    }, 0.045).translate(0.84, 0, 0),
  ]));
  bodyGroup.add(paintMesh);

  // Chopped tinted windshield & side windows
  const glassMesh = new THREE.Mesh(profileGeo(1.4, (s) => {
    s.moveTo(0.24, 0.28); s.lineTo(0.04, 0.64); s.lineTo(-1.12, 0.64); s.lineTo(-1.28, 0.3); s.closePath();
  }, 0.02), mats.glass);
  bodyGroup.add(glassMesh);

  // Exposed chassis rails, vertical chrome-slatted radiator shell & round pod headlights
  const chrome = [
    boxGeo(0.76, 0.68, 0.18, 0, 0.02, 2.04), // radiator shell surround
  ];
  for (let i = -3; i <= 3; i++) {
    chrome.push(boxGeo(0.028, 0.56, 0.06, i * 0.09, 0.02, 2.13)); // vertical radiator slats
  }
  const dark = [
    boxGeo(0.62, 0.56, 0.12, 0, 0.02, 2.08),
    boxGeo(0.14, 0.16, 3.8, -0.44, -0.28, 0.1),
    boxGeo(0.14, 0.16, 3.8, 0.44, -0.28, 0.1),
  ];
  addMerged(dark, mats.matteDark, bodyGroup);
  addMerged(chrome, mats.chrome, bodyGroup);

  // Round pod headlights perched outside the radiator shell!
  for (const hx of [-0.62, 0.62]) {
    bodyGroup.add(new THREE.Mesh(cylGeo(0.15, 0.15, 0.16, hx, 0.08, 1.88, 'z', 18), mats.chrome));
    bodyGroup.add(new THREE.Mesh(cylGeo(0.115, 0.115, 0.04, hx, 0.08, 1.97, 'z', 16), mats.headlightMat));
  }
  for (const tx of [-0.52, 0.52]) {
    bodyGroup.add(buildRecessedLight({ w: 0.24, h: 0.1, pos: [tx, 0.0, -2.06], rotY: Math.PI, mats, isRear: true }));
  }

  // Massive open-bay V8 engine + supercharger blower + sweeping curved chrome side exhaust headers!
  bodyGroup.add(buildV8Engine({ pos: [0, 0.08, 1.05], scale: 1.24, mats, blower: true, headers: true }));

  addMerged([
    boxGeo(0.04, 0.05, 1.4, -0.78, -0.24, -0.5),
    boxGeo(0.04, 0.05, 1.4, 0.78, -0.24, -0.5),
  ], mats.accentMat, bodyGroup);

  const thrusters = [{ x: -0.32, y: -0.06, z: -2.14 }, { x: 0.32, y: -0.06, z: -2.14 }];
  for (const t of thrusters) {
    bodyGroup.add(buildJetTurbine({ pos: [t.x, t.y, t.z + 0.28], radius: 0.175, length: 0.6, mats }));
  }

  // Narrow classic front wheels + huge wide rear drag slicks!
  const wheelSpecs = [
    { name: 'FL', x: -0.88, y: -0.32, z: 1.62, radius: 0.34, width: 0.22 },
    { name: 'FR', x: 0.88, y: -0.32, z: 1.62, radius: 0.34, width: 0.22 },
    { name: 'RL', x: -1.04, y: -0.18, z: -1.26, radius: 0.5, width: 0.52 },
    { name: 'RR', x: 1.04, y: -0.18, z: -1.26, radius: 0.5, width: 0.52 },
  ];

  return finalizeArsenalRig({
    id: 'hellfire', root, bodyGroup, paintableMeshes: [paintMesh], wheelSpecs, thrusters, mats, config,
  });
}
