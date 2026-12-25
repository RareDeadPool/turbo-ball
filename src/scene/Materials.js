import * as THREE from 'three';
import { disposeObject } from '../utils/disposeObject.js';

export function createMaterials(c) {
  const std = (color, roughness = 0.75, metalness = 0, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

  return {
    board: std(c.board, 0.6, 0.2),
    teamA: std(c.teamA, 0.5, 0.1, { emissive: c.teamA, emissiveIntensity: 0.15 }),
    teamB: std(c.teamB, 0.5, 0.1, { emissive: c.teamB, emissiveIntensity: 0.15 }),
    concrete: std(c.concrete, 0.95),
    frame: std(c.frame, 0.35, 0.5),
    steel: std(c.steel, 0.45, 0.65),
    canopy: std(c.canopy, 0.8),
    seat: std('#ffffff', 0.7),
    lamp: std('#ffffff', 0.4, 0, { emissive: '#fff1d0', emissiveIntensity: 1.2 }),
    glass: std(c.glass, 0.1, 0.1, {
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    net: new THREE.LineBasicMaterial({ color: c.frame, transparent: true, opacity: 0.6 }),
  };
}

export function createBoxFactory() {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  return (parent, size, position, material, shadow = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.set(...size);
    mesh.position.set(...position);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
}

export function disposeTree(root, extraMaterials = []) {
  disposeObject(root, extraMaterials);
  root.removeFromParent();
  root.clear();
}
