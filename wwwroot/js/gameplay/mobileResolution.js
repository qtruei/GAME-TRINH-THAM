// Count missed 60 Hz deadlines in independent windows. A single asset upload
// should not make the whole scene blurry. Do not resize during idle/menu time.
export function createMobileResolution() {
  let elapsed, frames, late, slow, stable, strained;
  function reset() {
    elapsed = frames = late = slow = stable = strained = 0;
  }
  reset();
  return {
    reset,
    sample(ms, scale, loaded, deferUpscale = false) {
      // Tab switches and pause resumes produce multi-second gaps; genuine live
      // GPU/shader stalls up to 500 ms still count toward strain instead of
      // wiping accumulated strain back to zero.
      if (ms <= 0 || ms > 500) {
        reset();
        return scale;
      }
      elapsed += ms;
      frames++;
      if (ms > 18.5) late++;
      if (ms > 25) slow++;
      if (elapsed < 1500 || frames < 12) return scale;
      const severe = slow >= frames * 0.5;
      strained = late > frames * 0.18 ? strained + 1 : 0;
      stable = loaded && late < frames * 0.05 ? Math.min(4, stable + 1) : 0;
      frames = elapsed = late = slow = 0;
      if (severe || strained >= 2) {
        reset();
        return Math.max(0.72, +(scale - (severe ? 0.14 : 0.08)).toFixed(2));
      }
      if (stable >= 4) {
        if (deferUpscale && scale < 1) {
          return scale;
        }
        reset();
        return Math.min(1, +(scale + 0.07).toFixed(2));
      }
      return scale;
    },
  };
}

// Compute effective render-target DPR and pixel size, keeping Desktop PC ceilings
// untouched while bounding 3x Retina phones inside mobile TBDR memory budgets.
export function computeRenderTargetMetrics({
  cssW,
  cssH,
  devicePixelRatio = 1,
  mobileGpu = false,
  highQualityPost = false,
  hasComposer = true,
  dynamicResScale = 1,
  dynamicResEnabled = true,
}) {
  const safeW = Math.max(1, cssW);
  const safeH = Math.max(1, cssH);
  const dprCap = highQualityPost && hasComposer ? 1.25 : 1.0;
  const maxPixels = mobileGpu
    ? highQualityPost
      ? 1250000
      : 920000
    : highQualityPost
      ? 2350000
      : 2100000;
  const pixelSafeCap = Math.sqrt(maxPixels / Math.max(1, safeW * safeH));
  const baseDpr = Math.min(devicePixelRatio || 1, dprCap, pixelSafeCap);
  const activeScale = dynamicResEnabled ? dynamicResScale : 1.0;
  const dpr = Math.max(0.5, +(baseDpr * activeScale).toFixed(3));
  const rtW = Math.max(1, Math.floor(safeW * dpr));
  const rtH = Math.max(1, Math.floor(safeH * dpr));
  const bloomW = mobileGpu && !highQualityPost ? 2 : Math.max(2, rtW >> 1);
  const bloomH = mobileGpu && !highQualityPost ? 2 : Math.max(2, rtH >> 1);
  return { cssW: safeW, cssH: safeH, dpr, rtW, rtH, bloomW, bloomH };
}
