/**
 * Pure math for the finetune adjustments. Slider values arrive in
 * [-100, +100] from `state.ts`. Shared by the bake (full-resolution)
 * and the live preview (display-resolution).
 */

import type { FinetuneState } from './state.js';

/**
 * 256-entry LUT collapsing brightness + contrast + exposure + gamma into
 * one per-byte mapping. Saturation and clarity run in separate passes.
 */
export function buildFinetuneLut(state: FinetuneState): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256);

  // brightness: -100 → -0.5, +100 → +0.5 on the normalised value
  const brightnessOffset = state.brightness / 200;
  // contrast multiplier around mid-gray: -100 → 0×, +100 → 2×
  const contrastFactor = 1 + state.contrast / 100;
  // exposure multiplier: -100 → 0.5×, +100 → 1.5×
  const exposureFactor = 1 + state.exposure / 200;
  // gamma exponent: -100 → 2.0, 0 → 1.0, +100 → 0.5
  const gammaExponent = gammaExponentFor(state.gamma);

  for (let v = 0; v < 256; v++) {
    let x = v / 255;
    x = x * exposureFactor;
    x = (x - 0.5) * contrastFactor + 0.5;
    x = x + brightnessOffset;
    if (x < 0) x = 0;
    else if (x > 1) x = 1;
    x = x ** gammaExponent;
    if (x < 0) x = 0;
    else if (x > 1) x = 1;
    lut[v] = Math.round(x * 255);
  }

  return lut;
}

function gammaExponentFor(slider: number): number {
  if (slider === 0) return 1;
  if (slider > 0) return 1 - 0.5 * (slider / 100);
  return 1 + 1.0 * (-slider / 100);
}

/**
 * Apply the LUT and saturation in one pass. `src`/`dst` may be the same
 * buffer. Saturation: -100 → grayscale (Rec. 709), 0 → identity, +100 → 2×.
 */
export function applyFinetuneLutAndSaturation(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  lut: Uint8ClampedArray,
  state: FinetuneState,
): void {
  const len = src.length;
  if (dst.length !== len) {
    throw new Error('applyFinetuneLutAndSaturation: src/dst length mismatch');
  }

  const saturation = 1 + state.saturation / 100;

  // Fast path for the common identity (saturation === 0).
  if (saturation === 1) {
    for (let i = 0; i < len; i += 4) {
      dst[i] = lut[src[i]];
      dst[i + 1] = lut[src[i + 1]];
      dst[i + 2] = lut[src[i + 2]];
      dst[i + 3] = src[i + 3];
    }
    return;
  }

  for (let i = 0; i < len; i += 4) {
    const r0 = lut[src[i]];
    const g0 = lut[src[i + 1]];
    const b0 = lut[src[i + 2]];
    // Rec. 709 luminance.
    const y = 0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0;
    let r = y + (r0 - y) * saturation;
    let g = y + (g0 - y) * saturation;
    let b = y + (b0 - y) * saturation;
    if (r < 0) r = 0;
    else if (r > 255) r = 255;
    if (g < 0) g = 0;
    else if (g > 255) g = 255;
    if (b < 0) b = 0;
    else if (b > 255) b = 255;
    dst[i] = r;
    dst[i + 1] = g;
    dst[i + 2] = b;
    dst[i + 3] = src[i + 3];
  }
}

/**
 * Sharpen or soften: adds `clarity`% of the fine detail in `src` (its brightness
 * minus the blurred brightness) to `dst`. Both go through `lut` first, so softening
 * never takes away more detail than the tones have left. Flat areas and colours stay.
 */
export function applyClarity(
  dst: Uint8ClampedArray,
  src: Uint8ClampedArray,
  blurred: Uint8ClampedArray,
  clarity: number,
  lut: Uint8ClampedArray,
): void {
  if (clarity === 0) return;
  const amount = clarity / 100;
  for (let i = 0; i < dst.length; i += 4) {
    const detail =
      amount *
      (0.2126 * (lut[src[i]] - lut[blurred[i]]) +
        0.7152 * (lut[src[i + 1]] - lut[blurred[i + 1]]) +
        0.0722 * (lut[src[i + 2]] - lut[blurred[i + 2]]));
    dst[i] = dst[i] + detail;
    dst[i + 1] = dst[i + 1] + detail;
    dst[i + 2] = dst[i + 2] + detail;
  }
}

/** Blur radius for clarity. It follows the image size, so a small preview matches the saved picture. */
export function clarityRadius(width: number, height: number): number {
  return Math.max(1, Math.round(Math.max(width, height) / 1200));
}

/** Box blur of the colour channels, clamped at the edges. Cost doesn't depend on `radius`. */
export function boxBlur(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): Uint8ClampedArray {
  const half = new Uint8ClampedArray(src.length);
  const out = new Uint8ClampedArray(src.length);
  blurLines(src, half, height, width, width * 4, 4, radius);
  blurLines(half, out, width, height, 4, width * 4, radius);
  return out;
}

function blurLines(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  lines: number,
  length: number,
  lineStride: number,
  stride: number,
  radius: number,
): void {
  const size = radius * 2 + 1;
  const last = length - 1;
  for (let line = 0; line < lines; line++) {
    for (let channel = 0; channel < 3; channel++) {
      const start = line * lineStride + channel;
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        sum += src[start + Math.min(last, Math.max(0, k)) * stride];
      }
      for (let i = 0; i < length; i++) {
        dst[start + i * stride] = sum / size;
        const enters = i + radius + 1;
        const leaves = i - radius;
        sum += src[start + (enters > last ? last : enters) * stride];
        sum -= src[start + (leaves < 0 ? 0 : leaves) * stride];
      }
    }
  }
}

/** Structural raster shape so tests can pass a plain object (some jsdom versions lack `ImageData`). */
export interface RasterImage {
  // ArrayBuffer-pinned so data is assignable to `new ImageData(...)`.
  readonly data: Uint8ClampedArray<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
}

/**
 * Apply every adjustment. `baseline` and `dst` may share a buffer unless clarity is
 * on. Pass `blurred` to reuse a blur of the same baseline.
 */
export function applyFinetuneToImageData(
  state: FinetuneState,
  baseline: RasterImage,
  dst: RasterImage,
  blurred?: Uint8ClampedArray,
): void {
  if (
    baseline.width !== dst.width ||
    baseline.height !== dst.height ||
    baseline.data.length !== dst.data.length
  ) {
    throw new Error('applyFinetuneToImageData: baseline/dst dimensions mismatch');
  }
  const lut = buildFinetuneLut(state);
  applyFinetuneLutAndSaturation(baseline.data, dst.data, lut, state);
  if (state.clarity === 0) return;
  const { data, width, height } = baseline;
  const reference = blurred ?? boxBlur(data, width, height, clarityRadius(width, height));
  applyClarity(dst.data, data, reference, state.clarity, lut);
}
