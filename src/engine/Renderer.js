import * as THREE from 'three';
import { PostProcessing } from './PostProcessing.js';
import { getQualityPreset } from './QualitySettings.js';

/**
 * Owns the Three.js WebGLRenderer, colour management, shadow configuration,
 * and optional EffectComposer post-processing pipeline.
 */
export class Renderer {
  constructor(container, config, quality = getQualityPreset('high')) {
    if (!container) {
      throw new Error('Renderer requires a valid container element.');
    }

    this.container = container;
    this.config = config;
    this.quality = quality;
    this.postProcessing = null;

    this.instance = new THREE.WebGLRenderer({
      antialias: config.antialias,
      powerPreference: config.powerPreference,
      stencil: false,
    });

    this.instance.outputColorSpace = THREE.SRGBColorSpace;
    this.instance.toneMapping = THREE.ACESFilmicToneMapping;
    this.instance.toneMappingExposure = config.toneMappingExposure;
    this.instance.setClearColor(config.clearColor, 1);

    this.instance.shadowMap.enabled = quality.shadowsEnabled;
    // Three.js 0.188 uses PCFShadowMap (PCFSoftShadowMap was removed).
    this.instance.shadowMap.type = THREE.PCFShadowMap;

    this.instance.domElement.className = 'turboball-canvas';
    this.container.appendChild(this.instance.domElement);
  }

  get domElement() {
    return this.instance.domElement;
  }

  attachPostProcessing(scene, camera, quality = this.quality) {
    this.quality = quality;
    if (this.postProcessing) {
      this.postProcessing.configure(quality);
    } else {
      this.postProcessing = new PostProcessing(this.instance, scene, camera, quality);
    }
    this.instance.shadowMap.enabled = quality.shadowsEnabled;
  }

  setQuality(quality) {
    this.quality = quality;
    this.instance.shadowMap.enabled = quality.shadowsEnabled;
    if (this.postProcessing) {
      this.postProcessing.configure(quality);
    }
  }

  setSize({ width, height, pixelRatio }) {
    const clampedRatio = Math.min(pixelRatio, this.quality.maxPixelRatio);
    this.instance.setPixelRatio(clampedRatio);
    this.instance.setSize(width, height, false);
    if (this.postProcessing) {
      this.postProcessing.setSize({ width, height, pixelRatio: clampedRatio });
    }
  }

  render(scene, camera) {
    if (this.postProcessing) {
      this.postProcessing.render();
    } else {
      this.instance.render(scene, camera);
    }
  }

  dispose() {
    if (this.postProcessing) {
      this.postProcessing.dispose();
      this.postProcessing = null;
    }
    this.instance.dispose();
    if (this.instance.domElement.parentNode === this.container) {
      this.container.removeChild(this.instance.domElement);
    }
  }
}
