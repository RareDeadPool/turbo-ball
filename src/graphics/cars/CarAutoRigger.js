import * as THREE from 'three';
import { BOOST_THEMES, buildAfterburners } from './CarPartsLibrary.js';
import { PAINT_FINISHES } from '../paint/CarPaintEngine.js';

const SHADOW_RE = /(shadow_gnd|^shadow_|car_shadow|ground_shadow|texblendobj)/i;
const GLASS_RE = /(glass|window|windshield|windscreen|canopy|visor)/i;
const TIRE_RE = /(tire|tyre|tread|rubber)/i;
const RIM_RE = /(rim|alloy|spoke|cristiano|dieci|wheel_metal|hub)/i;
const CALIPER_RE = /(caliper|brake_pad|brake)/i;
const LIGHT_RE = /(headlight|taillight|lamp|led|glow|beacon|bulb|drl)/i;
const PAINT_RE = /(\bpaint\b|_paint|paint_0|bodypaint|carpaint|car_paint|bonnet|hood|door|fender|body_ref|body_unref|dominus_body|octane_body|fennec.*body)/i;
const WHEEL_NODE_RE = /(wheel|tire|tyre|ttire|rim|alloy|dieci|cristiano|_wh_|^alpha[\s_-]*(fl|fr|bl|br|rl|rr))/i;
const BONE_END_RE = /_end_/i;

const CORNER_NAMES = ['FL', 'FR', 'RL', 'RR'];

function computeVisibleBox(rootObj) {
  rootObj.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  rootObj.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    tmp.setFromObject(o);
    if (!tmp.isEmpty()) box.union(tmp);
  });
  return box;
}

function cloneAndUpgradeMaterial(mat, bucket) {
  const m = mat.clone();
  m.userData._origColor = m.color ? m.color.clone() : new THREE.Color('#ffffff');
  m.userData._origRoughness = m.roughness ?? 0.5;
  m.userData._origMetalness = m.metalness ?? 0.2;
  m.userData._origEmissive = m.emissive ? m.emissive.clone() : new THREE.Color('#000000');
  m.userData._origEmissiveIntensity = m.emissiveIntensity ?? 0;
  m.userData._origNormalMap = m.normalMap ?? null;
  m.userData._bucket = bucket;

  if ('envMapIntensity' in m) m.envMapIntensity = 1.35;

  if (bucket === 'glass') {
    const phys = new THREE.MeshPhysicalMaterial({
      name: m.name,
      color: new THREE.Color('#0b1119'),
      roughness: 0.06,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.68,
      envMapIntensity: 1.85,
      side: THREE.DoubleSide,
    });
    m.dispose();
    return phys;
  }
  if (bucket === 'tires') {
    m.roughness = Math.max(m.roughness ?? 0.85, 0.86);
    m.metalness = 0.04;
  } else if (bucket === 'rims') {
    m.metalness = Math.max(m.metalness ?? 0.85, 0.86);
    m.roughness = Math.min(m.roughness ?? 0.26, 0.28);
  } else if (bucket === 'lights') {
    const isDark = m.emissive && m.emissive.r + m.emissive.g + m.emissive.b < 0.05;
    if (isDark && m.color) m.emissive.copy(m.color);
    m.emissiveIntensity = Math.max(m.emissiveIntensity ?? 0, 2.2);
  }
  return m;
}

function classifyMeshHeuristic(mesh, mat, maxArea) {
  const mn = `${mesh.name || ''} ${mesh.parent?.name || ''} ${mat.name || ''}`;
  if (GLASS_RE.test(mn) || (mat.transparent && (mat.opacity ?? 1) < 0.85)) return 'glass';
  if (LIGHT_RE.test(mn) || (mat.emissiveIntensity > 0.2 && mat.emissive && (mat.emissive.r + mat.emissive.g + mat.emissive.b) > 0.2)) {
    return 'lights';
  }
  if (CALIPER_RE.test(mn)) return 'calipers';
  if (TIRE_RE.test(mn)) return 'tires';
  if (RIM_RE.test(mn)) return 'rims';
  if (PAINT_RE.test(mn) && !/chassis_0|oct_chassis|dominus_chassis/i.test(mn)) return 'bodyPaint';

  // Surface-area fallback for unnamed Sketchfab materials (e.g. mat_4.002)
  const area = mesh.userData._approxArea ?? 0;
  if (area > maxArea * 0.28 && (mat.roughness ?? 0.5) < 0.85) return 'bodyPaint';
  return 'trim';
}

function computeApproxArea(mesh) {
  mesh.geometry.computeBoundingBox();
  const bb = mesh.geometry.boundingBox;
  if (!bb) return 0;
  const s = bb.getSize(new THREE.Vector3());
  return 2 * (s.x * s.y + s.y * s.z + s.z * s.x);
}

function buildFinishPhysical(origMat, finishPreset) {
  const mat = origMat.isMeshPhysicalMaterial
    ? origMat
    : new THREE.MeshPhysicalMaterial({
        name: origMat.name,
        color: origMat.color?.clone() ?? new THREE.Color('#146ee0'),
        map: origMat.map ?? null,
        normalMap: origMat.normalMap ?? null,
        roughnessMap: origMat.roughnessMap ?? null,
        metalnessMap: origMat.metalnessMap ?? null,
        aoMap: origMat.aoMap ?? null,
        envMapIntensity: 1.35,
      });
  mat.userData._origColor = origMat.userData._origColor ?? mat.color.clone();
  mat.userData._origNormalMap = origMat.userData._origNormalMap ?? mat.normalMap ?? null;
  mat.userData._bucket = 'bodyPaint';
  mat.roughness = finishPreset.roughness;
  mat.metalness = finishPreset.metalness;
  mat.clearcoat = finishPreset.clearcoat ?? 0;
  mat.clearcoatRoughness = finishPreset.clearcoatRoughness ?? 0.25;
  mat.iridescence = finishPreset.iridescence ?? 0;
  mat.needsUpdate = true;
  return mat;
}

/**
 * Smart auto-rigger converting ANY downloaded Sketchfab/Blender .glb scene into a
 * normalized, shadow-casting, BVH-accelerated, wheel-spinning & steering TurboBall rig
 * with smart PBR material classification, twin afterburners & live customization hooks.
 */
export function autoRigGLBCar(id, rawScene, { calibration = {}, config = {}, targetLength = 4.55 } = {}) {
  const root = new THREE.Group();
  root.name = `glb-rig-${id}`;

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'glb-body-pivot';
  root.add(bodyGroup);

  const orientGroup = new THREE.Group();
  orientGroup.name = 'glb-orient';
  orientGroup.add(rawScene);
  bodyGroup.add(orientGroup);

  // 1. Hide baked ground-shadow planes (common on D1/Forza/Sketchfab rips like ronin.glb)
  const solidMeshes = [];
  rawScene.traverse((o) => {
    if (!o.isMesh) return;
    const matName = Array.isArray(o.material) ? o.material.map((m) => m?.name).join(' ') : o.material?.name || '';
    if (SHADOW_RE.test(o.name) || SHADOW_RE.test(o.parent?.name || '') || SHADOW_RE.test(matName)) {
      o.visible = false;
      return;
    }
    o.castShadow = true;
    o.receiveShadow = true;
    o.userData._approxArea = computeApproxArea(o);
    solidMeshes.push(o);
  });

  // 2. Apply rotationY calibration (or auto-orient longest horizontal axis along Z)
  const cal = {
    rotationY: calibration.rotationY ?? 0,
    scaleMultiplier: calibration.scaleMultiplier ?? 1.0,
    yOffset: calibration.yOffset ?? 0,
    wheelOffset: calibration.wheelOffset ?? 0,
    thrusterOffsets: calibration.thrusterOffsets ?? null,
    paintableMeshNames: Array.isArray(calibration.paintableMeshNames) ? [...calibration.paintableMeshNames] : [],
  };

  root.updateMatrixWorld(true);
  const rawBox = computeVisibleBox(rawScene);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  let autoRot = cal.rotationY;
  if (calibration.rotationY === undefined && rawSize.x > rawSize.z * 1.15) {
    autoRot = -Math.PI * 0.5;
  }
  orientGroup.rotation.y = autoRot;
  root.updateMatrixWorld(true);

  // 3. Uniform scale to match physics hitbox footprint, center X/Z, snap tires to y = -0.722
  const rotBox = computeVisibleBox(orientGroup);
  const rotSize = rotBox.getSize(new THREE.Vector3());
  const horizLen = Math.max(0.01, rotSize.z);
  const uniformScale = (targetLength / horizLen) * cal.scaleMultiplier;
  orientGroup.scale.setScalar(uniformScale);
  root.updateMatrixWorld(true);

  const scaledBox = computeVisibleBox(orientGroup);
  const center = scaledBox.getCenter(new THREE.Vector3());
  orientGroup.position.set(
    -center.x,
    -0.722 - scaledBox.min.y + cal.yOffset,
    -center.z,
  );
  root.updateMatrixWorld(true);

  // 4. Smart PBR Material Classification + per-car material cloning
  const maxArea = solidMeshes.reduce((a, m) => Math.max(a, m.userData._approxArea || 0), 0);
  const matCloneMap = new Map();
  const ownedMaterials = [];
  const classified = {
    bodyPaint: [],
    glass: [],
    rims: [],
    calipers: [],
    tires: [],
    lights: [],
    trim: [],
  };
  const paintableMeshes = [];
  const overrideSet = new Set(cal.paintableMeshNames);

  const registerMat = (origMat, bucket) => {
    const key = `${origMat.uuid}:${bucket}`;
    if (matCloneMap.has(key)) return matCloneMap.get(key);
    let cloned = cloneAndUpgradeMaterial(origMat, bucket);
    if (bucket === 'bodyPaint') {
      const preset = PAINT_FINISHES.find((f) => f.id === (config.finish ?? 'satin')) ?? PAINT_FINISHES[0];
      cloned = buildFinishPhysical(cloned, preset);
    }
    matCloneMap.set(key, cloned);
    ownedMaterials.push(cloned);
    if (!classified[bucket].includes(cloned)) classified[bucket].push(cloned);
    return cloned;
  };

  for (const mesh of solidMeshes) {
    if (Array.isArray(mesh.material)) continue;
    const orig = mesh.material;
    if (!orig) continue;
    let bucket = overrideSet.has(mesh.name) ? 'bodyPaint' : classifyMeshHeuristic(mesh, orig, maxArea);
    if (overrideSet.size > 0 && overrideSet.has(mesh.name)) bucket = 'bodyPaint';

    mesh.material = registerMat(orig, bucket);
    mesh.userData._bucket = bucket;

    if (bucket === 'bodyPaint') {
      paintableMeshes.push(mesh);
      // Fast BVH bounds tree for 144 FPS spray-paint raycasting
      if (!mesh.isSkinnedMesh && mesh.geometry?.attributes?.position) {
        try { mesh.geometry.computeBoundsTree?.(); } catch { /* ignore unsupported geo */ }
      }
    }
  }

  // Fallback: if no mesh qualified as bodyPaint, promote the largest non-glass/non-tire mesh
  if (paintableMeshes.length === 0 && solidMeshes.length > 0) {
    const sorted = [...solidMeshes]
      .filter((m) => m.userData._bucket !== 'glass' && m.userData._bucket !== 'tires')
      .sort((a, b) => (b.userData._approxArea || 0) - (a.userData._approxArea || 0));
    if (sorted[0]) {
      const m = sorted[0];
      m.material = registerMat(m.material, 'bodyPaint');
      m.userData._bucket = 'bodyPaint';
      paintableMeshes.push(m);
      if (!m.isSkinnedMesh) try { m.geometry.computeBoundsTree?.(); } catch { /* noop */ }
    }
  }

  // 5. Auto Wheel Detection & Rigging (Bone rigs first -> Group rigs -> Spatial corner fallback)
  const wheelBones = [];
  rawScene.traverse((o) => {
    if (o.isBone && !BONE_END_RE.test(o.name) && WHEEL_NODE_RE.test(o.name) && /(fl|fr|bl|br|rl|rr)/i.test(o.name)) {
      wheelBones.push(o);
    }
  });

  const normBox = computeVisibleBox(orientGroup);
  const normSize = normBox.getSize(new THREE.Vector3());
  const wheelAssemblies = [];
  const wheelUnitsByName = {};

  if (wheelBones.length >= 4) {
    // SkinnedMesh Bone rig (e.g. scorpion.glb!)
    const picked = wheelBones.slice(0, 4);
    for (const bone of picked) {
      const wp = bone.getWorldPosition(new THREE.Vector3());
      const localP = root.worldToLocal(wp.clone());
      const isFront = /fl|fr/i.test(bone.name) ? true : /bl|br|rl|rr/i.test(bone.name) ? false : localP.z >= 0;
      const isLeft = /fl|bl|rl/i.test(bone.name) ? true : /fr|br|rr/i.test(bone.name) ? false : localP.x >= 0;
      const corner = isFront ? (isLeft ? 'FL' : 'FR') : (isLeft ? 'RL' : 'RR');
      const restQuat = bone.quaternion.clone();

      // Local proxy objects keep compatibility with Car.syncVisual while bone rotates cleanly
      const knuckle = new THREE.Object3D();
      const wheelSpin = new THREE.Object3D();
      knuckle.position.copy(localP);
      const unit = {
        name: corner,
        isFront,
        baseX: localP.x,
        baseY: localP.y + cal.wheelOffset,
        baseZ: localP.z,
        radius: 0.38,
        knuckle,
        wheelSpin,
        bone,
        restQuat,
        restPos: bone.position.clone(),
      };
      wheelAssemblies.push(unit);
      wheelUnitsByName[corner.toLowerCase()] = unit;
    }
  } else {
    // Static Group/Mesh wheels (terminator.glb, apex_x.glb, ronin.glb, etc.)
    const candidateGroups = [];
    const seenDesc = new Set();
    rawScene.traverse((o) => {
      if (o === rawScene || o.isSkinnedMesh) return;
      if (seenDesc.has(o)) return;
      const hasMesh = o.isMesh || o.children.some((c) => c.isMesh);
      if (!hasMesh) return;
      // Match named wheel group containers first (avoid matching rim+tire separately!)
      if (!o.isMesh && WHEEL_NODE_RE.test(o.name) && o.children.length > 0 && o.children.every((c) => c.isMesh)) {
        const wb = new THREE.Box3().setFromObject(o);
        const ws = wb.getSize(new THREE.Vector3());
        if (ws.x < normSize.x * 0.45 && ws.z < normSize.z * 0.38) {
          candidateGroups.push(o);
          o.traverse((c) => seenDesc.add(c));
        }
      }
    });

    // If fewer than 4 named groups, try named wheel meshes directly
    if (candidateGroups.length < 4) {
      for (const m of solidMeshes) {
        if (seenDesc.has(m)) continue;
        if (WHEEL_NODE_RE.test(m.name) && !m.isSkinnedMesh) {
          const wb = new THREE.Box3().setFromObject(m);
          const ws = wb.getSize(new THREE.Vector3());
          if (ws.y < normSize.y * 0.85 && ws.z < normSize.z * 0.36 && ws.x < normSize.x * 0.42) {
            candidateGroups.push(m);
          }
        }
      }
    }

    // Spatial fallback: 4 lower-corner compact meshes
    if (candidateGroups.length < 4) {
      const lowers = solidMeshes
        .filter((m) => !candidateGroups.includes(m) && !m.isSkinnedMesh)
        .map((m) => {
          const wb = new THREE.Box3().setFromObject(m);
          const wc = wb.getCenter(new THREE.Vector3());
          const ws = wb.getSize(new THREE.Vector3());
          return { m, wc, ws };
        })
        .filter(({ wc, ws }) =>
          wc.y < normBox.min.y + normSize.y * 0.48 &&
          ws.z < normSize.z * 0.35 &&
          ws.x < normSize.x * 0.4 &&
          Math.abs(wc.x) > normSize.x * 0.2 &&
          Math.abs(wc.z) > normSize.z * 0.16,
        )
        .sort((a, b) => Math.abs(b.wc.x) - Math.abs(a.wc.x));
      for (const { m } of lowers) {
        if (candidateGroups.length >= 4) break;
        candidateGroups.push(m);
      }
    }

    // Pick best 4 distinct quadrant nodes (FL, FR, RL, RR)
    const buckets = { FL: null, FR: null, RL: null, RR: null };
    for (const node of candidateGroups) {
      const wb = new THREE.Box3().setFromObject(node);
      const wc = wb.getCenter(new THREE.Vector3());
      const corner = wc.z >= 0 ? (wc.x < 0 ? 'FL' : 'FR') : (wc.x < 0 ? 'RL' : 'RR');
      if (!buckets[corner]) buckets[corner] = { node, wb, wc };
    }

    for (const corner of CORNER_NAMES) {
      const entry = buckets[corner];
      if (!entry) continue;
      const { node, wb, wc } = entry;
      const ws = wb.getSize(new THREE.Vector3());
      const localC = root.worldToLocal(wc.clone());

      const knuckle = new THREE.Group();
      knuckle.name = `wheel-knuckle-${corner}`;
      knuckle.position.set(localC.x, localC.y + cal.wheelOffset, localC.z);
      const wheelSpin = new THREE.Group();
      wheelSpin.name = `wheel-spin-${corner}`;
      knuckle.add(wheelSpin);
      root.add(knuckle);
      root.updateMatrixWorld(true);
      wheelSpin.attach(node);

      const unit = {
        name: corner,
        isFront: corner.startsWith('F'),
        baseX: localC.x,
        baseY: localC.y + cal.wheelOffset,
        baseZ: localC.z,
        radius: Math.max(0.28, ws.y * 0.5),
        knuckle,
        wheelSpin,
      };
      wheelAssemblies.push(unit);
      wheelUnitsByName[corner.toLowerCase()] = unit;
    }
  }

  // Fallback wheel contact offsets if fewer than 4 wheel nodes were isolated
  const wheelContactOffsets = wheelAssemblies.length === 4
    ? wheelAssemblies.map((w) => ({ x: w.baseX, y: 0, z: w.baseZ }))
    : [
        { x: -0.96, y: 0, z: 1.38 },
        { x: 0.96, y: 0, z: 1.38 },
        { x: -0.98, y: 0, z: -1.36 },
        { x: 0.98, y: 0, z: -1.36 },
      ];

  // 6. Twin Thruster Attachment + Plasma Afterburners
  const defaultThrusters = [
    new THREE.Vector3(-Math.min(0.62, normSize.x * 0.28), normBox.min.y + Math.min(0.46, normSize.y * 0.3), normBox.min.z + 0.08),
    new THREE.Vector3(Math.min(0.62, normSize.x * 0.28), normBox.min.y + Math.min(0.46, normSize.y * 0.3), normBox.min.z + 0.08),
  ];
  const thrusterVecs = Array.isArray(cal.thrusterOffsets) && cal.thrusterOffsets.length >= 2
    ? cal.thrusterOffsets.map((t) => new THREE.Vector3(t[0], t[1], t[2]))
    : defaultThrusters;

  const boostTheme = config.customBoostColor
    ? { inner: '#fff8ea', outer: config.customBoostColor }
    : BOOST_THEMES.find((t) => t.id === config.boostThemeId) ?? BOOST_THEMES[0];

  const { flamesGroup, boostLight, flameMats, setTheme } = buildAfterburners(thrusterVecs, boostTheme);
  const boundingBox = computeVisibleBox(root);
  bodyGroup.add(flamesGroup, boostLight);

  // Decal container attached to root so 3D decals move/flip/boost seamlessly with the car
  const decalGroup = new THREE.Group();
  decalGroup.name = 'car-decals';
  root.add(decalGroup);

  const brakeLightMat = classified.lights[0] ?? new THREE.MeshStandardMaterial({ color: '#ff2222', emissive: '#ff1818', emissiveIntensity: 0.95 });
  const reverseLightMat = new THREE.MeshStandardMaterial({ color: '#d8e4f0', emissive: '#ffffff', emissiveIntensity: 0 });
  if (!classified.lights[0]) ownedMaterials.push(brakeLightMat);
  ownedMaterials.push(reverseLightMat);

  // Helper state mutators
  const setPrimaryColor = (hex) => {
    for (const m of classified.bodyPaint) {
      if (m.color) m.color.set(hex);
    }
  };
  const setFinish = (finishId) => {
    const preset = PAINT_FINISHES.find((f) => f.id === finishId) ?? PAINT_FINISHES[0];
    for (const m of classified.bodyPaint) {
      m.roughness = preset.roughness;
      m.metalness = preset.metalness;
      if ('clearcoat' in m) m.clearcoat = preset.clearcoat ?? 0;
      if ('clearcoatRoughness' in m) m.clearcoatRoughness = preset.clearcoatRoughness ?? 0.25;
      if ('iridescence' in m) m.iridescence = preset.iridescence ?? 0;
      m.needsUpdate = true;
    }
  };
  const setRimColor = (hex) => {
    for (const m of classified.rims) if (m.color) m.color.set(hex);
  };
  const setCaliperColor = (hex) => {
    for (const m of classified.calipers) if (m.color) m.color.set(hex);
  };
  const setAccentColor = (hex) => {
    for (const m of classified.lights) {
      if (m.emissive) m.emissive.set(hex);
    }
  };

  if (config.primaryColor) setPrimaryColor(config.primaryColor);
  if (config.finish) setFinish(config.finish);
  if (config.rimColor) setRimColor(config.rimColor);
  if (config.caliperColor) setCaliperColor(config.caliperColor);

  // Reusable quaternion temporaries for SkinnedMesh wheel bone updates
  const _steerQ = new THREE.Quaternion();
  const _spinQ = new THREE.Quaternion();
  const _yAxis = new THREE.Vector3(0, 1, 0);
  const _xAxis = new THREE.Vector3(1, 0, 0);

  const updateWheels = (steerAngle, wheelSpin, wheelStates = []) => {
    for (let i = 0; i < wheelAssemblies.length; i++) {
      const wa = wheelAssemblies[i];
      const comp = Math.max(-0.14, Math.min(0.16, (wheelStates[i] ?? 0) * 0.42));
      if (wa.bone) {
        _steerQ.setFromAxisAngle(_yAxis, wa.isFront ? -steerAngle * 0.44 : 0);
        _spinQ.setFromAxisAngle(_xAxis, wheelSpin);
        wa.bone.quaternion.copy(wa.restQuat).multiply(_steerQ).multiply(_spinQ);
        wa.bone.position.y = wa.restPos.y + comp * 0.5;
      } else {
        wa.knuckle.position.y = wa.baseY + comp;
        wa.knuckle.rotation.y = wa.isFront ? -steerAngle * 0.44 : 0;
        wa.wheelSpin.rotation.x = wheelSpin;
      }
    }
  };

  const togglePaintableMesh = (mesh) => {
    if (!mesh || !mesh.isMesh) return false;
    const idx = paintableMeshes.indexOf(mesh);
    if (idx >= 0) {
      paintableMeshes.splice(idx, 1);
      mesh.userData._bucket = 'trim';
      const ci = classified.bodyPaint.indexOf(mesh.material);
      if (ci >= 0) classified.bodyPaint.splice(ci, 1);
      return false;
    }
    const preset = PAINT_FINISHES.find((f) => f.id === (config.finish ?? 'satin')) ?? PAINT_FINISHES[0];
    const upgraded = buildFinishPhysical(mesh.material, preset);
    mesh.material = upgraded;
    ownedMaterials.push(upgraded);
    if (!classified.bodyPaint.includes(upgraded)) classified.bodyPaint.push(upgraded);
    paintableMeshes.push(mesh);
    if (!mesh.isSkinnedMesh) try { mesh.geometry.computeBoundsTree?.(); } catch { /* noop */ }
    return true;
  };

  const applyCalibration = (nextCal) => {
    Object.assign(cal, nextCal);
    orientGroup.rotation.y = cal.rotationY;
    root.updateMatrixWorld(true);
    const baseScale = targetLength / Math.max(0.01, rotSize.z);
    orientGroup.scale.setScalar(baseScale * cal.scaleMultiplier);
    root.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(orientGroup);
    const c2 = b2.getCenter(new THREE.Vector3());
    orientGroup.position.set(-c2.x, -0.722 - b2.min.y + cal.yOffset, -c2.z);
    for (const wa of wheelAssemblies) {
      if (!wa.bone) wa.knuckle.position.y = wa.baseY + cal.wheelOffset;
    }
    if (Array.isArray(cal.thrusterOffsets) && cal.thrusterOffsets.length >= 2) {
      flamesGroup.position.set(0, cal.thrusterOffsets[0][1] - thrusterVecs[0].y, cal.thrusterOffsets[0][2] - thrusterVecs[0].z);
    }
  };

  const getCalibrationJSON = () => ({
    rotationY: Number(cal.rotationY.toFixed(4)),
    scaleMultiplier: Number(cal.scaleMultiplier.toFixed(3)),
    yOffset: Number(cal.yOffset.toFixed(3)),
    wheelOffset: Number(cal.wheelOffset.toFixed(3)),
    thrusterOffsets: thrusterVecs.map((t) => [Number(t.x.toFixed(2)), Number(t.y.toFixed(2)), Number(t.z.toFixed(2))]),
    paintableMeshNames: paintableMeshes.map((m) => m.name).filter(Boolean),
  });

  return {
    id,
    source: `glb-${id}`,
    isGLB: true,
    root,
    bodyGroup,
    orientGroup,
    decalGroup,
    solidMeshes,
    paintableMeshes,
    classified,
    wheels: {
      fl: wheelUnitsByName.fl ?? wheelAssemblies[0] ?? null,
      fr: wheelUnitsByName.fr ?? wheelAssemblies[1] ?? null,
      rl: wheelUnitsByName.rl ?? wheelAssemblies[2] ?? null,
      rr: wheelUnitsByName.rr ?? wheelAssemblies[3] ?? null,
    },
    wheelAssemblies,
    wheelContactOffsets,
    thrusters: thrusterVecs,
    exhaustPositions: thrusterVecs,
    flames: [flamesGroup],
    boostLight,
    brakeLightMat,
    reverseLightMat,
    boundingBox,
    ownedMaterials: [...ownedMaterials, ...flameMats],
    hasAnimatedWheels: wheelAssemblies.length > 0,
    paintEngine: null, // Uses direct PBR material controls + BVH DecalGeometry!
    setPrimaryColor,
    setFinish,
    setRimColor,
    setCaliperColor,
    setAccentColor,
    setFlameTheme: setTheme,
    setRimStyle: () => {},
    updateWheels,
    togglePaintableMesh,
    applyCalibration,
    getCalibrationJSON,
  };
}
