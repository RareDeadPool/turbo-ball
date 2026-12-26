/**
 * Configurable rendering quality presets (Low / Medium / High).
 * Controls DPR, shadow resolution, post-processing passes, bloom, and antialiasing.
 */
export const QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({
    id: 'low',
    label: 'Low',
    maxPixelRatio: 1.0,
    shadowMapSize: 1024,
    shadowsEnabled: true,
    postProcessing: false,
    bloom: false,
    ssao: false,
    smaa: false,
    anisotropy: 2,
    particleScale: 0.5,
  }),
  medium: Object.freeze({
    id: 'medium',
    label: 'Medium',
    maxPixelRatio: 1.5,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    postProcessing: true,
    bloom: true,
    ssao: false,
    smaa: false,
    anisotropy: 4,
    particleScale: 0.85,
  }),
  high: Object.freeze({
    id: 'high',
    label: 'High',
    maxPixelRatio: 1.75,
    shadowMapSize: 2048,
    shadowsEnabled: true,
    postProcessing: true,
    bloom: true,
    ssao: true,
    smaa: true,
    anisotropy: 8,
    particleScale: 1.0,
  }),
});

export const QUALITY_ORDER = Object.freeze(['low', 'medium', 'high']);

export function getQualityPreset(id = 'high') {
  return QUALITY_PRESETS[id] ?? QUALITY_PRESETS.high;
}
