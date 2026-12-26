import * as THREE from 'three';
import { hash2, heightToNormalCanvas, periodicFBM } from '../TextureFactory.js';

/**
 * Non-overlapping UV atlas projection + 4-layer real-time 1024x1024 car paint compositor:
 * - Layer 1: Primary base color (optional 2-color front-to-rear gradient fade)
 * - Layer 2: 11 procedural liveries rendered cleanly using Secondary Color, Opacity & Scale
 * - Layer 3: Dedicated transparent 1024x1024 freehand 3D spray-paint & stencil layer
 * - Layer 4: Adjustable gritty micro-weathering / edge-wear / scuff overlay (0%..100%)
 * - 7 MeshPhysicalMaterial finish presets (Satin Armor, Matte Stealth, Glossy, Metallic Flake,
 *   Carbon Fiber, Brushed Titanium, Pearlescent Chrome).
 */

export const PAINT_FINISHES = Object.freeze([
  Object.freeze({ id: 'satin', label: 'Satin Armor', roughness: 0.42, metalness: 0.68, clearcoat: 0.24, clearcoatRoughness: 0.38, iridescence: 0 }),
  Object.freeze({ id: 'matte', label: 'Matte Stealth', roughness: 0.84, metalness: 0.22, clearcoat: 0.0, clearcoatRoughness: 0.8, iridescence: 0 }),
  Object.freeze({ id: 'gloss', label: 'Glossy Showroom', roughness: 0.16, metalness: 0.32, clearcoat: 1.0, clearcoatRoughness: 0.05, iridescence: 0 }),
  Object.freeze({ id: 'metallic', label: 'Metallic Flake', roughness: 0.24, metalness: 0.9, clearcoat: 0.88, clearcoatRoughness: 0.1, iridescence: 0 }),
  Object.freeze({ id: 'carbon', label: 'Carbon Fiber', roughness: 0.32, metalness: 0.42, clearcoat: 0.72, clearcoatRoughness: 0.16, iridescence: 0 }),
  Object.freeze({ id: 'titanium', label: 'Brushed Titanium', roughness: 0.3, metalness: 0.94, clearcoat: 0.12, clearcoatRoughness: 0.45, iridescence: 0 }),
  Object.freeze({ id: 'chrome', label: 'Pearlescent Chrome', roughness: 0.07, metalness: 1.0, clearcoat: 1.0, clearcoatRoughness: 0.04, iridescence: 0.85 }),
]);

export const LIVERY_DESIGNS = Object.freeze([
  Object.freeze({ id: 'clean', label: 'Clean (None)' }),
  Object.freeze({ id: 'dual-stripes', label: 'Dual Racing Stripes' }),
  Object.freeze({ id: 'gt-offset', label: 'Offset GT Stripe' }),
  Object.freeze({ id: 'cyber-hex', label: 'Cyber Hex Grid' }),
  Object.freeze({ id: 'hotrod-flames', label: 'Hot Rod Flames' }),
  Object.freeze({ id: 'street-splatter', label: 'Street Splatter' }),
  Object.freeze({ id: 'digital-camo', label: 'Digital Camo' }),
  Object.freeze({ id: 'lightning', label: 'Lightning Bolts' }),
  Object.freeze({ id: 'shards', label: 'Geometric Shards' }),
  Object.freeze({ id: 'hazard', label: 'Hazard Stripes' }),
  Object.freeze({ id: 'checkered', label: 'Checkered Flag' }),
]);

/**
 * Projects clean, non-overlapping multi-view box UVs onto [0..1]x[0..1] across ALL
 * paintable meshes of a car rig based on each triangle's dominant face normal:
 * - Top/Hood/Roof (+Y): [0.02..0.98, 0.52..0.98]
 * - Left Side (-X):     [0.02..0.48, 0.02..0.48]
 * - Right Side (+X):    [0.52..0.98, 0.02..0.48]
 * - Front (+Z) & Rear (-Z) tucked neatly into side-margin strips along v=0.49..0.51 / folded cleanly
 * Wait: allocate crisp generous space so front/rear bumpers also spray cleanly!
 *   Top (+Y):    u=[0.02..0.72], v=[0.52..0.98]
 *   Front (+Z):  u=[0.74..0.98], v=[0.76..0.98]
 *   Rear (-Z):   u=[0.74..0.98], v=[0.52..0.74]
 *   Left (-X):   u=[0.02..0.48], v=[0.02..0.48]
 *   Right (+X):  u=[0.52..0.98], v=[0.02..0.48]
 */
export function applyPaintAtlasUVs(meshes) {
  const box = new THREE.Box3();
  for (const m of meshes) {
    m.updateMatrixWorld(true);
    box.expandByObject(m);
  }
  const min = box.min;
  const size = box.getSize(new THREE.Vector3());
  const sx = Math.max(0.01, size.x);
  const sy = Math.max(0.01, size.y);
  const sz = Math.max(0.01, size.z);

  const p = new THREE.Vector3();
  const n0 = new THREE.Vector3();
  const n1 = new THREE.Vector3();
  const n2 = new THREE.Vector3();
  const fn = new THREE.Vector3();

  for (const m of meshes) {
    // Ensure non-indexed so triangles sharing a corner don't fight over UV island assignment!
    if (m.geometry.index) {
      const ni = m.geometry.toNonIndexed();
      m.geometry.dispose();
      m.geometry = ni;
    }
    const geo = m.geometry;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const pos = geo.attributes.position;
    const nor = geo.attributes.normal;
    const uvs = new Float32Array(pos.count * 2);

    for (let i = 0; i < pos.count; i += 3) {
      n0.fromBufferAttribute(nor, i);
      n1.fromBufferAttribute(nor, i + 1);
      n2.fromBufferAttribute(nor, i + 2);
      fn.copy(n0).add(n1).add(n2).normalize();

      const ax = Math.abs(fn.x);
      const ay = Math.abs(fn.y);
      const az = Math.abs(fn.z);

      for (let k = 0; k < 3; k++) {
        const vi = i + k;
        p.fromBufferAttribute(pos, vi).applyMatrix4(m.matrixWorld);
        const nx = (p.x - min.x) / sx;
        const ny = (p.y - min.y) / sy;
        const nz = (p.z - min.z) / sz;

        let u = 0;
        let v = 0;
        if (ay >= ax && ay >= az) {
          // Top / Hood / Roof (+Y / -Y): Z runs along width so stripes run straight front-to-back!
          u = 0.02 + nz * 0.7;
          v = 0.52 + (fn.y >= 0 ? nx : 1 - nx) * 0.46;
        } else if (ax >= ay && ax >= az) {
          // Left (-X) vs Right (+X)
          if (fn.x < 0) {
            u = 0.02 + nz * 0.46;
            v = 0.02 + ny * 0.46;
          } else {
            u = 0.52 + (1 - nz) * 0.46;
            v = 0.02 + ny * 0.46;
          }
        } else if (fn.z >= 0) {
          // Front bumper/grille fascia (+Z)
          u = 0.74 + nx * 0.24;
          v = 0.76 + ny * 0.22;
        } else {
          // Rear trunk/bumper fascia (-Z)
          u = 0.74 + (1 - nx) * 0.24;
          v = 0.52 + ny * 0.22;
        }
        uvs[vi * 2] = u;
        uvs[vi * 2 + 1] = v;
      }
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.attributes.uv.needsUpdate = true;
  }
  return box;
}

// Lazy shared finish normal/roughness maps (carbon weave, brushed titanium, flake noise)
let sharedFinishMaps = null;
function getFinishMaps() {
  if (sharedFinishMaps || typeof document === 'undefined') return sharedFinishMaps ?? {};
  const makeC = (s) => {
    const c = document.createElement('canvas');
    c.width = c.height = s;
    return { c, g: c.getContext('2d') };
  };

  // Carbon weave 256x256
  const { c: carbH, g: cg } = makeC(256);
  cg.fillStyle = '#404040'; cg.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    for (let x = 0; x < 256; x += 8) {
      const even = ((x + y) / 8) % 2 === 0;
      cg.fillStyle = even ? '#c8c8c8' : '#282828';
      cg.fillRect(x, y, 7, 3);
      cg.fillStyle = even ? '#303030' : '#b8b8b8';
      cg.fillRect(x, y + 4, 3, 4);
    }
  }
  const carbNorm = new THREE.CanvasTexture(heightToNormalCanvas(carbH, 2.5));
  carbNorm.wrapS = carbNorm.wrapT = THREE.RepeatWrapping;
  carbNorm.repeat.set(6, 6);

  // Brushed titanium 256x256
  const { c: tiH, g: tg } = makeC(256);
  tg.fillStyle = '#808080'; tg.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = Math.round(95 + hash2(y, 7.1) * 65);
    tg.fillStyle = `rgb(${v},${v},${v})`;
    tg.fillRect(0, y, 256, 1);
  }
  const tiNorm = new THREE.CanvasTexture(heightToNormalCanvas(tiH, 1.8));
  tiNorm.wrapS = tiNorm.wrapT = THREE.RepeatWrapping;
  tiNorm.repeat.set(3, 3);

  // Metallic flake micro-noise 256x256
  const { c: flH, g: fg } = makeC(256);
  const fi = fg.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) {
    const v = Math.round(80 + hash2(i, 3.7) * 150);
    fi.data[i * 4] = fi.data[i * 4 + 1] = fi.data[i * 4 + 2] = v;
    fi.data[i * 4 + 3] = 255;
  }
  fg.putImageData(fi, 0, 0);
  const flakeNorm = new THREE.CanvasTexture(heightToNormalCanvas(flH, 0.9));
  flakeNorm.wrapS = flakeNorm.wrapT = THREE.RepeatWrapping;
  flakeNorm.repeat.set(8, 8);

  sharedFinishMaps = { carbNorm, tiNorm, flakeNorm };
  return sharedFinishMaps;
}

export class CarPaintEngine {
  constructor({
    size = 1024,
    primaryColor = '#146ee0',
    secondaryColor = '#f4f8fc',
    useGradient = false,
    finish = 'satin',
    livery = 'dual-stripes',
    liveryOpacity = 0.92,
    liveryScale = 1.0,
    wear = 0.35,
    anisotropy = 8,
  } = {}) {
    this.size = size;
    this.state = {
      primaryColor,
      secondaryColor,
      useGradient,
      finish,
      livery,
      liveryOpacity,
      liveryScale,
      wear,
    };

    const mk = () => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      return c;
    };

    this.compositeCanvas = mk();
    this.compositeCtx = this.compositeCanvas.getContext('2d');
    this.sprayCanvas = mk(); // Layer 3 transparent freehand painting
    this.sprayCtx = this.sprayCanvas.getContext('2d');
    this.weatherCanvas = mk(); // Cached gritty Layer 4 weathering mask
    this._bakeWeatherLayer();

    this.texture = new THREE.CanvasTexture(this.compositeCanvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = anisotropy;

    this.material = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: this.texture,
      roughness: 0.42,
      metalness: 0.68,
      clearcoat: 0.24,
      clearcoatRoughness: 0.38,
      envMapIntensity: 1.4,
    });

    this.applyFinish(finish);
    this.composite();
  }

  _bakeWeatherLayer() {
    const S = this.size;
    const g = this.weatherCanvas.getContext('2d');
    g.clearRect(0, 0, S, S);

    // Subtle organic oil/grime blotches
    for (let i = 0; i < 40; i++) {
      const cx = hash2(i, 2.3) * S;
      const cy = hash2(i, 9.7) * S;
      const r = (0.04 + hash2(i, 4.1) * 0.14) * S;
      const grad = g.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      grad.addColorStop(0, 'rgba(18,22,26,0.34)');
      grad.addColorStop(1, 'rgba(18,22,26,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    }
    // Fine battle scratches & bare-metal chips
    for (let i = 0; i < 160; i++) {
      const x = hash2(i, 17.1) * S;
      const y = hash2(i, 29.3) * S;
      const ang = hash2(i, 41.7) * Math.PI * 2;
      const len = 14 + hash2(i, 53.9) * 72;
      g.strokeStyle = i % 3 === 0 ? 'rgba(218,228,236,0.52)' : 'rgba(12,16,20,0.45)';
      g.lineWidth = 1.2 + hash2(i, 61.1) * 1.6;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); g.stroke();
    }
    // Frost/mud lower edge scuffs on Left/Right side islands (v=0.02..0.15 bottom -> canvas y=0.85..0.98)
    const gg = g.createLinearGradient(0, S * 0.78, 0, S);
    gg.addColorStop(0, 'rgba(28,36,44,0)');
    gg.addColorStop(1, 'rgba(28,36,44,0.62)');
    g.fillStyle = gg;
    g.fillRect(0, S * 0.78, S, S * 0.22);

    // Subtle FBM micro grain speckle
    for (let i = 0; i < 2400; i++) {
      const x = hash2(i, 1.3) * S;
      const y = hash2(i, 7.9) * S;
      const n = periodicFBM(x / S, y / S, 8, 2);
      g.fillStyle = n > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
      g.fillRect(x, y, 2.5, 2.5);
    }
  }

  applyFinish(finishId) {
    const preset = PAINT_FINISHES.find((f) => f.id === finishId) ?? PAINT_FINISHES[0];
    this.state.finish = preset.id;
    const maps = getFinishMaps();

    this.material.roughness = preset.roughness;
    this.material.metalness = preset.metalness;
    this.material.clearcoat = preset.clearcoat;
    this.material.clearcoatRoughness = preset.clearcoatRoughness;
    this.material.iridescence = preset.iridescence ?? 0;

    if (preset.id === 'carbon' && maps.carbNorm) {
      this.material.normalMap = maps.carbNorm;
      this.material.normalScale.set(1.2, 1.2);
    } else if (preset.id === 'titanium' && maps.tiNorm) {
      this.material.normalMap = maps.tiNorm;
      this.material.normalScale.set(0.75, 0.75);
    } else if (preset.id === 'metallic' && maps.flakeNorm) {
      this.material.normalMap = maps.flakeNorm;
      this.material.normalScale.set(0.28, 0.28);
    } else {
      this.material.normalMap = null;
    }
    this.material.needsUpdate = true;
  }

  updateConfig(patch) {
    this.state = { ...this.state, ...patch };
    if (patch.finish) this.applyFinish(patch.finish);
    this.composite();
  }

  clearSpray() {
    this.sprayCtx.clearRect(0, 0, this.size, this.size);
    this.composite();
  }

  exportSprayDataURL() {
    try {
      return this.sprayCanvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  loadSprayDataURL(dataUrl) {
    if (!dataUrl || typeof Image === 'undefined') return Promise.resolve();
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        this.sprayCtx.clearRect(0, 0, this.size, this.size);
        this.sprayCtx.drawImage(img, 0, 0, this.size, this.size);
        this.composite();
        resolve();
      };
      img.onerror = () => resolve();
      img.src = dataUrl;
    });
  }

  /** Composites Layers 1 (Base) + 2 (Procedural Livery) + 3 (Freehand Spray) + 4 (Weathering). */
  composite() {
    const S = this.size;
    const g = this.compositeCtx;
    const st = this.state;

    // Layer 1: Base Paint (solid or front-to-rear gradient)
    if (st.useGradient) {
      const grad = g.createLinearGradient(0, 0, S * 0.74, 0);
      grad.addColorStop(0, st.primaryColor);
      grad.addColorStop(1, st.secondaryColor);
      g.fillStyle = grad;
    } else {
      g.fillStyle = st.primaryColor;
    }
    g.fillRect(0, 0, S, S);

    // Layer 2: Procedural Livery Pack
    if (st.livery !== 'clean' && st.liveryOpacity > 0.01) {
      g.save();
      g.globalAlpha = st.liveryOpacity;
      this._drawLivery(g, S, st.livery, st.secondaryColor, st.liveryScale);
      g.restore();
    }

    // Layer 3: User Freehand 3D Spray-Paint & Stencils
    g.drawImage(this.sprayCanvas, 0, 0);

    // Layer 4: Gritty Micro-Weathering Overlay
    if (st.wear > 0.01) {
      g.save();
      g.globalAlpha = Math.min(1, st.wear);
      g.drawImage(this.weatherCanvas, 0, 0);
      g.restore();
    }

    this.texture.needsUpdate = true;
  }

  _drawLivery(g, S, id, col, scale = 1) {
    g.fillStyle = col;
    g.strokeStyle = col;
    const k = Math.max(0.5, Math.min(2.0, scale));

    if (id === 'dual-stripes') {
      // Runs front-to-rear across Top island (v=0.52..0.98 -> canvas y=0.02..0.48) + Front/Rear strips
      const cy = S * 0.25;
      const w = S * 0.055 * k;
      const gap = S * 0.025 * k;
      g.fillRect(0, cy - gap * 0.5 - w, S * 0.74, w);
      g.fillRect(0, cy + gap * 0.5, S * 0.74, w);
      // Matching front/rear center stripes
      g.fillRect(S * 0.84 - w * 0.4, S * 0.02, w * 0.8, S * 0.46);
    } else if (id === 'gt-offset') {
      const cy = S * 0.18;
      g.fillRect(0, cy, S * 0.74, S * 0.085 * k);
      g.fillRect(0, cy + S * 0.098 * k, S * 0.74, S * 0.018 * k);
      g.fillRect(0, S * 0.78, S, S * 0.036 * k);
    } else if (id === 'cyber-hex') {
      const r = 34 / k;
      const dx = r * 1.5;
      const dy = r * Math.sqrt(3);
      g.lineWidth = 4;
      for (let c = -1; c < S / dx + 2; c++) {
        for (let row = -1; row < S / dy + 2; row++) {
          const cx = c * dx;
          const cy = row * dy + (c % 2 ? dy * 0.5 : 0);
          g.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3;
            const px = cx + Math.cos(a) * r;
            const py = cy + Math.sin(a) * r;
            if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
          }
          g.closePath();
          g.stroke();
        }
      }
    } else if (id === 'hotrod-flames') {
      for (let i = 0; i < 9; i++) {
        const y = (i / 9) * S;
        g.beginPath();
        g.moveTo(S * 0.74, y);
        g.bezierCurveTo(S * (0.5 - 0.12 * k), y + 25, S * (0.35 - 0.1 * k), y - 22, S * (0.18 * (2 - k)), y + 18);
        g.lineTo(S * 0.74, y + 60);
        g.closePath();
        g.fill();
      }
    } else if (id === 'street-splatter') {
      for (let i = 0; i < 75; i++) {
        const x = hash2(i, 3.1) * S;
        const y = hash2(i, 9.7) * S;
        const r = (6 + hash2(i, 5.5) * 38) * k;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
    } else if (id === 'digital-camo') {
      const cell = Math.max(24, Math.round(56 / k));
      for (let y = 0; y < S; y += cell) {
        for (let x = 0; x < S; x += cell) {
          if (hash2(x * 0.13, y * 0.19) > 0.6) {
            g.fillRect(x, y, cell * (1 + (hash2(y, x) > 0.5 ? 1 : 0)), cell);
          }
        }
      }
    } else if (id === 'lightning') {
      for (let b = 0; b < 4; b++) {
        let x = 0;
        let y = S * (0.12 + b * 0.24);
        g.lineWidth = 14 * k;
        g.beginPath();
        g.moveTo(x, y);
        while (x < S) {
          x += 75 / k;
          y += (hash2(x, b * 17.3) - 0.5) * 90;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    } else if (id === 'shards') {
      for (let i = 0; i < 16; i++) {
        const x = hash2(i, 4.1) * S;
        const y = hash2(i, 12.7) * S;
        const sz = (70 + hash2(i, 7.7) * 140) * k;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + sz, y - sz * 0.35);
        g.lineTo(x + sz * 0.72, y + sz * 0.2);
        g.closePath();
        g.fill();
      }
    } else if (id === 'hazard') {
      const w = 44 / k;
      for (let i = -S; i < S * 2; i += w * 2) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i + w, 0);
        g.lineTo(i + w - S * 0.5, S);
        g.lineTo(i - S * 0.5, S);
        g.closePath();
        g.fill();
      }
    } else if (id === 'checkered') {
      const cell = Math.max(24, Math.round(64 / k));
      for (let y = 0; y < S; y += cell) {
        for (let x = 0; x < S; x += cell) {
          if ((Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0) {
            g.fillRect(x, y, cell, cell);
          }
        }
      }
    }
  }

  dispose() {
    this.texture.dispose();
    this.material.dispose();
  }
}
