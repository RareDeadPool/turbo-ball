import * as THREE from 'three';
import {
  EffectComposer,
  RenderPass,
  NormalPass,
  EffectPass,
  SSAOEffect,
  BloomEffect,
  HueSaturationEffect,
  BrightnessContrastEffect,
  ToneMappingEffect,
  ToneMappingMode,
  SMAAEffect,
  VignetteEffect,
  NoiseEffect,
  ChromaticAberrationEffect,
  BlendFunction,
} from 'postprocessing';

/**
 * Tactile, gritty post-processing pipeline driven by QualitySettings:
 * - High: NormalPass + half-res SSAO crevice darkening + SMAA + restrained mipmap Bloom
 *   + desaturated high-contrast ACES Filmic grading + subtle film grain + vignette + supersonic CA.
 * - Medium: skips SSAO/SMAA for lighter GPU cost while keeping gritty color, bloom & film grain.
 * - Low: direct WebGLRenderer ACESFilmic output with zero composer overhead.
 */
export class PostProcessing {
  constructor(renderer, scene, camera, quality) {
    Object.assign(this, { renderer, scene, camera, composer: null, aberration: null });
    this._size = { width: 1, height: 1 };
    this.configure(quality);
  }

  configure(quality) {
    this.dispose();
    // The composer handles tone mapping; Low preset renders directly via WebGLRenderer.
    this.renderer.toneMapping = quality.postProcessing
      ? THREE.NoToneMapping
      : THREE.ACESFilmicToneMapping;
    if (!quality.postProcessing) return;

    this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType });
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    const linearEffects = [];
    if (quality.ssao) {
      const normalPass = new NormalPass(this.scene, this.camera);
      normalPass.setResolutionScale?.(0.5);
      this.composer.addPass(normalPass);

      const ssao = new SSAOEffect(this.camera, normalPass.texture, {
        blendFunction: BlendFunction.MULTIPLY,
        samples: 7, // prime, not a multiple of rings; smooth & ~2.5x faster than 11x7
        rings: 4,
        resolutionScale: 0.5,
        radius: 0.14,
        intensity: 1.45,
        bias: 0.035,
        luminanceInfluence: 0.65,
        worldDistanceThreshold: 95,
        worldDistanceFalloff: 18,
      });
      linearEffects.push(ssao);
    }

    if (quality.bloom) {
      linearEffects.push(
        new BloomEffect({
          luminanceThreshold: 1.12,
          luminanceSmoothing: 0.16,
          mipmapBlur: true,
          intensity: 0.72,
          radius: 0.62,
        }),
      );
    }

    // Tactile, slightly desaturated higher-contrast cinematic grade
    linearEffects.push(
      new HueSaturationEffect({ saturation: -0.07 }),
      new BrightnessContrastEffect({ brightness: -0.02, contrast: 0.09 }),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
    );

    if (quality.smaa) linearEffects.push(new SMAAEffect());

    // Subtle film grain (~0.035 opacity) + gentle edge vignette
    const grain = new NoiseEffect({
      blendFunction: BlendFunction.OVERLAY,
      premultiply: false,
    });
    grain.blendMode.opacity.value = 0.035;

    linearEffects.push(
      grain,
      new VignetteEffect({ offset: 0.28, darkness: 0.45 }),
    );

    this.composer.addPass(new EffectPass(this.camera, ...linearEffects));

    this.aberration = new ChromaticAberrationEffect({
      offset: new THREE.Vector2(),
      radialModulation: true,
      modulationOffset: 0.25,
    });
    this._aberrationPass = new EffectPass(this.camera, this.aberration);
    this._aberrationPass.enabled = false; // Skip full-screen pass unless supersonic!
    this.composer.addPass(this._aberrationPass);
    this.composer.setSize(this._size.width, this._size.height, false);
  }

  setAberration(amount) {
    this.aberration?.offset.set(amount, amount * 0.5);
    if (this._aberrationPass) this._aberrationPass.enabled = amount > 0.0001;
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
    this._aberrationPass = null;
  }
}
