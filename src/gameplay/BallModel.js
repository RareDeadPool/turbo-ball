import * as THREE from 'three';
import { createBrushedMetalPBR } from '../scene/PBRTextures.js';

/**
 * Builds a manufactured 3D geodesic sports ball shell (truncated icosahedron:
 * 12 recessed-beveled dark carbon pentagon plates + 20 brushed titanium hexagon plates
 * mounted over an inner dark titanium core sphere with glowing energy seam rings).
 *
 * The physics collider stays a perfect Rapier sphere(radius = 2.0m) independent of this mesh.
 */
function buildTruncatedIcosahedronPanels(radius) {
  const phi = (1 + Math.sqrt(5)) / 2;
  const rawVerts = [
    [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
    [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
    [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
  ].map((v) => new THREE.Vector3(v[0], v[1], v[2]).normalize());

  // 20 icosahedron triangular faces (indices into rawVerts)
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

    // Orient corner ring CCW around centerDir
    const refA = cornerDirs[0].clone().sub(centerDir);
    const refB = cornerDirs[1].clone().sub(centerDir);
    const cross = refA.clone().cross(refB);
    const ordered = cross.dot(centerDir) >= 0 ? cornerDirs : [...cornerDirs].reverse();

    const baseRing = [];
    const capRing = [];

    for (let i = 0; i < n; i++) {
      const c = ordered[i];
      const angle = (i / n) * Math.PI * 2;
      const basePt = c.clone().lerp(centerDir, inset).normalize().multiplyScalar(bevelR);
      const capPt = c.clone().lerp(centerDir, inset * 1.9).normalize().multiplyScalar(outerR);
      baseRing.push(pushV(basePt, 0.5 + Math.cos(angle) * 0.48, 0.5 + Math.sin(angle) * 0.48));
      capRing.push(pushV(capPt, 0.5 + Math.cos(angle) * 0.36, 0.5 + Math.sin(angle) * 0.36));
    }

    // Center raised apex on exact outer sphere radius
    const centerIdx = pushV(centerDir.clone().multiplyScalar(outerR * 1.006), 0.5, 0.5);

    // Beveled side skirts + outer curved cap fan
    for (let i = 0; i < n; i++) {
      const ni = (i + 1) % n;
      idx.push(baseRing[i], baseRing[ni], capRing[ni]);
      idx.push(baseRing[i], capRing[ni], capRing[i]);
      idx.push(centerIdx, capRing[i], capRing[ni]);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };

  // Edge split point cache (each icosahedron edge split at 1/3 and 2/3 gives exact Goldberg vertices!)
  const splitPoint = (a, b, t) =>
    rawVerts[a].clone().lerp(rawVerts[b], t).normalize();

  const hexGeometries = [];
  const pentGeometries = [];

  // 20 hexagons (one per icosahedron triangular face)
  for (const [a, b, c] of triFaces) {
    const center = rawVerts[a].clone().add(rawVerts[b]).add(rawVerts[c]).normalize();
    const corners = [
      splitPoint(a, b, 1 / 3),
      splitPoint(a, b, 2 / 3),
      splitPoint(b, c, 1 / 3),
      splitPoint(b, c, 2 / 3),
      splitPoint(c, a, 1 / 3),
      splitPoint(c, a, 2 / 3),
    ];
    hexGeometries.push(makePanelGeometry(center, corners, radius, radius * 0.968, 0.08));
  }

  // 12 pentagons (one per icosahedron vertex)
  for (let vIdx = 0; vIdx < rawVerts.length; vIdx++) {
    const center = rawVerts[vIdx].clone();
    const neighbors = new Set();
    for (const f of triFaces) {
      if (f.includes(vIdx)) {
        for (const n of f) if (n !== vIdx) neighbors.add(n);
      }
    }
    // Sort neighbor ring around center normal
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

    pentGeometries.push(makePanelGeometry(center, orderedPts, radius * 1.003, radius * 0.968, 0.095));
  }

  return { hexGeometries, pentGeometries };
}

export function buildBallModel(radius = 2.0, anisotropy = 8) {
  const metalPBR = createBrushedMetalPBR(anisotropy);
  const group = new THREE.Group();
  group.name = 'turboball-manufactured-ball';

  // Inner dark carbon recessed seam core
  const coreGeo = new THREE.SphereGeometry(radius * 0.968, 36, 26);
  const coreMat = new THREE.MeshStandardMaterial({
    color: '#1b212a',
    roughness: 0.48,
    metalness: 0.55,
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  // Subtle amber glowing equator energy ring seated inside the recessed channel
  const seamGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffb238',
    emissive: '#ff9d1c',
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  const equatorRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.974, 0.048, 10, 48), seamGlowMat);
  group.add(equatorRing);

  const crossRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.972, 0.032, 8, 48), new THREE.MeshStandardMaterial({
    color: '#4eb2ff',
    emissive: '#1b8cff',
    emissiveIntensity: 1.15,
    roughness: 0.25,
  }));
  crossRing.rotation.y = Math.PI * 0.5;
  group.add(crossRing);

  // 20 brushed satin titanium hexagon plates + 12 dark anodized pentagon plates
  const hexMat = new THREE.MeshPhysicalMaterial({
    color: '#dce2e8',
    roughness: 0.28,
    metalness: 0.78,
    clearcoat: 0.5,
    clearcoatRoughness: 0.22,
    normalMap: metalPBR.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: metalPBR.roughnessMap,
  });
  const pentMat = new THREE.MeshPhysicalMaterial({
    color: '#2c3644',
    roughness: 0.36,
    metalness: 0.68,
    clearcoat: 0.65,
    clearcoatRoughness: 0.16,
    normalMap: metalPBR.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: metalPBR.roughnessMap,
  });

  const { hexGeometries, pentGeometries } = buildTruncatedIcosahedronPanels(radius);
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

  return { group, seamGlowMat };
}
