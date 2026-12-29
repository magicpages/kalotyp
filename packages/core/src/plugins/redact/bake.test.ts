import { describe, expect, it } from 'vitest';
import type { SourceImage } from '../utility.js';
import { bakeRedact, redactedArea, redactionGrid } from './bake.js';

// jsdom has no canvas; `redact.spec.ts` checks the saved pixels.
describe('bakeRedact', () => {
  it('returns the source unchanged when no regions exist', async () => {
    const fakeBitmap = {} as unknown as SourceImage['bitmap'];
    const source: SourceImage = {
      bitmap: fakeBitmap,
      width: 200,
      height: 200,
      mimeType: 'image/png',
    };
    const baked = await bakeRedact({ regions: [] }, source);
    expect(baked).toBe(source);
  });
});

describe('redactedArea', () => {
  const image = { width: 100, height: 80 };

  it('grows to whole pixels', () => {
    expect(redactedArea({ x: 10.6, y: 10.2, width: 5, height: 5.5 }, image)).toEqual({
      x: 10,
      y: 10,
      width: 6,
      height: 6,
    });
  });

  it('keeps to the image when a region hangs over its edge', () => {
    expect(redactedArea({ x: -30, y: 60, width: 60, height: 60 }, image)).toEqual({
      x: 0,
      y: 60,
      width: 30,
      height: 20,
    });
  });

  it('accepts a region dragged up and to the left', () => {
    expect(redactedArea({ x: 20, y: 20, width: -10, height: -10 }, image)).toEqual({
      x: 10,
      y: 10,
      width: 10,
      height: 10,
    });
  });

  it('is null outside the image', () => {
    expect(redactedArea({ x: 120, y: 0, width: 10, height: 10 }, image)).toBeNull();
  });
});

describe('redactionGrid', () => {
  it('blurs a line of text to the same few cells at any image size', () => {
    expect(redactionGrid('blur', { width: 1900, height: 400 })).toEqual({ width: 16, height: 3 });
    expect(redactionGrid('blur', { width: 3800, height: 800 })).toEqual({ width: 16, height: 3 });
  });

  it.each(['blur', 'pixelate'] as const)('%s never keeps the pixels of a tiny area', (mode) => {
    expect(redactionGrid(mode, { width: 4, height: 4 })).toEqual({ width: 1, height: 1 });
    expect(redactionGrid(mode, { width: 16, height: 4 })).toEqual({ width: 1, height: 1 });
    expect(redactionGrid(mode, { width: 48, height: 16 })).toEqual({ width: 3, height: 1 });
  });

  it('never needs a grid for solid fill', () => {
    expect(redactionGrid('solid', { width: 10, height: 10 })).toBeNull();
  });
});
