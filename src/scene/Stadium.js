import * as THREE from 'three';
import { buildArenaGeometry, getBoostPadSpecs } from '../physics/ArenaGeometry.js';
import {
  createPitchTexture,
  createLedRibbonTexture,
  createJumbotronTexture,
  drawJumbotronContents,
} from './ArenaTextures.js';
import {
  createTurfDetailMaps,
  createCarbonHexPBR,
  createBrushedMetalPBR,
} from './PBRTextures.js';
import {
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
import { StadiumTurf } from '../graphics/StadiumTurf.js';
import { mergeStatic } from '../graphics/mergeStatic.js';
import { Atmosphere } from './Atmosphere.js';

/**
 * Metro Dome stadium orchestrator with full paired PBR material maps
 * (albedo + normal + roughness), batched instanced architecture, and sculpted crowd silhouettes.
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
    this.group.name = 'metro-dome-stadium';

    const aniso = config.quality?.anisotropy ?? 8;
    const turfDetail = createTurfDetailMaps(aniso);
    const carbonPBR = createCarbonHexPBR(aniso);
    const concretePBR = createPittedConcretePBR(Math.max(4, aniso));
    const steelPBR = createGalvanizedSteelPBR(aniso);
    const metalPBR = createBrushedMetalPBR(aniso);
    const padPBR = createCastIronPadPBR(aniso);
    const scorchMap = createScorchedRimTexture(Math.max(2, aniso * 0.5));

    this.textures = {
      pitch: createPitchTexture(config.arena, config.colors, aniso),
      turfNormal: turfDetail.normalMap,
      turfRoughness: turfDetail.roughnessMap,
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

    const structures = buildArenaStructures(arenaData, this.materials, this.box);
    this.structuresGroup = structures.group;
    this.floodlightAnchors = structures.floodlightAnchors;
    this._updateStructures = structures.update;
    this.group.add(this.structuresGroup);

    this.boostPads = new BoostPads(boostPadSpecs, this.materials);
    this.group.add(this.boostPads.group);

    this.grass = new StadiumTurf(
      config.arena,
      this.shellGroup.getObjectByName('arena-turf-floor'),
      config.lighting.sunPosition,
    );
    [this.skyline.group, this.shellGroup, this.structuresGroup].forEach(mergeStatic);
    this.group.add(this.grass.group);

    this.atmosphere = new Atmosphere(config.arena, config.lighting.sunPosition);
    this.group.add(this.atmosphere.group);

    this._ledScrollElapsed = 0;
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
    this.grass?.update(dt);
    this.atmosphere?.update(dt);
    this._updateStructures(dt);
  }

  dispose() {
    this.atmosphere?.dispose();
    this.grass?.dispose();
    this.boostPads.dispose();
    this.skyline.dispose();
    disposeTree(this.group, Object.values(this.materials));
    for (const tex of Object.values(this.textures)) {
      tex?.dispose();
    }
    this.textures = {};
  }
}
