import * as THREE from 'three';

function createCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function configureTexture(canvas, anisotropy = 8, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  return tex;
}

/**
 * Dark carbon-weave hexagonal tiling texture for the curved driveable perimeter ramps & goal floor.
 */
export function createCarbonHexTexture(anisotropy = 8) {
  const S = 512;
  const { canvas, ctx } = createCanvas(S, S);

  ctx.fillStyle = '#1c222a';
  ctx.fillRect(0, 0, S, S);

  // Subtle carbon weave diagonal streaks
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = -S; i < S * 2; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 8, 0);
    ctx.lineTo(i + 8 - S, S);
    ctx.lineTo(i - S, S);
    ctx.closePath();
    ctx.fill();
  }

  // Embossed hex plate grid
  const r = 64;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let col = -1; col <= Math.ceil(S / dx) + 1; col++) {
    for (let row = -1; row <= Math.ceil(S / dy) + 1; row++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
      ctx.fillStyle = (col + row) % 2 === 0 ? '#232a34' : '#1e252e';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const x = cx + Math.cos(a) * (r - 4);
        const y = cy + Math.sin(a) * (r - 4);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(150, 170, 190, 0.25)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  return configureTexture(canvas, anisotropy, 1, 1);
}

/**
 * Original scrolling LED ribbon board texture (zero third-party branding).
 */
export function createLedRibbonTexture(anisotropy = 8) {
  const W = 2048;
  const H = 128;
  const { canvas, ctx } = createCanvas(W, H);

  ctx.fillStyle = '#0d141c';
  ctx.fillRect(0, 0, W, H);

  const panels = [
    { label: 'TURBOBALL', bg: '#112c4e', accent: '#1b8cff' },
    { label: 'METRO DOME', bg: '#3e1f10', accent: '#f57a1f' },
    { label: 'APEX DRIVE', bg: '#152230', accent: '#38bdf8' },
    { label: 'VOLT ARENA', bg: '#2f1e0e', accent: '#ffb238' },
  ];

  const pw = W / panels.length;
  panels.forEach((p, idx) => {
    const x0 = idx * pw;
    const grad = ctx.createLinearGradient(x0, 0, x0 + pw, H);
    grad.addColorStop(0, p.bg);
    grad.addColorStop(1, '#0b1016');
    ctx.fillStyle = grad;
    ctx.fillRect(x0 + 6, 8, pw - 12, H - 16);

    ctx.fillStyle = p.accent;
    ctx.fillRect(x0 + 6, 8, pw - 12, 8);
    ctx.fillRect(x0 + 6, H - 16, pw - 12, 8);

    // Decorative diagonal chevron icon
    ctx.beginPath();
    ctx.moveTo(x0 + 36, 30);
    ctx.lineTo(x0 + 64, H / 2);
    ctx.lineTo(x0 + 36, H - 30);
    ctx.lineTo(x0 + 54, H - 30);
    ctx.lineTo(x0 + 82, H / 2);
    ctx.lineTo(x0 + 54, 30);
    ctx.closePath();
    ctx.fill();

    ctx.font = 'bold 54px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#f2f6fb';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.label, x0 + pw * 0.54, H * 0.52);
  });

  // Subtle LED dot scanlines
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < H; y += 4) {
    ctx.fillRect(0, y, W, 1);
  }

  const tex = configureTexture(canvas, anisotropy, 6, 1);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Digital stadium jumbotron graphic texture.
 */
export function createJumbotronTexture(blueScore = 0, orangeScore = 0, anisotropy = 8) {
  const W = 1024;
  const H = 512;
  const { canvas, ctx } = createCanvas(W, H);
  drawJumbotronContents(ctx, W, H, blueScore, orangeScore);
  return configureTexture(canvas, anisotropy);
}

export function drawJumbotronContents(ctx, W, H, blueScore = 0, orangeScore = 0) {
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0f2542');
  grad.addColorStop(0.5, '#121822');
  grad.addColorStop(1, '#3f1e0e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 8;
  ctx.strokeRect(20, 20, W - 40, H - 40);

  // Header
  ctx.fillStyle = '#dce6f2';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('METRO DOME', W * 0.5, 110);

  ctx.fillStyle = '#9db2c9';
  ctx.font = '600 26px system-ui, sans-serif';
  ctx.fillText('TURBOBALL ARENA CHAMPIONSHIP', W * 0.5, 155);

  // Team color blocks + live score
  ctx.fillStyle = '#1b8cff';
  ctx.fillRect(110, 210, 280, 190);
  ctx.fillStyle = '#f57a1f';
  ctx.fillRect(W - 390, 210, 280, 190);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 120px system-ui, sans-serif';
  ctx.fillText(String(blueScore), 250, 345);
  ctx.fillText(String(orangeScore), W - 250, 345);

  ctx.fillStyle = '#e8eef5';
  ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.fillText('VS', W * 0.5, 320);

  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillStyle = '#bfe0ff';
  ctx.fillText('BLUE', 250, 448);
  ctx.fillStyle = '#ffd1ad';
  ctx.fillText('ORANGE', W - 250, 448);
}

/**
 * Brushed metallic hex-panel arcade ball texture.
 */
export function createBallTexture(anisotropy = 8) {
  const W = 512;
  const H = 256;
  const { canvas, ctx } = createCanvas(W, H);

  ctx.fillStyle = '#cfd6dc';
  ctx.fillRect(0, 0, W, H);

  const r = 32;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);
  for (let col = -1; col <= Math.ceil(W / dx) + 1; col++) {
    for (let row = -1; row <= Math.ceil(H / dy) + 1; row++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 === 0 ? 0 : dy * 0.5);
      const isDark = (col + row * 2) % 3 === 0;
      ctx.fillStyle = isDark ? '#3a4450' : '#dde4ea';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const x = cx + Math.cos(a) * (r - 2.5);
        const y = cy + Math.sin(a) * (r - 2.5);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#1b222c';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  // Equator accent seam
  ctx.fillStyle = '#ffb238';
  ctx.fillRect(0, H * 0.5 - 4, W, 8);

  return configureTexture(canvas, anisotropy);
}

/**
 * Modern glass skyscraper facade texture with sunlit reflection bands.
 */
export function createBuildingTexture(variant = 0, anisotropy = 4) {
  const W = 256;
  const H = 512;
  const { canvas, ctx } = createCanvas(W, H);

  const palettes = [
    ['#485360', '#8fa5b8', '#e8cfab'],
    ['#3d4550', '#7e93a4', '#d8b790'],
    ['#545c66', '#9ba8b4', '#f2dfc0'],
  ];
  const [base, glass, glint] = palettes[variant % palettes.length];

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  const cols = 8;
  const rows = 24;
  const cw = W / cols;
  const rh = H / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const seed = Math.sin(r * 12.9898 + c * 78.233 + variant * 5) * 43758.5453;
      const frac = seed - Math.floor(seed);
      ctx.fillStyle = frac > 0.78 ? glint : frac > 0.25 ? glass : '#35404b';
      ctx.fillRect(c * cw + 3, r * rh + 4, cw - 6, rh - 7);
    }
    // Floor slab band
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, r * rh, W, 2);
  }

  return configureTexture(canvas, anisotropy, 1, 2);
}

/**
 * Golden-hour hazy daytime sky dome shader mesh.
 */
export function createSkyDome(colors, sunDirection) {
  const geometry = new THREE.SphereGeometry(420, 32, 20);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(colors.skyZenith) },
      uHorizon: { value: new THREE.Color(colors.skyHorizon) },
      uSunDir: { value: sunDirection.clone().normalize() },
      uSunColor: { value: new THREE.Color('#ffebc2') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y * 0.9 + 0.08, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.62));
        float sunAmt = max(dot(d, uSunDir), 0.0);
        col += uSunColor * pow(sunAmt, 14.0) * 0.42;
        col += vec3(1.0, 0.97, 0.9) * pow(sunAmt, 240.0) * 0.9;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sky-dome';
  return mesh;
}
