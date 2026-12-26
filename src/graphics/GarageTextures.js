import * as THREE from 'three';

const R = Math.random;
const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export function toTex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
function blot(g, x, y, r, rgb, a) {
  const d = g.createRadialGradient(x, y, 0, x, y, r);
  d.addColorStop(0, `rgba(${rgb},${a})`); d.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = d; g.fillRect(x - r, y - r, r * 2, r * 2);
}
function speckle(g, w, h, n, a) {
  for (let i = 0; i < n; i++) { g.fillStyle = R() > 0.5 ? `rgba(255,255,255,${a * 0.4})` : `rgba(0,0,0,${a})`; g.fillRect(R() * w, R() * h, 2, 2); }
}
function normalFrom(src, strength) {
  const { width: w, height: h } = src;
  const s = src.getContext('2d').getImageData(0, 0, w, h).data;
  const [c, g] = canvas(w, h);
  const out = g.createImageData(w, h);
  const at = (x, y) => s[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (at(x - 1, y) - at(x + 1, y)) * strength, ny = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(nx, ny, 1), i = (y * w + x) * 4;
    out.data.set([(nx / l) * 127 + 128, (ny / l) * 127 + 128, (1 / l) * 127 + 128, 255], i);
  }
  g.putImageData(out, 0, 0);
  return toTex(c, false);
}

export function floorSet(size = 2048) {
  const [a, g] = canvas(size), [r, q] = canvas(size), [h, k] = canvas(size);
  g.fillStyle = '#2b2e32'; g.fillRect(0, 0, size, size);
  q.fillStyle = '#d6d6d6'; q.fillRect(0, 0, size, size);   // 0.84 dry
  k.fillStyle = '#808080'; k.fillRect(0, 0, size, size);
  for (let i = 0; i < 500; i++) blot(g, R() * size, R() * size, 20 + R() * 130, R() > 0.5 ? '90,96,104' : '8,9,11', 0.22);
  speckle(g, size, size, 40000, 0.25); speckle(k, size, size, 30000, 0.2);
  for (let i = 0; i < 90; i++) {                             // damp patches, ~0.12
    const x = R() * size, y = R() * size, rad = 30 + R() * 110;
    for (let j = 0; j < 7; j++) {
      const px = x + (R() - 0.5) * rad * 2, py = y + (R() - 0.5) * rad, pr = rad * (0.3 + R() * 0.6);
      blot(q, px, py, pr, '31,31,31', 0.9); blot(g, px, py, pr, '5,7,10', 0.25);
    }
  }
  for (let i = 0; i < 45; i++) {                             // hairline cracks
    let x = R() * size, y = R() * size, d = R() * 7;
    g.beginPath(); k.beginPath(); g.moveTo(x, y); k.moveTo(x, y);
    for (let j = 0; j < 18; j++) { d += R() - 0.5; x += Math.cos(d) * 14; y += Math.sin(d) * 14; g.lineTo(x, y); k.lineTo(x, y); }
    g.strokeStyle = 'rgba(0,0,0,.55)'; k.strokeStyle = '#444'; g.stroke(); k.stroke();
  }
  g.strokeStyle = 'rgba(190,196,200,.38)'; g.lineWidth = size / 140;   // bay guide lines
  for (const [x1, x2] of [[0.22, 0.04], [0.78, 0.96]]) { g.beginPath(); g.moveTo(x1 * size, 0); g.lineTo(x2 * size, size); g.stroke(); }
  return { map: toTex(a), rough: toTex(r, false), normal: normalFrom(h, 2) };
}

export function deckSet() {
  const [a, g] = canvas(1024), [r, q] = canvas(1024), [h, k] = canvas(1024);
  g.fillStyle = '#8b9198'; g.fillRect(0, 0, 1024, 1024);
  q.fillStyle = '#909090'; q.fillRect(0, 0, 1024, 1024);
  k.fillStyle = '#404040'; k.fillRect(0, 0, 1024, 1024);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {   // checker-plate tread
    k.save(); k.translate(x * 32 + 16, y * 32 + 16); k.rotate(((x + y) % 2 ? 1 : -1) * Math.PI / 4);
    k.fillStyle = '#d0d0d0'; k.beginPath(); k.ellipse(0, 0, 11, 3.5, 0, 0, 7); k.fill(); k.restore();
  }
  for (let i = 0; i < 140; i++) { const x = R() * 1024, y = R() * 1024; blot(g, x, y, 15 + R() * 70, '20,22,26', 0.3); blot(q, x, y, 20 + R() * 60, R() > 0.5 ? '190,190,190' : '90,90,90', 0.7); }
  speckle(g, 1024, 1024, 9000, 0.2);
  for (const c of [g, k]) {
    c.strokeStyle = '#15171a'; c.lineWidth = 6;
    for (const p of [342, 682]) { c.strokeRect(p, -10, 0.1, 1044); c.strokeRect(-10, p, 1044, 0.1); }
  }
  for (const x of [320, 364, 660, 704]) for (const y of [320, 364, 660, 704]) { g.fillStyle = '#c5cbd2'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
  return { map: toTex(a), rough: toTex(r, false), normal: normalFrom(h, 3) };
}

export function brickSet() {
  const [a, g] = canvas(512), [h, k] = canvas(512);
  g.fillStyle = '#1d1a19'; g.fillRect(0, 0, 512, 512); k.fillStyle = '#222'; k.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 16; row++) for (let col = -1; col < 8; col++) {
    const x = col * 64 + (row % 2) * 32, y = row * 32;
    g.fillStyle = `hsl(${8 + R() * 12},${24 + R() * 14}%,${15 + R() * 9}%)`; g.fillRect(x + 3, y + 3, 58, 26);
    k.fillStyle = '#bbb'; k.fillRect(x + 3, y + 3, 58, 26);
  }
  speckle(g, 512, 512, 6000, 0.3);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${R() * 0.25})`; g.fillRect(R() * 512, R() * 200, 3 + R() * 10, 100 + R() * 300); }
  return { map: toTex(a), normal: normalFrom(h, 3) };
}

export function concreteTex() {
  const [c, g] = canvas(512);
  g.fillStyle = '#34373b'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 180; i++) blot(g, R() * 512, R() * 512, 10 + R() * 60, '10,11,12', 0.3);
  for (let i = 0; i < 50; i++) { g.fillStyle = `rgba(5,6,8,${R() * 0.22})`; g.fillRect(R() * 512, 0, 2 + R() * 9, 80 + R() * 360); }
  speckle(g, 512, 512, 5000, 0.25);
  return toTex(c);
}

export function stadiumTex() {
  const [c, g] = canvas(1024, 512);
  const sky = g.createLinearGradient(0, 0, 0, 512); sky.addColorStop(0, '#0b1626'); sky.addColorStop(1, '#3a526b');
  g.fillStyle = sky; g.fillRect(0, 0, 1024, 512);
  for (let t = 0; t < 2; t++) {
    const y0 = 170 + t * 115;
    g.fillStyle = '#151b26'; g.fillRect(0, y0, 1024, 100);
    for (let i = 0; i < 3500; i++) { g.fillStyle = `hsl(${R() * 360},30%,${25 + R() * 35}%)`; g.fillRect(R() * 1024, y0 + R() * 95, 3, 4); }
    g.fillStyle = '#2b6ea8'; g.fillRect(0, y0 + 100, 1024, 10);
  }
  g.fillStyle = '#24492b'; g.fillRect(0, 420, 1024, 92);
  g.fillStyle = '#9aa4ad'; g.fillRect(0, 408, 1024, 14);
  for (const x of [200, 520, 830]) {
    blot(g, x, 100, 140, '200,225,255', 0.55);
    g.fillStyle = '#fff';
    for (let i = 0; i < 12; i++) g.fillRect(x - 45 + (i % 6) * 16, 88 + Math.floor(i / 6) * 16, 11, 11);
  }
  g.fillStyle = 'rgba(130,165,200,.14)'; g.fillRect(0, 130, 1024, 382);
  return toTex(c);
}

export function telemetry() {
  const [c, g] = canvas(1536, 1024);
  const texture = toTex(c);
  const line = (pts, color = '#7CE4FF', w = 3) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const text = (s, x, y, size, max = 420) => { g.fillStyle = '#e4faff'; g.font = `600 ${size}px "Rajdhani", "Segoe UI", sans-serif`; g.fillText(s, x, y, max); };
  function draw(name = 'ARSENAL', cls = 'STREET', power = 218) {
    g.fillStyle = '#07131d'; g.fillRect(0, 0, 1536, 1024);
    const glow = g.createLinearGradient(0, 780, 0, 1024); glow.addColorStop(0, 'rgba(255,140,46,0)'); glow.addColorStop(1, 'rgba(255,140,46,.75)');
    g.fillStyle = glow; g.fillRect(0, 780, 1536, 244);
    for (let x = 0; x < 1536; x += 64) line([[x, 0], [x, 1024]], 'rgba(124,228,255,.07)', 1);
    text(String(power), 230, 130, 110); text(cls, 230, 180, 34, 270);
    text(name, 540, 130, 54, 460); text('LIVE TELEMETRY', 540, 180, 28);
    line([[190, 520], [215, 470], [280, 460], [330, 425], [400, 428], [440, 470], [490, 485], [485, 525], [190, 520]]);
    for (const cx of [250, 430]) { g.beginPath(); g.arc(cx, 522, 28, 0, 7); g.stroke(); }
    line([[1100, 300], [1190, 230], [1290, 270], [1250, 340], [1330, 420], [1180, 450], [1140, 380], [1100, 300]], '#FF8C2E', 7);
    text('CIRCUIT', 1100, 200, 34);
    line([[560, 720], [560, 500], [980, 500]].reverse().concat([[980, 720]]), 'rgba(124,228,255,.3)');
    line([[560, 720], [650, 600], [760, 520], [870, 530], [980, 590]]); text('TORQUE CURVE', 560, 770, 30);
    for (let i = 0; i < 24; i++) { const x = 1090 + (i % 3) * 90, y = 560 + Math.floor(i / 3) * 30; line([[x, y], [x + 20 + (i * 37) % 50, y]], '#7CE4FF', 4); }
    texture.needsUpdate = true;
  }
  draw();
  return { texture, draw };
}

export function posterTex(title, bg) {
  const [c, g] = canvas(256, 320);
  g.fillStyle = bg; g.fillRect(0, 0, 256, 320);
  g.fillStyle = '#1b1612'; g.font = '900 44px Impact, sans-serif'; g.textAlign = 'center'; g.fillText(title, 128, 60, 230);
  g.fillRect(34, 170, 188, 50); g.fillRect(74, 135, 108, 40);
  for (const x of [70, 186]) { g.beginPath(); g.arc(x, 222, 24, 0, 7); g.fill(); }
  speckle(g, 256, 320, 2500, 0.35);
  return toTex(c);
}
