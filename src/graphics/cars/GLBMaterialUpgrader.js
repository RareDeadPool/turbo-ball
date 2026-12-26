import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  buildJetTurbine,
  buildWheelUnit,
  createCarMaterialPack,
  createRimGeometry,
} from './CarPartsLibrary.js';
import { PAINT_FINISHES } from '../paint/CarPaintEngine.js';
import { hash2, heightToNormalCanvas } from '../TextureFactory.js';

let _sharedCarbonNorm = null;
let _sharedBrushedNorm = null;

function getSharedMaps() {
  if (typeof document === 'undefined') return {};
  if (!_sharedCarbonNorm) {
    const ch = document.createElement('canvas');
    ch.width = ch.height = 256;
    const cg = ch.getContext('2d');
    cg.fillStyle = '#404040';
    cg.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 8) {
      for (let x = 0; x < 256; x += 8) {
        const even = ((x + y) / 8) % 2 === 0;
        cg.fillStyle = even ? '#d0d0d0' : '#242424';
        cg.fillRect(x, y, 7, 3);
        cg.fillStyle = even ? '#2b2b2b' : '#c0c0c0';
        cg.fillRect(x, y + 4, 3, 4);
      }
    }
    _sharedCarbonNorm = new THREE.CanvasTexture(heightToNormalCanvas(ch, 2.8));
    _sharedCarbonNorm.wrapS = _sharedCarbonNorm.wrapT = THREE.RepeatWrapping;
    _sharedCarbonNorm.repeat.set(14, 14);
  }
  if (!_sharedBrushedNorm) {
    const bh = document.createElement('canvas');
    bh.width = bh.height = 256;
    const bg = bh.getContext('2d');
    bg.fillStyle = '#808080';
    bg.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y++) {
      const v = Math.round(98 + hash2(y, 5.7) * 60);
      bg.fillStyle = `rgb(${v},${v},${v})`;
      bg.fillRect(0, y, 256, 1);
    }
    _sharedBrushedNorm = new THREE.CanvasTexture(heightToNormalCanvas(bh, 1.1));
    _sharedBrushedNorm.wrapS = _sharedBrushedNorm.wrapT = THREE.RepeatWrapping;
    _sharedBrushedNorm.repeat.set(8, 8);
  }
  return { carbonNorm: _sharedCarbonNorm, brushedNorm: _sharedBrushedNorm };
}

/**
 * Transforms the flat SketchUp `vulcan.glb` shell into a commercial-grade sci-fi jet racer:
 * - Two-tone PBR armor hull (brushed metallic clearcoat primary + woven forged carbon secondary)
 * - Fighter-jet iridescent smoked clearcoat canopy
 * - Replaces all 4 flat SketchUp wheel sub-meshes with detailed CarPartsLibrary wheel assemblies
 *   (beveled treaded rubber tires, deep-dish switchable rims, slotted rotors, painted calipers & accent ring)
 * - Mounts machined heat-blued LatheGeometry twin jet turbines & glowing wingtip nav accents
 * - Preserves full BVH + DecalGeometry spraying & live customization hooks
 */
export function enhanceVulcanGLB(rig, config = {}) {
  const { root, bodyGroup, solidMeshes } = rig;
  const maps = getSharedMaps();
  const mats = createCarMaterialPack({
    anisotropy: config.anisotropy ?? 8,
    rimColor: config.rimColor ?? '#b8c9dc',
    caliperColor: config.caliperColor ?? config.accentColor ?? '#00E5FF',
    accentColor: config.accentColor ?? '#00E5FF',
  });

  // 1. Identify SketchUp wheel sub-meshes (Material2_5..16) and compute 4 exact corner wheel centers
  const wheelMeshes = [];
  const bodyMeshes = [];
  let canopyMesh = null;

  root.updateMatrixWorld(true);
  for (const m of solidMeshes) {
    const b = new THREE.Box3().setFromObject(m);
    const sz = b.getSize(new THREE.Vector3());
    const matName = m.material?.name || '';
    if (/glass/i.test(matName)) {
      canopyMesh = m;
    } else if (sz.z < 1.25 && sz.y < 1.25 && sz.x < 0.75) {
      wheelMeshes.push({ mesh: m, box: b, center: b.getCenter(new THREE.Vector3()), size: sz });
    } else {
      bodyMeshes.push(m);
    }
  }

  // Group hidden wheel parts into 4 distinct corners (FL, FR, RL, RR) using outer tire bounds
  const cornerMap = { FL: null, FR: null, RL: null, RR: null };
  for (const wm of wheelMeshes) {
    wm.mesh.visible = false; // Hide flat SketchUp tire/rim/cap geometry
    const key = wm.center.z >= 0 ? (wm.center.x < 0 ? 'FL' : 'FR') : (wm.center.x < 0 ? 'RL' : 'RR');
    if (!cornerMap[key] || wm.size.y > cornerMap[key].size.y) {
      cornerMap[key] = wm;
    }
  }

  // Remove old placeholder SketchUp wheel assemblies from rig
  for (const old of rig.wheelAssemblies) {
    old.knuckle?.removeFromParent?.();
  }

  // 2. Replace with high-detail TurboBall wheel assemblies (beveled tire + switchable rim + rotor + caliper!)
  const rimStyle = config.rimStyle ?? 'cyberblade';
  const newUnits = [];
  const rimAccentMats = [];
  for (const corner of ['FL', 'FR', 'RL', 'RR']) {
    const found = cornerMap[corner];
    const side = corner.endsWith('L') ? -1 : 1;
    const isFront = corner.startsWith('F');
    const localC = found
      ? root.worldToLocal(found.center.clone())
      : new THREE.Vector3(side * 0.96, -0.34, isFront ? 1.52 : -1.36);
    const radius = found ? Math.max(0.34, Math.min(0.46, found.size.y * 0.5)) : 0.4;
    const width = found ? Math.max(0.3, Math.min(0.48, found.size.x * 1.05)) : (isFront ? 0.34 : 0.42);

    const unit = buildWheelUnit({
      name: corner,
      x: localC.x,
      y: -0.722 + radius, // Snap tire bottom flush to ground plane!
      z: localC.z,
      radius,
      width,
      isFront,
      side,
      rimStyle,
      mats,
    });
    // Add crisp glowing sci-fi rim lip accent ring tracking car's accent color
    const accentLip = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.68, 0.016, 8, 28).rotateY(Math.PI * 0.5),
      mats.accentMat,
    );
    accentLip.position.x = side * (width * 0.48);
    unit.wheelSpin.add(accentLip);
    rimAccentMats.push(mats.accentMat);

    root.add(unit.knuckle);
    newUnits.push(unit);
  }

  // 3. Upgrade flat SketchUp body panels into rich two-tone metallic + forged carbon PBR!
  const finishPreset = PAINT_FINISHES.find((f) => f.id === (config.finish ?? 'metallic')) ?? PAINT_FINISHES[3];
  const primaryHex = config.primaryColor || '#334a66'; // Sleek aerospace gunmetal-blue default

  const primaryHullMat = new THREE.MeshPhysicalMaterial({
    name: 'vulcan-primary-hull',
    color: new THREE.Color(primaryHex),
    metalness: finishPreset.metalness,
    roughness: finishPreset.roughness,
    clearcoat: Math.max(0.85, finishPreset.clearcoat ?? 0),
    clearcoatRoughness: Math.min(0.14, finishPreset.clearcoatRoughness ?? 0.08),
    iridescence: 0.25,
    iridescenceIOR: 1.45,
    normalMap: maps.brushedNorm ?? null,
    normalScale: new THREE.Vector2(0.28, 0.28),
    envMapIntensity: 1.75,
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    name: 'vulcan-forged-carbon',
    color: new THREE.Color('#141b24'),
    metalness: 0.44,
    roughness: 0.34,
    clearcoat: 0.68,
    clearcoatRoughness: 0.16,
    normalMap: maps.carbonNorm ?? null,
    normalScale: new THREE.Vector2(0.95, 0.95),
    envMapIntensity: 1.35,
  });

  const titaniumTrimMat = new THREE.MeshPhysicalMaterial({
    name: 'vulcan-titanium-trim',
    color: new THREE.Color('#1f2a38'),
    metalness: 0.9,
    roughness: 0.28,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
    normalMap: maps.brushedNorm ?? null,
    normalScale: new THREE.Vector2(0.45, 0.45),
    envMapIntensity: 1.55,
  });

  const canopyMat = new THREE.MeshPhysicalMaterial({
    name: 'vulcan-jet-canopy',
    color: new THREE.Color('#060c16'),
    roughness: 0.04,
    metalness: 0.32,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    iridescence: 0.72,
    iridescenceIOR: 1.6,
    transparent: true,
    opacity: 0.84,
    envMapIntensity: 2.2,
    side: THREE.DoubleSide,
  });

  const paintableMeshes = [];
  for (let i = 0; i < bodyMeshes.length; i++) {
    const m = bodyMeshes[i];
    if (m.name === 'Material2' || m.name === 'Material2_1') {
      m.material = primaryHullMat;
      paintableMeshes.push(m);
    } else if (m.name === 'Material2_2') {
      m.material = carbonMat;
      paintableMeshes.push(m);
    } else {
      m.material = titaniumTrimMat;
      paintableMeshes.push(m);
    }
    m.castShadow = true;
    m.receiveShadow = true;
    try { m.geometry.computeBoundsTree?.(); } catch { /* noop */ }
  }
  if (canopyMesh) {
    canopyMesh.material = canopyMat;
    canopyMesh.castShadow = false;
    canopyMesh.receiveShadow = false;
  }

  // 4. Mount twin machined heat-blued jet turbines & glowing wingtip nav strobes
  const rearZ = -2.14;
  const turbineL = buildJetTurbine({ pos: [-0.46, -0.26, rearZ], radius: 0.19, length: 0.62, mats });
  const turbineR = buildJetTurbine({ pos: [0.46, -0.26, rearZ], radius: 0.19, length: 0.62, mats });
  const strobeGeo = new THREE.BoxGeometry(0.06, 0.05, 0.62);
  const strobeL = new THREE.Mesh(strobeGeo, mats.accentMat);
  strobeL.position.set(-1.12, -0.14, -1.62);
  const strobeR = new THREE.Mesh(strobeGeo, mats.accentMat);
  strobeR.position.set(1.12, -0.14, -1.62);
  bodyGroup.add(turbineL, turbineR, strobeL, strobeR);

  // Sync afterburners to turbine exhaust exits
  if (rig.flames?.[0]) {
    rig.flames[0].position.set(0, 0, -0.18);
  }

  // 5. Wire upgraded rig hooks (live paint, finish, ALL 4 rim styles, caliper, accent & wheels!)
  rig.paintableMeshes = paintableMeshes;
  rig.solidMeshes = [...bodyMeshes, ...(canopyMesh ? [canopyMesh] : [])];
  rig.classified = {
    bodyPaint: [primaryHullMat],
    glass: canopyMesh ? [canopyMat] : [],
    rims: [mats.rimMat],
    calipers: [mats.caliperMat],
    tires: [mats.rubberMat],
    lights: [mats.accentMat],
    trim: [carbonMat, titaniumTrimMat],
  };
  rig.wheelAssemblies = newUnits;
  rig.wheels = {
    fl: newUnits.find((w) => w.name === 'FL'),
    fr: newUnits.find((w) => w.name === 'FR'),
    rl: newUnits.find((w) => w.name === 'RL'),
    rr: newUnits.find((w) => w.name === 'RR'),
  };
  rig.wheelContactOffsets = newUnits.map((w) => ({ x: w.baseX, y: 0, z: w.baseZ }));
  rig.ownedMaterials.push(...mats.owned, primaryHullMat, carbonMat, titaniumTrimMat, canopyMat);
  rig.source = 'glb-vulcan-upgraded';

  rig.setPrimaryColor = (hex) => { primaryHullMat.color.set(hex); };
  rig.setFinish = (finishId) => {
    const preset = PAINT_FINISHES.find((f) => f.id === finishId) ?? PAINT_FINISHES[0];
    primaryHullMat.roughness = preset.roughness;
    primaryHullMat.metalness = preset.metalness;
    primaryHullMat.clearcoat = preset.clearcoat ?? 0;
    primaryHullMat.clearcoatRoughness = preset.clearcoatRoughness ?? 0.25;
    primaryHullMat.iridescence = preset.iridescence ?? 0;
    primaryHullMat.normalMap = preset.id === 'carbon' ? maps.carbonNorm : maps.brushedNorm;
    primaryHullMat.normalScale.set(preset.id === 'carbon' ? 1.15 : 0.28, preset.id === 'carbon' ? 1.15 : 0.28);
    primaryHullMat.needsUpdate = true;
  };
  rig.setRimStyle = (styleId) => {
    for (const w of newUnits) {
      const { radius, width, side } = w.rimMesh.userData.rimMeta;
      const oldGeo = w.rimMesh.geometry;
      w.rimMesh.geometry = createRimGeometry(styleId, radius, width, side);
      oldGeo.dispose();
    }
  };
  rig.setRimColor = (hex) => { mats.rimMat.color.set(hex); };
  rig.setCaliperColor = (hex) => { mats.caliperMat.color.set(hex); };
  rig.setAccentColor = (hex) => {
    mats.accentMat.color.set(hex);
    mats.accentMat.emissive.set(hex);
  };
  rig.updateWheels = (steerAngle, wheelSpin, wheelStates = []) => {
    for (let i = 0; i < newUnits.length; i++) {
      const wa = newUnits[i];
      const comp = Math.max(-0.14, Math.min(0.16, (wheelStates[i] ?? 0) * 0.42));
      wa.knuckle.position.y = wa.baseY + comp;
      wa.knuckle.rotation.y = wa.isFront ? -steerAngle * 0.44 : 0;
      wa.wheelSpin.rotation.x = wheelSpin;
    }
  };

  return rig;
}

/**
 * Pre-processes the raw SketchUp `truck.glb` (4,187 meshes + 534 LineSegments!) into
 * 5 clean, merged, zero-ink-line draw calls before `autoRigGLBCar` runs:
 *  - Goliath_Body_Paint (Color_M06 cab/hood armor)
 *  - Goliath_Chrome_Trim (Color_M08 / Color_M02 / Color_M07 chrome tanks, grille & trim)
 *  - Goliath_Steel_Trim (Color_M04 & dark chassis/tires/flatbed)
 *  - Goliath_Window_Glass (Translucent_Glass_Gray / Translucent_Glass_Blue)
 *  - Goliath_Amber_Lights (Translucent_Glass_Gold)
 */
export function preprocessGoliathTruck(rawScene) {
  rawScene.updateMatrixWorld(true);
  const buckets = {
    body: [],
    chrome: [],
    steel: [],
    glass: [],
    amber: [],
  };

  const toCleanGeo = (mesh) => {
    let g = mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    if (g.index) {
      const ni = g.toNonIndexed();
      g.dispose();
      g = ni;
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    // Strip mismatched optional attributes so mergeGeometries never returns null
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    }
    return g;
  };

  rawScene.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    const mn = o.material?.name || '';
    if (/edge_color/i.test(mn)) return;
    const g = toCleanGeo(o);
    if (mn === 'Color_M06') buckets.body.push(g);
    else if (mn === 'Color_M08' || mn === 'Color_M02' || mn === 'Color_M07' || mn === 'Color_M09') buckets.chrome.push(g);
    else if (mn === 'Translucent_Glass_Gray' || mn === 'Translucent_Glass_Blue') buckets.glass.push(g);
    else if (mn === 'Translucent_Glass_Gold') buckets.amber.push(g);
    else buckets.steel.push(g);
  });

  const out = new THREE.Group();
  out.name = 'goliath-truck-merged';
  const addBucket = (name, list, matOpts) => {
    if (list.length === 0) return;
    const merged = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ name, ...matOpts }));
    mesh.name = name;
    mesh.castShadow = !/Glass|Lights/i.test(name);
    mesh.receiveShadow = true;
    out.add(mesh);
  };

  addBucket('Goliath_Body_Paint', buckets.body, { color: '#2e4158', metalness: 0.85, roughness: 0.28 });
  addBucket('Goliath_Chrome_Trim', buckets.chrome, { color: '#b4c2d0', metalness: 0.94, roughness: 0.22 });
  addBucket('Goliath_Steel_Trim', buckets.steel, { color: '#161b24', metalness: 0.38, roughness: 0.72 });
  addBucket('Goliath_Window_Glass', buckets.glass, { color: '#060c14', transparent: true, opacity: 0.78, roughness: 0.06 });
  addBucket('Goliath_Amber_Lights', buckets.amber, { color: '#ffae24', emissive: '#ff9010', emissiveIntensity: 2.8 });
  return out;
}

/**
 * Enhances the merged `goliath.glb` heavy rig truck with two-tone metallic clearcoat PBR,
 * chrome accents, dark rubber/steel chassis, smoked clearcoat glass, glowing amber marker
 * lamps, quad front LED headlights, rear taillight bars & twin heavy-duty rear jet turbines.
 */
export function enhanceGoliathGLB(rig, config = {}) {
  const { bodyGroup, solidMeshes } = rig;
  const maps = getSharedMaps();
  const mats = createCarMaterialPack({
    anisotropy: config.anisotropy ?? 8,
    rimColor: config.rimColor ?? '#c4ced8',
    caliperColor: config.caliperColor ?? config.accentColor ?? '#00E5FF',
    accentColor: config.accentColor ?? '#00E5FF',
  });

  const finishPreset = PAINT_FINISHES.find((f) => f.id === (config.finish ?? 'metallic')) ?? PAINT_FINISHES[3];
  const primaryHex = config.primaryColor || '#2e4158';

  const bodyMat = new THREE.MeshPhysicalMaterial({
    name: 'goliath-armored-paint',
    color: new THREE.Color(primaryHex),
    metalness: finishPreset.metalness,
    roughness: finishPreset.roughness,
    clearcoat: Math.max(0.75, finishPreset.clearcoat ?? 0.35),
    clearcoatRoughness: Math.min(0.22, finishPreset.clearcoatRoughness ?? 0.16),
    normalMap: maps.brushedNorm ?? null,
    normalScale: new THREE.Vector2(0.32, 0.32),
    envMapIntensity: 1.65,
  });
  const chromeMat = new THREE.MeshPhysicalMaterial({
    name: 'goliath-chrome-trim',
    color: new THREE.Color(config.rimColor ?? '#b4c2d0'),
    metalness: 0.94,
    roughness: 0.22,
    clearcoat: 0.5,
    envMapIntensity: 1.85,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    name: 'goliath-steel-trim',
    color: new THREE.Color('#161b24'),
    metalness: 0.38,
    roughness: 0.72,
    normalMap: maps.brushedNorm ?? null,
    normalScale: new THREE.Vector2(0.45, 0.45),
    envMapIntensity: 1.2,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    name: 'goliath-smoked-glass',
    color: new THREE.Color('#060c14'),
    roughness: 0.05,
    metalness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.82,
    envMapIntensity: 2.0,
    side: THREE.DoubleSide,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    name: 'goliath-amber-lights',
    color: '#ffae24',
    emissive: '#ff9010',
    emissiveIntensity: 3.0,
    roughness: 0.18,
  });

  const paintableMeshes = [];
  for (const m of solidMeshes) {
    const n = m.name || '';
    if (/Chrome/i.test(n)) m.material = chromeMat;
    else if (/Glass/i.test(n)) m.material = glassMat;
    else if (/Lights/i.test(n)) m.material = amberMat;
    else if (/Steel|Trim/i.test(n)) m.material = steelMat;
    else {
      m.material = bodyMat;
      paintableMeshes.push(m);
      try { m.geometry.computeBoundsTree?.(); } catch { /* noop */ }
    }
    m.castShadow = !/Glass|Lights/i.test(n);
    m.receiveShadow = true;
  }

  // Twin rear heavy-duty jet turbines + rear crimson taillights anchored to actual rear bumper!
  const rearZ = rig.boundingBox.min.z + 0.06;
  const halfW = rig.boundingBox.max.x;
  const baseY = rig.boundingBox.min.y + 0.48;
  const tlGeo = new THREE.BoxGeometry(0.24, 0.11, 0.06);
  for (const lx of [-halfW * 0.68, halfW * 0.68]) {
    const tl = new THREE.Mesh(tlGeo, mats.brakeLightMat);
    tl.position.set(lx, baseY + 0.08, rearZ - 0.03);
    bodyGroup.add(tl);
  }
  const turbineL = buildJetTurbine({ pos: [-halfW * 0.48, baseY, rearZ + 0.14], radius: 0.21, length: 0.66, mats });
  const turbineR = buildJetTurbine({ pos: [halfW * 0.48, baseY, rearZ + 0.14], radius: 0.21, length: 0.66, mats });
  bodyGroup.add(turbineL, turbineR);
  if (rig.flames?.[0]) rig.flames[0].position.set(0, baseY - rig.thrusters[0].y, rearZ - rig.thrusters[0].z - 0.12);

  rig.paintableMeshes = paintableMeshes;
  rig.classified = {
    bodyPaint: [bodyMat],
    glass: [glassMat],
    rims: [chromeMat],
    calipers: [mats.caliperMat],
    tires: [steelMat],
    lights: [amberMat, mats.accentMat, mats.brakeLightMat],
    trim: [steelMat, chromeMat],
  };
  rig.ownedMaterials.push(...mats.owned, bodyMat, chromeMat, steelMat, glassMat, amberMat);
  rig.source = 'glb-goliath-truck';

  rig.setPrimaryColor = (hex) => { bodyMat.color.set(hex); };
  rig.setFinish = (finishId) => {
    const p = PAINT_FINISHES.find((f) => f.id === finishId) ?? PAINT_FINISHES[0];
    bodyMat.roughness = p.roughness;
    bodyMat.metalness = p.metalness;
    bodyMat.clearcoat = p.clearcoat ?? 0;
    bodyMat.clearcoatRoughness = p.clearcoatRoughness ?? 0.25;
    bodyMat.iridescence = p.iridescence ?? 0;
    bodyMat.normalMap = p.id === 'carbon' ? maps.carbonNorm : maps.brushedNorm;
    bodyMat.normalScale.set(p.id === 'carbon' ? 1.15 : 0.32, p.id === 'carbon' ? 1.15 : 0.32);
    bodyMat.needsUpdate = true;
  };
  rig.setRimColor = (hex) => { chromeMat.color.set(hex); };
  rig.setAccentColor = (hex) => {
    mats.accentMat.color.set(hex);
    mats.accentMat.emissive.set(hex);
  };
  return rig;
}

/**
 * Enhances `riot_control.glb` (armored vintage Zuk riot van) while keeping its baked PBR textures:
 * - Boosts reflection response & emissives so headlights pop under selective bloom
 * - Adds roof-mounted armored Riot Control dual blue/red LED siren lightbar
 * - Mounts twin machined heat-blued LatheGeometry rear jet turbines synced to afterburners
 * - Keeps full BVH + DecalGeometry & live Garage finish/tint support
 */
export function enhanceRiotControlGLB(rig, config = {}) {
  const { bodyGroup, solidMeshes } = rig;
  const mats = createCarMaterialPack({
    anisotropy: config.anisotropy ?? 8,
    rimColor: config.rimColor ?? '#c4ced8',
    caliperColor: config.caliperColor ?? config.accentColor ?? '#00E5FF',
    accentColor: config.accentColor ?? '#00E5FF',
  });

  for (const m of solidMeshes) {
    if (m.material) {
      if ('envMapIntensity' in m.material) m.material.envMapIntensity = 1.45;
      if (m.material.emissive && m.material.emissiveIntensity < 1.5) {
        m.material.emissiveIntensity = 1.65;
      }
      m.material.needsUpdate = true;
    }
    m.castShadow = true;
    m.receiveShadow = true;
    if (!m.isSkinnedMesh && m.geometry?.attributes?.position) {
      try { m.geometry.computeBoundsTree?.(); } catch { /* noop */ }
    }
  }

  // Roof-mounted Riot Control armored siren lightbar (Blue + Crimson LED pods)
  const barGroup = new THREE.Group();
  barGroup.name = 'riot-lightbar';
  const topY = rig.boundingBox.max.y - 0.04;
  const baseBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.07, 0.24),
    mats.matteDark,
  );
  const redMat = new THREE.MeshStandardMaterial({
    color: '#ff2244',
    emissive: '#ff1838',
    emissiveIntensity: 3.2,
    roughness: 0.15,
  });
  const blueMat = new THREE.MeshStandardMaterial({
    color: '#2288ff',
    emissive: '#1078ff',
    emissiveIntensity: 3.2,
    roughness: 0.15,
  });
  const podGeo = new THREE.BoxGeometry(0.44, 0.12, 0.2);
  const podL = new THREE.Mesh(podGeo, blueMat);
  podL.position.set(-0.32, 0.07, 0);
  const podR = new THREE.Mesh(podGeo, redMat);
  podR.position.set(0.32, 0.07, 0);
  barGroup.add(baseBar, podL, podR);
  barGroup.position.set(0, topY, 0.52);

  // Twin rear heavy-duty jet turbines
  const turbineL = buildJetTurbine({ pos: [-0.46, -0.26, -2.18], radius: 0.19, length: 0.62, mats });
  const turbineR = buildJetTurbine({ pos: [0.46, -0.26, -2.18], radius: 0.19, length: 0.62, mats });
  bodyGroup.add(barGroup, turbineL, turbineR);
  if (rig.flames?.[0]) rig.flames[0].position.set(0, 0, -0.2);

  rig.ownedMaterials.push(...mats.owned, redMat, blueMat);
  rig.source = 'glb-riot-control-upgraded';
  return rig;
}

/**
 * Enhances `tasman.glb` (2025 Kia Tasman off-road pickup):
 * - Fixes Sketchfab's exported chalky roughness=0.999 on carpaint_* into glossy clearcoat metallic!
 * - Boosts emissive headlamps, DRLs & rear light bars for selective bloom
 * - Mounts twin machined heat-blued LatheGeometry rear jet turbines under the pickup bumper
 * - Keeps full BVH + DecalGeometry & live Garage paint/finish customization
 */
export function enhanceTasmanGLB(rig, config = {}) {
  const { bodyGroup, solidMeshes } = rig;
  const mats = createCarMaterialPack({
    anisotropy: config.anisotropy ?? 8,
    rimColor: config.rimColor ?? '#c4ced8',
    caliperColor: config.caliperColor ?? '#ff2a3c',
    accentColor: config.accentColor ?? '#00E5FF',
  });

  const finishPreset = PAINT_FINISHES.find((f) => f.id === (config.finish ?? 'metallic')) ?? PAINT_FINISHES[3];
  const paintMats = [];
  for (const m of solidMeshes) {
    const mat = m.material;
    if (!mat) continue;
    if (/carpaint/i.test(mat.name || '')) {
      mat.roughness = finishPreset.roughness;
      mat.metalness = finishPreset.metalness;
      if ('clearcoat' in mat) mat.clearcoat = Math.max(0.82, finishPreset.clearcoat ?? 0.8);
      if ('clearcoatRoughness' in mat) mat.clearcoatRoughness = Math.min(0.14, finishPreset.clearcoatRoughness ?? 0.1);
      if ('envMapIntensity' in mat) mat.envMapIntensity = 1.65;
      if (config.primaryColor && mat.color) mat.color.set(config.primaryColor);
      mat.needsUpdate = true;
      if (!paintMats.includes(mat)) paintMats.push(mat);
    } else if (/lights_on|turn_signal|headlamp_main/i.test(mat.name || '') && mat.emissive) {
      mat.emissiveIntensity = Math.max(mat.emissiveIntensity ?? 0, 2.8);
    } else if (/Highglossy_Dark_Red/i.test(mat.name || '')) {
      if (!rig.classified.calipers.includes(mat)) rig.classified.calipers.push(mat);
    }
  }

  // Twin rear heavy-duty jet turbines tucked cleanly below pickup tailgate bumper
  const turbineL = buildJetTurbine({ pos: [-0.46, -0.22, -2.12], radius: 0.17, length: 0.58, mats });
  const turbineR = buildJetTurbine({ pos: [0.46, -0.22, -2.12], radius: 0.17, length: 0.58, mats });
  bodyGroup.add(turbineL, turbineR);
  if (rig.flames?.[0]) rig.flames[0].position.set(0, 0, -0.18);

  if (paintMats.length > 0) {
    rig.classified.bodyPaint = paintMats;
  }
  rig.ownedMaterials.push(...mats.owned);
  rig.source = 'glb-tasman-upgraded';
  return rig;
}

/**
 * Fixes & upgrades `scorpion.glb` (displayed as APEX-X):
 * - Previously only `Object_16` (fender/grille trim strips) was tagged `bodyPaint` while the
 *   actual 20,824-tri main body (`Object_18` / `mat_4.002`, exported with roughness=1.0) stayed
 *   stuck in matte charcoal `trim`.
 * - Routes `Object_18` -> clearcoat metallic `bodyPaint` (preserving baked panel normalMap/map),
 *   `Object_16` -> sleek dark satin accent trim, `mat_5.001` -> brushed alloy rims,
 *   `Material.001` -> matte rubber tires, `Material.002` -> glowing headlights & `Glass` -> smoked glass.
 */
export function enhanceApexXGLB(rig, config = {}) {
  const { solidMeshes } = rig;
  const finishPreset = PAINT_FINISHES.find((f) => f.id === (config.finish ?? 'metallic')) ?? PAINT_FINISHES[3];

  const paintMats = [];
  const trimMats = [];
  const rimMats = [];
  const tireMats = [];
  const lightMats = [];
  const paintableMeshes = [];

  for (const m of solidMeshes) {
    const mat = m.material;
    if (!mat) continue;
    const mn = mat.name || '';

    if (m.name === 'Object_18' || /mat_4\.002/i.test(mn)) {
      const upgraded = mat.isMeshPhysicalMaterial
        ? mat
        : new THREE.MeshPhysicalMaterial({
            name: mn,
            color: new THREE.Color(config.primaryColor || '#1474e8'),
            map: mat.map ?? null,
            normalMap: mat.normalMap ?? null,
            roughnessMap: mat.roughnessMap ?? null,
            metalnessMap: mat.metalnessMap ?? null,
            envMapIntensity: 1.75,
          });
      upgraded.color.set(config.primaryColor || '#1474e8');
      upgraded.roughness = finishPreset.roughness;
      upgraded.metalness = finishPreset.metalness;
      upgraded.clearcoat = Math.max(0.85, finishPreset.clearcoat ?? 0.85);
      upgraded.clearcoatRoughness = Math.min(0.12, finishPreset.clearcoatRoughness ?? 0.08);
      upgraded.iridescence = finishPreset.iridescence ?? 0;
      upgraded.envMapIntensity = 1.75;
      upgraded.needsUpdate = true;
      m.material = upgraded;
      if (!paintMats.includes(upgraded)) paintMats.push(upgraded);
      paintableMeshes.push(m);
      rig.ownedMaterials.push(upgraded);
    } else if (m.name === 'Object_16' || /mat_3\.002/i.test(mn)) {
      // Widebody fender flares / vents / rear louvers -> dark satin contrast armor
      mat.color.set('#141a22');
      mat.roughness = 0.36;
      mat.metalness = 0.48;
      if ('clearcoat' in mat) mat.clearcoat = 0.55;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 1.35;
      mat.needsUpdate = true;
      if (!trimMats.includes(mat)) trimMats.push(mat);
    } else if (/mat_5\.001/i.test(mn)) {
      mat.color.set(config.rimColor || '#cfd8e3');
      mat.metalness = 0.92;
      mat.roughness = 0.22;
      if ('envMapIntensity' in mat) mat.envMapIntensity = 1.65;
      mat.needsUpdate = true;
      if (!rimMats.includes(mat)) rimMats.push(mat);
    } else if (/Material\.001/i.test(mn)) {
      mat.color.set('#151920');
      mat.metalness = 0.04;
      mat.roughness = 0.92;
      mat.needsUpdate = true;
      if (!tireMats.includes(mat)) tireMats.push(mat);
    } else if (/Material\.002/i.test(mn)) {
      mat.color.set('#e8f4ff');
      if (mat.emissive) mat.emissive.set(config.accentColor || '#b8ecff');
      mat.emissiveIntensity = 2.6;
      mat.needsUpdate = true;
      if (!lightMats.includes(mat)) lightMats.push(mat);
    } else if (/mat_6\.002|mat_16\.002/i.test(mn)) {
      mat.color.set('#1f2833');
      mat.metalness = 0.85;
      mat.roughness = 0.3;
      mat.needsUpdate = true;
      if (!trimMats.includes(mat)) trimMats.push(mat);
    }
  }

  rig.paintableMeshes = paintableMeshes;
  rig.classified.bodyPaint = paintMats;
  if (rimMats.length) rig.classified.rims = rimMats;
  if (tireMats.length) rig.classified.tires = tireMats;
  if (lightMats.length) rig.classified.lights = lightMats;
  if (trimMats.length) rig.classified.trim = trimMats;
  rig.source = 'glb-apex-x-upgraded';

  rig.setPrimaryColor = (hex) => {
    for (const pm of paintMats) if (pm.color) pm.color.set(hex);
  };
  rig.setFinish = (finishId) => {
    const p = PAINT_FINISHES.find((f) => f.id === finishId) ?? PAINT_FINISHES[0];
    for (const pm of paintMats) {
      pm.roughness = p.roughness;
      pm.metalness = p.metalness;
      pm.clearcoat = p.clearcoat ?? 0;
      pm.clearcoatRoughness = p.clearcoatRoughness ?? 0.25;
      pm.iridescence = p.iridescence ?? 0;
      pm.needsUpdate = true;
    }
  };
  rig.setRimColor = (hex) => {
    for (const rm of rimMats) if (rm.color) rm.color.set(hex);
  };
  return rig;
}
