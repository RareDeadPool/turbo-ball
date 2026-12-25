import * as THREE from 'three';

/**
 * Procedural PBR map synthesis (albedo + tangent-space normalMap + roughnessMap).
 * Ensures colour maps use SRGBColorSpace while linear data maps use NoColorSpace.
 */
function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function finalizeMap(canvas, { isColor = true, anisotropy = 8, repeatX = 1, repeatY = 1 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  } else {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

/**
 * Converts a scalar height canvas (grayscale red channel 0..255) into a seamless
 * tangent-space RGB normal map using a 3x3 Sobel operator.
 */
function heightToNormalCanvas(heightCanvas, strength = 2.0) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d');
  const src = srcCtx.getImageData(0, 0, w, h).data;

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

      const idx = (y * w + x) * 4;
      outData[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      outData[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      outData[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      outData[idx + 3] = 255;
    }
  }

  outCtx.putImageData(dst, 0, 0);
  return out;
}

/**
 * Carbon-weave + beveled embossed hexagonal plate PBR map set for curved ramps & trim.
 */
export function createCarbonHexPBR(anisotropy = 8) {
  const S = 512;
  const { canvas: albedo, ctx: aCtx } = makeCanvas(S, S);
  const { canvas: height, ctx: hCtx } = makeCanvas(S, S);
  const { canvas: rough, ctx: rCtx } = makeCanvas(S, S);

  aCtx.fillStyle = '#171c23';
  aCtx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#383838';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#a8a8a8';
  rCtx.fillRect(0, 0, S, S);

  const r = 64;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);

  for (let col = -1; col <= Math.ceil(S / dx) + 1; col++) {
    for (let row = -1; row <= Math.ceil(S / dy) + 1; row++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
      const checker = (col + row) % 2 === 0;

      const traceHex = (ctx, rad) => {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const x = cx + Math.cos(a) * rad;
          const y = cy + Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
      };

      // Beveled raised hex plate
      traceHex(hCtx, r - 4);
      hCtx.fillStyle = '#909090';
      hCtx.fill();
      traceHex(hCtx, r - 9);
      hCtx.fillStyle = '#dcdcdc';
      hCtx.fill();

      // Albedo with micro carbon weave
      traceHex(aCtx, r - 4);
      aCtx.fillStyle = checker ? '#252c36' : '#1e242d';
      aCtx.fill();
      aCtx.strokeStyle = 'rgba(130, 152, 175, 0.28)';
      aCtx.lineWidth = 2.5;
      aCtx.stroke();

      // Glossy inner hex cap vs matte seam
      traceHex(rCtx, r - 8);
      rCtx.fillStyle = checker ? '#525252' : '#646464';
      rCtx.fill();
      traceHex(rCtx, r - 4);
      rCtx.strokeStyle = '#d4d4d4';
      rCtx.lineWidth = 5;
      rCtx.stroke();
    }
  }

  // Fine diagonal weave sheen overlay
  aCtx.fillStyle = 'rgba(255,255,255,0.025)';
  hCtx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = -S; i < S * 2; i += 10) {
    aCtx.beginPath();
    aCtx.moveTo(i, 0);
    aCtx.lineTo(i + 4, 0);
    aCtx.lineTo(i + 4 - S, S);
    aCtx.lineTo(i - S, S);
    aCtx.closePath();
    aCtx.fill();

    hCtx.beginPath();
    hCtx.moveTo(i, 0);
    hCtx.lineTo(i + 4, 0);
    hCtx.lineTo(i + 4 - S, S);
    hCtx.lineTo(i - S, S);
    hCtx.closePath();
    hCtx.fill();
  }

  const normalCanvas = heightToNormalCanvas(height, 3.2);
  return {
    map: finalizeMap(albedo, { isColor: true, anisotropy }),
    normalMap: finalizeMap(normalCanvas, { isColor: false, anisotropy }),
    roughnessMap: finalizeMap(rough, { isColor: false, anisotropy }),
  };
}

/**
 * Architectural poured-concrete panel PBR set with subtle form joints & pitting.
 */
export function createConcretePBR(anisotropy = 4) {
  const S = 512;
  const { canvas: albedo, ctx: aCtx } = makeCanvas(S, S);
  const { canvas: height, ctx: hCtx } = makeCanvas(S, S);
  const { canvas: rough, ctx: rCtx } = makeCanvas(S, S);

  aCtx.fillStyle = '#8b9096';
  aCtx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#b4b4b4';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#d8d8d8';
  rCtx.fillRect(0, 0, S, S);

  // Subtle aggregate noise & pitting
  for (let i = 0; i < 6500; i++) {
    const s = Math.sin(i * 12.9898) * 43758.5453;
    const f = s - Math.floor(s);
    const s2 = Math.sin(i * 78.233 + 1.4) * 19234.5;
    const f2 = s2 - Math.floor(s2);
    const x = f * S;
    const y = f2 * S;
    const dark = i % 2 === 0;
    aCtx.fillStyle = dark ? 'rgba(40,44,50,0.08)' : 'rgba(235,238,242,0.06)';
    aCtx.fillRect(x, y, 3, 3);
    hCtx.fillStyle = dark ? 'rgba(60,60,60,0.22)' : 'rgba(220,220,220,0.16)';
    hCtx.fillRect(x, y, 3, 3);
    rCtx.fillStyle = dark ? 'rgba(240,240,240,0.2)' : 'rgba(170,170,170,0.15)';
    rCtx.fillRect(x, y, 4, 4);
  }

  // Form panel seams and tie-rod bolt dimples
  aCtx.strokeStyle = 'rgba(35,38,44,0.45)';
  aCtx.lineWidth = 3;
  hCtx.strokeStyle = '#303030';
  hCtx.lineWidth = 4;
  for (let y = 0; y <= S; y += 128) {
    aCtx.beginPath();
    aCtx.moveTo(0, y);
    aCtx.lineTo(S, y);
    aCtx.stroke();
    hCtx.beginPath();
    hCtx.moveTo(0, y);
    hCtx.lineTo(S, y);
    hCtx.stroke();
  }
  for (let x = 0; x <= S; x += 256) {
    aCtx.beginPath();
    aCtx.moveTo(x, 0);
    aCtx.lineTo(x, S);
    aCtx.stroke();
    hCtx.beginPath();
    hCtx.moveTo(x, 0);
    hCtx.lineTo(x, S);
    hCtx.stroke();
  }

  for (let y = 64; y < S; y += 128) {
    for (let x = 32; x < S; x += 128) {
      hCtx.fillStyle = '#202020';
      hCtx.beginPath();
      hCtx.arc(x, y, 3.5, 0, Math.PI * 2);
      hCtx.fill();
      aCtx.fillStyle = 'rgba(25,28,32,0.55)';
      aCtx.beginPath();
      aCtx.arc(x, y, 3, 0, Math.PI * 2);
      aCtx.fill();
    }
  }

  const normalCanvas = heightToNormalCanvas(height, 2.2);
  return {
    map: finalizeMap(albedo, { isColor: true, anisotropy, repeatX: 4, repeatY: 2 }),
    normalMap: finalizeMap(normalCanvas, { isColor: false, anisotropy, repeatX: 4, repeatY: 2 }),
    roughnessMap: finalizeMap(rough, { isColor: false, anisotropy, repeatX: 4, repeatY: 2 }),
  };
}

/**
 * Fine turf normal & mowed-stripe roughness detail maps layered onto the ArenaTextures pitch albedo.
 */
export function createTurfDetailMaps(anisotropy = 8) {
  const S = 512;
  const { canvas: height, ctx: hCtx } = makeCanvas(S, S);
  const { canvas: rough, ctx: rCtx } = makeCanvas(S, S);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#dcdcdc';
  rCtx.fillRect(0, 0, S, S);

  // Grass blade micro-relief & directionality
  for (let i = 0; i < 24000; i++) {
    const s1 = Math.sin(i * 12.9898) * 43758.5453;
    const s2 = Math.sin(i * 78.233 + 0.7) * 24634.6345;
    const x = (s1 - Math.floor(s1)) * S;
    const y = (s2 - Math.floor(s2)) * S;
    const bright = i % 3 === 0;
    hCtx.fillStyle = bright ? 'rgba(235,235,235,0.45)' : 'rgba(40,40,40,0.4)';
    hCtx.fillRect(x, y, 1.5, 4.0);
    rCtx.fillStyle = bright ? 'rgba(190,190,190,0.22)' : 'rgba(245,245,245,0.22)';
    rCtx.fillRect(x, y, 2, 4);
  }

  const normalCanvas = heightToNormalCanvas(height, 1.8);
  return {
    normalMap: finalizeMap(normalCanvas, { isColor: false, anisotropy, repeatX: 10, repeatY: 16 }),
    roughnessMap: finalizeMap(rough, { isColor: false, anisotropy, repeatX: 10, repeatY: 16 }),
  };
}

/**
 * Diagonal directional performance tyre tread PBR map set.
 */
export function createTireTreadPBR(anisotropy = 8) {
  const W = 256;
  const H = 256;
  const { canvas: albedo, ctx: aCtx } = makeCanvas(W, H);
  const { canvas: height, ctx: hCtx } = makeCanvas(W, H);
  const { canvas: rough, ctx: rCtx } = makeCanvas(W, H);

  aCtx.fillStyle = '#181a1e';
  aCtx.fillRect(0, 0, W, H);
  hCtx.fillStyle = '#d4d4d4';
  hCtx.fillRect(0, 0, W, H);
  rCtx.fillStyle = '#cfcfcf';
  rCtx.fillRect(0, 0, W, H);

  // Circumferential drainage channels
  aCtx.fillStyle = '#0c0d10';
  hCtx.fillStyle = '#1c1c1c';
  rCtx.fillStyle = '#efefef';
  for (const cx of [74, 128, 182]) {
    aCtx.fillRect(cx - 5, 0, 10, H);
    hCtx.fillRect(cx - 5, 0, 10, H);
    rCtx.fillRect(cx - 5, 0, 10, H);
  }

  // Swept V-grooves across shoulders
  aCtx.strokeStyle = '#0a0b0e';
  aCtx.lineWidth = 7;
  hCtx.strokeStyle = '#181818';
  hCtx.lineWidth = 8;
  for (let y = -H; y < H * 2; y += 32) {
    aCtx.beginPath();
    aCtx.moveTo(0, y + 26);
    aCtx.lineTo(128, y);
    aCtx.lineTo(256, y + 26);
    aCtx.stroke();

    hCtx.beginPath();
    hCtx.moveTo(0, y + 26);
    hCtx.lineTo(128, y);
    hCtx.lineTo(256, y + 26);
    hCtx.stroke();
  }

  const normalCanvas = heightToNormalCanvas(height, 3.6);
  return {
    map: finalizeMap(albedo, { isColor: true, anisotropy, repeatX: 1, repeatY: 3 }),
    normalMap: finalizeMap(normalCanvas, { isColor: false, anisotropy, repeatX: 1, repeatY: 3 }),
    roughnessMap: finalizeMap(rough, { isColor: false, anisotropy, repeatX: 1, repeatY: 3 }),
  };
}

/**
 * Brushed satin metal micro-grain PBR maps for sports ball panels & architectural trims.
 */
export function createBrushedMetalPBR(anisotropy = 8) {
  const S = 256;
  const { canvas: height, ctx: hCtx } = makeCanvas(S, S);
  const { canvas: rough, ctx: rCtx } = makeCanvas(S, S);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#5c5c5c';
  rCtx.fillRect(0, 0, S, S);

  for (let y = 0; y < S; y++) {
    const s = Math.sin(y * 19.31) * 43758.5453;
    const f = s - Math.floor(s);
    const v = Math.round(105 + f * 48);
    hCtx.fillStyle = `rgb(${v},${v},${v})`;
    hCtx.fillRect(0, y, S, 1);

    const rv = Math.round(68 + f * 58);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, S, 1);
  }

  const normalCanvas = heightToNormalCanvas(height, 1.3);
  return {
    normalMap: finalizeMap(normalCanvas, { isColor: false, anisotropy }),
    roughnessMap: finalizeMap(rough, { isColor: false, anisotropy }),
  };
}

/**
 * Dynamic automotive racing livery wrap (metallic base + sharp diagonal decal shards +
 * carbon seam lines + twin center racing stripes) for rich 3D visual break-up.
 */
export function createCarLiveryTexture(primaryHex, accentHex = '#f4f7fb', anisotropy = 8) {
  const W = 1024;
  const H = 512;
  const { canvas: albedo, ctx } = makeCanvas(W, H);

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, W, H);

  // Subtle metallic flake gradient across body length
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, 'rgba(255,255,255,0.12)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Aggressive angled arcade racing decal shards (inspired by RL dynamic decals, 100% original)
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.92;
  const shards = [
    [[0.08, 0.72], [0.36, 0.56], [0.52, 0.34], [0.28, 0.68]],
    [[0.22, 0.84], [0.64, 0.42], [0.74, 0.28], [0.42, 0.76]],
    [[0.38, 0.9], [0.76, 0.54], [0.84, 0.42], [0.56, 0.84]],
    [[0.04, 0.26], [0.44, 0.14], [0.56, 0.24], [0.16, 0.36]],
    [[0.18, 0.1], [0.62, 0.04], [0.72, 0.14], [0.32, 0.2]],
  ];
  for (const pts of shards) {
    ctx.beginPath();
    pts.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px * W, py * H);
      else ctx.lineTo(px * W, py * H);
    });
    ctx.closePath();
    ctx.fill();
  }

  // Twin longitudinal dark carbon stripes + bright accent pinstripes
  ctx.globalAlpha = 0.88;
  ctx.fillStyle = '#181e26';
  ctx.fillRect(0, H * 0.44, W, H * 0.12);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, H * 0.425, W, H * 0.014);
  ctx.fillRect(0, H * 0.562, W, H * 0.014);

  // Subtle recessed door/panel seam lines & aero vents
  ctx.globalAlpha = 0.38;
  ctx.strokeStyle = '#0a0e14';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W * 0.34, 0); ctx.lineTo(W * 0.34, H);
  ctx.moveTo(W * 0.68, 0); ctx.lineTo(W * 0.68, H);
  ctx.stroke();

  ctx.globalAlpha = 1;
  return finalizeMap(albedo, { isColor: true, anisotropy });
}

/**
 * Weathered brushed armor plate PBR set for the manufactured 3D sports ball.
 */
export function createBallPanelPBR(anisotropy = 8) {
  const S = 256;
  const { canvas: albedo, ctx: aCtx } = makeCanvas(S, S);
  const { canvas: height, ctx: hCtx } = makeCanvas(S, S);
  const { canvas: rough, ctx: rCtx } = makeCanvas(S, S);

  aCtx.fillStyle = '#d4d8d2';
  aCtx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#b8b8b8';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#787878';
  rCtx.fillRect(0, 0, S, S);

  // Subtle concentric machined panel rings & scratches
  for (let i = 0; i < 420; i++) {
    const s = Math.sin(i * 31.7) * 43758.54;
    const f = s - Math.floor(s);
    const s2 = Math.sin(i * 19.3 + 2.1) * 19234.1;
    const f2 = s2 - Math.floor(s2);
    const x = f * S;
    const y = f2 * S;
    const len = 14 + f * 32;
    aCtx.strokeStyle = i % 3 === 0 ? 'rgba(40,48,44,0.16)' : 'rgba(255,255,255,0.22)';
    aCtx.lineWidth = 1.2;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x + len * (f2 - 0.5), y + len * 0.6);
    aCtx.stroke();

    hCtx.strokeStyle = i % 2 === 0 ? 'rgba(65,65,65,0.25)' : 'rgba(220,220,220,0.2)';
    hCtx.beginPath();
    hCtx.moveTo(x, y);
    hCtx.lineTo(x + len * (f2 - 0.5), y + len * 0.6);
    hCtx.stroke();
  }

  // Subtle recessed inner armor border ring
  aCtx.strokeStyle = 'rgba(36,42,40,0.42)';
  aCtx.lineWidth = 6;
  aCtx.beginPath();
  aCtx.arc(S * 0.5, S * 0.5, S * 0.34, 0, Math.PI * 2);
  aCtx.stroke();

  hCtx.strokeStyle = '#383838';
  hCtx.lineWidth = 7;
  hCtx.beginPath();
  hCtx.arc(S * 0.5, S * 0.5, S * 0.34, 0, Math.PI * 2);
  hCtx.stroke();

  // Machined corner rivet dots
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const rx = S * 0.5 + Math.cos(a) * S * 0.27;
    const ry = S * 0.5 + Math.sin(a) * S * 0.27;
    aCtx.fillStyle = '#3d454a';
    aCtx.beginPath();
    aCtx.arc(rx, ry, 5, 0, Math.PI * 2);
    aCtx.fill();
    hCtx.fillStyle = '#f0f0f0';
    hCtx.beginPath();
    hCtx.arc(rx, ry, 5.5, 0, Math.PI * 2);
    hCtx.fill();
  }

  const normalCanvas = heightToNormalCanvas(height, 2.8);
  return {
    map: finalizeMap(albedo, { isColor: true, anisotropy }),
    normalMap: finalizeMap(normalCanvas, { isColor: false, anisotropy }),
    roughnessMap: finalizeMap(rough, { isColor: false, anisotropy }),
  };
}

/**
 * Perforated dark hexagonal metallic grille/vent texture for side vents & goal armor cheeks.
 */
export function createPerfMeshTexture(anisotropy = 8) {
  const S = 256;
  const { canvas: albedo, ctx: aCtx } = makeCanvas(S, S);
  const { canvas: height, ctx: hCtx } = makeCanvas(S, S);

  aCtx.fillStyle = '#3c4550';
  aCtx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#dcdcdc';
  hCtx.fillRect(0, 0, S, S);

  const r = 18;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let col = -1; col <= Math.ceil(S / dx) + 1; col++) {
    for (let row = -1; row <= Math.ceil(S / dy) + 1; row++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
      const trace = (ctx, rad) => {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const x = cx + Math.cos(a) * rad;
          const y = cy + Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
      };
      trace(aCtx, r - 4);
      aCtx.fillStyle = '#11151b';
      aCtx.fill();
      trace(hCtx, r - 4);
      hCtx.fillStyle = '#1c1c1c';
      hCtx.fill();
    }
  }

  return {
    map: finalizeMap(albedo, { isColor: true, anisotropy, repeatX: 3, repeatY: 2 }),
    normalMap: finalizeMap(heightToNormalCanvas(height, 3.0), { isColor: false, anisotropy, repeatX: 3, repeatY: 2 }),
  };
}
