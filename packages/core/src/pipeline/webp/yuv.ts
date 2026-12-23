/**
 * Convert unpremultiplied RGBA pixels to an I420 buffer (a Y plane, then
 * quarter-size U and V planes) in limited-range BT.601.
 *
 * WebP decoders read VP8 with the BT.601 matrix (RFC 6386 §9.2). Handing the
 * encoder a canvas instead lets the browser pick the matrix, and Chromium
 * picks BT.709, which shifts every colour after decoding. Converting here
 * keeps the colours exact. The coefficients are BT.601 in 16.16 fixed point.
 *
 * Chroma averages each 2x2 block weighted by alpha, so fully transparent
 * pixels (stored as black) don't darken the colour of the visible edge next
 * to them.
 */
export function rgbaToI420(pixels: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const chromaWidth = (width + 1) >> 1;
  const chromaHeight = (height + 1) >> 1;
  const lumaSize = width * height;
  const chromaSize = chromaWidth * chromaHeight;
  const out = new Uint8Array(lumaSize + 2 * chromaSize);

  for (let i = 0; i < lumaSize; i += 1) {
    const r = pixels[i * 4] ?? 0;
    const g = pixels[i * 4 + 1] ?? 0;
    const b = pixels[i * 4 + 2] ?? 0;
    out[i] = (16839 * r + 33059 * g + 6420 * b + HALF + (16 << 16)) >> 16;
  }

  for (let cy = 0; cy < chromaHeight; cy += 1) {
    for (let cx = 0; cx < chromaWidth; cx += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let weight = 0;
      let plainR = 0;
      let plainG = 0;
      let plainB = 0;
      let count = 0;
      for (let dy = 0; dy < 2; dy += 1) {
        const y = 2 * cy + dy;
        if (y >= height) continue;
        for (let dx = 0; dx < 2; dx += 1) {
          const x = 2 * cx + dx;
          if (x >= width) continue;
          const p = (y * width + x) * 4;
          const a = pixels[p + 3] ?? 255;
          const pr = pixels[p] ?? 0;
          const pg = pixels[p + 1] ?? 0;
          const pb = pixels[p + 2] ?? 0;
          r += pr * a;
          g += pg * a;
          b += pb * a;
          weight += a;
          plainR += pr;
          plainG += pg;
          plainB += pb;
          count += 1;
        }
      }
      // A block with no visible pixel falls back to the plain average.
      const mr = weight > 0 ? r / weight : plainR / count;
      const mg = weight > 0 ? g / weight : plainG / count;
      const mb = weight > 0 ? b / weight : plainB / count;
      const c = cy * chromaWidth + cx;
      out[lumaSize + c] = clampByte(
        (-9719 * mr - 19081 * mg + 28800 * mb + HALF + (128 << 16)) / 65536,
      );
      out[lumaSize + chromaSize + c] = clampByte(
        (28800 * mr - 24116 * mg - 4684 * mb + HALF + (128 << 16)) / 65536,
      );
    }
  }
  return out;
}

/** The alpha channel in scan order, or null when every pixel is opaque. */
export function alphaPlane(pixels: Uint8ClampedArray): Uint8Array | null {
  let opaque = true;
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] !== 255) {
      opaque = false;
      break;
    }
  }
  if (opaque) return null;
  const alpha = new Uint8Array(pixels.length >> 2);
  for (let i = 0; i < alpha.length; i += 1) alpha[i] = pixels[i * 4 + 3] ?? 255;
  return alpha;
}

const HALF = 1 << 15;

function clampByte(value: number): number {
  return Math.min(255, Math.max(0, Math.floor(value)));
}
