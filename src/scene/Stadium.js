import * as THREE from 'three';
import { buildArenaGeometry, getBoostPadSpecs } from '../physics/ArenaGeometry.js';
import {
  createLedRibbonTexture,
  createJumbotronTexture,
  drawJumbotronContents,
} from './ArenaTextures.js';
import {
  createCarbonHexPBR,
  createBrushedMetalPBR,
} from './PBRTextures.js';
import {
  createGlacialIceFloorPBR,
  createPittedConcretePBR,
  createGalvanizedSteelPBR,
  createCastIronPadPBR,
  createScorchedRimTexture,
} from '../graphics/TextureFactory.js';
import { createMaterials, createBoxFactory, disposeTree } from './Materials.js';
import { buildArenaShell } from './ArenaShell.js';
import { buildArenaStructures } from './ArenaStructures.js';
import { CitySkyline } from './CitySkyline.js';
import { BoostPads } from './BoostPads.js';
import { mergeStatic } from '../graphics/mergeStatic.js';
import { Atmosphere } from './Atmosphere.js';

/**
 * Cracked Glacial Ice Metro Dome stadium orchestrator:
 * - Zero grass meshes/shaders/textures
 * - 2048x2048 cracked glacial ice floor PBR maps with frozen-underneath markings
 * - Frosted concrete & weathered galvanized steel architecture batched with mergeStatic
 * - Cast-iron boost pads with melted frost/scorch rim decals
 * - Cool winter atmosphere & sparse slow-drifting snow/frost dust motes
 */
export class Stadium {
  constructor(
    config,
    arenaData = buildArenaGeometry(config.arena),
    boostPadSpecs = getBoostPadSpecs(config.arena),
  ) {
    this.config = config;
    this.arenaData = arenaData;
    this.group = new THREE.Group();
    this.group.name = 'metro-dome-ice-stadium';

    const aniso = config.quality?.anisotropy ?? 8;
    const icePBR = createGlacialIceFloorPBR(config.arena, config.colors, aniso);
    const carbonPBR = createCarbonHexPBR(aniso);
    const concretePBR = createPittedConcretePBR(Math.max(4, aniso));
    const steelPBR = createGalvanizedSteelPBR(aniso);
    const metalPBR = createBrushedMetalPBR(aniso);
    const padPBR = createCastIronPadPBR(aniso);
    const scorchMap = createScorchedRimTexture(Math.max(2, aniso * 0.5));

    this.textures = {
      iceMap: icePBR.map,
      iceNormal: icePBR.normalMap,
      iceRoughness: icePBR.roughnessMap,
      carbonMap: carbonPBR.map,
      carbonNormal: carbonPBR.normalMap,
      carbonRoughness: carbonPBR.roughnessMap,
      concreteMap: concretePBR.map,
      concreteNormal: concretePBR.normalMap,
      concreteRoughness: concretePBR.roughnessMap,
      steelMap: steelPBR.map,
      steelNormal: steelPBR.normalMap,
      steelRoughness: steelPBR.roughnessMap,
      padMap: padPBR.map,
      padNormal: padPBR.normalMap,
      padRoughness: padPBR.roughnessMap,
      scorchMap,
      metalNormal: metalPBR.normalMap,
      metalRoughness: metalPBR.roughnessMap,
      ledRibbon: createLedRibbonTexture(aniso),
      jumbotron: createJumbotronTexture(0, 0, aniso),
    };

    this.materials = createMaterials(config.colors, this.textures);
    this.box = createBoxFactory();

    const sunDir = new THREE.Vector3(
      config.lighting.sunPosition.x,
      config.lighting.sunPosition.y,
      config.lighting.sunPosition.z,
    ).normalize();

    this.skyline = new CitySkyline(config, sunDir);
    this.group.add(this.skyline.group);

    const shell = buildArenaShell(arenaData, this.materials, this.box);
    this.shellGroup = shell.group;
    this.goalLights = shell.goalLights;
    this.group.add(this.shellGroup);

    // Ensure planar UVs on the ice floor align 1:1 with the 2048x2048 glacial pitch map
    const iceFloor = this.shellGroup.getObjectByName('arena-ice-floor');
    if (iceFloor?.geometry?.attributes?.position) {
      const pos = iceFloor.geometry.attributes.position;
      const uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        uv[i * 2] = pos.getX(i) / config.arena.width + 0.5;
        uv[i * 2 + 1] = 0.5 - pos.getZ(i) / config.arena.length;
      }
      iceFloor.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }

    const structures = buildArenaStructures(arenaData, this.materials, this.box);
    this.structuresGroup = structures.group;
    this.floodlightAnchors = structures.floodlightAnchors;
    this._updateStructures = structures.update;
    this.group.add(this.structuresGroup);

    this.boostPads = new BoostPads(boostPadSpecs, this.materials);
    this.group.add(this.boostPads.group);

    [this.skyline.group, this.shellGroup, this.structuresGroup].forEach(mergeStatic);

    this.atmosphere = new Atmosphere(config.arena, config.lighting.sunPosition);
    this.group.add(this.atmosphere.group);

    this._ledScrollElapsed = 0;
  }

  setQuality(id) {
    this.atmosphere?.setQuality(id);
  }

  setBoostPadActive(padId, active) {
    this.boostPads.setPadActive(padId, active);
  }

  updateScoreboard(blueScore, orangeScore) {
    const tex = this.textures.jumbotron;
    if (!tex || !tex.image) return;
    const ctx = tex.image.getContext('2d');
    if (!ctx) return;
    drawJumbotronContents(ctx, tex.image.width, tex.image.height, blueScore, orangeScore);
    tex.needsUpdate = true;
  }

  update(dt) {
    this._ledScrollElapsed += dt;
    if (this.textures.ledRibbon) {
      this.textures.ledRibbon.offset.x = (this._ledScrollElapsed * 0.042) % 1;
    }
    this.skyline.update(dt);
    this.boostPads.update(dt);
    this.atmosphere?.update(dt);
    this._updateStructures(dt);
  }

  dispose() {
    this.atmosphere?.dispose();
    this.boostPads.dispose();
    this.skyline.dispose();
    disposeTree(this.group, Object.values(this.materials));
    for (const tex of Object.values(this.textures)) {
      tex?.dispose();
    }
    this.textures = {};
  }
}
