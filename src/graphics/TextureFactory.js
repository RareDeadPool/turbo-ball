import * as THREE from 'three';

/**
 * Gritty procedural PBR texture synthesis suite.
 * Uses seamless periodic FBM noise, directional brushed-metal streaks, oil smudges,
 * chipped metallic edge wear, lower-body mud splatter, pitted concrete, galvanized steel,
 * scuffed cast-iron boost pads, and Sobel tangent-space normal maps.
 *
 * Colour maps use SRGBColorSpace; roughness/metalness/normal maps stay linear (NoColorSpace).
 */
export function canvasTex(w, h, draw, srgb = false, { repeatX = 1, repeatY = 1, anisotropy = 8 } = {}) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  else t.colorSpace = THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  if (repeatX !== 1 || repeatY !== 1) t.repeat.set(repeatX, repeatY);
  t.anisotropy = anisotropy;
  return t;
}

export const speckle = (g, w, h, n, a, s = 2) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${hash2(i, 3.1) > 0.5 ? '255,255,255' : '0,0,0'},${a})`;
    g.fillRect(hash2(i, 1.7) * w, hash2(i, 7.9) * h, s, s);
  }
};

/** Fast deterministic hash in [0, 1). */
export function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/** Seamless tileable 2D value noise with integer period. */
export function periodicNoise(x, y, period) {
  const px = ((x % period) + period) % period;
  const py = ((y % period) + period) % period;
  const ix = Math.floor(px);
  const iy = Math.floor(py);
  const fx = px - ix;
  const fy = py - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const ix1 = (ix + 1) % period;
  const iy1 = (iy + 1) % period;
  const a = hash2(ix, iy);
  const b = hash2(ix1, iy);
  const c = hash2(ix, iy1);
  const d = hash2(ix1, iy1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Tileable multi-octave FBM noise in [0, 1]. */
export function periodicFBM(u, v, basePeriod = 8, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += periodicNoise(u * period, v * period, period) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

/** Converts a grayscale height canvas (red channel 0..255) into a seamless tangent-space normal map. */
export function heightToNormalCanvas(heightCanvas, strength = 2.4) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const { canvas: out, ctx: outCtx } = makeCanvas(w, h);
  const dst = outCtx.createImageData(w, h);
  const outData = dst.data;

  const sample = (x, y) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);
      const i = (y * w + x) * 4;
      outData[i] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      outData[i + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      outData[i + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      outData[i + 3] = 255;
    }
  }
  outCtx.putImageData(dst, 0, 0);
  return out;
}

function finalizeTexture(canvas, { srgb = false, repeatX = 1, repeatY = 1, anisotropy = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (repeatX !== 1 || repeatY !== 1) tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * 2048x2048 battle-worn raw armored steel PBR set for the Ice Charger.
 * Designed to pair with MeshPhysicalMaterial({ roughness: 1.0, metalness: 1.0 }):
 * - Brushed metallic grain & directional micro-scratches
 * - Oil smudges & matte weathering blotches (roughness 0.25..0.92 breakup)
 * - Bright chipped bare-steel edge wear along panel seams & fender creases
 * - Lower-body grime & dried turf mud splatter near UV perimeter edges
 */
export function createArmoredCarPBR(anisotropy = 8, size = 2048) {
  const { canvas: albedo, ctx: aCtx } = makeCanvas(size, size);
  const { canvas: rough, ctx: rCtx } = makeCanvas(size, size);
  const { canvas: metal, ctx: mCtx } = makeCanvas(size, size);
  const { canvas: height, ctx: hCtx } = makeCanvas(size, size);

  const lowS = 512;
  const { canvas: fbmCanvas, ctx: fbmCtx } = makeCanvas(lowS, lowS);
  const fbmImg = fbmCtx.createImageData(lowS, lowS);
  const fbmData = fbmImg.data;
  for (let y = 0; y < lowS; y++) {
    const v = y / lowS;
    for (let x = 0; x < lowS; x++) {
      const u = x / lowS;
      const oil = periodicFBM(u, v, 6, 4);
      const grime = periodicFBM(u + 3.1, v + 1.7, 14, 3);
      const streak = periodicNoise(u * 4, v * 96, 96);
      const i = (y * lowS + x) * 4;
      fbmData[i] = Math.round(oil * 255);
      fbmData[i + 1] = Math.round(grime * 255);
      fbmData[i + 2] = Math.round(streak * 255);
      fbmData[i + 3] = 255;
    }
  }
  fbmCtx.putImageData(fbmImg, 0, 0);

  // 1. Base gunmetal steel & matte-black center racing stripe
  aCtx.fillStyle = '#535860';
  aCtx.fillRect(0, 0, size, size);
  aCtx.fillStyle = '#17191d';
  aCtx.fillRect(size * 0.37, 0, size * 0.26, size);
  // Subtle worn pinstripe flanking center armor band
  aCtx.fillStyle = '#252930';
  aCtx.fillRect(size * 0.356, 0, size * 0.008, size);
  aCtx.fillRect(size * 0.636, 0, size * 0.008, size);

  // Roughness base: raw steel ~0.43 (110), matte black stripe ~0.68 (173)
  rCtx.fillStyle = 'rgb(110,110,110)';
  rCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(174,174,174)';
  rCtx.fillRect(size * 0.37, 0, size * 0.26, size);

  // Metalness base: bare steel ~0.88 (224), matte black wrap ~0.38 (97)
  mCtx.fillStyle = 'rgb(224,224,224)';
  mCtx.fillRect(0, 0, size, size);
  mCtx.fillStyle = 'rgb(98,98,98)';
  mCtx.fillRect(size * 0.37, 0, size * 0.26, size);

  // Height base neutral
  hCtx.fillStyle = 'rgb(138,138,138)';
  hCtx.fillRect(0, 0, size, size);

  // 2. Organic oil smudges & matte weathering blotches
  aCtx.globalAlpha = 0.22;
  aCtx.globalCompositeOperation = 'multiply';
  aCtx.drawImage(fbmCanvas, 0, 0, size, size);
  aCtx.globalCompositeOperation = 'source-over';
  aCtx.globalAlpha = 1;

  for (let i = 0; i < 62; i++) {
    const cx = hash2(i, 2.3) * size;
    const cy = hash2(i, 9.7) * size;
    const rx = (0.04 + hash2(i, 4.1) * 0.14) * size;
    const gradR = rCtx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx);
    const roughVal = hash2(i, 6.2) > 0.35 ? 212 : 76; // matte oil smudge vs wiped slick spot
    gradR.addColorStop(0, `rgba(${roughVal},${roughVal},${roughVal},0.48)`);
    gradR.addColorStop(1, `rgba(${roughVal},${roughVal},${roughVal},0)`);
    rCtx.fillStyle = gradR;
    rCtx.beginPath();
    rCtx.arc(cx, cy, rx, 0, Math.PI * 2);
    rCtx.fill();

    if (roughVal > 160) {
      const gradA = aCtx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx);
      gradA.addColorStop(0, 'rgba(18,20,24,0.34)');
      gradA.addColorStop(1, 'rgba(18,20,24,0)');
      aCtx.fillStyle = gradA;
      aCtx.beginPath();
      aCtx.arc(cx, cy, rx, 0, Math.PI * 2);
      aCtx.fill();

      const gradM = mCtx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx);
      gradM.addColorStop(0, 'rgba(128,128,128,0.45)');
      gradM.addColorStop(1, 'rgba(128,128,128,0)');
      mCtx.fillStyle = gradM;
      mCtx.beginPath();
      mCtx.arc(cx, cy, rx, 0, Math.PI * 2);
      mCtx.fill();
    }
  }

  // 3. Directional brushed-metal streaks & fine surface micro-scratches
  for (let i = 0; i < 6500; i++) {
    const y = hash2(i, 11.3) * size;
    const x = hash2(i, 17.9) * size;
    const len = 35 + hash2(i, 23.1) * 190;
    const bright = hash2(i, 5.5) > 0.48;
    aCtx.fillStyle = bright ? 'rgba(195,205,215,0.055)' : 'rgba(16,18,22,0.075)';
    aCtx.fillRect(x, y, 1.5, len);
    rCtx.fillStyle = bright ? 'rgba(66,66,66,0.28)' : 'rgba(186,186,186,0.22)';
    rCtx.fillRect(x, y, 1.5, len);
    hCtx.fillStyle = bright ? 'rgba(176,176,176,0.18)' : 'rgba(96,96,96,0.18)';
    hCtx.fillRect(x, y, 1.5, len);
  }

  // Battle scratches cutting through steel (sharp specular glint + crisp normal groove)
  for (let i = 0; i < 190; i++) {
    const x0 = hash2(i, 31.7) * size;
    const y0 = hash2(i, 41.3) * size;
    const ang = hash2(i, 53.9) * Math.PI * 2;
    const len = 24 + hash2(i, 61.1) * 130;
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = y0 + Math.sin(ang) * len;
    const w = 1.0 + hash2(i, 71.7) * 2.2;

    aCtx.strokeStyle = 'rgba(198,206,216,0.48)';
    aCtx.lineWidth = w;
    aCtx.beginPath(); aCtx.moveTo(x0, y0); aCtx.lineTo(x1, y1); aCtx.stroke();

    rCtx.strokeStyle = 'rgb(64,64,64)'; // exposed scratched metal ~0.25 roughness
    rCtx.lineWidth = w + 1;
    rCtx.beginPath(); rCtx.moveTo(x0, y0); rCtx.lineTo(x1, y1); rCtx.stroke();

    mCtx.strokeStyle = 'rgb(248,248,248)';
    mCtx.lineWidth = w + 1;
    mCtx.beginPath(); mCtx.moveTo(x0, y0); mCtx.lineTo(x1, y1); mCtx.stroke();

    hCtx.strokeStyle = 'rgb(52,52,52)';
    hCtx.lineWidth = w + 0.5;
    hCtx.beginPath(); hCtx.moveTo(x0, y0); hCtx.lineTo(x1, y1); hCtx.stroke();
  }

  // 4. Deep panel seams, weld beads, bright chipped edge wear & armor rivets
  const seamsY = [0.21, 0.44, 0.65, 0.85];
  const seamsX = [0.18, 0.37, 0.63, 0.82];
  const drawSeam = (x0, y0, x1, y1, horiz = true) => {
    // Deep dark groove
    aCtx.strokeStyle = 'rgba(10,12,15,0.88)';
    aCtx.lineWidth = 7;
    aCtx.beginPath(); aCtx.moveTo(x0, y0); aCtx.lineTo(x1, y1); aCtx.stroke();
    hCtx.strokeStyle = 'rgb(16,16,16)';
    hCtx.lineWidth = 10;
    hCtx.beginPath(); hCtx.moveTo(x0, y0); hCtx.lineTo(x1, y1); hCtx.stroke();
    rCtx.strokeStyle = 'rgb(228,228,228)';
    rCtx.lineWidth = 10;
    rCtx.beginPath(); rCtx.moveTo(x0, y0); rCtx.lineTo(x1, y1); rCtx.stroke();

    // Chipped bright bare-steel edge wear beside seam
    const steps = 68;
    for (let s = 0; s < steps; s++) {
      if (hash2(s * 1.7 + x0, y0 * 0.1) < 0.35) continue;
      const t = s / steps;
      const px = x0 + (x1 - x0) * t + (horiz ? 0 : (hash2(s, y0) > 0.5 ? 7 : -7));
      const py = y0 + (y1 - y0) * t + (horiz ? (hash2(s, x0) > 0.5 ? 7 : -7) : 0);
      const sz = 4 + hash2(s, 8.8) * 9;
      aCtx.fillStyle = 'rgba(182,190,198,0.58)';
      aCtx.fillRect(px - sz * 0.5, py - sz * 0.5, sz, sz * 0.7);
      rCtx.fillStyle = 'rgb(62,62,62)';
      rCtx.fillRect(px - sz * 0.5, py - sz * 0.5, sz, sz * 0.7);
      mCtx.fillStyle = 'rgb(250,250,250)';
      mCtx.fillRect(px - sz * 0.5, py - sz * 0.5, sz, sz * 0.7);

      // Periodic armored panel rivets along edge
      if (s % 4 === 0) {
        const rx = x0 + (x1 - x0) * t + (horiz ? 0 : 18);
        const ry = y0 + (y1 - y0) * t + (horiz ? 18 : 0);
        hCtx.fillStyle = 'rgb(245,245,245)';
        hCtx.beginPath(); hCtx.arc(rx, ry, 5.2, 0, Math.PI * 2); hCtx.fill();
        aCtx.fillStyle = 'rgba(165,172,180,0.72)';
        aCtx.beginPath(); aCtx.arc(rx, ry, 4.0, 0, Math.PI * 2); aCtx.fill();
        rCtx.fillStyle = 'rgb(72,72,72)';
        rCtx.beginPath(); rCtx.arc(rx, ry, 4.5, 0, Math.PI * 2); rCtx.fill();
      }
    }
  };
  for (const fy of seamsY) drawSeam(size * 0.03, fy * size, size * 0.97, fy * size, true);
  for (const fx of seamsX) drawSeam(fx * size, size * 0.03, fx * size, size * 0.97, false);

  // 5. Lower-body grime & dried turf mud splatter along rocker panels / bumper UV edges
  const splatterBands = [
    { x0: 0, x1: size * 0.14, dir: 1 },
    { x0: size * 0.86, x1: size, dir: -1 },
  ];
  for (const band of splatterBands) {
    const gA = aCtx.createLinearGradient(band.x0, 0, band.x1, 0);
    gA.addColorStop(band.dir > 0 ? 0 : 1, 'rgba(42,35,24,0.72)');
    gA.addColorStop(band.dir > 0 ? 1 : 0, 'rgba(42,35,24,0)');
    aCtx.fillStyle = gA;
    aCtx.fillRect(band.x0, 0, band.x1 - band.x0, size);

    const gR = rCtx.createLinearGradient(band.x0, 0, band.x1, 0);
    gR.addColorStop(band.dir > 0 ? 0 : 1, 'rgba(236,236,236,0.92)');
    gR.addColorStop(band.dir > 0 ? 1 : 0, 'rgba(236,236,236,0)');
    rCtx.fillStyle = gR;
    rCtx.fillRect(band.x0, 0, band.x1 - band.x0, size);

    const gM = mCtx.createLinearGradient(band.x0, 0, band.x1, 0);
    gM.addColorStop(band.dir > 0 ? 0 : 1, 'rgba(32,32,32,0.9)');
    gM.addColorStop(band.dir > 0 ? 1 : 0, 'rgba(32,32,32,0)');
    mCtx.fillStyle = gM;
    mCtx.fillRect(band.x0, 0, band.x1 - band.x0, size);
  }
  for (let i = 0; i < 480; i++) {
    const sideLeft = i % 2 === 0;
    const x = (sideLeft ? hash2(i, 91.1) * 0.2 : 0.8 + hash2(i, 91.1) * 0.2) * size;
    const y = hash2(i, 103.3) * size;
    const rad = 3 + hash2(i, 117.7) * 18;
    aCtx.fillStyle = hash2(i, 127.1) > 0.35 ? 'rgba(54,44,29,0.52)' : 'rgba(35,52,28,0.42)';
    aCtx.beginPath(); aCtx.arc(x, y, rad, 0, Math.PI * 2); aCtx.fill();
    rCtx.fillStyle = 'rgba(235,235,235,0.8)';
    rCtx.beginPath(); rCtx.arc(x, y, rad * 1.1, 0, Math.PI * 2); rCtx.fill();
    mCtx.fillStyle = 'rgba(36,36,36,0.75)';
    mCtx.beginPath(); mCtx.arc(x, y, rad * 1.1, 0, Math.PI * 2); mCtx.fill();
    hCtx.fillStyle = 'rgba(195,195,195,0.22)';
    hCtx.beginPath(); hCtx.arc(x, y, rad * 0.7, 0, Math.PI * 2); hCtx.fill();
  }

  // Generate normal canvas at 1024x1024 for fast load (<80ms) while preserving crisp seams & rivets!
  const nLow = 1024;
  const { canvas: hLow, ctx: hlCtx } = makeCanvas(nLow, nLow);
  hlCtx.drawImage(height, 0, 0, nLow, nLow);
  const normalCanvas = heightToNormalCanvas(hLow, 3.8);

  return {
    map: finalizeTexture(albedo, { srgb: true, anisotropy }),
    roughnessMap: finalizeTexture(rough, { srgb: false, anisotropy }),
    metalnessMap: finalizeTexture(metal, { srgb: false, anisotropy }),
    normalMap: finalizeTexture(normalCanvas, { srgb: false, anisotropy }),
  };
}

/** Heat-blued & soot-scorched titanium exhaust tip PBR maps. */
export function createHeatBluedMetalTexture(anisotropy = 8) {
  const S = 256;
  const { canvas: albedo, ctx: aCtx } = makeCanvas(S, S);
  const { canvas: rough, ctx: rCtx } = makeCanvas(S, S);

  const g = aCtx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0.0, '#121215'); // soot-blackened exit lip
  g.addColorStop(0.18, '#362d6e'); // violet heat-blue
  g.addColorStop(0.36, '#1f538c'); // cobalt titanium tempering
  g.addColorStop(0.58, '#b57b3a'); // amber heat straw
  g.addColorStop(0.8, '#6e737b'); // raw titanium
  g.addColorStop(1.0, '#44484e');
  aCtx.fillStyle = g;
  aCtx.fillRect(0, 0, S, S);
  speckle(aCtx, S, S, 4000, 0.08, 2);

  const rg = rCtx.createLinearGradient(0, 0, 0, S);
  rg.addColorStop(0.0, 'rgb(232,232,232)'); // matte soot
  rg.addColorStop(0.35, 'rgb(76,76,76)'); // shiny heat-tinted metal
  rg.addColorStop(1.0, 'rgb(112,112,112)');
  rCtx.fillStyle = rg;
  rCtx.fillRect(0, 0, S, S);

  return {
    map: finalizeTexture(albedo, { srgb: true, anisotropy }),
    roughnessMap: finalizeTexture(rough, { srgb: false, anisotropy }),
  };
}

/** Pronounced chunky rubber tire tread & matte sidewall PBR set. */
export function createTireGrittyPBR(anisotropy = 8) {
  const W = 512;
  const H = 256;
  const { canvas: albedo, ctx: aCtx } = makeCanvas(W, H);
  const { canvas: height, ctx: hCtx } = makeCanvas(W, H);
  const { canvas: rough, ctx: rCtx } = makeCanvas(W, H);

  aCtx.fillStyle = '#18191c';
  aCtx.fillRect(0, 0, W, H);
  hCtx.fillStyle = '#d4d4d4';
  hCtx.fillRect(0, 0, W, H);
  rCtx.fillStyle = '#ebebeb'; // matte ~0.92 rubber
  rCtx.fillRect(0, 0, W, H);

  // Dusty brown turf scuffing across shoulder lugs
  for (let i = 0; i < 6000; i++) {
    const x = hash2(i, 4.7) * W;
    const y = hash2(i, 9.1) * H;
    aCtx.fillStyle = hash2(i, 2.2) > 0.5 ? 'rgba(66,58,46,0.14)' : 'rgba(8,8,10,0.22)';
    aCtx.fillRect(x, y, 3, 2);
    rCtx.fillStyle = 'rgba(242,242,242,0.3)';
    rCtx.fillRect(x, y, 3, 3);
  }

  // Deep chunky V-lug channels
  aCtx.strokeStyle = '#090a0c';
  aCtx.lineWidth = 10;
  hCtx.strokeStyle = '#121212';
  hCtx.lineWidth = 12;
  for (let x = -32; x < W + 32; x += 32) {
    aCtx.beginPath(); aCtx.moveTo(x, 0); aCtx.lineTo(x + 20, H * 0.5); aCtx.lineTo(x, H); aCtx.stroke();
    hCtx.beginPath(); hCtx.moveTo(x, 0); hCtx.lineTo(x + 20, H * 0.5); hCtx.lineTo(x, H); hCtx.stroke();
  }
  for (const cy of [H * 0.34, H * 0.66]) {
    aCtx.fillStyle = '#08090b';
    aCtx.fillRect(0, cy - 6, W, 12);
    hCtx.fillStyle = '#141414';
    hCtx.fillRect(0, cy - 7, W, 14);
  }

  return {
    map: finalizeTexture(albedo, { srgb: true, repeatX: 3, repeatY: 1, anisotropy }),
    normalMap: finalizeTexture(heightToNormalCanvas(height, 4.4), { srgb: false, repeatX: 3, repeatY: 1, anisotropy }),
    roughnessMap: finalizeTexture(rough, { srgb: false, repeatX: 3, repeatY: 1, anisotropy }),
  };
}

/** High-frequency slotted brushed-steel brake rotor texture. */
export function createBrakeRotorTexture(anisotropy = 8) {
  const S = 256;
  const { canvas: albedo, ctx: aCtx } = makeCanvas(S, S);
  const { canvas: height, ctx: hCtx } = makeCanvas(S, S);
  aCtx.fillStyle = '#737982';
  aCtx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#c8c8c8';
  hCtx.fillRect(0, 0, S, S);
  for (let r = 20; r < S * 0.48; r += 4) {
    aCtx.strokeStyle = r % 8 === 0 ? 'rgba(40,42,46,0.3)' : 'rgba(210,216,222,0.22)';
    aCtx.lineWidth = 2;
    aCtx.beginPath(); aCtx.arc(S / 2, S / 2, r, 0, Math.PI * 2); aCtx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    aCtx.strokeStyle = '#1a1d22';
    aCtx.lineWidth = 5;
    aCtx.beginPath();
    aCtx.moveTo(S / 2 + Math.cos(a) * 48, S / 2 + Math.sin(a) * 48);
    aCtx.lineTo(S / 2 + Math.cos(a + 0.35) * 116, S / 2 + Math.sin(a + 0.35) * 116);
    aCtx.stroke();
    hCtx.strokeStyle = '#181818';
    hCtx.lineWidth = 6;
    hCtx.beginPath();
    hCtx.moveTo(S / 2 + Math.cos(a) * 48, S / 2 + Math.sin(a) * 48);
    hCtx.lineTo(S / 2 + Math.cos(a + 0.35) * 116, S / 2 + Math.sin(a + 0.35) * 116);
    hCtx.stroke();
  }
  return {
    map: finalizeTexture(albedo, { srgb: true, anisotropy }),
    normalMap: finalizeTexture(heightToNormalCanvas(height, 3.0), { srgb: false, anisotropy }),
  };
}

/** Scuffed cast-iron bolted boost pad housing PBR maps. */
export function createCastIronPadPBR(anisotropy = 8) {
  const S = 512;
  const { canvas: albedo, ctx: aCtx } = makeCanvas(S, S);
  const { canvas: height, ctx: hCtx } = makeCanvas(S, S);
  const { canvas: rough, ctx: rCtx } = makeCanvas(S, S);

  aCtx.fillStyle = '#262a30';
  aCtx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#9a9a9a';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = 'rgb(176,176,176)';
  rCtx.fillRect(0, 0, S, S);

  // Heavy cast-iron pitting & grime blotches
  for (let i = 0; i < 8500; i++) {
    const x = hash2(i, 1.3) * S;
    const y = hash2(i, 5.7) * S;
    const dark = hash2(i, 9.1) > 0.45;
    aCtx.fillStyle = dark ? 'rgba(12,13,16,0.34)' : 'rgba(98,104,112,0.18)';
    aCtx.fillRect(x, y, 3, 3);
    hCtx.fillStyle = dark ? 'rgba(42,42,42,0.42)' : 'rgba(205,205,205,0.28)';
    hCtx.fillRect(x, y, 3, 3);
    rCtx.fillStyle = dark ? 'rgba(228,228,228,0.45)' : 'rgba(116,116,116,0.35)';
    rCtx.fillRect(x, y, 4, 4);
  }
  // Scratches from car tires scraping over the pad
  for (let i = 0; i < 95; i++) {
    const x0 = hash2(i, 12.1) * S;
    const y0 = hash2(i, 19.3) * S;
    const ang = hash2(i, 29.7) * Math.PI * 2;
    const len = 30 + hash2(i, 37.9) * 110;
    aCtx.strokeStyle = 'rgba(165,172,180,0.38)';
    aCtx.lineWidth = 2;
    aCtx.beginPath(); aCtx.moveTo(x0, y0); aCtx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len); aCtx.stroke();
    rCtx.strokeStyle = 'rgb(74,74,74)';
    rCtx.lineWidth = 2.5;
    rCtx.beginPath(); rCtx.moveTo(x0, y0); rCtx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len); rCtx.stroke();
    hCtx.strokeStyle = 'rgb(36,36,36)';
    hCtx.lineWidth = 2.5;
    hCtx.beginPath(); hCtx.moveTo(x0, y0); hCtx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len); hCtx.stroke();
  }
  // Bolted flange plate dots
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    const bx = S / 2 + Math.cos(a) * (S * 0.36);
    const by = S / 2 + Math.sin(a) * (S * 0.36);
    hCtx.fillStyle = '#f0f0f0';
    hCtx.beginPath(); hCtx.arc(bx, by, 14, 0, Math.PI * 2); hCtx.fill();
    aCtx.fillStyle = '#6d737d';
    aCtx.beginPath(); aCtx.arc(bx, by, 11, 0, Math.PI * 2); aCtx.fill();
    rCtx.fillStyle = 'rgb(92,92,92)';
    rCtx.beginPath(); rCtx.arc(bx, by, 12, 0, Math.PI * 2); rCtx.fill();
  }

  return {
    map: finalizeTexture(albedo, { srgb: true, anisotropy }),
    normalMap: finalizeTexture(heightToNormalCanvas(height, 3.6), { srgb: false, anisotropy }),
    roughnessMap: finalizeTexture(rough, { srgb: false, anisotropy }),
  };
}

/** Soft radial scorched soot & churned dirt ring placed where boost pads meet grass. */
export function createScorchedRimTexture(anisotropy = 4) {
  const S = 256;
  const { canvas, ctx } = makeCanvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.24, S / 2, S / 2, S * 0.5);
  g.addColorStop(0, 'rgba(18,16,12,0.88)');
  g.addColorStop(0.45, 'rgba(42,34,22,0.58)');
  g.addColorStop(0.75, 'rgba(38,30,18,0.22)');
  g.addColorStop(1, 'rgba(38,30,18,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 650; i++) {
    const a = hash2(i, 2.1) * Math.PI * 2;
    const rad = S * (0.28 + hash2(i, 6.7) * 0.2);
    ctx.fillStyle = 'rgba(16,14,10,0.4)';
    ctx.fillRect(S / 2 + Math.cos(a) * rad, S / 2 + Math.sin(a) * rad, 4, 4);
  }
  return finalizeTexture(canvas, { srgb: true, anisotropy });
}

/**
 * Tileable high-frequency pitted concrete with form joints, tie-rod dimples,
 * and vertical grime/water-streak AO darkening near the floor seam.
 */
export function createPittedConcretePBR(anisotropy = 8) {
  const S = 1024;
  const { canvas: albedo, ctx: aCtx } = makeCanvas(S, S);
  const { canvas: height, ctx: hCtx } = makeCanvas(S, S);
  const { canvas: rough, ctx: rCtx } = makeCanvas(S, S);

  const img = aCtx.createImageData(S, S);
  const hImg = hCtx.createImageData(S, S);
  const rImg = rCtx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    const v = y / S;
    // Grime darkens toward bottom edge (floor seam moisture)
    const floorGrime = Math.pow(v, 2.8) * 0.42;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const n = periodicFBM(u, v, 8, 4);
      const streak = periodicFBM(u * 4, v * 0.6, 16, 3);
      const base = (0.44 + n * 0.22 - floorGrime - Math.max(0, streak - 0.55) * 0.24) * 255;
      const c = Math.max(38, Math.min(205, Math.round(base)));
      const i = (y * S + x) * 4;
      img.data[i] = c;
      img.data[i + 1] = Math.round(c * 0.99);
      img.data[i + 2] = Math.round(c * 0.95);
      img.data[i + 3] = 255;

      const hv = Math.max(25, Math.min(240, Math.round(115 + (n - 0.5) * 145)));
      hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = hv;
      hImg.data[i + 3] = 255;

      const rv = Math.max(175, Math.min(250, Math.round(206 + (n - 0.5) * 46 + floorGrime * 42)));
      rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rv;
      rImg.data[i + 3] = 255;
    }
  }
  aCtx.putImageData(img, 0, 0);
  hCtx.putImageData(hImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Pitting holes
  for (let i = 0; i < 12000; i++) {
    const x = hash2(i, 7.1) * S;
    const y = hash2(i, 13.7) * S;
    const s = 1.5 + hash2(i, 19.3) * 3.0;
    aCtx.fillStyle = 'rgba(20,22,26,0.34)';
    aCtx.fillRect(x, y, s, s);
    hCtx.fillStyle = 'rgba(24,24,24,0.65)';
    hCtx.fillRect(x, y, s, s);
  }
  // Form seams + tie-rod holes
  aCtx.strokeStyle = 'rgba(22,24,28,0.65)';
  aCtx.lineWidth = 4;
  hCtx.strokeStyle = '#141414';
  hCtx.lineWidth = 6;
  for (let y = 0; y <= S; y += 256) {
    aCtx.beginPath(); aCtx.moveTo(0, y); aCtx.lineTo(S, y); aCtx.stroke();
    hCtx.beginPath(); hCtx.moveTo(0, y); hCtx.lineTo(S, y); hCtx.stroke();
  }
  for (let x = 0; x <= S; x += 512) {
    aCtx.beginPath(); aCtx.moveTo(x, 0); aCtx.lineTo(x, S); aCtx.stroke();
    hCtx.beginPath(); hCtx.moveTo(x, 0); hCtx.lineTo(x, S); hCtx.stroke();
  }
  for (let y = 128; y < S; y += 256) {
    for (let x = 64; x < S; x += 256) {
      aCtx.fillStyle = 'rgba(18,20,22,0.72)';
      aCtx.beginPath(); aCtx.arc(x, y, 6, 0, Math.PI * 2); aCtx.fill();
      hCtx.fillStyle = '#0e0e0e';
      hCtx.beginPath(); hCtx.arc(x, y, 7, 0, Math.PI * 2); hCtx.fill();
    }
  }

  return {
    map: finalizeTexture(albedo, { srgb: true, repeatX: 4, repeatY: 2, anisotropy }),
    normalMap: finalizeTexture(heightToNormalCanvas(height, 3.2), { srgb: false, repeatX: 4, repeatY: 2, anisotropy }),
    roughnessMap: finalizeTexture(rough, { srgb: false, repeatX: 4, repeatY: 2, anisotropy }),
  };
}

/** Scratched galvanized steel PBR maps for roof arches, goalposts, and hex-wall frames. */
export function createGalvanizedSteelPBR(anisotropy = 8) {
  const S = 512;
  const { canvas: albedo, ctx: aCtx } = makeCanvas(S, S);
  const { canvas: height, ctx: hCtx } = makeCanvas(S, S);
  const { canvas: rough, ctx: rCtx } = makeCanvas(S, S);

  aCtx.fillStyle = '#8b939c';
  aCtx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = 'rgb(112,112,112)';
  rCtx.fillRect(0, 0, S, S);

  // Galvanized crystalline spangle patches
  for (let i = 0; i < 420; i++) {
    const cx = hash2(i, 3.3) * S;
    const cy = hash2(i, 8.8) * S;
    const r = 10 + hash2(i, 12.2) * 34;
    const tone = Math.round(98 + hash2(i, 15.5) * 86);
    aCtx.fillStyle = `rgba(${tone},${tone + 2},${tone + 6},0.22)`;
    aCtx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + hash2(i, k);
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (k === 0) aCtx.moveTo(px, py); else aCtx.lineTo(px, py);
    }
    aCtx.closePath();
    aCtx.fill();

    const rv = Math.round(68 + hash2(i, 21.1) * 116);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
    rCtx.fill();
  }
  // Directional scratches & weld grime
  for (let i = 0; i < 1600; i++) {
    const x = hash2(i, 4.1) * S;
    const y = hash2(i, 9.9) * S;
    const len = 18 + hash2(i, 14.3) * 60;
    const bright = hash2(i, 2.7) > 0.5;
    aCtx.fillStyle = bright ? 'rgba(220,226,232,0.14)' : 'rgba(34,38,44,0.18)';
    aCtx.fillRect(x, y, len, 1.5);
    hCtx.fillStyle = bright ? 'rgba(180,180,180,0.28)' : 'rgba(55,55,55,0.28)';
    hCtx.fillRect(x, y, len, 1.5);
    rCtx.fillStyle = bright ? 'rgba(62,62,62,0.32)' : 'rgba(195,195,195,0.3)';
    rCtx.fillRect(x, y, len, 1.5);
  }
  // Subtle rust/moisture streak near seam
  const gg = aCtx.createLinearGradient(0, S * 0.72, 0, S);
  gg.addColorStop(0, 'rgba(62,48,32,0)');
  gg.addColorStop(1, 'rgba(52,40,26,0.42)');
  aCtx.fillStyle = gg;
  aCtx.fillRect(0, S * 0.72, S, S * 0.28);

  return {
    map: finalizeTexture(albedo, { srgb: true, repeatX: 2, repeatY: 2, anisotropy }),
    normalMap: finalizeTexture(heightToNormalCanvas(height, 2.8), { srgb: false, repeatX: 2, repeatY: 2, anisotropy }),
    roughnessMap: finalizeTexture(rough, { srgb: false, repeatX: 2, repeatY: 2, anisotropy }),
  };
}
