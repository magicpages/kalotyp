import { describe, expect, it } from 'vitest';
import { alphaPlane, rgbaToI420 } from './yuv.js';

function solid(width: number, height: number, rgba: readonly number[]): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set(rgba, i);
  return pixels;
}

describe('rgbaToI420', () => {
  it('maps black and white to the limited-range ends with neutral chroma', () => {
    const black = rgbaToI420(solid(2, 2, [0, 0, 0, 255]), 2, 2);
    const white = rgbaToI420(solid(2, 2, [255, 255, 255, 255]), 2, 2);
    expect([...black]).toEqual([16, 16, 16, 16, 128, 128]);
    expect([...white]).toEqual([235, 235, 235, 235, 128, 128]);
  });

  it('uses the BT.601 matrix for saturated red', () => {
    // BT.601 limited range: Y 82, U 90, V 240. BT.709 would give Y 63.
    expect([...rgbaToI420(solid(2, 2, [255, 0, 0, 255]), 2, 2)]).toEqual([82, 82, 82, 82, 90, 240]);
  });

  it('sizes chroma planes by rounding odd dimensions up', () => {
    const out = rgbaToI420(solid(3, 5, [10, 20, 30, 255]), 3, 5);
    expect(out.length).toBe(15 + 2 * (2 * 3));
  });

  it('ignores transparent pixels when averaging chroma', () => {
    const pixels = new Uint8ClampedArray(2 * 2 * 4);
    pixels.set([255, 0, 0, 255], 0);
    // The other three pixels are transparent black.
    const out = rgbaToI420(pixels, 2, 2);
    expect([out[4], out[5]]).toEqual([90, 240]);
  });
});

describe('alphaPlane', () => {
  it('returns null for an opaque image', () => {
    expect(alphaPlane(solid(4, 4, [1, 2, 3, 255]))).toBeNull();
  });

  it('extracts alpha in scan order once any pixel is translucent', () => {
    const pixels = solid(3, 1, [0, 0, 0, 255]);
    pixels[7] = 128;
    expect(alphaPlane(pixels)).toEqual(Uint8Array.of(255, 128, 255));
  });
});
