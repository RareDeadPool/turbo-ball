import * as THREE from 'three';

/**
 * Cool winter glacial stadium atmosphere:
 * - Soft additive icy white-blue floodlight haze shafts
 * - Sparse, slow-drifting snow/frost dust motes catching stadium beams (1 draw call)
 */
export class Atmosphere {
  constructor(arena, sunPosition) {
    this.group = new THREE.Group();
    this.group.name = 'arena-atmosphere';
    this._elapsed = 0;
    this._height = arena.height;

    // 1. Soft angled volumetric white-blue stadium light beams
    const shaftMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color('#b8daf5') },
        uOpacity: { value: 0.036 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float fadeY = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
          float fadeX = sin(vUv.x * 3.14159265);
          gl_FragColor = vec4(uColor, uOpacity * fadeY * fadeX * fadeX);
        }
      `,
    });

    const sunDir = new THREE.Vector3(sunPosition.x, sunPosition.y, sunPosition.z).normalize();
    const shaftGeo = new THREE.PlaneGeometry(24, 62);
    this._shafts = [];
    for (const [x, z] of [
      [-6, -18],
      [8, 6],
      [-4, 24],
    ]) {
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      shaft.position.set(x + sunDir.x * 10, 21, z + sunDir.z * 8);
      shaft.rotation.y = Math.atan2(sunDir.x, sunDir.z) + Math.PI * 0.5;
      shaft.rotation.z = 0.42;
      this.group.add(shaft);
      this._shafts.push(shaft);
    }

    // 2. Sparse, slow-drifting snow & frost dust motes (1 draw call)
    this._maxMotes = 420;
    const positions = new Float32Array(this._maxMotes * 3);
    const phases = new Float32Array(this._maxMotes);
    for (let i = 0; i < this._maxMotes; i++) {
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233 + 1.3) * 24634.6345;
      const s3 = Math.sin(i * 39.425 + 2.7) * 19283.1234;
      positions[i * 3] = ((s1 - Math.floor(s1)) * 2 - 1) * (arena.width * 0.48);
      positions[i * 3 + 1] = 0.8 + (s2 - Math.floor(s2)) * (arena.height - 1.5);
      positions[i * 3 + 2] = ((s3 - Math.floor(s3)) * 2 - 1) * (arena.length * 0.48);
      phases[i] = (s1 - Math.floor(s1)) * Math.PI * 2;
    }

    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    moteGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this._moteMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uHeight: { value: arena.height },
        uColor: { value: new THREE.Color('#e2f2ff') },
        uPixelRatio: { value: Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1) },
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        uniform float uHeight;
        uniform float uPixelRatio;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          // Slow gentle snowfall wrap + side-to-side winter breeze drift
          p.y = mod(p.y - uTime * (0.42 + fract(aPhase) * 0.25), max(4.0, uHeight - 1.0)) + 0.6;
          p.x += sin(uTime * 0.42 + aPhase) * 1.15;
          p.z += cos(uTime * 0.36 + aPhase * 1.3) * 1.15;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = clamp(uPixelRatio * (24.0 / max(1.0, -mv.z)), 1.5, 6.0);
          vAlpha = 0.24 + 0.2 * sin(uTime * 1.5 + aPhase * 3.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.05, d) * vAlpha;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    });

    this.motes = new THREE.Points(moteGeo, this._moteMat);
    this.motes.frustumCulled = false;
    this.group.add(this.motes);
  }

  setQuality(id) {
    const showShafts = id !== 'low';
    for (const s of this._shafts) s.visible = showShafts;
    this.motes.visible = id !== 'low';
    this.motes.geometry.setDrawRange(0, id === 'medium' ? 200 : this._maxMotes);
  }

  update(dt) {
    this._elapsed += dt;
    this._moteMat.uniforms.uTime.value = this._elapsed;
  }

  dispose() {
    const geometries = new Set();
    const materials = new Set();
    this.group.traverse((o) => {
      if (o.geometry) geometries.add(o.geometry);
      if (o.material) materials.add(o.material);
    });
    for (const geo of geometries) geo.dispose();
    for (const mat of materials) mat.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
