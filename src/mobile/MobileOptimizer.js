/**
 * Mobile device detection and automatic GPU optimization profile.
 * Desktop presets remain completely untouched.
 */
export function isCoarsePointer() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints && navigator.maxTouchPoints > 0 && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')),
  );
}

export function isCompactLandscape() {
  if (typeof window === 'undefined') return false;
  const w = window.innerWidth;
  const h = window.innerHeight;
  return (w <= 960 && h <= 560) || h <= 500;
}

export function isMobileDevice() {
  return isCoarsePointer() || isCompactLandscape();
}

/**
 * Applies mobile-safe GPU budget caps without mutating the desktop preset object:
 * - Caps DPR at 1.5
 * - Disables heavy SSAO while preserving ACES Filmic tone mapping & lightweight Bloom
 * - Caps shadows at 1024x1024 and cuts particle counts by ~40%
 */
export function tuneQualityForMobile(preset) {
  if (!isMobileDevice()) return preset;
  return Object.freeze({
    ...preset,
    maxPixelRatio: Math.min(preset.maxPixelRatio ?? 2, 1.5),
    shadowMapSize: Math.min(preset.shadowMapSize ?? 2048, 1024),
    ssao: false,
    smaa: false,
    particleScale: Number(((preset.particleScale ?? 1.0) * 0.6).toFixed(2)),
    anisotropy: Math.min(preset.anisotropy ?? 8, 4),
    label: `${preset.label} (Mobile)`,
  });
}
