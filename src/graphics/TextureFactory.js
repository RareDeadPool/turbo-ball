import * as THREE from 'three';

export function canvasTex(w, h, draw, srgb = false) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export const speckle = (g, w, h, n, a, s = 2) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '0,0,0'},${a})`;
    g.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
};
