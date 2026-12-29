import { describe, expect, it } from 'vitest';
import { computeThumbnailDims, THUMBNAIL_MAX_HEIGHT, THUMBNAIL_MAX_WIDTH } from './thumbnails.js';

describe('computeThumbnailDims', () => {
  const MAX = { width: THUMBNAIL_MAX_WIDTH, height: THUMBNAIL_MAX_HEIGHT };

  it('fills the box for a source of the same shape', () => {
    expect(computeThumbnailDims({ width: MAX.width * 50, height: MAX.height * 50 })).toEqual(MAX);
  });

  it('is limited by height for a portrait source', () => {
    const dims = computeThumbnailDims({ width: 1000, height: 2000 });
    expect(dims).toEqual({ width: MAX.height / 2, height: MAX.height });
  });

  it('is limited by width for an ultra-wide source', () => {
    const dims = computeThumbnailDims({ width: 4000, height: 1000 });
    expect(dims).toEqual({ width: MAX.width, height: MAX.width / 4 });
  });

  it('falls back to the full box for a source without a size', () => {
    expect(computeThumbnailDims({ width: 0, height: 0 })).toEqual(MAX);
    expect(computeThumbnailDims({ width: 0, height: 100 })).toEqual(MAX);
  });

  it('never returns dimensions smaller than 1', () => {
    const dims = computeThumbnailDims({ width: 1_000_000, height: 1 });
    expect(dims.width).toBeGreaterThanOrEqual(1);
    expect(dims.height).toBeGreaterThanOrEqual(1);
  });
});
