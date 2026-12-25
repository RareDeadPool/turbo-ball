import * as THREE from 'three';
import { createTireTreadPBR, createBrushedMetalPBR } from '../scene/PBRTextures.js';

/**
 * Builds an original sculpted TurboBall Aero Coupe 3D model (~4.0m long x 2.0m wide x 1.38m tall).
 * Uses beveled ExtrudeGeometry side-profile lofting, airfoil wing profile, LatheGeometry deep-dish
 * tyres/rims/exhausts, curved physical glass canopy with interior cockpit, brake discs/calipers,
 * and articulated wishbone suspension links driven by live 4-wheel physics contact data.
 *
 * Orientation: +Z = forward, +Y = up, +X = left/right.
 */
let sharedAssets = null;

function getSharedCarAssets(anisotropy = 8) {
  if (sharedAssets) return sharedAssets;

  const tirePBR = createTireTreadPBR(anisotropy);
  const metalPBR = createBrushedMetalPBR(anisotropy);

  // 1. Sculpted lower & upper coupe side profile (extruded along X, rotated so profile X -> +Z).
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-1.82, -0.18); // rear diffuser base
  bodyShape.lineTo(1.78, -0.2); // flat floor underbody
  bodyShape.quadraticCurveTo(1.94, -0.18, 1.94, -0.02); // low chin bumper
  bodyShape.lineTo(1.92, 0.14); // nose face
  bodyShape.quadraticCurveTo(1.86, 0.25, 1.62, 0.29); // front hood edge
  bodyShape.quadraticCurveTo(1.05, 0.36, 0.56, 0.38); // sloped hood curve
  bodyShape.lineTo(0.24, 0.52); // cowl / beltline rise
  bodyShape.lineTo(-1.54, 0.54); // rear deck beltline
  bodyShape.quadraticCurveTo(-1.8, 0.5, -1.9, 0.32); // sculpted rear tail
  bodyShape.lineTo(-1.92, -0.04); // rear valence
  bodyShape.quadraticCurveTo(-1.9, -0.16, -1.82, -0.18);

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 1.56,
    bevelEnabled: true,
    bevelThickness: 0.2,
    bevelSize: 0.1,
    bevelSegments: 5,
    curveSegments: 14,
  });
  bodyGeo.translate(0, 0, -0.78);
  bodyGeo.rotateY(-Math.PI * 0.5); // Profile +X now faces +Z!
  bodyGeo.computeVertexNormals();

  // 2. Sculpted hood bulge & aero nose crown
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(0.55, 0.35);
  hoodShape.quadraticCurveTo(1.18, 0.41, 1.68, 0.29);
  hoodShape.lineTo(1.66, 0.24);
  hoodShape.lineTo(0.55, 0.28);
  hoodShape.closePath();
  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 0.96,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  hoodGeo.translate(0, 0, -0.48);
  hoodGeo.rotateY(-Math.PI * 0.5);
  hoodGeo.computeVertexNormals();

  // 3. Curved fastback canopy greenhouse (glass)
  const glassShape = new THREE.Shape();
  glassShape.moveTo(-1.28, 0.48);
  glassShape.lineTo(0.68, 0.37);
  glassShape.quadraticCurveTo(0.28, 0.72, -0.1, 0.76);
  glassShape.quadraticCurveTo(-0.72, 0.79, -1.28, 0.48);
  const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
    depth: 1.18,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.06,
    bevelSegments: 5,
    curveSegments: 16,
  });
  glassGeo.translate(0, 0, -0.59);
  glassGeo.rotateY(-Math.PI * 0.5);
  glassGeo.computeVertexNormals();

  // 4. Roof cap panel painted in body colour over greenhouse
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.82, 0.72);
  roofShape.quadraticCurveTo(-0.35, 0.83, 0.06, 0.74);
  roofShape.lineTo(0.02, 0.67);
  roofShape.lineTo(-0.82, 0.66);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 1.04,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.03,
    bevelSegments: 3,
  });
  roofGeo.translate(0, 0, -0.52);
  roofGeo.rotateY(-Math.PI * 0.5);
  roofGeo.computeVertexNormals();

  // 5. Cambered airfoil rear spoiler wing blade
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-0.24, 0.04);
  wingShape.quadraticCurveTo(0.0, 0.09, 0.22, -0.02);
  wingShape.quadraticCurveTo(0.0, -0.02, -0.24, 0.04);
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 3,
  });
  wingGeo.translate(0, 0, -0.86);
  wingGeo.rotateY(-Math.PI * 0.5);
  wingGeo.computeVertexNormals();

  // 6. Sculpted curved fender flare arch lip
  const archGeo = new THREE.TorusGeometry(0.455, 0.065, 10, 20, Math.PI * 1.08);
  archGeo.rotateY(Math.PI * 0.5);
  archGeo.rotateX(-0.04 * Math.PI);

  // 7. Profiled LatheGeometry rubber tire (outer r=0.39, inner bead=0.25, width=0.34)
  const tirePts = [
    new THREE.Vector2(0.245, -0.14),
    new THREE.Vector2(0.32, -0.175),
    new THREE.Vector2(0.375, -0.155),
    new THREE.Vector2(0.395, -0.1),
    new THREE.Vector2(0.395, 0.1),
    new THREE.Vector2(0.375, 0.155),
    new THREE.Vector2(0.32, 0.175),
    new THREE.Vector2(0.245, 0.14),
    new THREE.Vector2(0.245, -0.14),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 32);
  tireGeo.rotateZ(Math.PI * 0.5); // Axle along X!
  tireGeo.computeVertexNormals();

  // 8. Deep-dish machined alloy rim barrel
  const rimPts = [
    new THREE.Vector2(0.08, -0.11),
    new THREE.Vector2(0.24, -0.13),
    new THREE.Vector2(0.255, 0.125),
    new THREE.Vector2(0.225, 0.145),
    new THREE.Vector2(0.18, 0.07),
    new THREE.Vector2(0.09, 0.08),
  ];
  const rimGeo = new THREE.LatheGeometry(rimPts, 28);
  rimGeo.rotateZ(Math.PI * 0.5);
  rimGeo.computeVertexNormals();

  // 9. Fluted jet exhaust nozzle (LatheGeometry)
  const nozzlePts = [
    new THREE.Vector2(0.09, 0),
    new THREE.Vector2(0.145, 0.03),
    new THREE.Vector2(0.13, 0.22),
    new THREE.Vector2(0.15, 0.34),
    new THREE.Vector2(0.115, 0.34),
    new THREE.Vector2(0.09, 0.05),
  ];
  const nozzleGeo = new THREE.LatheGeometry(nozzlePts, 18);
  nozzleGeo.rotateX(-Math.PI * 0.5); // Opening points -Z!
  nozzleGeo.computeVertexNormals();

  // Shared materials
  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: '#1b2028',
    roughness: 0.44,
    metalness: 0.35,
    clearcoat: 0.35,
    clearcoatRoughness: 0.28,
    normalMap: metalPBR.normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#1d2026',
    roughness: 0.88,
    metalness: 0.04,
    map: tirePBR.map,
    normalMap: tirePBR.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: tirePBR.roughnessMap,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#dfe5ec',
    roughness: 0.22,
    metalness: 0.9,
    normalMap: metalPBR.normalMap,
    normalScale: new THREE.Vector2(0.16, 0.16),
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: '#737c88',
    roughness: 0.34,
    metalness: 0.86,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: '#1c2026',
    roughness: 0.82,
    metalness: 0.08,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#1b2d3e',
    roughness: 0.06,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    transparent: true,
    opacity: 0.62,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#fff8ea',
    emissive: '#fff0c8',
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: '#6b7582',
    roughness: 0.28,
    metalness: 0.88,
  });

  sharedAssets = {
    tirePBR,
    metalPBR,
    geometries: {
      bodyGeo,
      hoodGeo,
      glassGeo,
      roofGeo,
      wingGeo,
      archGeo,
      tireGeo,
      rimGeo,
      nozzleGeo,
      spokeGeo: new THREE.BoxGeometry(0.06, 0.18, 0.032),
      rotorGeo: new THREE.CylinderGeometry(0.21, 0.21, 0.035, 18),
      caliperGeo: new THREE.BoxGeometry(0.09, 0.16, 0.12),
      hubGeo: new THREE.CylinderGeometry(0.075, 0.085, 0.14, 12),
      strutGeo: new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8),
      armGeo: new THREE.BoxGeometry(0.46, 0.045, 0.12),
      flameOuterGeo: new THREE.ConeGeometry(0.18, 1.5, 12),
      flameInnerGeo: new THREE.ConeGeometry(0.095, 1.05, 10),
    },
    materials: {
      carbonMat,
      tireMat,
      rimMat,
      rotorMat,
      interiorMat,
      glassMat,
      headlightMat,
      titaniumMat,
    },
  };

  sharedAssets.geometries.rotorGeo.rotateZ(Math.PI * 0.5);
  sharedAssets.geometries.hubGeo.rotateZ(Math.PI * 0.5);
  return sharedAssets;
}

export function buildCarModel({ color = '#1b8cff', accentColor = '#4eb2ff', anisotropy = 8 } = {}) {
  const assets = getSharedCarAssets(anisotropy);
  const g = assets.geometries;
  const m = assets.materials;

  const paintMat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.24,
    metalness: 0.68,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    reflectivity: 0.9,
    normalMap: assets.metalPBR.normalMap,
    normalScale: new THREE.Vector2(0.08, 0.08),
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.4,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: '#ff2b2b',
    emissive: '#ff1f1f',
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: '#e8eef5',
    emissive: '#ffffff',
    emissiveIntensity: 0.0,
    roughness: 0.2,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.3,
    metalness: 0.55,
  });
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: '#ff9624',
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: '#fff1b8',
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'car-body-sprung';
  root.add(bodyGroup);

  // Main sculpted coupe chassis
  const bodyMesh = new THREE.Mesh(g.bodyGeo, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyGroup.add(bodyMesh);

  // Hood power bulge & recessed dark carbon intake scoop
  const hoodMesh = new THREE.Mesh(g.hoodGeo, paintMat);
  hoodMesh.castShadow = true;
  bodyGroup.add(hoodMesh);

  const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.46), m.carbonMat);
  hoodVent.position.set(0, 0.38, 1.12);
  hoodVent.rotation.x = 0.08;
  bodyGroup.add(hoodVent);

  // Dark carbon front splitter with upturned side endplate winglets
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.075, 0.52), m.carbonMat);
  splitter.position.set(0, -0.22, 1.84);
  splitter.castShadow = true;
  bodyGroup.add(splitter);
  for (const sx of [-0.96, 0.96]) {
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.36), m.carbonMat);
    endplate.position.set(sx, -0.14, 1.86);
    bodyGroup.add(endplate);
  }

  // Front recessed grille opening & horizontal intake louver
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.19, 0.1), m.interiorMat);
  grille.position.set(0, -0.05, 1.98);
  bodyGroup.add(grille);
  const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.035, 0.12), accentMat);
  grilleBar.position.set(0, -0.05, 1.99);
  bodyGroup.add(grilleBar);

  // Side skirts & sculpted intake blades
  for (const sx of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 1.86), m.carbonMat);
    skirt.position.set(sx * 0.92, -0.19, 0);
    bodyGroup.add(skirt);

    const trimLine = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 1.72), accentMat);
    trimLine.position.set(sx * 0.985, -0.12, 0);
    bodyGroup.add(trimLine);

    const sideIntake = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.42), m.interiorMat);
    sideIntake.position.set(sx * 0.92, 0.14, -0.52);
    bodyGroup.add(sideIntake);

    // Sculpted side mirror pods
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.15), paintMat);
    mirror.position.set(sx * 0.86, 0.56, 0.32);
    bodyGroup.add(mirror);
  }

  // Curved glass cockpit canopy & painted roof cap
  const canopy = new THREE.Mesh(g.glassGeo, m.glassMat);
  canopy.castShadow = true;
  bodyGroup.add(canopy);

  const roof = new THREE.Mesh(g.roofGeo, paintMat);
  roof.castShadow = true;
  bodyGroup.add(roof);

  // Visible cockpit interior (dashboard cowl, twin bucket seats, steering wheel, roll hoop)
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.2, 0.4), m.interiorMat);
  dash.position.set(0, 0.42, 0.28);
  bodyGroup.add(dash);
  for (const sx of [-0.28, 0.28]) {
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.1), m.interiorMat);
    seatBack.position.set(sx, 0.45, -0.45);
    seatBack.rotation.x = -0.22;
    bodyGroup.add(seatBack);
  }
  const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 14), m.rimMat);
  steeringWheel.position.set(-0.28, 0.52, 0.12);
  steeringWheel.rotation.x = -0.4;
  bodyGroup.add(steeringWheel);

  // Rear carbon diffuser with vertical aero strakes
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.18, 0.24), m.carbonMat);
  diffuser.position.set(0, -0.14, -1.94);
  bodyGroup.add(diffuser);
  for (const fx of [-0.62, -0.22, 0.22, 0.62]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.2, 0.28), m.carbonMat);
    fin.position.set(fx, -0.14, -1.98);
    bodyGroup.add(fin);
  }

  // Sculpted airfoil rear wing + swan-neck pylons + endplates
  for (const sx of [-0.52, 0.52]) {
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.22), m.titaniumMat);
    pylon.position.set(sx, 0.68, -1.62);
    pylon.rotation.x = -0.22;
    bodyGroup.add(pylon);
  }
  const wing = new THREE.Mesh(g.wingGeo, m.carbonMat);
  wing.position.set(0, 0.87, -1.72);
  wing.rotation.x = -0.12;
  wing.castShadow = true;
  bodyGroup.add(wing);
  for (const sx of [-0.88, 0.88]) {
    const wEnd = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.52), paintMat);
    wEnd.position.set(sx, 0.86, -1.7);
    bodyGroup.add(wEnd);
  }

  // Recessed angular LED headlights & rear continuous LED light bar + reverse lamps
  for (const sx of [-0.66, 0.66]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.08), m.interiorMat);
    housing.position.set(sx, 0.12, 1.98);
    housing.rotation.y = sx * 0.18;
    bodyGroup.add(housing);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.09), m.headlightMat);
    blade.position.set(sx, 0.12, 1.99);
    blade.rotation.y = sx * 0.18;
    bodyGroup.add(blade);
  }

  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.075, 0.08), brakeLightMat);
  tailBar.position.set(0, 0.27, -1.96);
  bodyGroup.add(tailBar);

  for (const sx of [-0.55, 0.55]) {
    const rev = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.085), reverseLightMat);
    rev.position.set(sx, 0.2, -1.96);
    bodyGroup.add(rev);
  }

  // Dual fluted titanium exhaust housings + layered plasma boost flames
  const flames = [];
  for (const sx of [-0.38, 0.38]) {
    const nozzle = new THREE.Mesh(g.nozzleGeo, m.titaniumMat);
    nozzle.position.set(sx, -0.02, -1.86);
    bodyGroup.add(nozzle);

    const flameGroup = new THREE.Group();
    flameGroup.position.set(sx, -0.02, -2.22);
    flameGroup.visible = false;

    const outer = new THREE.Mesh(g.flameOuterGeo, flameOuterMat);
    outer.rotation.x = -Math.PI * 0.5;
    outer.position.z = -0.68;
    flameGroup.add(outer);

    const inner = new THREE.Mesh(g.flameInnerGeo, flameInnerMat);
    inner.rotation.x = -Math.PI * 0.5;
    inner.position.z = -0.48;
    flameGroup.add(inner);

    bodyGroup.add(flameGroup);
    flames.push(flameGroup);
  }

  // 4 sculpted wheel arches, wishbone suspension arms, knuckles, brake calipers, rotors & treaded wheels
  const wheelConfigs = [
    { name: 'FL', x: -0.94, z: 1.24, isFront: true, side: -1 },
    { name: 'FR', x: 0.94, z: 1.24, isFront: true, side: 1 },
    { name: 'RL', x: -0.96, z: -1.24, isFront: false, side: -1 },
    { name: 'RR', x: 0.96, z: -1.24, isFront: false, side: 1 },
  ];

  const wheelAssemblies = [];
  for (const wc of wheelConfigs) {
    // Fender flare lip attached to chassis body
    const arch = new THREE.Mesh(g.archGeo, m.carbonMat);
    arch.position.set(wc.x * 0.94, -0.1, wc.z);
    bodyGroup.add(arch);

    // Suspension knuckle group moves vertically with live raycast compression
    const knuckle = new THREE.Group();
    knuckle.position.set(wc.x, -0.32, wc.z);
    root.add(knuckle);

    // Brake caliper stays fixed on knuckle (doesn't spin with wheel!)
    const caliper = new THREE.Mesh(g.caliperGeo, caliperMat);
    caliper.position.set(-wc.side * 0.04, 0.09, -0.14);
    knuckle.add(caliper);

    // Coil-over damper strut & wishbone arm connecting knuckle to chassis tub
    const strut = new THREE.Mesh(g.strutGeo, m.titaniumMat);
    strut.position.set(-wc.side * 0.22, 0.24, 0);
    strut.rotation.z = -wc.side * 0.3;
    knuckle.add(strut);

    const arm = new THREE.Mesh(g.armGeo, m.carbonMat);
    arm.position.set(-wc.side * 0.24, -0.05, 0);
    knuckle.add(arm);

    // Spinning wheel assembly (tire + deep-dish rim + 10 alloy spokes + rotor + center hub)
    const wheelSpin = new THREE.Group();
    const tire = new THREE.Mesh(g.tireGeo, m.tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    wheelSpin.add(tire);

    const rim = new THREE.Mesh(g.rimGeo, m.rimMat);
    if (wc.side < 0) rim.rotation.y = Math.PI;
    wheelSpin.add(rim);

    for (let s = 0; s < 5; s++) {
      const a = (s * Math.PI * 2) / 5;
      for (const offset of [-0.14, 0.14]) {
        const spoke = new THREE.Mesh(g.spokeGeo, m.rimMat);
        const sa = a + offset;
        spoke.position.set(
          wc.side * 0.11,
          Math.cos(sa) * 0.14,
          Math.sin(sa) * 0.14,
        );
        spoke.rotation.x = -sa;
        wheelSpin.add(spoke);
      }
    }

    const rotor = new THREE.Mesh(g.rotorGeo, m.rotorMat);
    rotor.position.x = -wc.side * 0.02;
    wheelSpin.add(rotor);

    const hub = new THREE.Mesh(g.hubGeo, caliperMat);
    hub.position.x = wc.side * 0.09;
    wheelSpin.add(hub);

    knuckle.add(wheelSpin);
    wheelAssemblies.push({
      name: wc.name,
      isFront: wc.isFront,
      baseY: -0.32,
      knuckle,
      wheelSpin,
    });
  }

  return {
    root,
    bodyGroup,
    wheelAssemblies,
    flames,
    brakeLightMat,
    reverseLightMat,
    ownedMaterials: [paintMat, accentMat, brakeLightMat, reverseLightMat, caliperMat, flameOuterMat, flameInnerMat],
  };
}

export function disposeSharedCarAssets() {
  if (!sharedAssets) return;
  for (const geo of Object.values(sharedAssets.geometries)) geo.dispose();
  for (const mat of Object.values(sharedAssets.materials)) mat.dispose();
  for (const tex of Object.values(sharedAssets.tirePBR)) tex?.dispose();
  for (const tex of Object.values(sharedAssets.metalPBR)) tex?.dispose();
  sharedAssets = null;
}
