import * as THREE from 'three';

/**
 * Procedural turf pitch texture and markings sized to config.field (width x length)
 * lying on the y = 0 plane to align with Rapier's ground surface.
 */
export function createField({ field: { width: W, length: L }, colors, quality }) {
  const ppm = 16;
  const canvas = document.createElement('canvas');
  canvas.width = W * ppm;
  canvas.height = L * ppm;
  const g = canvas.getContext('2d');
  g.scale(ppm, ppm);

  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 ? colors.turfA : colors.turfB;
    g.fillRect(0, (i * L) / 16, W, L / 16 + 0.1);
  }

  for (let i = 0; i < 14000; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.07)';
    g.fillRect(Math.random() * W, Math.random() * L, 0.12, 0.3);
  }

  g.strokeStyle = g.fillStyle = colors.line;
  g.lineWidth = 0.25;
  g.strokeRect(1, 1, W - 2, L - 2);
  g.beginPath();
  g.moveTo(1, L / 2);
  g.lineTo(W - 1, L / 2);
  g.stroke();
  g.beginPath();
  g.arc(W / 2, L / 2, 9, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(W / 2, L / 2, 0.5, 0, Math.PI * 2);
  g.fill();

  for (const [w, d] of [
    [32, 14],
    [22, 6],
  ]) {
    g.strokeRect((W - w) / 2, 1, w, d);
    g.strokeRect((W - w) / 2, L - 1 - d, w, d);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = quality.anisotropy;

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(W, L),
    new THREE.MeshStandardMaterial({ map, roughness: 0.92 }),
  );
  mesh.name = 'stadium-field-mesh';
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0;
  mesh.receiveShadow = true;
  return mesh;
}
