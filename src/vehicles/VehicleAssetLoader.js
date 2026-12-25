import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Asset adapter for loading an external Dodge Challenger GT GLB/GLTF model into TurboBall.
 *
 * Preserves original textures and mesh hierarchy, normalizes scale/orientation to target
 * real-world dimensions (+Z forward, wheels grounded at local y = -rideOffset), discovers
 * separate wheel/exhaust nodes by name, and applies team paint variants without cloning geometry.
 *
 * Returns null cleanly if no model file exists at the configured URL.
 */
const WHEEL_NAME_REGEX = /(wheel|tyre|tire|rim)/i;
const FRONT_REGEX = /(front|_f_|_fl|_fr|lf|rf)/i;
const LEFT_REGEX = /(left|_l_|_fl|_rl|fl|rl|lf|lr)/i;
const PAINT_MAT_REGEX = /(body|paint|carpaint|exterior|hood|door|fender|roof|chassis_paint|primary)/i;
const GLASS_MAT_REGEX = /(glass|window|windshield|windscreen|canopy)/i;

export async function tryLoadVehicleGLTF(
  url,
  {
    targetLength = 4.45,
    paintColor = '#126be0',
    accentColor = '#4eb2ff',
    yawCorrection = 0,
  } = {},
) {
  if (!url || typeof fetch === 'undefined') {
    return null;
  }

  // Fast HEAD probe so missing asset files do not trigger noisy GLTFLoader parse errors.
  try {
    const probe = await fetch(url, { method: 'HEAD' });
    if (!probe.ok) {
      return null;
    }
    const contentType = probe.headers.get('content-type') || '';
    // Vite dev server returns index.html for missing SPA routes; reject HTML responses.
    if (contentType.includes('text/html')) {
      return null;
    }
  } catch {
    return null;
  }

  const loader = new GLTFLoader();
  try {
    const gltf = await loader.loadAsync(url);
    return normalizeVehicleGLTF(gltf.scene, { targetLength, paintColor, accentColor, yawCorrection });
  } catch (err) {
    console.warn(`[VehicleAssetLoader] Failed to parse GLTF at "${url}":`, err);
    return null;
  }
}

export function normalizeVehicleGLTF(
  sceneRoot,
  { targetLength = 4.45, paintColor = '#126be0', accentColor = '#4eb2ff', yawCorrection = 0 } = {},
) {
  const root = new THREE.Group();
  root.name = 'gltf-vehicle-root';

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'car-body-sprung';
  root.add(bodyGroup);

  const model = sceneRoot;
  model.rotation.y = yawCorrection;
  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  // Scale uniformly so longest horizontal axis matches targetLength.
  const longestHoriz = Math.max(size.x, size.z, 0.001);
  const scale = targetLength / longestHoriz;
  model.scale.setScalar(scale);

  // If the imported car faces X instead of Z, rotate +90 deg so longest axis is Z.
  if (size.x > size.z * 1.15) {
    model.rotation.y += Math.PI * 0.5;
  }
  model.updateMatrixWorld(true);

  // Re-center XZ at origin and align wheel bottoms to chassis-relative y = -0.68m.
  const scaledBox = new THREE.Box3().setFromObject(model);
  const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
  model.position.x -= scaledCenter.x;
  model.position.z -= scaledCenter.z;
  model.position.y -= scaledBox.min.y + 0.68;
  model.updateMatrixWorld(true);
  bodyGroup.add(model);

  const ownedMaterials = [];
  const wheelCandidates = [];
  let exhaustPositions = [
    new THREE.Vector3(-0.46, -0.34, -2.18),
    new THREE.Vector3(0.46, -0.34, -2.18),
  ];

  // Upgrade materials in place (preserve original textures!) and locate wheel/exhaust nodes.
  model.traverse((node) => {
    if (node.isMesh) {
      node.castShadow = true;
      node.receiveShadow = true;

      const matName = node.material?.name || '';
      const meshName = node.name || '';
      if (PAINT_MAT_REGEX.test(matName) || PAINT_MAT_REGEX.test(meshName)) {
        const cloned = node.material.clone();
        if (cloned.color) cloned.color.set(paintColor);
        if ('metalness' in cloned) cloned.metalness = Math.max(0.55, cloned.metalness ?? 0.6);
        if ('roughness' in cloned) cloned.roughness = Math.min(0.28, cloned.roughness ?? 0.24);
        if ('clearcoat' in cloned) {
          cloned.clearcoat = 1.0;
          cloned.clearcoatRoughness = 0.06;
        }
        node.material = cloned;
        ownedMaterials.push(cloned);
      } else if (GLASS_MAT_REGEX.test(matName) || GLASS_MAT_REGEX.test(meshName)) {
        const glass = node.material.clone();
        glass.transparent = true;
        glass.opacity = Math.min(0.65, glass.opacity ?? 0.58);
        if ('roughness' in glass) glass.roughness = 0.06;
        if ('clearcoat' in glass) glass.clearcoat = 1.0;
        node.material = glass;
        ownedMaterials.push(glass);
      }

      if (WHEEL_NAME_REGEX.test(node.name) && node.parent && !node.name.toLowerCase().includes('caliper')) {
        wheelCandidates.push(node);
      }
    }
  });

  // Wrap discovered wheel meshes in steering/suspension pivot groups if cleanly separated.
  const wheelAssemblies = [];
  const usedMeshes = new Set();
  for (const wMesh of wheelCandidates) {
    if (usedMeshes.has(wMesh)) continue;
    usedMeshes.add(wMesh);

    const wBox = new THREE.Box3().setFromObject(wMesh);
    const wCenter = wBox.getCenter(new THREE.Vector3());
    const isFront = FRONT_REGEX.test(wMesh.name) || wCenter.z > 0;
    const isLeft = LEFT_REGEX.test(wMesh.name) || wCenter.x < 0;

    const knuckle = new THREE.Group();
    const wheelSpin = new THREE.Group();
    knuckle.position.copy(wCenter);
    knuckle.add(wheelSpin);
    root.add(knuckle);

    wMesh.updateWorldMatrix(true, false);
    wheelSpin.attach(wMesh);

    wheelAssemblies.push({
      name: `${isFront ? 'F' : 'R'}${isLeft ? 'L' : 'R'}`,
      isFront,
      baseY: knuckle.position.y,
      baseX: knuckle.position.x,
      baseZ: knuckle.position.z,
      knuckle,
      wheelSpin,
    });
  }

  // Fallback wheel contact positions if wheels were merged into body mesh.
  const finalSize = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  const wheelContactOffsets =
    wheelAssemblies.length >= 4
      ? wheelAssemblies.slice(0, 4).map((w) => ({ x: w.baseX, y: 0, z: w.baseZ }))
      : [
          { x: -finalSize.x * 0.44, y: 0, z: finalSize.z * 0.31 },
          { x: finalSize.x * 0.44, y: 0, z: finalSize.z * 0.31 },
          { x: -finalSize.x * 0.44, y: 0, z: -finalSize.z * 0.31 },
          { x: finalSize.x * 0.44, y: 0, z: -finalSize.z * 0.31 },
        ];

  // Add subtle boost exhaust flames at rear corners.
  const flameOuterGeo = new THREE.ConeGeometry(0.18, 1.55, 12);
  const flameInnerGeo = new THREE.ConeGeometry(0.095, 1.05, 10);
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: '#ff9020',
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  ownedMaterials.push(flameOuterMat, flameInnerMat);

  const flames = [];
  for (const ep of exhaustPositions) {
    const fg = new THREE.Group();
    fg.position.copy(ep);
    fg.visible = false;
    const outer = new THREE.Mesh(flameOuterGeo, flameOuterMat);
    outer.rotation.x = -Math.PI * 0.5;
    outer.position.z = -0.74;
    const inner = new THREE.Mesh(flameInnerGeo, flameInnerMat);
    inner.rotation.x = -Math.PI * 0.5;
    inner.position.z = -0.5;
    fg.add(outer, inner);
    bodyGroup.add(fg);
    flames.push(fg);
  }

  // Keep brake/reverse material interface compatible with Car.js
  const dummyBrake = { emissiveIntensity: 0.8 };
  const dummyRev = { emissiveIntensity: 0.0 };

  return {
    source: 'gltf',
    root,
    bodyGroup,
    wheelAssemblies,
    wheelContactOffsets,
    exhaustPositions,
    flames,
    brakeLightMat: dummyBrake,
    reverseLightMat: dummyRev,
    dimensions: { width: finalSize.x, height: finalSize.y, length: finalSize.z },
    ownedMaterials,
    hasAnimatedWheels: wheelAssemblies.length > 0,
  };
}
