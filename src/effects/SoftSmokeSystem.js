import * as THREE from 'three';

/**
 * Soft alpha-blended GPU-friendly Points tyre smoke & dust system.
 * Generates a procedural multi-lobe fluffy radial cloud texture (zero hard edges or sphere look!),
 * rotates/expands/fades every puff smoothly in a single draw call with zero per-frame allocations.
 */
const MAX_SMOKE = 260;

function createSoftSmokeTexture() {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, S, S);

  // Overlapping soft radial cloud lobes for organic wispy smoke silhouette
  const lobes = [
    [64, 64, 52, 0.55],
    [48, 56, 38, 0.35],
    [82, 58, 36, 0.35],
    [58, 80, 36, 0.3],
    [74, 48, 32, 0.32],
    [44, 72, 28, 0.24],
  ];
  for (const [cx, cy, r, a] of lobes) {
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    grad.addColorStop(0, `rgba(255,255,255,${a})`);
    grad.addColorStop(0.55, `rgba(235,238,242,${a * 0.48})`);
    grad.addColorStop(1, 'rgba(220,225,230,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SoftSmokeSystem {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'soft-smoke-system';
    this.texture = createSoftSmokeTexture();

    this._positions = new Float32Array(MAX_SMOKE * 3);
    this._sizes = new Float32Array(MAX_SMOKE);
    this._alphas = new Float32Array(MAX_SMOKE);
    this._rotations = new Float32Array(MAX_SMOKE);
    this._colors = new Float32Array(MAX_SMOKE * 3);

    this._pool = new Array(MAX_SMOKE);
    this._cursor = 0;

    for (let i = 0; i < MAX_SMOKE; i++) {
      this._positions[i * 3 + 1] = -999;
      this._sizes[i] = 0;
      this._alphas[i] = 0;
      this._rotations[i] = 0;
      this._colors[i * 3] = 0.85;
      this._colors[i * 3 + 1] = 0.85;
      this._colors[i * 3 + 2] = 0.87;
      this._pool[i] = {
        active: false,
        x: 0, y: -999, z: 0,
        vx: 0, vy: 0, vz: 0,
        age: 0, life: 1,
        startSize: 1.5, endSize: 4.5,
        maxAlpha: 0.4,
        rotSpeed: 0.5,
      };
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this._positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this._sizes, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this._alphas, 1));
    geo.setAttribute('aRot', new THREE.BufferAttribute(this._rotations, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this._colors, 3));
    this.geometry = geo;

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMap: { value: this.texture },
        uPixelRatio: { value: Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1) },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aAlpha;
        attribute float aRot;
        attribute vec3 aColor;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying float vRot;
        varying vec3 vColor;
        void main() {
          vAlpha = aAlpha;
          vRot = aRot;
          vColor = aColor;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (340.0 / max(1.0, -mvPos.z));
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying float vAlpha;
        varying float vRot;
        varying vec3 vColor;
        void main() {
          if (vAlpha <= 0.005) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float c = cos(vRot);
          float s = sin(vRot);
          vec2 ruv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
          vec4 tex = texture2D(uMap, ruv);
          float a = tex.a * vAlpha;
          if (a <= 0.005) discard;
          gl_FragColor = vec4(vColor * tex.rgb, a);
        }
      `,
    });

    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.group.add(this.points);
    this._colorTmp = new THREE.Color();
  }

  emit({
    x, y, z,
    vx = 0, vy = 0.6, vz = 0,
    startSize = 1.2, endSize = 4.2,
    life = 0.9, maxAlpha = 0.42,
    color = '#d5dadf',
  }) {
    const idx = this._cursor;
    this._cursor = (this._cursor + 1) % MAX_SMOKE;
    const p = this._pool[idx];

    p.active = true;
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.age = 0;
    p.life = Math.max(0.1, life);
    p.startSize = startSize;
    p.endSize = endSize;
    p.maxAlpha = maxAlpha;
    p.rotSpeed = (Math.random() - 0.5) * 1.4;

    this._rotations[idx] = Math.random() * Math.PI * 2;
    this._colorTmp.set(color);
    this._colors[idx * 3] = this._colorTmp.r;
    this._colors[idx * 3 + 1] = this._colorTmp.g;
    this._colors[idx * 3 + 2] = this._colorTmp.b;
  }

  update(dt) {
    let dirty = false;
    for (let i = 0; i < MAX_SMOKE; i++) {
      const p = this._pool[i];
      if (!p.active) continue;
      dirty = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this._positions[i * 3 + 1] = -999;
        this._alphas[i] = 0;
        this._sizes[i] = 0;
        continue;
      }

      // Gentle upward buoyancy + air drag
      p.vy += 0.9 * dt;
      p.vx *= Math.exp(-1.8 * dt);
      p.vz *= Math.exp(-1.8 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const t = p.age / p.life;
      this._positions[i * 3] = p.x;
      this._positions[i * 3 + 1] = p.y;
      this._positions[i * 3 + 2] = p.z;
      this._sizes[i] = p.startSize + (p.endSize - p.startSize) * Math.pow(t, 0.72);
      // Quick fade-in then smooth natural dissipation
      const fadeIn = Math.min(1, t / 0.14);
      const fadeOut = 1 - Math.pow(t, 1.35);
      this._alphas[i] = p.maxAlpha * fadeIn * fadeOut;
      this._rotations[i] += p.rotSpeed * dt;
    }

    if (dirty) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.aSize.needsUpdate = true;
      this.geometry.attributes.aAlpha.needsUpdate = true;
      this.geometry.attributes.aRot.needsUpdate = true;
      this.geometry.attributes.aColor.needsUpdate = true;
    }
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
    this.group.removeFromParent();
    this.group.clear();
  }
}
