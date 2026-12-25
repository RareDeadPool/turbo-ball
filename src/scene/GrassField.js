import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Single-draw-call 3D instanced grass blade tufts (10,000 clusters) with:
 * - Baked root-to-tip ambient occlusion shading (dark soil base -> sunlit blade tip)
 * - Gentle GPU vertex-shader wind ripple across the pitch
 */
function createGrassTuftGeometry() {
  const blades = [];
  const configs = [
    { x: 0, z: 0, rotY: 0, tilt: 0.22, h: 0.29, w: 0.082 },
    { x: 0.14, z: 0.08, rotY: 2.1, tilt: 0.27, h: 0.24, w: 0.072 },
    { x: -0.13, z: 0.09, rotY: 4.1, tilt: 0.25, h: 0.26, w: 0.078 },
    { x: 0.03, z: -0.14, rotY: 1.05, tilt: 0.28, h: 0.22, w: 0.07 },
  ];

  for (const b of configs) {
    const pos = new Float32Array([
      -b.w * 0.5, 0, 0,
      b.w * 0.5, 0, 0,
      b.w * 0.26, b.h * 0.55, b.tilt * 0.12,
      -b.w * 0.26, b.h * 0.55, b.tilt * 0.12,
      0, b.h, b.tilt * 0.3,
    ]);
    // Root-to-tip vertex AO gradient so tufts ground naturally into the soil!
    const col = new Float32Array([
      0.38, 0.42, 0.36,
      0.38, 0.42, 0.36,
      0.82, 0.86, 0.78,
      0.82, 0.86, 0.78,
      1.12, 1.15, 1.02,
    ]);
    const idx = [0, 1, 2, 0, 2, 3, 3, 2, 4];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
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
  constructor(arena, colors, count = 10000) {
    this.group = new THREE.Group();
    this.group.name = 'pitch-3d-grass';
    this._uniforms = { uTime: { value: 0 }, uPush: { value: [0, 1, 2].map(() => new THREE.Vector3(0, 99, 0)) } };

    const geo = createGrassTuftGeometry();
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    // Subtle GPU wind sway only on upper blade vertices (y > 0) + depression under cars & ball
    mat.customProgramCacheKey = () => 'grass-wind-push-v2';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this._uniforms.uTime;
      shader.uniforms.uPush = this._uniforms.uPush;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform vec3 uPush[3];')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            float windPhase = instanceMatrix[3].x * 0.14 + instanceMatrix[3].z * 0.11;
          #else
            float windPhase = 0.0;
          #endif
          transformed.x += sin(uTime * 2.1 + windPhase) * transformed.y * 0.22;
          #ifdef USE_INSTANCING
          for (int i = 0; i < 3; i++) {
            float w = (1.0 - smoothstep(1.2, 3.2, distance(instanceMatrix[3].xz, uPush[i].xz))) * step(uPush[i].y, 3.5);
            transformed.y *= 1.0 - 0.75 * w;
          }
          #endif`,
        );
    };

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

      if (Math.hypot(x, z) < 9.5) continue;
      if (Math.abs(z) < 2.2) continue;
      if (Math.abs(x) < 2.2 && Math.abs(z) > 9.5) continue;

      dummy.position.set(x, 0.0, z);
      dummy.rotation.set(0, f3 * Math.PI * 2, 0);
      const scale = 0.78 + f3 * 0.64;
      dummy.scale.set(scale * 1.15, scale, scale * 1.15);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(placed, dummy.matrix);

      const stripe = Math.floor(((z + arena.length * 0.5) / arena.length) * 14) % 2 === 0;
      color.copy(stripe ? cA : cB);
      color.offsetHSL(0, (f3 - 0.5) * 0.07, (f3 - 0.45) * 0.07);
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

  setPushers(points) {
    points.slice(0, this._uniforms.uPush.value.length).forEach((p, i) => this._uniforms.uPush.value[i].copy(p));
  }

  update(dt) {
    this._uniforms.uTime.value += dt;
  }

  dispose() {
    this.mesh.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
