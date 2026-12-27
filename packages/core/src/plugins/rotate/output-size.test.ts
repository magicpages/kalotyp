import { describe, expect, it } from 'vitest';
import { rotatedOutputSize } from './output-size.js';

const source = { width: 4000, height: 3000 };

describe('rotatedOutputSize', () => {
  it('keeps the size when nothing is rotated', () => {
    expect(rotatedOutputSize(source, { quarterTurns: 0, freeAngle: 0 })).toEqual(source);
  });

  it('swaps the sides on odd quarter turns', () => {
    expect(rotatedOutputSize(source, { quarterTurns: 3, freeAngle: 0 })).toEqual({
      width: 3000,
      height: 4000,
    });
  });

  it('stays portrait when a quarter-turned landscape image is straightened', () => {
    const upright = rotatedOutputSize(source, { quarterTurns: 0, freeAngle: 5 });
    const turned = rotatedOutputSize(source, { quarterTurns: 1, freeAngle: 5 });
    expect(turned).toEqual({ width: upright.height, height: upright.width });
    expect(turned.height).toBeGreaterThan(turned.width);
  });
});
