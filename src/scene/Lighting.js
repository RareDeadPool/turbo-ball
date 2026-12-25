import * as THREE from 'three';

/**
 * Temporary baseline lighting rig for technical verification.
 * Designed to be replaced or expanded with stadium floodlights, IBL, and mood lighting.
 */
export class Lighting {
  constructor(config) {
    this.config = config;
    this.group = new THREE.Group();
    this.group.name = 'scene-lighting';

    this.hemisphereLight = new THREE.HemisphereLight(
      config.hemisphere.skyColor,
      config.hemisphere.groundColor,
      config.hemisphere.intensity,
    );
    this.group.add(this.hemisphereLight);

    this.keyLight = new THREE.DirectionalLight(
      config.keyLight.color,
      config.keyLight.intensity,
    );
    this.keyLight.position.set(
      config.keyLight.position.x,
      config.keyLight.position.y,
      config.keyLight.position.z,
    );
    this.keyLight.castShadow = true;

    const bounds = config.keyLight.shadowBounds;
    this.keyLight.shadow.mapSize.set(
      config.keyLight.shadowMapSize,
      config.keyLight.shadowMapSize,
    );
    this.keyLight.shadow.camera.near = config.keyLight.shadowNear;
    this.keyLight.shadow.camera.far = config.keyLight.shadowFar;
    this.keyLight.shadow.camera.left = -bounds;
    this.keyLight.shadow.camera.right = bounds;
    this.keyLight.shadow.camera.top = bounds;
    this.keyLight.shadow.camera.bottom = -bounds;
    this.keyLight.shadow.bias = config.keyLight.shadowBias;

    this.group.add(this.keyLight);
  }

  update(_dt) {
    // Reserved for dynamic lighting updates (e.g. goal flashes, animated spotlights).
  }

  dispose() {
    if (this.keyLight.shadow.map) {
      this.keyLight.shadow.map.dispose();
    }
    this.group.clear();
  }
}
