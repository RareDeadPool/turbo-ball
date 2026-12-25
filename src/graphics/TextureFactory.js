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
export function createArmoredCarPBR(anisotropy = 8, size = 2048, baseColor = '#535860', accentColor = '#252930') {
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

  // 1. Base team-colored metallic armor paint & matte-black center racing stripe
  aCtx.fillStyle = baseColor;
  aCtx.fillRect(0, 0, size, size);
  aCtx.fillStyle = '#14171b';
  aCtx.fillRect(size * 0.37, 0, size * 0.26, size);
  // Crisp team accent pinstripes flanking the center armor band
  aCtx.fillStyle = accentColor;
  aCtx.fillRect(size * 0.354, 0, size * 0.011, size);
  aCtx.fillRect(size * 0.635, 0, size * 0.011, size);

  // Roughness base: metallic painted armor ~0.36 (92), matte black stripe ~0.68 (174)
  rCtx.fillStyle = 'rgb(92,92,92)';
  rCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(174,174,174)';
  rCtx.fillRect(size * 0.37, 0, size * 0.26, size);

  // Metalness base: metallic team paint ~0.72 (184), matte black wrap ~0.34 (87)
  // (scratches & chipped edges expose raw bare steel at metalness 0.98!)
  mCtx.fillStyle = 'rgb(184,184,184)';
  mCtx.fillRect(0, 0, size, size);
  mCtx.fillStyle = 'rgb(87,87,87)';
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

/** Melted dark wet-ice & scorched frost ring placed where hot orange boost pads meet frozen pitch. */
export function createScorchedRimTexture(anisotropy = 4) {
  const S = 256;
  const { canvas, ctx } = makeCanvas(S, S);
  const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.22, S / 2, S / 2, S * 0.5);
  g.addColorStop(0.0, 'rgba(10,14,18,0.92)'); // scorched melted core ring
  g.addColorStop(0.38, 'rgba(20,30,40,0.68)'); // dark wet melted slush ring
  g.addColorStop(0.66, 'rgba(168,205,228,0.42)'); // refrozen crunchy frost lip
  g.addColorStop(0.86, 'rgba(130,170,198,0.14)');
  g.addColorStop(1.0, 'rgba(130,170,198,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 650; i++) {
    const a = hash2(i, 2.1) * Math.PI * 2;
    const rad = S * (0.25 + hash2(i, 6.7) * 0.22);
    ctx.fillStyle = rad > S * 0.36 ? 'rgba(212,235,248,0.34)' : 'rgba(12,16,22,0.42)';
    ctx.fillRect(S / 2 + Math.cos(a) * rad, S / 2 + Math.sin(a) * rad, 3.5, 3.5);
  }
  return finalizeTexture(canvas, { srgb: true, anisotropy });
}

/**
 * Tileable high-frequency pitted winter concrete with form joints, tie-rod dimples,
 * and frosted white snow/slush grime gradient along the bottom floor seam.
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
    const slush = Math.pow(v, 3.2) * 0.5;
    const frostBand = Math.max(0, Math.pow(v, 5.2) - 0.1);
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const n = periodicFBM(u, v, 8, 4);
      const streak = periodicFBM(u * 4, v * 0.6, 16, 3);
      const base = (0.4 + n * 0.2 - slush * 0.38 - Math.max(0, streak - 0.55) * 0.22) * 255;
      const frostMix = Math.min(1, frostBand * (0.6 + n * 1.4));
      const c = Math.max(36, Math.min(200, Math.round(base)));
      const i = (y * S + x) * 4;
      img.data[i] = Math.round(c * 0.9 + frostMix * 195);
      img.data[i + 1] = Math.round(c * 0.95 + frostMix * 212);
      img.data[i + 2] = Math.round(Math.min(240, c * 1.04 + frostMix * 226));
      img.data[i + 3] = 255;

      const hv = Math.max(25, Math.min(240, Math.round(115 + (n - 0.5) * 145 + frostMix * 45)));
      hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = hv;
      hImg.data[i + 3] = 255;

      // Wet icy concrete seam vs frosty powder
      const rv = Math.max(115, Math.min(248, Math.round(202 + (n - 0.5) * 48 - slush * 90 + frostMix * 85)));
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

/** Cold weathered dark galvanized steel with subtle crystalline frost/condensation variation. */
export function createGalvanizedSteelPBR(anisotropy = 8) {
  const S = 512;
  const { canvas: albedo, ctx: aCtx } = makeCanvas(S, S);
  const { canvas: height, ctx: hCtx } = makeCanvas(S, S);
  const { canvas: rough, ctx: rCtx } = makeCanvas(S, S);

  aCtx.fillStyle = '#5c6978';
  aCtx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = 'rgb(108,108,108)';
  rCtx.fillRect(0, 0, S, S);

  // Galvanized crystalline spangle patches tinted icy-slate
  for (let i = 0; i < 420; i++) {
    const cx = hash2(i, 3.3) * S;
    const cy = hash2(i, 8.8) * S;
    const r = 10 + hash2(i, 12.2) * 34;
    const tone = Math.round(78 + hash2(i, 15.5) * 86);
    aCtx.fillStyle = `rgba(${tone},${tone + 10},${tone + 24},0.22)`;
    aCtx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + hash2(i, k);
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (k === 0) aCtx.moveTo(px, py); else aCtx.lineTo(px, py);
    }
    aCtx.closePath();
    aCtx.fill();

    const rv = Math.round(62 + hash2(i, 21.1) * 120);
    rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
    rCtx.fill();
  }
  // Frost condensation patches (bright pale cool-cyan matte blotches)
  for (let i = 0; i < 65; i++) {
    const cx = hash2(i, 41.2) * S;
    const cy = hash2(i, 53.6) * S;
    const r = 18 + hash2(i, 61.9) * 58;
    const ga = aCtx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    ga.addColorStop(0, 'rgba(195,218,236,0.28)');
    ga.addColorStop(1, 'rgba(195,218,236,0)');
    aCtx.fillStyle = ga;
    aCtx.beginPath(); aCtx.arc(cx, cy, r, 0, Math.PI * 2); aCtx.fill();

    const gr = rCtx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    gr.addColorStop(0, 'rgba(205,205,205,0.45)');
    gr.addColorStop(1, 'rgba(205,205,205,0)');
    rCtx.fillStyle = gr;
    rCtx.beginPath(); rCtx.arc(cx, cy, r, 0, Math.PI * 2); rCtx.fill();
  }
  // Directional scratches & frozen seam grime
  for (let i = 0; i < 1600; i++) {
    const x = hash2(i, 4.1) * S;
    const y = hash2(i, 9.9) * S;
    const len = 18 + hash2(i, 14.3) * 60;
    const bright = hash2(i, 2.7) > 0.5;
    aCtx.fillStyle = bright ? 'rgba(218,232,244,0.16)' : 'rgba(24,30,38,0.22)';
    aCtx.fillRect(x, y, len, 1.5);
    hCtx.fillStyle = bright ? 'rgba(180,180,180,0.28)' : 'rgba(55,55,55,0.28)';
    hCtx.fillRect(x, y, len, 1.5);
    rCtx.fillStyle = bright ? 'rgba(58,58,58,0.34)' : 'rgba(195,195,195,0.3)';
    rCtx.fillRect(x, y, len, 1.5);
  }
  // Frost-and-slush buildup toward bottom edge
  const gg = aCtx.createLinearGradient(0, S * 0.72, 0, S);
  gg.addColorStop(0, 'rgba(186,214,234,0)');
  gg.addColorStop(1, 'rgba(186,214,234,0.32)');
  aCtx.fillStyle = gg;
  aCtx.fillRect(0, S * 0.72, S, S * 0.28);

  return {
    map: finalizeTexture(albedo, { srgb: true, repeatX: 2, repeatY: 2, anisotropy }),
    normalMap: finalizeTexture(heightToNormalCanvas(height, 2.8), { srgb: false, repeatX: 2, repeatY: 2, anisotropy }),
    roughnessMap: finalizeTexture(rough, { srgb: false, repeatX: 2, repeatY: 2, anisotropy }),
  };
}

/**
 * 2048x2048 cracked glacial ice stadium floor PBR map set:
 * - Deep frozen cyan/slate-blue base with FBM trapped-air clouds & perimeter snow/slush bank
 * - Team-colored lanes, hex inlays, midfield line, center circle & goal boxes painted UNDER ice glaze
 * - Branching Voronoi-style internal ice cracks & top white fracture lips
 * - High-contrast roughnessMap (0.08 glossy slick patches .. 0.82 rough frost & tire scratches)
 * - Sharp 1024x1024 normalMap with crack crevices, chipped ice & directional tire-scrape grooves
 */
export function createGlacialIceFloorPBR(arena, colors, anisotropy = 8) {
  const W = 2048;
  const H = 2048;
  const RW = 1024;
  const RH = 1024;

  const { canvas: albedo, ctx: aCtx } = makeCanvas(W, H);
  const { canvas: rough, ctx: rCtx } = makeCanvas(RW, RH);
  const { canvas: height, ctx: hCtx } = makeCanvas(RW, RH);

  // 1. Deep frozen subsurface concrete/glacial slate base (sampled via 256x256 periodic FBM)
  const fS = 256;
  const { canvas: fbmC, ctx: fbmCtx } = makeCanvas(fS, fS);
  const fImg = fbmCtx.createImageData(fS, fS);
  const { canvas: fbmRC, ctx: fbmRCtx } = makeCanvas(fS, fS);
  const rImg = fbmRCtx.createImageData(fS, fS);
  const { canvas: fbmHC, ctx: fbmHCtx } = makeCanvas(fS, fS);
  const hImg = fbmHCtx.createImageData(fS, fS);

  for (let y = 0; y < fS; y++) {
    const v = y / fS;
    for (let x = 0; x < fS; x++) {
      const u = x / fS;
      const deep = periodicFBM(u, v, 5, 4);
      const cloud = periodicFBM(u + 4.3, v + 2.1, 10, 4);
      const i = (y * fS + x) * 4;
      // Glacial cyan/slate-blue over deep dark slate ice base
      fImg.data[i] = Math.round(32 + deep * 38 + Math.max(0, cloud - 0.5) * 90);
      fImg.data[i + 1] = Math.round(52 + deep * 56 + Math.max(0, cloud - 0.5) * 110);
      fImg.data[i + 2] = Math.round(68 + deep * 68 + Math.max(0, cloud - 0.5) * 118);
      fImg.data[i + 3] = 255;

      // High-contrast glossy patches (0.08 -> 20) vs cloudy frosted patches (0.45 -> 115)
      const rv = Math.round(20 + Math.pow(cloud, 1.5) * 108);
      rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rv;
      rImg.data[i + 3] = 255;

      const hv = Math.round(112 + (deep - 0.5) * 76 + (cloud - 0.5) * 44);
      hImg.data[i] = hImg.data[i + 1] = hImg.data[i + 2] = hv;
      hImg.data[i + 3] = 255;
    }
  }
  fbmCtx.putImageData(fImg, 0, 0);
  fbmRCtx.putImageData(rImg, 0, 0);
  fbmHCtx.putImageData(hImg, 0, 0);

  aCtx.drawImage(fbmC, 0, 0, W, H);
  rCtx.drawImage(fbmRC, 0, 0, RW, RH);
  hCtx.drawImage(fbmHC, 0, 0, RW, RH);

  const mx = W / arena.width;
  const mz = H / arena.length;

  // 2. Frozen-UNDERNEATH stadium markings & team-half icy lanes (before frosted top glaze!)
  aCtx.save();
  // Subtle embedded hexagonal ice-rink grid
  const hexR = 6.2 * mx;
  const dx = hexR * 1.5;
  const dy = hexR * Math.sqrt(3);
  aCtx.lineWidth = 4;
  for (let col = -1; col <= Math.ceil(W / dx) + 1; col++) {
    for (let row = -1; row <= Math.ceil(H / dy) + 1; row++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
      const distMid = (cy - H * 0.5) / (H * 0.5);
      aCtx.strokeStyle = Math.abs(distMid) < 0.06
        ? 'rgba(206,232,248,0.16)'
        : distMid < 0
          ? `rgba(27,140,255,${0.14 + Math.min(0.24, -distMid * 0.22)})`
          : `rgba(245,122,31,${0.12 + Math.min(0.22, distMid * 0.2)})`;
      aCtx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        const px = cx + Math.cos(a) * hexR * 0.96;
        const py = cy + Math.sin(a) * hexR * 0.96;
        if (k === 0) aCtx.moveTo(px, py); else aCtx.lineTo(px, py);
      }
      aCtx.closePath();
      aCtx.stroke();
    }
  }

  // Painted markings embedded beneath thick ice
  aCtx.strokeStyle = 'rgba(218,238,250,0.62)';
  aCtx.lineWidth = 14;
  aCtx.strokeRect(180, 120, W - 360, H - 240);
  aCtx.beginPath(); aCtx.moveTo(180, H * 0.5); aCtx.lineTo(W - 180, H * 0.5); aCtx.stroke();
  aCtx.beginPath(); aCtx.arc(W * 0.5, H * 0.5, 290, 0, Math.PI * 2); aCtx.stroke();

  // Blue (+Z top) & Orange (-Z bottom) goal boxes under ice
  aCtx.fillStyle = 'rgba(27,140,255,0.18)';
  aCtx.fillRect(W * 0.5 - 390, 120, 780, 260);
  aCtx.strokeStyle = 'rgba(78,178,255,0.62)';
  aCtx.strokeRect(W * 0.5 - 390, 120, 780, 260);

  aCtx.fillStyle = 'rgba(245,122,31,0.18)';
  aCtx.fillRect(W * 0.5 - 390, H - 380, 780, 260);
  aCtx.strokeStyle = 'rgba(255,162,71,0.62)';
  aCtx.strokeRect(W * 0.5 - 390, H - 380, 780, 260);

  // Center kickoff hexagon ring
  aCtx.strokeStyle = colors.teamBlueGlow ?? '#4eb2ff';
  aCtx.globalAlpha = 0.45;
  aCtx.lineWidth = 10;
  aCtx.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    const px = W * 0.5 + Math.cos(a) * 140;
    const py = H * 0.5 + Math.sin(a) * 140;
    if (k === 0) aCtx.moveTo(px, py); else aCtx.lineTo(px, py);
  }
  aCtx.closePath();
  aCtx.stroke();
  aCtx.restore();

  // 3. Semi-translucent frosted top ice glaze & trapped cloudy air pockets over the markings!
  aCtx.fillStyle = 'rgba(138,178,204,0.28)';
  aCtx.fillRect(0, 0, W, H);
  for (let i = 0; i < 42; i++) {
    const cx = hash2(i, 3.7) * W;
    const cy = hash2(i, 8.9) * H;
    const rad = (0.04 + hash2(i, 12.1) * 0.14) * W;
    const ga = aCtx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad);
    ga.addColorStop(0, 'rgba(210,232,246,0.34)');
    ga.addColorStop(1, 'rgba(210,232,246,0)');
    aCtx.fillStyle = ga;
    aCtx.beginPath(); aCtx.arc(cx, cy, rad, 0, Math.PI * 2); aCtx.fill();

    const gr = rCtx.createRadialGradient(cx * 0.5, cy * 0.5, rad * 0.05, cx * 0.5, cy * 0.5, rad * 0.5);
    gr.addColorStop(0, 'rgba(168,168,168,0.68)');
    gr.addColorStop(1, 'rgba(168,168,168,0)');
    rCtx.fillStyle = gr;
    rCtx.beginPath(); rCtx.arc(cx * 0.5, cy * 0.5, rad * 0.5, 0, Math.PI * 2); rCtx.fill();
  }

  // 4. Branching Voronoi-style internal ice cracks (dark depth + bright white fracture lips!)
  const drawCrackBranch = (x, y, angle, len, width, depth, seed) => {
    if (depth <= 0 || len < 14) return;
    let cx = x;
    let cy = y;
    let ang = angle;
    const segs = 4 + Math.floor(hash2(seed, depth) * 4);
    const stepLen = len / segs;

    for (let s = 0; s < segs; s++) {
      ang += (hash2(seed + s * 3.1, depth * 7.3) - 0.5) * 0.72;
      const nx = cx + Math.cos(ang) * stepLen;
      const ny = cy + Math.sin(ang) * stepLen;

      // Deep dark subsurface fissure
      aCtx.strokeStyle = `rgba(18,32,46,${0.48 + depth * 0.14})`;
      aCtx.lineWidth = width * 2.1;
      aCtx.beginPath(); aCtx.moveTo(cx + 3, cy + 4); aCtx.lineTo(nx + 3, ny + 4); aCtx.stroke();

      // Sharp icy-white surface crack lip
      aCtx.strokeStyle = `rgba(225,244,255,${0.55 + depth * 0.12})`;
      aCtx.lineWidth = Math.max(1.2, width);
      aCtx.beginPath(); aCtx.moveTo(cx, cy); aCtx.lineTo(nx, ny); aCtx.stroke();

      // Crack groove in normal height & rough frosted edge
      hCtx.strokeStyle = 'rgb(18,18,18)';
      hCtx.lineWidth = Math.max(1.5, width * 1.15);
      hCtx.beginPath(); hCtx.moveTo(cx * 0.5, cy * 0.5); hCtx.lineTo(nx * 0.5, ny * 0.5); hCtx.stroke();
      hCtx.strokeStyle = 'rgb(232,232,232)';
      hCtx.lineWidth = 1.0;
      hCtx.beginPath(); hCtx.moveTo(cx * 0.5 + 1.5, cy * 0.5 + 1.5); hCtx.lineTo(nx * 0.5 + 1.5, ny * 0.5 + 1.5); hCtx.stroke();

      rCtx.strokeStyle = 'rgb(198,198,198)'; // chipped crack lip ~0.78 roughness
      rCtx.lineWidth = Math.max(2, width * 1.8);
      rCtx.beginPath(); rCtx.moveTo(cx * 0.5, cy * 0.5); rCtx.lineTo(nx * 0.5, ny * 0.5); rCtx.stroke();

      if (depth > 1 && hash2(seed + s, 19.7) > 0.52) {
        drawCrackBranch(nx, ny, ang + (hash2(s, seed) > 0.5 ? 0.65 : -0.65), len * 0.58, width * 0.65, depth - 1, seed * 1.7 + s * 11);
      }
      cx = nx;
      cy = ny;
    }
  };

  for (let i = 0; i < 32; i++) {
    const sx = hash2(i, 17.3) * W;
    const sy = hash2(i, 29.1) * H;
    const forks = 3 + (i % 3);
    for (let f = 0; f < forks; f++) {
      const ang = (f / forks) * Math.PI * 2 + hash2(i, f) * 0.8;
      drawCrackBranch(sx, sy, ang, 110 + hash2(i + f, 5.5) * 195, 2.8 + (i % 2) * 1.2, 3, i * 19 + f * 7);
    }
  }

  // 5. Worn dark scuff zones in goalmouths & kickoff circle
  const scuff = (cx, cy, rx, ry, alpha = 0.45) => {
    const g = aCtx.createRadialGradient(cx, cy, rx * 0.08, cx, cy, rx);
    g.addColorStop(0, `rgba(20,34,46,${alpha})`);
    g.addColorStop(0.55, `rgba(38,56,72,${alpha * 0.52})`);
    g.addColorStop(1, 'rgba(38,56,72,0)');
    aCtx.save();
    aCtx.translate(cx, cy);
    aCtx.scale(1, ry / rx);
    aCtx.fillStyle = g;
    aCtx.beginPath(); aCtx.arc(0, 0, rx, 0, Math.PI * 2); aCtx.fill();
    aCtx.restore();

    const rg = rCtx.createRadialGradient(cx * 0.5, cy * 0.5, rx * 0.05, cx * 0.5, cy * 0.5, rx * 0.5);
    rg.addColorStop(0, `rgba(204,204,204,${alpha * 0.9})`);
    rg.addColorStop(1, 'rgba(204,204,204,0)');
    rCtx.fillStyle = rg;
    rCtx.beginPath(); rCtx.arc(cx * 0.5, cy * 0.5, rx * 0.5, 0, Math.PI * 2); rCtx.fill();
  };
  scuff(W * 0.5, 190, 260, 145, 0.52);
  scuff(W * 0.5, H - 190, 260, 145, 0.52);
  scuff(W * 0.5, H * 0.5, 220, 220, 0.42);

  // 6. Directional tire-carve frost scratches & shaved powder arcs across the rink
  for (let i = 0; i < 650; i++) {
    const x0 = hash2(i, 41.7) * W;
    const y0 = hash2(i, 53.3) * H;
    const ang = hash2(i, 61.9) * Math.PI * 2;
    const len = 36 + hash2(i, 71.1) * 185;
    const bend = (hash2(i, 83.7) - 0.5) * 70;
    const mxp = x0 + Math.cos(ang) * len * 0.5 - Math.sin(ang) * bend;
    const myp = y0 + Math.sin(ang) * len * 0.5 + Math.cos(ang) * bend;
    const x1 = x0 + Math.cos(ang) * len;
    const y1 = y0 + Math.sin(ang) * len;
    const lw = 1.4 + hash2(i, 97.3) * 3.8;

    aCtx.strokeStyle = `rgba(222,238,248,${0.12 + hash2(i, 11.1) * 0.28})`;
    aCtx.lineWidth = lw;
    aCtx.beginPath(); aCtx.moveTo(x0, y0); aCtx.quadraticCurveTo(mxp, myp, x1, y1); aCtx.stroke();

    // Tire scratch spikes roughness up to ~0.78..0.82 (200..212)
    rCtx.strokeStyle = 'rgb(206,206,206)';
    rCtx.lineWidth = lw * 1.1;
    rCtx.beginPath(); rCtx.moveTo(x0 * 0.5, y0 * 0.5); rCtx.quadraticCurveTo(mxp * 0.5, myp * 0.5, x1 * 0.5, y1 * 0.5); rCtx.stroke();

    hCtx.strokeStyle = 'rgb(42,42,42)';
    hCtx.lineWidth = Math.max(1, lw * 0.7);
    hCtx.beginPath(); hCtx.moveTo(x0 * 0.5, y0 * 0.5); hCtx.quadraticCurveTo(mxp * 0.5, myp * 0.5, x1 * 0.5, y1 * 0.5); hCtx.stroke();
  }

  // 7. Frosted white snow/slush perimeter drift band where angled walls meet the ice pitch
  const edgeBands = [
    { x0: 0, y0: 0, x1: 185, y1: 0, rx: 0, ry: 0, rw: 185, rh: H },
    { x0: W, y0: 0, x1: W - 185, y1: 0, rx: W - 185, ry: 0, rw: 185, rh: H },
    { x0: 0, y0: 0, x1: 0, y1: 180, rx: 0, ry: 0, rw: W, rh: 180 },
    { x0: 0, y0: H, x1: 0, y1: H - 180, rx: 0, ry: H - 180, rw: W, rh: 180 },
  ];
  for (const b of edgeBands) {
    const ga = aCtx.createLinearGradient(b.x0, b.y0, b.x1, b.y1);
    ga.addColorStop(0.0, 'rgba(204,224,238,0.68)');
    ga.addColorStop(0.45, 'rgba(130,162,186,0.34)');
    ga.addColorStop(1.0, 'rgba(130,162,186,0)');
    aCtx.fillStyle = ga;
    aCtx.fillRect(b.rx, b.ry, b.rw, b.rh);

    const gr = rCtx.createLinearGradient(b.x0 * 0.5, b.y0 * 0.5, b.x1 * 0.5, b.y1 * 0.5);
    gr.addColorStop(0.0, 'rgba(216,216,216,0.92)');
    gr.addColorStop(1.0, 'rgba(216,216,216,0)');
    rCtx.fillStyle = gr;
    rCtx.fillRect(b.rx * 0.5, b.ry * 0.5, b.rw * 0.5, b.rh * 0.5);
  }
  void mx;
  void mz;

  return {
    map: finalizeTexture(albedo, { srgb: true, anisotropy }),
    roughnessMap: finalizeTexture(rough, { srgb: false, anisotropy }),
    normalMap: finalizeTexture(heightToNormalCanvas(height, 3.2), { srgb: false, anisotropy }),
  };
}
