import { describe, expect, it } from 'vitest';
import {
  applyClarity,
  applyFinetuneLutAndSaturation,
  applyFinetuneToImageData,
  boxBlur,
  buildFinetuneLut,
} from './math.js';
import { DEFAULT_FINETUNE_STATE } from './state.js';

function makeRaster(width: number, height: number, fill: (x: number, y: number) => number[]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const [r, g, b, a] = fill(x, y);
      data[i] = r ?? 0;
      data[i + 1] = g ?? 0;
      data[i + 2] = b ?? 0;
      data[i + 3] = a ?? 255;
    }
  }
  return { data, width, height };
}

describe('buildFinetuneLut', () => {
  it('is the identity map when state is the default', () => {
    const lut = buildFinetuneLut(DEFAULT_FINETUNE_STATE);
    for (let v = 0; v < 256; v++) {
      expect(lut[v]).toBe(v);
    }
  });

  it('brightens monotonically as brightness increases', () => {
    const dim = buildFinetuneLut({ ...DEFAULT_FINETUNE_STATE, brightness: -50 });
    const bright = buildFinetuneLut({ ...DEFAULT_FINETUNE_STATE, brightness: 50 });
    for (let v = 64; v < 192; v++) {
      expect(dim[v]).toBeLessThan(v);
      expect(bright[v]).toBeGreaterThan(v);
    }
  });

  it('contrast +100 maps mid-gray to itself but pushes endpoints', () => {
    const lut = buildFinetuneLut({ ...DEFAULT_FINETUNE_STATE, contrast: 100 });
    expect(lut[128]).toBeGreaterThanOrEqual(127);
    expect(lut[128]).toBeLessThanOrEqual(129);
    expect(lut[64]).toBeLessThan(64);
    expect(lut[192]).toBeGreaterThan(192);
  });

  it('contrast -100 collapses every input to mid-gray', () => {
    const lut = buildFinetuneLut({ ...DEFAULT_FINETUNE_STATE, contrast: -100 });
    for (let v = 0; v < 256; v++) {
      expect(lut[v]).toBe(128);
    }
  });

  it('exposure scales the linear-ish slope', () => {
    const dimmer = buildFinetuneLut({ ...DEFAULT_FINETUNE_STATE, exposure: -100 });
    const brighter = buildFinetuneLut({ ...DEFAULT_FINETUNE_STATE, exposure: 100 });
    expect(dimmer[200]).toBeLessThan(200);
    expect(brighter[100]).toBeGreaterThan(100);
  });

  it('gamma +100 brightens midtones (smaller exponent)', () => {
    const lut = buildFinetuneLut({ ...DEFAULT_FINETUNE_STATE, gamma: 100 });
    expect(lut[128]).toBeGreaterThan(128);
  });

  it('gamma -100 darkens midtones (larger exponent)', () => {
    const lut = buildFinetuneLut({ ...DEFAULT_FINETUNE_STATE, gamma: -100 });
    expect(lut[128]).toBeLessThan(128);
  });
});

describe('applyFinetuneLutAndSaturation', () => {
  it('default state is the identity transform', () => {
    const src = new Uint8ClampedArray([12, 34, 56, 200]);
    const dst = new Uint8ClampedArray(4);
    const lut = buildFinetuneLut(DEFAULT_FINETUNE_STATE);
    applyFinetuneLutAndSaturation(src, dst, lut, DEFAULT_FINETUNE_STATE);
    expect(Array.from(dst)).toEqual([12, 34, 56, 200]);
  });

  it('saturation -100 collapses to per-pixel Rec. 709 luminance', () => {
    const src = new Uint8ClampedArray([200, 50, 30, 255]);
    const dst = new Uint8ClampedArray(4);
    const lut = buildFinetuneLut(DEFAULT_FINETUNE_STATE);
    applyFinetuneLutAndSaturation(src, dst, lut, {
      ...DEFAULT_FINETUNE_STATE,
      saturation: -100,
    });
    const expected = Math.round(0.2126 * 200 + 0.7152 * 50 + 0.0722 * 30);
    expect(dst[0]).toBe(expected);
    expect(dst[1]).toBe(expected);
    expect(dst[2]).toBe(expected);
    expect(dst[3]).toBe(255);
  });

  it('preserves alpha unchanged', () => {
    const src = new Uint8ClampedArray([10, 20, 30, 77]);
    const dst = new Uint8ClampedArray(4);
    const lut = buildFinetuneLut({ ...DEFAULT_FINETUNE_STATE, brightness: 50 });
    applyFinetuneLutAndSaturation(src, dst, lut, {
      ...DEFAULT_FINETUNE_STATE,
      brightness: 50,
    });
    expect(dst[3]).toBe(77);
  });

  it('throws when buffers have mismatched lengths', () => {
    expect(() =>
      applyFinetuneLutAndSaturation(
        new Uint8ClampedArray(8),
        new Uint8ClampedArray(4),
        new Uint8ClampedArray(256),
        DEFAULT_FINETUNE_STATE,
      ),
    ).toThrow();
  });
});

const grey = (...values: number[]): Uint8ClampedArray<ArrayBuffer> =>
  new Uint8ClampedArray(values.flatMap((v) => [v, v, v, 255]));

/** Leaves every tone as it is. */
const SAME_TONES = buildFinetuneLut(DEFAULT_FINETUNE_STATE);

describe('applyClarity', () => {
  it('is a no-op when clarity is zero', () => {
    const dst = grey(100);
    applyClarity(dst, grey(100), grey(80), 0, SAME_TONES);
    expect(Array.from(dst)).toEqual(Array.from(grey(100)));
  });

  it('pushes pixels away from their surroundings, or towards them when negative', () => {
    const sharper = grey(100);
    applyClarity(sharper, grey(100), grey(80), 50, SAME_TONES);
    expect(sharper[0]).toBeGreaterThan(100);
    const softer = grey(100);
    applyClarity(softer, grey(100), grey(80), -50, SAME_TONES);
    expect(softer[0]).toBeLessThan(100);
  });

  it('changes brightness only, never the tint', () => {
    const source = new Uint8ClampedArray([120, 90, 60, 255]);
    const dst = source.slice();
    applyClarity(dst, source, new Uint8ClampedArray([60, 90, 120, 255]), 50, SAME_TONES);
    expect((dst[0] ?? 0) - (dst[1] ?? 0)).toBe(30);
    expect((dst[1] ?? 0) - (dst[2] ?? 0)).toBe(30);
  });

  it('stays within 0 and 255', () => {
    const dst = grey(255, 0);
    applyClarity(dst, grey(255, 0), grey(100, 100), 100, SAME_TONES);
    expect(Array.from(dst)).toEqual(Array.from(grey(255, 0)));
  });
});

describe('boxBlur', () => {
  it('does not change a uniform image, edges included', () => {
    const src = grey(...Array.from({ length: 16 }, () => 100));
    const out = boxBlur(src, 4, 4, 2);
    for (let i = 0; i < out.length; i += 4)
      expect([out[i], out[i + 1], out[i + 2]]).toEqual([100, 100, 100]);
  });

  it('spreads a single bright pixel over its neighbours', () => {
    const values = Array.from({ length: 25 }, () => 0);
    values[12] = 255;
    const out = boxBlur(grey(...values), 5, 5, 1);
    expect(out[12 * 4]).toBeGreaterThan(20);
    expect(out[12 * 4]).toBeLessThan(40);
    expect(out[0]).toBe(0);
  });
});

describe('applyFinetuneToImageData', () => {
  it('softens an edge without turning it around when the contrast is low', () => {
    const edge = { data: grey(80, 80, 80, 180, 180, 180), width: 6, height: 1 };
    const out = { ...edge, data: edge.data.slice() };
    applyFinetuneToImageData({ ...DEFAULT_FINETUNE_STATE, contrast: -60, clarity: -80 }, edge, out);
    const shades = Array.from(out.data).filter((_, i) => i % 4 === 0);
    expect(shades).toEqual([...shades].sort((a, b) => a - b));
  });

  it('leaves flat areas alone when clarity is combined with brightness', () => {
    const flat = { data: grey(...Array.from({ length: 16 }, () => 100)), width: 4, height: 4 };
    const bright = { ...flat, data: flat.data.slice() };
    const both = { ...flat, data: flat.data.slice() };
    applyFinetuneToImageData({ ...DEFAULT_FINETUNE_STATE, brightness: 30 }, flat, bright);
    applyFinetuneToImageData(
      { ...DEFAULT_FINETUNE_STATE, brightness: 30, clarity: 100 },
      flat,
      both,
    );
    expect(Array.from(both.data)).toEqual(Array.from(bright.data));
  });

  it('default state leaves the image unchanged byte-for-byte', () => {
    const baseline = makeRaster(8, 8, (x, y) => [x * 16, y * 16, 0, 255]);
    const dst = makeRaster(8, 8, () => [0, 0, 0, 0]);
    applyFinetuneToImageData(DEFAULT_FINETUNE_STATE, baseline, dst);
    expect(Array.from(dst.data)).toEqual(Array.from(baseline.data));
  });

  it('brightness +50 increases every channel monotonically (excluding clamps)', () => {
    const baseline = makeRaster(4, 4, () => [80, 80, 80, 255]);
    const dst = makeRaster(4, 4, () => [0, 0, 0, 0]);
    applyFinetuneToImageData({ ...DEFAULT_FINETUNE_STATE, brightness: 50 }, baseline, dst);
    for (let i = 0; i < dst.data.length; i += 4) {
      expect(dst.data[i]).toBeGreaterThan(80);
    }
  });

  it('saturation -100 collapses to identical RGB per pixel (grayscale)', () => {
    const baseline = makeRaster(4, 4, (x, y) => [200 - y * 30, 50 + x * 30, 30, 255]);
    const dst = makeRaster(4, 4, () => [0, 0, 0, 0]);
    applyFinetuneToImageData({ ...DEFAULT_FINETUNE_STATE, saturation: -100 }, baseline, dst);
    for (let i = 0; i < dst.data.length; i += 4) {
      expect(dst.data[i]).toBe(dst.data[i + 1]);
      expect(dst.data[i + 1]).toBe(dst.data[i + 2]);
    }
  });

  it('clarity changes mid-tone pixel values when there is local contrast', () => {
    const baseline = makeRaster(8, 8, (x, y) => {
      const dark = (x + y) % 2 === 0;
      return dark ? [100, 100, 100, 255] : [160, 160, 160, 255];
    });
    const dstNoClarity = makeRaster(8, 8, () => [0, 0, 0, 0]);
    const dstClarity = makeRaster(8, 8, () => [0, 0, 0, 0]);
    applyFinetuneToImageData(DEFAULT_FINETUNE_STATE, baseline, dstNoClarity);
    applyFinetuneToImageData({ ...DEFAULT_FINETUNE_STATE, clarity: 50 }, baseline, dstClarity);
    expect(Array.from(dstNoClarity.data)).toEqual(Array.from(baseline.data));
    let differ = 0;
    for (let i = 0; i < dstClarity.data.length; i += 4) {
      if (dstClarity.data[i] !== baseline.data[i]) differ++;
    }
    expect(differ).toBeGreaterThan(8);
  });

  it('throws when baseline and dst dimensions differ', () => {
    const baseline = makeRaster(2, 2, () => [0, 0, 0, 255]);
    const dst = makeRaster(3, 3, () => [0, 0, 0, 255]);
    expect(() => applyFinetuneToImageData(DEFAULT_FINETUNE_STATE, baseline, dst)).toThrow();
  });
});
