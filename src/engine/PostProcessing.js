import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/**
 * Subtle linear-space golden-hour colour grading + restrained vignette pass.
 * Keeps bright daylight sky clean while enriching warm highlights & shadow contrast.
 */
const ColorGradeVignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.08 },
    uSaturation: { value: 1.12 },
    uWarmth: { value: 0.025 },
    uVignetteStrength: { value: 0.22 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uWarmth;
    uniform float uVignetteStrength;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Subtle warm-key / cool-shadow split tone
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col += vec3(uWarmth, uWarmth * 0.45, -uWarmth * 0.65) * smoothstep(0.15, 0.9, luma);
      col += vec3(-uWarmth * 0.2, 0.0, uWarmth * 0.35) * (1.0 - smoothstep(0.0, 0.35, luma));

      // Gentle contrast & saturation lift
      col = mix(vec3(0.18), col, uContrast);
      float postLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(postLuma), max(col, 0.0), uSaturation);

      // Restrained edge vignette preserving center gameplay clarity
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * uVignetteStrength * 2.2;
      col *= clamp(vig, 0.72, 1.0);

      gl_FragColor = vec4(max(col, 0.0), texel.a);
    }
  `,
};

/**
 * Manages the Three.js EffectComposer post-processing chain driven by QualitySettings.
 * Falls back cleanly to direct WebGLRenderer rendering on Low preset.
 */
export class PostProcessing {
  constructor(webglRenderer, scene, camera, quality) {
    this.renderer = webglRenderer;
    this.scene = scene;
    this.camera = camera;
    this.quality = quality;
    this.composer = null;
    this.bloomPass = null;
    this.colorPass = null;
    this.smaaPass = null;
    this.outputPass = null;
    this._width = 1;
    this._height = 1;
    this._pixelRatio = 1;

    this.configure(quality);
  }

  configure(quality) {
    this.dispose();
    this.quality = quality;

    if (!quality.postProcessing) {
      return;
    }

    const renderTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(this._width * this._pixelRatio)),
      Math.max(1, Math.floor(this._height * this._pixelRatio)),
      {
        type: THREE.HalfFloatType,
        samples: quality.smaa ? 0 : 4,
      },
    );

    this.composer = new EffectComposer(this.renderer, renderTarget);
    this.composer.setPixelRatio(this._pixelRatio);
    this.composer.setSize(this._width, this._height);

    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    if (quality.bloom) {
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(this._width, this._height),
        0.24, // restrained strength so lights, sun glint, boost & goal bursts pop cleanly
        0.42,
        0.88,
      );
      this.composer.addPass(this.bloomPass);
    }

    this.colorPass = new ShaderPass(ColorGradeVignetteShader);
    this.composer.addPass(this.colorPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    if (quality.smaa) {
      this.smaaPass = new SMAAPass();
      this.smaaPass.setSize(
        Math.max(1, Math.floor(this._width * this._pixelRatio)),
        Math.max(1, Math.floor(this._height * this._pixelRatio)),
      );
      this.composer.addPass(this.smaaPass);
    }
  }

  setSize({ width, height, pixelRatio }) {
    this._width = Math.max(1, width);
    this._height = Math.max(1, height);
    this._pixelRatio = pixelRatio;

    if (this.composer) {
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(this._width, this._height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(this._width, this._height);
    }
  }

  render() {
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    if (this.composer) {
      this.composer.renderTarget1?.dispose();
      this.composer.renderTarget2?.dispose();
      this.bloomPass?.dispose?.();
      this.smaaPass?.dispose?.();
      this.outputPass?.dispose?.();
      this.composer.dispose?.();
      this.composer = null;
    }
    this.bloomPass = null;
    this.colorPass = null;
    this.smaaPass = null;
    this.outputPass = null;
  }
}
