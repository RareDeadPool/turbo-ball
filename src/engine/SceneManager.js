import * as THREE from 'three';
import { disposeObject } from '../utils/disposeObject.js';

/**
 * Manages the root THREE.Scene and top-level named groups so environment,
 * lighting, gameplay meshes, and temporary verification objects stay organized.
 */
export class SceneManager {
  constructor(sceneConfig) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(sceneConfig.backgroundColor);

    if (sceneConfig.fog?.enabled) {
      this.scene.fog = new THREE.Fog(
        sceneConfig.fog.color,
        sceneConfig.fog.near,
        sceneConfig.fog.far,
      );
    }

    this.layers = Object.freeze({
      environment: this._createGroup('layer-environment'),
      lighting: this._createGroup('layer-lighting'),
      gameplay: this._createGroup('layer-gameplay'),
      debug: this._createGroup('layer-debug'),
    });
  }

  getLayer(name) {
    const layer = this.layers[name];
    if (!layer) {
      throw new Error(`Unknown scene layer: "${name}".`);
    }
    return layer;
  }

  add(object, layerName = 'gameplay') {
    this.getLayer(layerName).add(object);
    return object;
  }

  remove(object, layerName = 'gameplay', { dispose = false } = {}) {
    const layer = this.getLayer(layerName);
    layer.remove(object);
    if (dispose) {
      disposeObject(object);
    }
  }

  dispose() {
    for (const layer of Object.values(this.layers)) {
      disposeObject(layer);
      layer.clear();
      this.scene.remove(layer);
    }
  }

  _createGroup(name) {
    const group = new THREE.Group();
    group.name = name;
    this.scene.add(group);
    return group;
  }
}
