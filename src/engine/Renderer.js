import * as THREE from 'three';

/**
 * Owns the Three.js WebGLRenderer and canvas element.
 * Visual quality settings (tone mapping, shadows, post-processing) can be tuned here.
 */
export class Renderer {
  constructor(container, config) {
    if (!container) {
      throw new Error('Renderer requires a valid container element.');
    }

    this.container = container;
    this.config = config;

    this.instance = new THREE.WebGLRenderer({
      antialias: config.antialias,
      powerPreference: config.powerPreference,
    });

    this.instance.outputColorSpace = THREE.SRGBColorSpace;
    this.instance.toneMapping = THREE.ACESFilmicToneMapping;
    this.instance.toneMappingExposure = config.toneMappingExposure;
    this.instance.setClearColor(config.clearColor, 1);

    if (config.shadowsEnabled) {
      this.instance.shadowMap.enabled = true;
      this.instance.shadowMap.type = THREE.PCFShadowMap;
    }

    this.instance.domElement.className = 'turboball-canvas';
    this.container.appendChild(this.instance.domElement);
  }

  get domElement() {
    return this.instance.domElement;
  }

  setSize({ width, height, pixelRatio }) {
    this.instance.setPixelRatio(pixelRatio);
    this.instance.setSize(width, height, false);
  }

  render(scene, camera) {
    this.instance.render(scene, camera);
  }

  dispose() {
    this.instance.dispose();
    if (this.instance.domElement.parentNode === this.container) {
      this.container.removeChild(this.instance.domElement);
    }
  }
}
