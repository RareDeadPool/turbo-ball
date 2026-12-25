import * as THREE from 'three';
import { disposeObject } from '../utils/disposeObject.js';

/**
 * Shared PBR material library for Metro Dome using paired albedo, normal, and roughness maps
 * plus MeshPhysicalMaterial clearcoat/glass responses.
 */
export function createMaterials(c, textures = {}) {
  const std = (color, roughness = 0.72, metalness = 0.08, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

  return {
    pitch: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.72,
      map: textures.pitch ?? null,
      normalMap: textures.turfNormal ?? null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: textures.turfRoughness ?? null,
    }),
    ramp: new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.58,
      metalness: 0.35,
      clearcoat: 0.28,
      clearcoatRoughness: 0.38,
      envMapIntensity: 1.25,
      map: textures.carbonMap ?? null,
      normalMap: textures.carbonNormal ?? null,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: textures.carbonRoughness ?? null,
    }),
    goalFloor: new THREE.MeshStandardMaterial({
      color: '#343c47',
      roughness: 0.52,
      metalness: 0.45,
      envMapIntensity: 1.2,
      map: textures.carbonMap ?? null,
      normalMap: textures.carbonNormal ?? null,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: textures.carbonRoughness ?? null,
    }),
    goalInterior: std('#37414e', 0.38, 0.65, {
      normalMap: textures.metalNormal ?? null,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: textures.metalRoughness ?? null,
    }),
    board: std('#1e252e', 0.46, 0.38),
    ledRibbon: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.32,
      metalness: 0.12,
      map: textures.ledRibbon ?? null,
      emissive: '#ffffff',
      emissiveMap: textures.ledRibbon ?? null,
      emissiveIntensity: 0.92,
    }),
    jumbotron: new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.26,
      metalness: 0.12,
      map: textures.jumbotron ?? null,
      emissive: '#ffffff',
      emissiveMap: textures.jumbotron ?? null,
      emissiveIntensity: 0.72,
    }),
    teamBlue: std(c.teamBlue, 0.28, 0.42, {
      emissive: c.teamBlueGlow,
      emissiveIntensity: 1.05,
    }),
    teamOrange: std(c.teamOrange, 0.28, 0.42, {
      emissive: c.teamOrangeGlow,
      emissiveIntensity: 1.05,
    }),
    teamBlueSolid: new THREE.MeshPhysicalMaterial({
      color: c.teamBlue,
      roughness: 0.28,
      metalness: 0.52,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    }),
    teamOrangeSolid: new THREE.MeshPhysicalMaterial({
      color: c.teamOrange,
      roughness: 0.28,
      metalness: 0.52,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    }),
    concrete: std('#9aa0a6', 0.94, 0.02, {
      map: textures.concreteMap ?? null,
      normalMap: textures.concreteNormal ?? null,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: textures.concreteRoughness ?? null,
    }),
    concreteDark: std('#545a62', 0.92, 0.04, {
      map: textures.concreteMap ?? null,
      normalMap: textures.concreteNormal ?? null,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: textures.concreteRoughness ?? null,
    }),
    frame: new THREE.MeshPhysicalMaterial({
      color: c.frame,
      roughness: 0.28,
      metalness: 0.76,
      clearcoat: 0.3,
      clearcoatRoughness: 0.24,
      envMapIntensity: 1.55,
      normalMap: textures.metalNormal ?? null,
      normalScale: new THREE.Vector2(0.28, 0.28),
    }),
    steel: std(c.steel, 0.36, 0.78, {
      envMapIntensity: 1.35,
      normalMap: textures.metalNormal ?? null,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: textures.metalRoughness ?? null,
    }),
    steelLight: std(c.steelLight, 0.26, 0.84, {
      envMapIntensity: 1.6,
      normalMap: textures.metalNormal ?? null,
      normalScale: new THREE.Vector2(0.25, 0.25),
    }),
    seat: std('#ffffff', 0.72, 0.05),
    seatShell: std('#2c333c', 0.68, 0.15),
    foliage: std('#365b30', 0.88, 0.0),
    trunk: std('#4a3929', 0.94, 0.0),
    lamp: std('#fffaf0', 0.2, 0, { emissive: '#ffedd0', emissiveIntensity: 2.1 }),
    beaconRed: std('#ff3838', 0.25, 0, { emissive: '#ff2b2b', emissiveIntensity: 2.2 }),
    boostMetal: std('#2c333c', 0.28, 0.82),
    boostGlow: std(c.boostAmber, 0.18, 0.12, {
      emissive: c.boostAmber,
      emissiveIntensity: 1.55,
    }),
    boostDim: std('#524838', 0.55, 0.3),
    glass: new THREE.MeshPhysicalMaterial({
      color: c.glass,
      roughness: 0.06,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 0.95,
      envMapIntensity: 1.65,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    hexBlue: new THREE.LineBasicMaterial({
      color: c.teamBlueGlow,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
    hexOrange: new THREE.LineBasicMaterial({
      color: c.teamOrangeGlow,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
    hexNeutral: new THREE.LineBasicMaterial({
      color: '#dce6ef',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
    net: new THREE.LineBasicMaterial({
      color: '#d8e0e8',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
    cable: new THREE.LineBasicMaterial({
      color: '#252b33',
      transparent: true,
      opacity: 0.78,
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
