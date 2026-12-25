import * as THREE from 'three';
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  BloomEffect,
  ToneMappingEffect,
  ToneMappingMode,
  SMAAEffect,
  VignetteEffect,
  ChromaticAberrationEffect,
} from 'postprocessing';

export class PostProcessing {
  constructor(renderer, scene, camera, quality) {
    Object.assign(this, { renderer, scene, camera, composer: null, aberration: null });
    this._size = { width: 1, height: 1 };
    this.configure(quality);
  }

  configure(quality) {
    this.dispose();
    // The composer tone maps itself; the Low preset renders directly.
    this.renderer.toneMapping = quality.postProcessing ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    if (!quality.postProcessing) return;

    this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType });
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const effects = [];
    if (quality.smaa) effects.push(new SMAAEffect());
    if (quality.bloom) {
      effects.push(
        new BloomEffect({
          luminanceThreshold: 1.05,
          luminanceSmoothing: 0.15,
          mipmapBlur: true,
          intensity: 0.85,
          radius: 0.7,
        }),
      );
    }
    effects.push(
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
      new VignetteEffect({ offset: 0.3, darkness: 0.45 }),
    );
    this.composer.addPass(new EffectPass(this.camera, ...effects));
    this.aberration = new ChromaticAberrationEffect({
      offset: new THREE.Vector2(),
      radialModulation: true,
      modulationOffset: 0.25,
    });
    this.composer.addPass(new EffectPass(this.camera, this.aberration));
    this.composer.setSize(this._size.width, this._size.height, false);
  }

  setAberration(amount) {
    this.aberration?.offset.set(amount, amount * 0.5);
  }

  setSize({ width, height }) {
    this._size = { width: Math.max(1, width), height: Math.max(1, height) };
    this.composer?.setSize(this._size.width, this._size.height, false);
  }

  render() {
    if (this.composer) {
      this.renderer.info.autoReset = false;
      this.renderer.info.reset();
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this.renderer.info.autoReset = true;
    this.composer?.dispose();
    this.composer = null;
    this.aberration = null;
  }
}
