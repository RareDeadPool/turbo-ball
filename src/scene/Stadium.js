import * as THREE from 'three';
import { buildArenaGeometry, getBoostPadSpecs } from '../physics/ArenaGeometry.js';
import {
  createPitchTexture,
  createCarbonHexTexture,
  createLedRibbonTexture,
  createJumbotronTexture,
  drawJumbotronContents,
} from './ArenaTextures.js';
import { createMaterials, createBoxFactory, disposeTree } from './Materials.js';
import { buildArenaShell } from './ArenaShell.js';
import { buildArenaStructures } from './ArenaStructures.js';
import { CitySkyline } from './CitySkyline.js';
import { BoostPads } from './BoostPads.js';

/**
 * Metro Dome complete stadium orchestrator.
 * Reuses ArenaGeometry directly from PHYSICS_CONFIG.arena so visual ramps, corners,
 * goals, walls, and boost pads align millimeter-for-millimeter with Rapier colliders.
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
    this.textures = {
      pitch: createPitchTexture(config.arena, config.colors, aniso),
      carbon: createCarbonHexTexture(aniso),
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
      this.textures.ledRibbon.offset.x = (this._ledScrollElapsed * 0.045) % 1;
    }
    this.skyline.update(dt);
    this.boostPads.update(dt);
    this._updateStructures(dt);
  }

  dispose() {
    this.boostPads.dispose();
    this.skyline.dispose();
    disposeTree(this.group, Object.values(this.materials));
    for (const tex of Object.values(this.textures)) {
      tex?.dispose();
    }
    this.textures = {};
  }
}
