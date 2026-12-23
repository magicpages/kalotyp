import { describe, expect, it } from 'vitest';
import { encodeAlphaLossless, lz77Prefix } from './alpha-lossless.js';
import { BitWriter } from './bit-writer.js';
import { BitReader, decodeAlphaLossless, readPrefixedValue } from './test-decoder.js';

function roundTrip(alpha: Uint8Array, width: number, height: number): Uint8Array {
  return decodeAlphaLossless(encodeAlphaLossless(alpha), width, height);
}

function seededNoise(length: number, seed: number): Uint8Array {
  const out = new Uint8Array(length);
  let state = seed;
  for (let i = 0; i < length; i += 1) {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    out[i] = state >>> 24;
  }
  return out;
}

describe('encodeAlphaLossless', () => {
  it('round-trips noise that uses every literal value', () => {
    const alpha = seededNoise(97 * 61, 7);
    expect(roundTrip(alpha, 97, 61)).toEqual(alpha);
  });

  it('round-trips a fully transparent plane', () => {
    const alpha = new Uint8Array(40 * 30);
    expect(roundTrip(alpha, 40, 30)).toEqual(alpha);
  });

  it('splits runs longer than the 4096-pixel copy limit', () => {
    const alpha = new Uint8Array(300 * 200).fill(255);
    alpha[0] = 0;
    expect(roundTrip(alpha, 300, 200)).toEqual(alpha);
  });

  it('round-trips a single pixel', () => {
    const alpha = Uint8Array.of(128);
    expect(roundTrip(alpha, 1, 1)).toEqual(alpha);
  });

  it('round-trips runs of every length around the copy threshold', () => {
    const values: number[] = [];
    for (let run = 1; run <= 12; run += 1) {
      for (let i = 0; i < run; i += 1) values.push(run % 2 === 0 ? 255 : run * 10);
    }
    const alpha = Uint8Array.from(values);
    expect(roundTrip(alpha, alpha.length, 1)).toEqual(alpha);
  });

  it('round-trips a soft-edged mask (anti-aliased circle)', () => {
    const width = 64;
    const height = 48;
    const alpha = new Uint8Array(width * height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const distance = Math.hypot(x - 32, y - 24);
        alpha[y * width + x] = Math.round(255 * Math.min(1, Math.max(0, 18 - distance)));
      }
    }
    expect(roundTrip(alpha, width, height)).toEqual(alpha);
  });

  it('compresses a mostly opaque plane far below one byte per pixel', () => {
    const alpha = new Uint8Array(1000 * 1000).fill(255);
    alpha.fill(0, 0, 1000);
    expect(encodeAlphaLossless(alpha).length).toBeLessThan(1000);
  });
});

describe('lz77Prefix', () => {
  it('splits 4096 into prefix 23 with ten extra bits', () => {
    expect(lz77Prefix(4096)).toEqual({ prefix: 23, extraBits: 10, extraValue: 1023 });
  });

  it('uses the first extra-bit prefix for 5', () => {
    expect(lz77Prefix(5)).toEqual({ prefix: 4, extraBits: 1, extraValue: 0 });
  });

  it('inverts the decoder formula for every copy length', () => {
    for (let value = 1; value <= 4096; value += 1) {
      const { prefix, extraBits, extraValue } = lz77Prefix(value);
      const writer = new BitWriter(4);
      writer.write(extraValue, extraBits);
      expect(readPrefixedValue(new BitReader(writer.finish()), prefix)).toBe(value);
    }
  });
});
