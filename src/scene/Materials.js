import * as THREE from 'three';
import { disposeObject } from '../utils/disposeObject.js';

/**
 * Shared PBR material library for Metro Dome, plus unit-box helper and safe subtree disposal.
 */
export function createMaterials(c, textures = {}) {
  const std = (color, roughness = 0.72, metalness = 0.08, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

  return {
    pitch: std('#ffffff', 0.88, 0.02, { map: textures.pitch ?? null }),
    ramp: std('#ffffff', 0.52, 0.35, { map: textures.carbon ?? null }),
    goalFloor: std('#2c333d', 0.46, 0.45, { map: textures.carbon ?? null }),
    goalInterior: std('#36404d', 0.42, 0.58),
    board: std('#222a34', 0.55, 0.32),
    ledRibbon: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.35,
      metalness: 0.1,
      map: textures.ledRibbon ?? null,
      emissive: '#ffffff',
      emissiveMap: textures.ledRibbon ?? null,
      emissiveIntensity: 0.65,
    }),
    jumbotron: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.3,
      metalness: 0.1,
      map: textures.jumbotron ?? null,
      emissive: '#ffffff',
      emissiveMap: textures.jumbotron ?? null,
      emissiveIntensity: 0.55,
    }),
    teamBlue: std(c.teamBlue, 0.32, 0.35, {
      emissive: c.teamBlueGlow,
      emissiveIntensity: 0.55,
    }),
    teamOrange: std(c.teamOrange, 0.32, 0.35, {
      emissive: c.teamOrangeGlow,
      emissiveIntensity: 0.55,
    }),
    teamBlueSolid: std(c.teamBlue, 0.42, 0.25),
    teamOrangeSolid: std(c.teamOrange, 0.42, 0.25),
    concrete: std(c.concrete, 0.92, 0.02),
    concreteDark: std(c.concreteDark, 0.9, 0.05),
    frame: std(c.frame, 0.34, 0.6),
    steel: std(c.steel, 0.42, 0.72),
    steelLight: std(c.steelLight, 0.3, 0.78),
    seat: std('#ffffff', 0.72, 0.04),
    foliage: std('#375a31', 0.88, 0),
    trunk: std('#4d3c2d', 0.92, 0),
    lamp: std('#fffaf0', 0.25, 0, { emissive: '#ffedd0', emissiveIntensity: 1.55 }),
    beaconRed: std('#ff3838', 0.3, 0, { emissive: '#ff2b2b', emissiveIntensity: 1.8 }),
    boostMetal: std('#2c333c', 0.36, 0.75),
    boostGlow: std(c.boostAmber, 0.2, 0.1, {
      emissive: c.boostAmber,
      emissiveIntensity: 1.25,
    }),
    boostDim: std('#524838', 0.55, 0.3),
    glass: new THREE.MeshStandardMaterial({
      color: c.glass,
      roughness: 0.08,
      metalness: 0.15,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    hexBlue: new THREE.LineBasicMaterial({
      color: c.teamBlueGlow,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
    hexOrange: new THREE.LineBasicMaterial({
      color: c.teamOrangeGlow,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
    hexNeutral: new THREE.LineBasicMaterial({
      color: '#dce6ef',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
    net: new THREE.LineBasicMaterial({
      color: '#d8e0e8',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
    cable: new THREE.LineBasicMaterial({
      color: '#252b33',
      transparent: true,
      opacity: 0.72,
    }),
    flagBlue: std(c.teamBlue, 0.65, 0.05, { side: THREE.DoubleSide }),
    flagOrange: std(c.teamOrange, 0.65, 0.05, { side: THREE.DoubleSide }),
  };
}

export function createBoxFactory() {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  return (parent, size, position, material, castShadow = true, receiveShadow = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.set(...size);
    mesh.position.set(...position);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    parent.add(mesh);
    return mesh;
  };
}

export function disposeTree(root, extraMaterials = []) {
  disposeObject(root, extraMaterials);
  root.removeFromParent();
  root.clear();
}
