import * as THREE from 'three';
import {
  createTireTreadPBR,
  createBrushedMetalPBR,
  createCarLiveryTexture,
  createPerfMeshTexture,
} from '../scene/PBRTextures.js';

/**
 * High-detail widebody muscle/supercar Coupe sculpted for close-up Rocket League presentation:
 * - Dynamic racing graphic livery paint wrap with clearcoat & panel seams
 * - Exposed 3D rear engine bay (twin red valve covers, chrome intake runners, fuel cap)
 * - Perforated hexagonal side & rear cooling grilles
 * - Sculpted Challenger front brow with recessed grille & quad round halo LED headlights
 * - Central glowing rear rocket turbine thruster + dual upper chrome exhaust pipes + dynamic boost PointLight
 * - Additive plasma boost plume (electric cyan / fiery orange)
 * - Deep-dish concave 10-spoke machined alloy rims, lug nuts, drilled rotors, painted calipers & wishbones
 *
 * Replaced automatically at runtime if public/assets/models/dodge_challenger_gt.glb is present.
 */
let sharedAssets = null;

function getSharedCarAssets(anisotropy = 8) {
  if (sharedAssets) return sharedAssets;

  const tirePBR = createTireTreadPBR(anisotropy);
  const metalPBR = createBrushedMetalPBR(anisotropy);
  const perfMesh = createPerfMeshTexture(anisotropy);

  // 1. Widebody muscular side profile with crisp haunches & sculpted rear diffuser exit
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-2.12, -0.18);
  bodyShape.lineTo(2.04, -0.2);
  bodyShape.quadraticCurveTo(2.22, -0.18, 2.22, -0.02);
  bodyShape.lineTo(2.2, 0.25);
  bodyShape.quadraticCurveTo(2.18, 0.36, 1.98, 0.38);
  bodyShape.lineTo(0.62, 0.43);
  bodyShape.lineTo(0.3, 0.47);
  bodyShape.lineTo(-1.82, 0.5);
  bodyShape.quadraticCurveTo(-2.12, 0.47, -2.18, 0.28);
  bodyShape.lineTo(-2.18, -0.05);
  bodyShape.quadraticCurveTo(-2.16, -0.16, -2.12, -0.18);

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.2,
    bevelSize: 0.09,
    bevelSegments: 5,
    curveSegments: 16,
  });
  bodyGeo.translate(0, 0, -0.86);
  bodyGeo.rotateY(-Math.PI * 0.5);
  bodyGeo.computeVertexNormals();

  // Assign clean planar/box UV projection for crisp livery decals along sides & hood!
  const posAttr = bodyGeo.attributes.position;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    const z = posAttr.getZ(i);
    const y = posAttr.getY(i);
    const x = posAttr.getX(i);
    const u = (z + 2.3) / 4.6;
    const v = Math.abs(x) > 0.72 ? (y + 0.32) / 1.05 : 0.48 + x * 0.16;
    uvArr[i * 2] = u;
    uvArr[i * 2 + 1] = v;
  }
  bodyGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));

  // 2. Sculpted hood panel
  const hoodGeo = new THREE.BoxGeometry(1.58, 0.07, 1.5);

  // 3. Fastback tinted glass canopy + painted roof crown
  const glassShape = new THREE.Shape();
  glassShape.moveTo(-1.38, 0.44);
  glassShape.lineTo(0.66, 0.39);
  glassShape.lineTo(0.14, 0.8);
  glassShape.quadraticCurveTo(-0.36, 0.86, -0.82, 0.81);
  glassShape.lineTo(-1.38, 0.44);
  const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
    depth: 1.34,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.05,
    bevelSegments: 4,
    curveSegments: 14,
  });
  glassGeo.translate(0, 0, -0.67);
  glassGeo.rotateY(-Math.PI * 0.5);
  glassGeo.computeVertexNormals();

  const roofShape = new THREE.Shape();
  roofShape.moveTo(-0.92, 0.76);
  roofShape.quadraticCurveTo(-0.38, 0.9, 0.14, 0.8);
  roofShape.lineTo(0.08, 0.72);
  roofShape.lineTo(-0.9, 0.72);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 1.2,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.03,
    bevelSegments: 3,
  });
  roofGeo.translate(0, 0, -0.6);
  roofGeo.rotateY(-Math.PI * 0.5);
  roofGeo.computeVertexNormals();

  // 4. Widebody flared rounded fender arch lips
  const archGeo = new THREE.TorusGeometry(0.48, 0.088, 12, 24, Math.PI * 1.06);
  archGeo.rotateY(Math.PI * 0.5);
  archGeo.rotateX(-0.03 * Math.PI);

  // 5. Rear ducktail spoiler blade
  const spoilerShape = new THREE.Shape();
  spoilerShape.moveTo(-0.18, -0.02);
  spoilerShape.lineTo(0.16, 0.02);
  spoilerShape.lineTo(0.06, 0.16);
  spoilerShape.lineTo(-0.22, 0.09);
  spoilerShape.closePath();
  const spoilerGeo = new THREE.ExtrudeGeometry(spoilerShape, {
    depth: 1.78,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.015,
    bevelSegments: 3,
  });
  spoilerGeo.translate(0, 0, -0.89);
  spoilerGeo.rotateY(-Math.PI * 0.5);
  spoilerGeo.computeVertexNormals();

  // 6. Fat wide performance tyre (LatheGeometry, r = 0.42m, deep sidewalls)
  const tirePts = [
    new THREE.Vector2(0.245, -0.17),
    new THREE.Vector2(0.33, -0.21),
    new THREE.Vector2(0.395, -0.19),
    new THREE.Vector2(0.42, -0.125),
    new THREE.Vector2(0.42, 0.125),
    new THREE.Vector2(0.395, 0.19),
    new THREE.Vector2(0.33, 0.21),
    new THREE.Vector2(0.245, 0.17),
    new THREE.Vector2(0.245, -0.17),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 36);
  tireGeo.rotateZ(Math.PI * 0.5);
  tireGeo.computeVertexNormals();

  // 7. Deep-dish concave machined alloy rim barrel
  const rimPts = [
    new THREE.Vector2(0.075, -0.13),
    new THREE.Vector2(0.245, -0.155),
    new THREE.Vector2(0.268, 0.155),
    new THREE.Vector2(0.232, 0.18),
    new THREE.Vector2(0.18, 0.065),
    new THREE.Vector2(0.085, 0.075),
  ];
  const rimGeo = new THREE.LatheGeometry(rimPts, 32);
  rimGeo.rotateZ(Math.PI * 0.5);
  rimGeo.computeVertexNormals();

  // 8. Central rocket thruster bell housing (LatheGeometry)
  const bellPts = [
    new THREE.Vector2(0.16, 0),
    new THREE.Vector2(0.32, 0.04),
    new THREE.Vector2(0.28, 0.24),
    new THREE.Vector2(0.34, 0.36),
    new THREE.Vector2(0.25, 0.36),
    new THREE.Vector2(0.18, 0.05),
  ];
  const bellGeo = new THREE.LatheGeometry(bellPts, 24);
  bellGeo.rotateX(-Math.PI * 0.5);
  bellGeo.computeVertexNormals();

  const matteBlackMat = new THREE.MeshStandardMaterial({
    color: '#171b22',
    roughness: 0.56,
    metalness: 0.28,
    normalMap: metalPBR.normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
  });
  const perfGrilleMat = new THREE.MeshStandardMaterial({
    color: '#a8b2be',
    roughness: 0.42,
    metalness: 0.72,
    map: perfMesh.map,
    normalMap: perfMesh.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#1c1f24',
    roughness: 0.88,
    metalness: 0.04,
    map: tirePBR.map,
    normalMap: tirePBR.normalMap,
    normalScale: new THREE.Vector2(1.45, 1.45),
    roughnessMap: tirePBR.roughnessMap,
  });
  const alloyMat = new THREE.MeshPhysicalMaterial({
    color: '#d4dce4',
    roughness: 0.2,
    metalness: 0.92,
    clearcoat: 0.7,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.9,
  });
  const valveCoverRedMat = new THREE.MeshPhysicalMaterial({
    color: '#d92820',
    roughness: 0.26,
    metalness: 0.55,
    clearcoat: 0.9,
    envMapIntensity: 1.45,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#eef3f8',
    roughness: 0.14,
    metalness: 0.96,
    envMapIntensity: 2.0,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: '#76808c',
    roughness: 0.3,
    metalness: 0.88,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: '#181c22',
    roughness: 0.85,
    metalness: 0.06,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#162838',
    roughness: 0.05,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    envMapIntensity: 1.85,
    transparent: true,
    opacity: 0.62,
  });
  const headlightHaloMat = new THREE.MeshStandardMaterial({
    color: '#fff8ea',
    emissive: '#fff2d0',
    emissiveIntensity: 2.5,
  });
  const markerAmberMat = new THREE.MeshStandardMaterial({
    color: '#ff9618',
    emissive: '#ff8400',
    emissiveIntensity: 1.3,
  });

  sharedAssets = {
    tirePBR,
    metalPBR,
    perfMesh,
    geometries: {
      bodyGeo,
      hoodGeo,
      glassGeo,
      roofGeo,
      archGeo,
      spoilerGeo,
      tireGeo,
      rimGeo,
      bellGeo,
      spokeGeo: new THREE.BoxGeometry(0.05, 0.2, 0.036),
      rotorGeo: new THREE.CylinderGeometry(0.215, 0.215, 0.038, 20),
      caliperGeo: new THREE.BoxGeometry(0.095, 0.17, 0.13),
      hubGeo: new THREE.CylinderGeometry(0.075, 0.085, 0.15, 14),
      strutGeo: new THREE.CylinderGeometry(0.038, 0.038, 0.45, 8),
      armGeo: new THREE.BoxGeometry(0.5, 0.048, 0.13),
      haloGeo: new THREE.TorusGeometry(0.076, 0.016, 8, 20),
      flameOuterGeo: new THREE.ConeGeometry(0.32, 2.35, 16),
      flameInnerGeo: new THREE.ConeGeometry(0.16, 1.55, 12),
    },
    materials: {
      matteBlackMat,
      perfGrilleMat,
      tireMat,
      alloyMat,
      valveCoverRedMat,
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

  const liveryTex = createCarLiveryTexture(color, '#f4f8fc', anisotropy);
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    map: liveryTex,
    roughness: 0.2,
    metalness: 0.62,
    clearcoat: 1.0,
    clearcoatRoughness: 0.045,
    reflectivity: 1.0,
    envMapIntensity: 1.75,
    normalMap: assets.metalPBR.normalMap,
    normalScale: new THREE.Vector2(0.08, 0.08),
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: '#ff2222',
    emissive: '#ff1818',
    emissiveIntensity: 1.35,
    roughness: 0.18,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: '#eef2f6',
    emissive: '#ffffff',
    emissiveIntensity: 0.0,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.26,
    metalness: 0.55,
  });
  const thrusterGlowMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.95,
  });
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'car-body-sprung';
  root.add(bodyGroup);

  // Main sculpted widebody chassis with graphic racing livery!
  const bodyMesh = new THREE.Mesh(g.bodyGeo, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyGroup.add(bodyMesh);

  // Hood crown, recessed air scoop & dual vents
  const hood = new THREE.Mesh(g.hoodGeo, paintMat);
  hood.position.set(0, 0.46, 1.3);
  hood.rotation.x = 0.035;
  hood.castShadow = true;
  bodyGroup.add(hood);

  const hoodScoop = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.08, 0.58), m.matteBlackMat);
  hoodScoop.position.set(0, 0.5, 1.54);
  hoodScoop.rotation.x = 0.04;
  bodyGroup.add(hoodScoop);

  // Front chin splitter + lower honeycomb mesh grille + quad round halo LED headlights
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.58), m.matteBlackMat);
  splitter.position.set(0, -0.22, 2.08);
  splitter.castShadow = true;
  bodyGroup.add(splitter);

  const lowerGrille = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 0.11), m.perfGrilleMat);
  lowerGrille.position.set(0, -0.06, 2.22);
  bodyGroup.add(lowerGrille);

  const upperGrille = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.21, 0.12), m.matteBlackMat);
  upperGrille.position.set(0, 0.18, 2.22);
  bodyGroup.add(upperGrille);

  for (const hx of [-0.74, -0.54, 0.54, 0.74]) {
    const halo = new THREE.Mesh(g.haloGeo, m.headlightHaloMat);
    halo.position.set(hx, 0.18, 2.285);
    bodyGroup.add(halo);
  }

  // Side skirts, side air intakes with perforated mesh grilles, mirrors & markers
  for (const sx of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 2.18), m.matteBlackMat);
    skirt.position.set(sx * 0.99, -0.2, 0);
    bodyGroup.add(skirt);

    const sideGrille = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.62), m.perfGrilleMat);
    sideGrille.position.set(sx * 0.97, 0.05, -0.5);
    bodyGroup.add(sideGrille);

    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.16), paintMat);
    mirror.position.set(sx * 0.94, 0.58, 0.34);
    bodyGroup.add(mirror);

    const fMark = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.18), m.markerAmberMat);
    fMark.position.set(sx * 1.06, 0.06, 1.88);
    bodyGroup.add(fMark);
  }

  // Curved glass canopy, painted roof, sunroof & shark-fin antenna
  const canopy = new THREE.Mesh(g.glassGeo, m.glassMat);
  canopy.castShadow = true;
  bodyGroup.add(canopy);
  const roof = new THREE.Mesh(g.roofGeo, paintMat);
  roof.castShadow = true;
  bodyGroup.add(roof);
  const sunroof = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.035, 0.54), m.glassMat);
  sunroof.position.set(0, 0.87, -0.25);
  bodyGroup.add(sunroof);
  const sharkFin = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 4), paintMat);
  sharkFin.position.set(0, 0.91, -0.86);
  sharkFin.rotation.x = -0.35;
  bodyGroup.add(sharkFin);

  // Exposed rear mechanical engine bay (inspired directly by Image 1!)
  const bayRecess = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.16, 0.92), m.interiorMat);
  bayRecess.position.set(0, 0.5, -1.48);
  bodyGroup.add(bayRecess);

  for (const sx of [-0.36, 0.36]) {
    const valveCover = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.68), m.valveCoverRedMat);
    valveCover.position.set(sx, 0.54, -1.48);
    bodyGroup.add(valveCover);
    // Braided chrome manifold intake runners
    for (let r = -0.22; r <= 0.22; r += 0.14) {
      const runner = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 8), m.chromeMat);
      runner.rotation.z = Math.PI * 0.5;
      runner.position.set(sx * 0.42, 0.6, -1.48 + r);
      bodyGroup.add(runner);
    }
  }
  // Machined circular fuel / intake cap
  const deckCap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.05, 18), m.chromeMat);
  deckCap.position.set(0, 0.57, -1.68);
  bodyGroup.add(deckCap);

  // Twin upper central racing exhaust tips (Image 1 detail!)
  for (const ex of [-0.14, 0.14]) {
    const upPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.08, 0.22, 14), m.chromeMat);
    upPipe.rotation.x = Math.PI * 0.5;
    upPipe.position.set(ex, 0.52, -2.14);
    bodyGroup.add(upPipe);
  }

  // Interior cockpit silhouette
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.2, 0.4), m.interiorMat);
  dash.position.set(0, 0.48, 0.3);
  bodyGroup.add(dash);
  for (const sx of [-0.32, 0.32]) {
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.4, 0.1), m.interiorMat);
    seatBack.position.set(sx, 0.5, -0.45);
    seatBack.rotation.x = -0.22;
    bodyGroup.add(seatBack);
  }

  // Rear ducktail spoiler + honeycomb rear vents + dual racetrack LED taillights
  const spoiler = new THREE.Mesh(g.spoilerGeo, m.matteBlackMat);
  spoiler.position.set(0, 0.51, -2.06);
  spoiler.castShadow = true;
  bodyGroup.add(spoiler);

  const tailPanel = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.26, 0.09), m.matteBlackMat);
  tailPanel.position.set(0, 0.28, -2.24);
  bodyGroup.add(tailPanel);

  for (const sx of [-0.62, 0.62]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.09), m.perfGrilleMat);
    vent.position.set(sx, 0.02, -2.24);
    bodyGroup.add(vent);

    const outerTL = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.15, 0.1), brakeLightMat);
    outerTL.position.set(sx, 0.28, -2.25);
    bodyGroup.add(outerTL);
    const innerCut = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.11), m.matteBlackMat);
    innerCut.position.set(sx, 0.28, -2.255);
    bodyGroup.add(innerCut);
  }
  for (const sx of [-0.52, 0.52]) {
    const rev = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.11), reverseLightMat);
    rev.position.set(sx, 0.28, -2.26);
    bodyGroup.add(rev);
  }

  // Central Rocket League-style glowing jet turbine thruster housing (Images 1 & 3!)
  const thrusterBell = new THREE.Mesh(g.bellGeo, m.chromeMat);
  thrusterBell.position.set(0, 0.02, -2.02);
  bodyGroup.add(thrusterBell);
  const thrusterCore = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), thrusterGlowMat);
  thrusterCore.rotation.y = Math.PI;
  thrusterCore.position.set(0, 0.02, -2.28);
  bodyGroup.add(thrusterCore);

  // Additive plasma boost plume + dynamic PointLight illuminating real 3D grass behind car!
  const exhaustPositions = [
    new THREE.Vector3(-0.34, 0.0, -2.35),
    new THREE.Vector3(0.34, 0.0, -2.35),
  ];
  const flameGroup = new THREE.Group();
  flameGroup.position.set(0, 0.02, -2.3);
  flameGroup.visible = false;

  const outer = new THREE.Mesh(g.flameOuterGeo, flameOuterMat);
  outer.rotation.x = -Math.PI * 0.5;
  outer.position.z = -1.1;
  flameGroup.add(outer);

  const inner = new THREE.Mesh(g.flameInnerGeo, flameInnerMat);
  inner.rotation.x = -Math.PI * 0.5;
  inner.position.z = -0.75;
  flameGroup.add(inner);

  const boostLight = new THREE.PointLight(accentColor, 0, 14, 1.8);
  boostLight.position.set(0, 0.15, -3.1);
  bodyGroup.add(flameGroup, boostLight);
  const flames = [flameGroup];

  // Widebody flared arches + 4 articulated wheels (deep concave 10-spoke silver alloys matching Image 1!)
  const wheelConfigs = [
    { name: 'FL', x: -1.0, z: 1.38, isFront: true, side: -1 },
    { name: 'FR', x: 1.0, z: 1.38, isFront: true, side: 1 },
    { name: 'RL', x: -1.02, z: -1.36, isFront: false, side: -1 },
    { name: 'RR', x: 1.02, z: -1.36, isFront: false, side: 1 },
  ];

  const wheelAssemblies = [];
  const wheelContactOffsets = [];
  for (const wc of wheelConfigs) {
    const arch = new THREE.Mesh(g.archGeo, paintMat);
    arch.position.set(wc.x * 0.94, -0.04, wc.z);
    bodyGroup.add(arch);

    const knuckle = new THREE.Group();
    knuckle.position.set(wc.x, -0.32, wc.z);
    root.add(knuckle);

    const caliper = new THREE.Mesh(g.caliperGeo, caliperMat);
    caliper.position.set(-wc.side * 0.04, 0.09, -0.14);
    knuckle.add(caliper);

    const strut = new THREE.Mesh(g.strutGeo, m.chromeMat);
    strut.position.set(-wc.side * 0.22, 0.25, 0);
    strut.rotation.z = -wc.side * 0.3;
    knuckle.add(strut);

    const arm = new THREE.Mesh(g.armGeo, m.matteBlackMat);
    arm.position.set(-wc.side * 0.25, -0.05, 0);
    knuckle.add(arm);

    const wheelSpin = new THREE.Group();
    const tire = new THREE.Mesh(g.tireGeo, m.tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    wheelSpin.add(tire);

    const rim = new THREE.Mesh(g.rimGeo, m.alloyMat);
    if (wc.side < 0) rim.rotation.y = Math.PI;
    wheelSpin.add(rim);

    // 10 crisp concave Y-split spokes (Image 1 alloy style!)
    for (let s = 0; s < 5; s++) {
      const a = (s * Math.PI * 2) / 5;
      for (const off of [-0.15, 0.15]) {
        const spoke = new THREE.Mesh(g.spokeGeo, m.alloyMat);
        const sa = a + off;
        spoke.position.set(wc.side * 0.145, Math.cos(sa) * 0.15, Math.sin(sa) * 0.15);
        spoke.rotation.x = -sa;
        wheelSpin.add(spoke);
      }
    }

    const rotor = new THREE.Mesh(g.rotorGeo, m.rotorMat);
    rotor.position.x = -wc.side * 0.02;
    wheelSpin.add(rotor);

    const hub = new THREE.Mesh(g.hubGeo, caliperMat);
    hub.position.x = wc.side * 0.125;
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
    boostLight,
    brakeLightMat,
    reverseLightMat,
    dimensions: { width: 2.12, height: 1.36, length: 4.48 },
    ownedMaterials: [
      liveryTex, paintMat, brakeLightMat, reverseLightMat,
      caliperMat, thrusterGlowMat, flameOuterMat, flameInnerMat,
    ],
    hasAnimatedWheels: true,
  };
}

export function disposeSharedCarAssets() {
  if (!sharedAssets) return;
  for (const geo of Object.values(sharedAssets.geometries)) geo.dispose();
  for (const mat of Object.values(sharedAssets.materials)) mat.dispose();
  for (const tex of Object.values(sharedAssets.tirePBR)) tex?.dispose();
  for (const tex of Object.values(sharedAssets.metalPBR)) tex?.dispose();
  for (const tex of Object.values(sharedAssets.perfMesh)) tex?.dispose();
  sharedAssets = null;
}
