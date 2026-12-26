import * as THREE from 'three';
import { createBallPanelPBR } from '../scene/PBRTextures.js';
import { GLBCarLoader } from '../graphics/cars/GLBCarLoader.js';

export const DEFAULT_BALL_GLB_URL = '/models/ball/rocket_league_ball.glb';

/**
 * High-detail armored Rocket League-inspired 3D sports ball (truncated icosahedron):
 * - Dark gunmetal recessed inner seam core
 * - 20 weathered brushed ivory/silver beveled hexagonal armor plates (paired PBR maps)
 * - 12 dark olive-gunmetal armored pentagon plates with raised rivet rings & glowing energy power nodes
 * - Perfectly decoupled from the spherical CCD Rapier collider (radius = 2.0m)
 */
function buildTruncatedIcosahedronPanels(radius) {
  const phi = (1 + Math.sqrt(5)) / 2;
  const rawVerts = [
    [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
    [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
    [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
  ].map((v) => new THREE.Vector3(v[0], v[1], v[2]).normalize());

  const triFaces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];

  const makePanelGeometry = (centerDir, cornerDirs, outerR, bevelR, inset) => {
    const pos = [];
    const uvs = [];
    const idx = [];
    const n = cornerDirs.length;
    const pushV = (v, u, vv) => {
      const id = pos.length / 3;
      pos.push(v.x, v.y, v.z);
      uvs.push(u, vv);
      return id;
    };

    const refA = cornerDirs[0].clone().sub(centerDir);
    const refB = cornerDirs[1].clone().sub(centerDir);
    const ordered = refA.cross(refB).dot(centerDir) >= 0 ? cornerDirs : [...cornerDirs].reverse();

    const baseRing = [];
    const capRing = [];
    for (let i = 0; i < n; i++) {
      const c = ordered[i];
      const a = (i / n) * Math.PI * 2;
      baseRing.push(pushV(c.clone().lerp(centerDir, inset).normalize().multiplyScalar(bevelR), 0.5 + Math.cos(a) * 0.48, 0.5 + Math.sin(a) * 0.48));
      capRing.push(pushV(c.clone().lerp(centerDir, inset * 1.9).normalize().multiplyScalar(outerR), 0.5 + Math.cos(a) * 0.36, 0.5 + Math.sin(a) * 0.36));
    }
    const centerIdx = pushV(centerDir.clone().multiplyScalar(outerR * 1.012), 0.5, 0.5);
    for (let i = 0; i < n; i++) {
      const ni = (i + 1) % n;
      idx.push(baseRing[i], baseRing[ni], capRing[ni], baseRing[i], capRing[ni], capRing[i]);
      idx.push(centerIdx, capRing[i], capRing[ni]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  const splitPoint = (a, b, t) => rawVerts[a].clone().lerp(rawVerts[b], t).normalize();
  const hexGeometries = [];
  const pentGeometries = [];
  const pentCenters = [];

  for (const [a, b, c] of triFaces) {
    const center = rawVerts[a].clone().add(rawVerts[b]).add(rawVerts[c]).normalize();
    hexGeometries.push(
      makePanelGeometry(
        center,
        [splitPoint(a, b, 1 / 3), splitPoint(a, b, 2 / 3), splitPoint(b, c, 1 / 3), splitPoint(b, c, 2 / 3), splitPoint(c, a, 1 / 3), splitPoint(c, a, 2 / 3)],
        radius,
        radius * 0.96,
        0.09,
      ),
    );
  }

  for (let vIdx = 0; vIdx < rawVerts.length; vIdx++) {
    const center = rawVerts[vIdx].clone();
    pentCenters.push(center);
    const neighbors = new Set();
    for (const f of triFaces) {
      if (f.includes(vIdx)) for (const n of f) if (n !== vIdx) neighbors.add(n);
    }
    const ref = new THREE.Vector3(Math.abs(center.x) < 0.8 ? 1 : 0, Math.abs(center.x) < 0.8 ? 0 : 1, 0);
    const tangent = ref.cross(center).normalize();
    const bitangent = center.clone().cross(tangent).normalize();
    const orderedPts = [...neighbors]
      .map((nb) => {
        const p = splitPoint(vIdx, nb, 1 / 3);
        const rel = p.clone().sub(center);
        return { p, angle: Math.atan2(rel.dot(bitangent), rel.dot(tangent)) };
      })
      .sort((a, b) => a.angle - b.angle)
      .map((item) => item.p);

    pentGeometries.push(makePanelGeometry(center, orderedPts, radius * 1.008, radius * 0.958, 0.1));
  }

  return { hexGeometries, pentGeometries, pentCenters };
}

export function buildBallModel(radius = 2.0, anisotropy = 8) {
  const panelPBR = createBallPanelPBR(anisotropy);
  const group = new THREE.Group();
  group.name = 'turboball-manufactured-ball';

  // Deep recessed mechanical dark steel inner core sphere
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.958, 36, 26),
    new THREE.MeshStandardMaterial({ color: '#1b2226', roughness: 0.45, metalness: 0.72 }),
  );
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  // Subtle glowing amber & cyan energy seam rings recessed inside the ball grooves
  const seamGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffb238',
    emissive: '#ff9d1c',
    emissiveIntensity: 1.65,
    roughness: 0.25,
  });
  const cyanNodeMat = new THREE.MeshStandardMaterial({
    color: '#5cc8ff',
    emissive: '#1b9aff',
    emissiveIntensity: 1.85,
    roughness: 0.2,
  });
  const nodeRingMat = new THREE.MeshStandardMaterial({
    color: '#6b7580',
    roughness: 0.3,
    metalness: 0.9,
  });

  // 20 weathered brushed ivory/titanium hexagon armor plates
  const hexMat = new THREE.MeshPhysicalMaterial({
    color: '#e2e6de',
    map: panelPBR.map,
    normalMap: panelPBR.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: panelPBR.roughnessMap,
    roughness: 0.34,
    metalness: 0.62,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.45,
  });

  // 12 dark olive-gunmetal armored pentagon plates (matching Images 1 & 3!)
  const pentMat = new THREE.MeshPhysicalMaterial({
    color: '#3f4940',
    map: panelPBR.map,
    normalMap: panelPBR.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: panelPBR.roughnessMap,
    roughness: 0.38,
    metalness: 0.72,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.55,
  });

  const { hexGeometries, pentGeometries, pentCenters } = buildTruncatedIcosahedronPanels(radius);
  for (const hGeo of hexGeometries) {
    const mesh = new THREE.Mesh(hGeo, hexMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  for (const pGeo of pentGeometries) {
    const mesh = new THREE.Mesh(pGeo, pentMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // 12 machined bezel rings & glowing power-node lenses seated on each pentagon armor plate!
  const bezelGeo = new THREE.TorusGeometry(radius * 0.105, radius * 0.022, 8, 16);
  const lensGeo = new THREE.CircleGeometry(radius * 0.09, 16);
  const upZ = new THREE.Vector3(0, 0, 1);

  pentCenters.forEach((dir, idx) => {
    const node = new THREE.Group();
    node.position.copy(dir).multiplyScalar(radius * 1.008);
    node.quaternion.setFromUnitVectors(upZ, dir);
    node.add(new THREE.Mesh(bezelGeo, nodeRingMat));
    const lens = new THREE.Mesh(lensGeo, idx % 2 === 0 ? seamGlowMat : cyanNodeMat);
    lens.position.z = 0.012;
    node.add(lens);
    group.add(node);
  });

  return { group, seamGlowMat };
}

/**
 * Loads the supplied Rocket League `.glb` ball model, centers its bounding box
 * precisely at `(0, 0, 0)` (zero rolling wobble), uniformly scales it to match
 * the Rapier collider diameter (`radius * 2`), enhances PBR reflections/shadows,
 * and exposes the glowing emissive node material (`Mat.4`) for impact flashes.
 * Returns `null` if missing or unreadable so Ball falls back gracefully.
 */
export async function loadGLBBallModel(
  url = DEFAULT_BALL_GLB_URL,
  radius = 2.0,
  anisotropy = 8,
) {
  const loaded = await GLBCarLoader.loadClonedScene(url);
  if (!loaded?.scene) return null;

  const raw = loaded.scene;
  raw.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(raw);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(maxDim) || maxDim <= 1e-4) return null;

  const scale = (radius * 2) / maxDim;
  const wrapper = new THREE.Group();
  wrapper.name = 'turboball-glb-ball';
  raw.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
  raw.scale.setScalar(scale);
  wrapper.add(raw);

  let seamGlowMat = null;
  const clonedMats = new Map();

  raw.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;

    const handleMat = (m) => {
      if (!m) return m;
      if (clonedMats.has(m.uuid)) return clonedMats.get(m.uuid);
      const clone = m.clone();
      if (clone.map) clone.map.anisotropy = Math.min(anisotropy, 16);
      if (clone.normalMap) clone.normalMap.anisotropy = Math.min(anisotropy, 16);
      if (clone.roughnessMap) clone.roughnessMap.anisotropy = Math.min(anisotropy, 16);
      if ('envMapIntensity' in clone) clone.envMapIntensity = 1.45;
      clone.needsUpdate = true;

      const isGlow =
        clone.name === 'Mat.4' ||
        (clone.emissive && (clone.emissive.r + clone.emissive.g + clone.emissive.b > 0.15));
      if (isGlow && !seamGlowMat) {
        clone.emissiveIntensity = 1.4;
        seamGlowMat = clone;
      }
      clonedMats.set(m.uuid, clone);
      return clone;
    };

    obj.material = Array.isArray(obj.material)
      ? obj.material.map(handleMat)
      : handleMat(obj.material);
  });

  return { group: wrapper, seamGlowMat, source: 'glb' };
}
