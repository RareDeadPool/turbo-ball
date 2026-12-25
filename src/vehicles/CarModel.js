import * as THREE from 'three';
import { createTireTreadPBR, createBrushedMetalPBR } from '../scene/PBRTextures.js';

/**
 * Fallback widebody American muscle coupe sculpted from the user's supplied
 * Dodge Challenger GT/Widebody reference photos (4.45m long x 2.04m wide x 1.32m tall).
 *
 * Signature details matched:
 * - Long flat-creased hood with wide recessed center air scoop + dual heat extractors
 * - Full-width recessed rectangular grille with QUAD round halo LED headlights
 * - Widebody flared wheel arches over 5-spoke gloss-black alloy rims & painted calipers
 * - Tinted sunroof panel, slim window trim, mirrors, shark-fin roof antenna, fuel cap
 * - Matte-black ducktail lip spoiler, full-width dual racetrack LED taillight housings
 * - Rear lower black diffuser with dual rectangular chrome-tipped exhaust outlets
 *
 * Replaced automatically at runtime whenever public/assets/models/dodge_challenger_gt.glb is present.
 * Orientation: +Z = forward, +Y = up, +X = left/right.
 */
let sharedAssets = null;

function getSharedCarAssets(anisotropy = 8) {
  if (sharedAssets) return sharedAssets;

  const tirePBR = createTireTreadPBR(anisotropy);
  const metalPBR = createBrushedMetalPBR(anisotropy);

  // 1. Iconic squared-shoulder Challenger widebody side profile (length = 4.44m along Z)
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-2.12, -0.18); // rear diffuser base
  bodyShape.lineTo(2.04, -0.2); // flat floor underbody
  bodyShape.quadraticCurveTo(2.2, -0.18, 2.2, -0.02); // low chin bumper
  bodyShape.lineTo(2.18, 0.24); // bluff vertical Dodge nose
  bodyShape.quadraticCurveTo(2.16, 0.34, 1.98, 0.36); // front fascia brow
  bodyShape.lineTo(0.62, 0.42); // long flat muscular hood
  bodyShape.lineTo(0.32, 0.45); // cowl line
  bodyShape.lineTo(-1.82, 0.48); // crisp flat shoulder line running to rear
  bodyShape.quadraticCurveTo(-2.12, 0.45, -2.18, 0.26); // rear tail cap
  bodyShape.lineTo(-2.18, -0.06);
  bodyShape.quadraticCurveTo(-2.16, -0.17, -2.12, -0.18);

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 1.66,
    bevelEnabled: true,
    bevelThickness: 0.19,
    bevelSize: 0.085,
    bevelSegments: 5,
    curveSegments: 14,
  });
  bodyGeo.translate(0, 0, -0.83);
  bodyGeo.rotateY(-Math.PI * 0.5);
  bodyGeo.computeVertexNormals();

  // 2. Sculpted flat hood panel with raised outer creases
  const hoodGeo = new THREE.BoxGeometry(1.56, 0.06, 1.48);

  // 3. Squared retro-modern greenhouse canopy (tinted glass + painted roof)
  const glassShape = new THREE.Shape();
  glassShape.moveTo(-1.38, 0.44);
  glassShape.lineTo(0.64, 0.39);
  glassShape.lineTo(0.14, 0.78); // crisp steep windshield rake
  glassShape.quadraticCurveTo(-0.35, 0.84, -0.82, 0.8); // classic Challenger roofline
  glassShape.lineTo(-1.38, 0.44); // sloped rear glass
  const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
    depth: 1.32,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.05,
    bevelSegments: 4,
    curveSegments: 12,
  });
  glassGeo.translate(0, 0, -0.66);
  glassGeo.rotateY(-Math.PI * 0.5);
  glassGeo.computeVertexNormals();

  // 4. Painted roof cap shell (leaving recessed sunroof cutout look via dark tinted sunroof slab)
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.92, 0.76);
  roofShape.quadraticCurveTo(-0.38, 0.88, 0.14, 0.78);
  roofShape.lineTo(0.08, 0.71);
  roofShape.lineTo(-0.9, 0.71);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 1.18,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.03,
    bevelSegments: 3,
  });
  roofGeo.translate(0, 0, -0.59);
  roofGeo.rotateY(-Math.PI * 0.5);
  roofGeo.computeVertexNormals();

  // 5. Widebody flared rounded fender arch lips
  const archGeo = new THREE.TorusGeometry(0.465, 0.085, 10, 22, Math.PI * 1.06);
  archGeo.rotateY(Math.PI * 0.5);
  archGeo.rotateX(-0.03 * Math.PI);

  // 6. Ducktail matte-black rear lip spoiler
  const spoilerShape = new THREE.Shape();
  spoilerShape.moveTo(-0.18, -0.02);
  spoilerShape.lineTo(0.14, 0.02);
  spoilerShape.lineTo(0.06, 0.14);
  spoilerShape.lineTo(-0.2, 0.08);
  spoilerShape.closePath();
  const spoilerGeo = new THREE.ExtrudeGeometry(spoilerShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.015,
    bevelSegments: 3,
  });
  spoilerGeo.translate(0, 0, -0.86);
  spoilerGeo.rotateY(-Math.PI * 0.5);
  spoilerGeo.computeVertexNormals();

  // 7. Wide muscle-car LatheGeometry rubber tire (r = 0.40m, wide section)
  const tirePts = [
    new THREE.Vector2(0.24, -0.155),
    new THREE.Vector2(0.32, -0.19),
    new THREE.Vector2(0.38, -0.17),
    new THREE.Vector2(0.402, -0.11),
    new THREE.Vector2(0.402, 0.11),
    new THREE.Vector2(0.38, 0.17),
    new THREE.Vector2(0.32, 0.19),
    new THREE.Vector2(0.24, 0.155),
    new THREE.Vector2(0.24, -0.155),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 32);
  tireGeo.rotateZ(Math.PI * 0.5);
  tireGeo.computeVertexNormals();

  // 8. Deep-dish 5-spoke gloss-black muscle alloy rim barrel
  const rimPts = [
    new THREE.Vector2(0.075, -0.12),
    new THREE.Vector2(0.235, -0.14),
    new THREE.Vector2(0.252, 0.135),
    new THREE.Vector2(0.22, 0.155),
    new THREE.Vector2(0.175, 0.075),
    new THREE.Vector2(0.085, 0.085),
  ];
  const rimGeo = new THREE.LatheGeometry(rimPts, 28);
  rimGeo.rotateZ(Math.PI * 0.5);
  rimGeo.computeVertexNormals();

  // Shared materials
  const matteBlackMat = new THREE.MeshStandardMaterial({
    color: '#181c22',
    roughness: 0.62,
    metalness: 0.22,
    normalMap: metalPBR.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#1b1d22',
    roughness: 0.9,
    metalness: 0.03,
    map: tirePBR.map,
    normalMap: tirePBR.normalMap,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: tirePBR.roughnessMap,
  });
  const glossBlackRimMat = new THREE.MeshPhysicalMaterial({
    color: '#161a20',
    roughness: 0.22,
    metalness: 0.78,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e6ecf2',
    roughness: 0.18,
    metalness: 0.94,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: '#76808c',
    roughness: 0.34,
    metalness: 0.86,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: '#181c22',
    roughness: 0.84,
    metalness: 0.06,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#182838',
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    transparent: true,
    opacity: 0.66,
  });
  const headlightHaloMat = new THREE.MeshStandardMaterial({
    color: '#fff8ea',
    emissive: '#fff2d0',
    emissiveIntensity: 2.3,
    roughness: 0.15,
  });
  const markerAmberMat = new THREE.MeshStandardMaterial({
    color: '#ff9618',
    emissive: '#ff8400',
    emissiveIntensity: 1.25,
  });

  sharedAssets = {
    tirePBR,
    metalPBR,
    geometries: {
      bodyGeo,
      hoodGeo,
      glassGeo,
      roofGeo,
      archGeo,
      spoilerGeo,
      tireGeo,
      rimGeo,
      spokeGeo: new THREE.BoxGeometry(0.055, 0.21, 0.055),
      rotorGeo: new THREE.CylinderGeometry(0.205, 0.205, 0.036, 18),
      caliperGeo: new THREE.BoxGeometry(0.095, 0.165, 0.125),
      hubGeo: new THREE.CylinderGeometry(0.072, 0.08, 0.145, 12),
      strutGeo: new THREE.CylinderGeometry(0.035, 0.035, 0.44, 8),
      armGeo: new THREE.BoxGeometry(0.48, 0.045, 0.12),
      haloGeo: new THREE.TorusGeometry(0.075, 0.015, 8, 18),
      flameOuterGeo: new THREE.ConeGeometry(0.18, 1.55, 12),
      flameInnerGeo: new THREE.ConeGeometry(0.095, 1.08, 10),
    },
    materials: {
      matteBlackMat,
      tireMat,
      glossBlackRimMat,
      chromeMat,
      rotorMat,
      interiorMat,
      glassMat,
      headlightHaloMat,
      markerAmberMat,
    },
  };

  sharedAssets.geometries.rotorGeo.rotateZ(Math.PI * 0.5);
  sharedAssets.geometries.hubGeo.rotateZ(Math.PI * 0.5);
  return sharedAssets;
}

export function buildCarModel({ color = '#126be0', accentColor = '#4eb2ff', anisotropy = 8 } = {}) {
  const assets = getSharedCarAssets(anisotropy);
  const g = assets.geometries;
  const m = assets.materials;

  const paintMat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.22,
    metalness: 0.62,
    clearcoat: 1.0,
    clearcoatRoughness: 0.055,
    reflectivity: 0.95,
    normalMap: assets.metalPBR.normalMap,
    normalScale: new THREE.Vector2(0.06, 0.06),
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: '#ff2222',
    emissive: '#ff1818',
    emissiveIntensity: 1.15,
    roughness: 0.18,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: '#eef2f6',
    emissive: '#ffffff',
    emissiveIntensity: 0.0,
    roughness: 0.2,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.28,
    metalness: 0.5,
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

  // Main widebody Challenger chassis
  const bodyMesh = new THREE.Mesh(g.bodyGeo, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyGroup.add(bodyMesh);

  // Sculpted hood panel, wide center air scoop + dual heat extractor vents
  const hood = new THREE.Mesh(g.hoodGeo, paintMat);
  hood.position.set(0, 0.45, 1.3);
  hood.rotation.x = 0.035;
  hood.castShadow = true;
  bodyGroup.add(hood);

  const hoodScoop = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.075, 0.56), m.matteBlackMat);
  hoodScoop.position.set(0, 0.48, 1.54);
  hoodScoop.rotation.x = 0.04;
  bodyGroup.add(hoodScoop);

  const hoodScoopMouth = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.045, 0.06), m.interiorMat);
  hoodScoopMouth.position.set(0, 0.49, 1.81);
  bodyGroup.add(hoodScoopMouth);

  for (const sx of [-0.46, 0.46]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.4), m.matteBlackMat);
    vent.position.set(sx, 0.475, 1.15);
    vent.rotation.x = 0.04;
    bodyGroup.add(vent);
  }

  // Deep widebody matte-black front chin splitter & lower valence grille
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.075, 0.56), m.matteBlackMat);
  splitter.position.set(0, -0.22, 2.08);
  splitter.castShadow = true;
  bodyGroup.add(splitter);

  const lowerGrille = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.17, 0.1), m.interiorMat);
  lowerGrille.position.set(0, -0.06, 2.22);
  bodyGroup.add(lowerGrille);

  // Signature full-width recessed Dodge Challenger front grille + QUAD round halo LED headlights!
  const upperGrille = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.2, 0.11), m.matteBlackMat);
  upperGrille.position.set(0, 0.17, 2.21);
  bodyGroup.add(upperGrille);

  const grilleDivider = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.13, 0.13), m.interiorMat);
  grilleDivider.position.set(0, 0.17, 2.22);
  bodyGroup.add(grilleDivider);

  for (const hx of [-0.74, -0.54, 0.54, 0.74]) {
    const halo = new THREE.Mesh(g.haloGeo, m.headlightHaloMat);
    halo.position.set(hx, 0.17, 2.275);
    bodyGroup.add(halo);
  }

  // Matte-black side skirts, fuel filler cap, painted mirrors & amber corner markers
  for (const sx of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 2.15), m.matteBlackMat);
    skirt.position.set(sx * 0.96, -0.2, 0);
    bodyGroup.add(skirt);

    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.15), paintMat);
    mirror.position.set(sx * 0.9, 0.56, 0.34);
    bodyGroup.add(mirror);

    // Front & rear side marker lamps
    const fMark = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.18), m.markerAmberMat);
    fMark.position.set(sx * 1.025, 0.05, 1.88);
    bodyGroup.add(fMark);
    const rMark = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.18), brakeLightMat);
    rMark.position.set(sx * 1.025, 0.05, -1.86);
    bodyGroup.add(rMark);
  }
  const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.03, 14), m.matteBlackMat);
  fuelCap.rotation.z = Math.PI * 0.5;
  fuelCap.position.set(-0.985, 0.36, -1.42);
  bodyGroup.add(fuelCap);

  // Curved glass greenhouse, painted roof, tinted sunroof panel & shark-fin antenna
  const canopy = new THREE.Mesh(g.glassGeo, m.glassMat);
  canopy.castShadow = true;
  bodyGroup.add(canopy);

  const roof = new THREE.Mesh(g.roofGeo, paintMat);
  roof.castShadow = true;
  bodyGroup.add(roof);

  const sunroof = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.035, 0.52), m.glassMat);
  sunroof.position.set(0, 0.855, -0.25);
  bodyGroup.add(sunroof);

  const sharkFin = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.13, 4), paintMat);
  sharkFin.position.set(0, 0.89, -0.84);
  sharkFin.rotation.x = -0.35;
  bodyGroup.add(sharkFin);

  // Interior cockpit silhouette
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.2, 0.42), m.interiorMat);
  dash.position.set(0, 0.46, 0.3);
  bodyGroup.add(dash);
  for (const sx of [-0.32, 0.32]) {
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.4, 0.1), m.interiorMat);
    seatBack.position.set(sx, 0.49, -0.45);
    seatBack.rotation.x = -0.22;
    bodyGroup.add(seatBack);
  }
  const steeringWheel = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 6, 14), m.chromeMat);
  steeringWheel.position.set(-0.32, 0.56, 0.14);
  steeringWheel.rotation.x = -0.4;
  bodyGroup.add(steeringWheel);

  // Matte-black ducktail lip spoiler
  const spoiler = new THREE.Mesh(g.spoilerGeo, m.matteBlackMat);
  spoiler.position.set(0, 0.49, -2.04);
  spoiler.castShadow = true;
  bodyGroup.add(spoiler);

  // Signature full-width dual racetrack LED taillight panel
  const tailPanel = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.24, 0.08), m.matteBlackMat);
  tailPanel.position.set(0, 0.25, -2.23);
  bodyGroup.add(tailPanel);
  for (const sx of [-0.58, 0.58]) {
    const outerTL = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.15, 0.09), brakeLightMat);
    outerTL.position.set(sx, 0.25, -2.235);
    bodyGroup.add(outerTL);
    const innerCut = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.1), m.matteBlackMat);
    innerCut.position.set(sx, 0.25, -2.24);
    bodyGroup.add(innerCut);
  }
  for (const sx of [-0.52, 0.52]) {
    const rev = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.105), reverseLightMat);
    rev.position.set(sx, 0.25, -2.245);
    bodyGroup.add(rev);
  }

  // Rear black lower diffuser + dual rectangular chrome-tipped exhaust outlets
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.2, 0.18), m.matteBlackMat);
  diffuser.position.set(0, -0.1, -2.2);
  bodyGroup.add(diffuser);

  const exhaustPositions = [
    new THREE.Vector3(-0.56, -0.1, -2.28),
    new THREE.Vector3(0.56, -0.1, -2.28),
  ];
  const flames = [];
  for (const ep of exhaustPositions) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.14), m.chromeMat);
    tip.position.copy(ep);
    bodyGroup.add(tip);

    const flameGroup = new THREE.Group();
    flameGroup.position.set(ep.x, ep.y, ep.z - 0.06);
    flameGroup.visible = false;

    const outer = new THREE.Mesh(g.flameOuterGeo, flameOuterMat);
    outer.rotation.x = -Math.PI * 0.5;
    outer.position.z = -0.74;
    flameGroup.add(outer);

    const inner = new THREE.Mesh(g.flameInnerGeo, flameInnerMat);
    inner.rotation.x = -Math.PI * 0.5;
    inner.position.z = -0.5;
    flameGroup.add(inner);

    bodyGroup.add(flameGroup);
    flames.push(flameGroup);
  }

  // Widebody flared fender arches + 4 articulated wheels (5-spoke gloss-black alloys + calipers + wishbones)
  const wheelConfigs = [
    { name: 'FL', x: -0.96, z: 1.38, isFront: true, side: -1 },
    { name: 'FR', x: 0.96, z: 1.38, isFront: true, side: 1 },
    { name: 'RL', x: -0.98, z: -1.36, isFront: false, side: -1 },
    { name: 'RR', x: 0.98, z: -1.36, isFront: false, side: 1 },
  ];

  const wheelAssemblies = [];
  const wheelContactOffsets = [];
  for (const wc of wheelConfigs) {
    // Widebody painted fender flare
    const arch = new THREE.Mesh(g.archGeo, paintMat);
    arch.position.set(wc.x * 0.95, -0.06, wc.z);
    bodyGroup.add(arch);

    const knuckle = new THREE.Group();
    knuckle.position.set(wc.x, -0.32, wc.z);
    root.add(knuckle);

    const caliper = new THREE.Mesh(g.caliperGeo, caliperMat);
    caliper.position.set(-wc.side * 0.04, 0.09, -0.14);
    knuckle.add(caliper);

    const strut = new THREE.Mesh(g.strutGeo, m.chromeMat);
    strut.position.set(-wc.side * 0.22, 0.24, 0);
    strut.rotation.z = -wc.side * 0.3;
    knuckle.add(strut);

    const arm = new THREE.Mesh(g.armGeo, m.matteBlackMat);
    arm.position.set(-wc.side * 0.24, -0.05, 0);
    knuckle.add(arm);

    const wheelSpin = new THREE.Group();
    const tire = new THREE.Mesh(g.tireGeo, m.tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    wheelSpin.add(tire);

    const rim = new THREE.Mesh(g.rimGeo, m.glossBlackRimMat);
    if (wc.side < 0) rim.rotation.y = Math.PI;
    wheelSpin.add(rim);

    // Classic Challenger 5-spoke gloss-black muscle star pattern
    for (let s = 0; s < 5; s++) {
      const a = (s * Math.PI * 2) / 5;
      const spoke = new THREE.Mesh(g.spokeGeo, m.glossBlackRimMat);
      spoke.position.set(wc.side * 0.125, Math.cos(a) * 0.135, Math.sin(a) * 0.135);
      spoke.rotation.x = -a;
      wheelSpin.add(spoke);
    }

    const rotor = new THREE.Mesh(g.rotorGeo, m.rotorMat);
    rotor.position.x = -wc.side * 0.02;
    wheelSpin.add(rotor);

    const hub = new THREE.Mesh(g.hubGeo, m.chromeMat);
    hub.position.x = wc.side * 0.095;
    wheelSpin.add(hub);

    knuckle.add(wheelSpin);
    wheelAssemblies.push({
      name: wc.name,
      isFront: wc.isFront,
      baseY: -0.32,
      baseX: wc.x,
      baseZ: wc.z,
      knuckle,
      wheelSpin,
    });
    wheelContactOffsets.push({ x: wc.x, y: 0, z: wc.z });
  }

  return {
    source: 'procedural-challenger',
    root,
    bodyGroup,
    wheelAssemblies,
    wheelContactOffsets,
    exhaustPositions,
    flames,
    brakeLightMat,
    reverseLightMat,
    dimensions: { width: 2.04, height: 1.32, length: 4.45 },
    ownedMaterials: [paintMat, brakeLightMat, reverseLightMat, caliperMat, flameOuterMat, flameInnerMat],
    hasAnimatedWheels: true,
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
