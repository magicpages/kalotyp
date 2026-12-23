import { describe, expect, it } from 'vitest';
import { pickShape } from './hit-test.js';
import {
  createCenteredSticker,
  mirrorShape,
  rotateShape,
  STICKER_MIN_SIZE,
  type StickerShape,
  translateShape,
} from './state.js';

const PILL = { src: 'data:image/svg+xml,', label: 'AI generated', width: 1387, height: 269 };

function makeSticker(overrides: Partial<StickerShape> = {}): StickerShape {
  return {
    id: 's',
    kind: 'sticker',
    x: 100,
    y: 50,
    width: 200,
    height: 40,
    src: PILL.src,
    label: PILL.label,
    rotation: 0,
    ...overrides,
  };
}

describe('createCenteredSticker', () => {
  it('centres the asset with its long side at 30% of the short image edge, keeping the ratio', () => {
    const shape = createCenteredSticker(PILL, {
      imageSize: { width: 1600, height: 900 },
      id: 's_1',
    });
    expect(shape.width).toBe(270);
    expect(shape.height).toBeCloseTo((269 * 270) / 1387);
    expect(shape.x).toBe(Math.round((1600 - shape.width) / 2));
    expect(shape.y).toBe(Math.round((900 - shape.height) / 2));
    expect(shape).toMatchObject({ id: 's_1', kind: 'sticker', rotation: 0, label: 'AI generated' });
  });

  it('grows a thin asset so its short side reaches STICKER_MIN_SIZE, keeping the ratio', () => {
    const banner = { ...PILL, width: 1000, height: 100 };
    const shape = createCenteredSticker(banner, {
      imageSize: { width: 60, height: 40 },
      id: 's_1',
    });
    expect(shape.height).toBeCloseTo(STICKER_MIN_SIZE);
    expect(shape.width).toBeCloseTo(10 * STICKER_MIN_SIZE);
  });
});

describe('sticker transforms', () => {
  it('translates the box', () => {
    expect(translateShape(makeSticker(), 5, -5)).toMatchObject({ x: 105, y: 45 });
  });

  it('mirrors the box without flipping the artwork, reversing the spin', () => {
    const dims = { width: 1000, height: 500 };
    expect(mirrorShape(makeSticker({ rotation: 30 }), 'horizontal', dims)).toMatchObject({
      x: 700,
      y: 50,
      rotation: 330,
    });
    // Upright stays upright after a vertical flip, so a label stays readable.
    expect(mirrorShape(makeSticker({ rotation: 30 }), 'vertical', dims)).toMatchObject({
      x: 100,
      y: 410,
      rotation: 330,
    });
  });

  it('rotates a non-square box about its centre, keeping its own width and height', () => {
    // Centre (200, 70) in a 1000×500 image; a 90° CW turn maps it to (500-70, 200).
    const turned = rotateShape(makeSticker(), 1, { width: 1000, height: 500 });
    expect(turned).toMatchObject({ x: 330, y: 180, width: 200, height: 40, rotation: 90 });
  });
});

describe('sticker hit-testing', () => {
  it('follows the rotated artwork, not its axis-aligned bounds', () => {
    // Upright 200×40 box centred at (200, 70); rotated 90° it stands 40 wide, 200 tall.
    const upright = makeSticker();
    const standing = makeSticker({ rotation: 90 });
    const inUprightOnly = { x: 280, y: 70 };
    const inStandingOnly = { x: 200, y: 150 };
    expect(pickShape([upright], inUprightOnly)?.id).toBe('s');
    expect(pickShape([standing], inUprightOnly)).toBeUndefined();
    expect(pickShape([standing], inStandingOnly)?.id).toBe('s');
  });
});
