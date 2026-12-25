import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Single-draw-call 3D instanced grass blade tufts across the Metro Dome pitch.
 * Gives close-up gameplay & boost exhaust light real protruding 3D grass relief
 * (inspired by the foreground turf detail in reference images 1 & 2).
 */
function createGrassTuftGeometry() {
  const blades = [];
  const configs = [
    { x: 0, z: 0, rotY: 0, tilt: 0.2, h: 0.28, w: 0.085 },
    { x: 0.14, z: 0.08, rotY: 2.1, tilt: 0.26, h: 0.24, w: 0.075 },
    { x: -0.13, z: 0.09, rotY: 4.1, tilt: 0.24, h: 0.26, w: 0.08 },
    { x: 0.03, z: -0.14, rotY: 1.05, tilt: 0.28, h: 0.22, w: 0.072 },
  ];

  for (const b of configs) {
    const pos = new Float32Array([
      -b.w * 0.5, 0, 0,
      b.w * 0.5, 0, 0,
      b.w * 0.28, b.h * 0.55, b.tilt * 0.12,
      -b.w * 0.28, b.h * 0.55, b.tilt * 0.12,
      0, b.h, b.tilt * 0.3,
    ]);
    const idx = [0, 1, 2, 0, 2, 3, 3, 2, 4];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const nonIdx = geo.toNonIndexed();
    nonIdx.rotateY(b.rotY);
    nonIdx.translate(b.x, 0, b.z);
    nonIdx.computeVertexNormals();
    blades.push(nonIdx);
    geo.dispose();
  }

  const merged = mergeGeometries(blades, false);
  for (const b of blades) b.dispose();
  return merged;
}

export class GrassField {
  constructor(arena, colors, count = 6400) {
    this.group = new THREE.Group();
    this.group.name = 'pitch-3d-grass';

    const geo = createGrassTuftGeometry();
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.86,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;

    const halfFlatW = arena.width * 0.5 - arena.floorCurveRadius - 0.8;
    const halfFlatL = arena.length * 0.5 - arena.floorCurveRadius - 0.8;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const cA = new THREE.Color(colors.turfA);
    const cB = new THREE.Color(colors.turfB);
    const cBlue = new THREE.Color(colors.teamBlue);
    const cOrange = new THREE.Color(colors.teamOrange);

    let placed = 0;
    let attempt = 0;
    while (placed < count && attempt < count * 3) {
      attempt += 1;
      const s1 = Math.sin(attempt * 12.9898 + 0.1) * 43758.5453;
      const s2 = Math.sin(attempt * 78.233 + 1.7) * 24634.6345;
      const s3 = Math.sin(attempt * 45.164 + 3.1) * 19234.123;
      const f1 = s1 - Math.floor(s1);
      const f2 = s2 - Math.floor(s2);
      const f3 = s3 - Math.floor(s3);

      const x = (f1 * 2 - 1) * halfFlatW;
      const z = (f2 * 2 - 1) * halfFlatL;

      // Skip clean white midfield & dark kickoff medallion center disc so painted lines stay crisp!
      if (Math.hypot(x, z) < 9.5) continue;
      if (Math.abs(z) < 2.2) continue;
      if (Math.abs(x) < 2.2 && Math.abs(z) > 9.5) continue;

      dummy.position.set(x, 0.0, z);
      dummy.rotation.set(0, f3 * Math.PI * 2, 0);
      const scale = 0.78 + f3 * 0.62;
      dummy.scale.set(scale * 1.15, scale, scale * 1.15);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(placed, dummy.matrix);

      // Tint turf subtly to mowing stripe + orange/blue half ambiance
      const stripe = Math.floor(((z + arena.length * 0.5) / arena.length) * 14) % 2 === 0;
      color.copy(stripe ? cA : cB);
      color.offsetHSL(0, (f3 - 0.5) * 0.06, (f3 - 0.45) * 0.06);
      if (Math.abs(x) > 10 && Math.abs(x) < 17 && Math.abs(z) > 14 && Math.abs(z) < 38) {
        color.lerp(z > 0 ? cBlue : cOrange, 0.16);
      }
      this.mesh.setColorAt(placed, color);
      placed += 1;
    }

    this.mesh.count = placed;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.group.add(this.mesh);
  }

  dispose() {
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
