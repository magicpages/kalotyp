import {
  createStore,
  EMOJI_MAX_SIZE,
  EMOJI_MIN_SIZE,
  type EmojiShape,
  initialAnnotateState,
  type RectShape,
  STICKER_MIN_SIZE,
  type StickerShape,
  type TextShape,
} from '@magicpages/kalotyp-core';
import { describe, expect, it } from 'vitest';
import { applyHandleDrag, buildSelectionLayer, emojiRotationFromPointer } from './selection.js';

function makeText(overrides: Partial<TextShape> = {}): TextShape {
  return {
    id: 't',
    kind: 'text',
    x: 100,
    y: 100,
    text: 'hello world',
    fontSize: 20,
    color: '#000',
    textAlign: 'left',
    fontFamily: 'system',
    fontWeight: 'normal',
    fontStyle: 'normal',
    ...overrides,
  };
}

describe('applyHandleDrag — text is not handle-resizable', () => {
  it('leaves a text shape unchanged for every handle (size is panel-driven)', () => {
    const text = makeText();
    for (const dir of ['l', 'r', 't', 'b', 'tl', 'tr', 'bl', 'br'] as const) {
      expect(applyHandleDrag(text, dir, { x: 500, y: 400 })).toBe(text);
    }
  });
});

describe('applyHandleDrag — rect still resizes', () => {
  const rect: RectShape = {
    id: 'r',
    kind: 'rect',
    x: 100,
    y: 100,
    width: 100,
    height: 50,
    strokeColor: '#000',
    strokeWidth: 2,
    fillColor: null,
  };

  it('drags the right edge to widen the rect', () => {
    const next = applyHandleDrag(rect, 'r', { x: 260, y: 0 }) as RectShape;
    expect(next.width).toBe(160);
    expect(next.x).toBe(100);
  });
});

describe('applyHandleDrag — emoji resizes uniformly from the corners', () => {
  const emoji: EmojiShape = {
    id: 'e',
    kind: 'emoji',
    x: 100,
    y: 100,
    emoji: '😀',
    size: 80,
    rotation: 0,
  };

  it('drags br: top-left stays anchored, size = larger axis delta', () => {
    const next = applyHandleDrag(emoji, 'br', { x: 240, y: 220 }) as EmojiShape;
    // dx = 140, dy = 120 → size 140; anchor (100,100) unchanged.
    expect(next).toMatchObject({ x: 100, y: 100, size: 140 });
  });

  it('drags tl: bottom-right stays anchored, the box re-derives x/y', () => {
    const next = applyHandleDrag(emoji, 'tl', { x: 110, y: 130 }) as EmojiShape;
    // right=180, bottom=180; dx=70, dy=50 → size 70; x=180-70, y=180-70.
    expect(next).toMatchObject({ x: 110, y: 110, size: 70 });
  });

  it('floors at EMOJI_MIN_SIZE so the sticker never collapses', () => {
    const next = applyHandleDrag(emoji, 'br', { x: 101, y: 101 }) as EmojiShape;
    expect(next.size).toBe(EMOJI_MIN_SIZE);
    expect(next).toMatchObject({ x: 100, y: 100 });
  });

  it('caps at EMOJI_MAX_SIZE so the OS-font glyph never upscales (stays crisp)', () => {
    // Drag the corner far past the strike size — the box stops growing at the cap.
    const next = applyHandleDrag(emoji, 'br', { x: 2000, y: 2000 }) as EmojiShape;
    expect(next.size).toBe(EMOJI_MAX_SIZE);
    expect(next).toMatchObject({ x: 100, y: 100 });
  });

  it('ignores edge handles (only corners are shown for emoji)', () => {
    for (const dir of ['l', 'r', 't', 'b'] as const) {
      expect(applyHandleDrag(emoji, dir, { x: 300, y: 300 })).toBe(emoji);
    }
  });
});

describe('applyHandleDrag: stickers resize from the corners without distorting', () => {
  // 4:1 pill, like the EU "AI generated" label.
  const sticker: StickerShape = {
    id: 's',
    kind: 'sticker',
    x: 100,
    y: 100,
    width: 200,
    height: 50,
    src: 'data:image/svg+xml,',
    label: 'AI generated',
    rotation: 0,
  };

  it('drags br: top-left stays put, scale follows the projection onto the diagonal', () => {
    // v = (300, 60), diagonal (200, 50): 63000 / 42500 ≈ 1.482 → 296.5 × 74.1.
    const next = applyHandleDrag(sticker, 'br', { x: 400, y: 160 }) as StickerShape;
    expect(next).toMatchObject({ x: 100, y: 100 });
    expect(next.width).toBeCloseTo((200 * 63000) / 42500);
    expect(next.width / next.height).toBeCloseTo(4, 9);
  });

  it('drags tl: bottom-right stays put', () => {
    // right=300, bottom=150; v = (-100, -40), diagonal (-200, -50): 22000 / 42500 ≈ 0.518.
    const next = applyHandleDrag(sticker, 'tl', { x: 200, y: 110 }) as StickerShape;
    expect(next.width).toBeCloseTo((200 * 22000) / 42500);
    expect(next.width / next.height).toBeCloseTo(4, 9);
    expect(next.x + next.width).toBeCloseTo(300);
    expect(next.y + next.height).toBeCloseTo(150);
  });

  it('keeps the exact ratio across many small drags', () => {
    let shape = sticker;
    for (let i = 0; i < 50; i++) {
      const pointer = { x: shape.x + shape.width + (i % 2 ? 7 : -5), y: shape.y + shape.height };
      shape = applyHandleDrag(shape, 'br', pointer) as StickerShape;
    }
    expect(shape.width / shape.height).toBeCloseTo(4, 9);
  });

  it('floors the shorter side at STICKER_MIN_SIZE, keeping the ratio', () => {
    const next = applyHandleDrag(sticker, 'br', { x: 0, y: 0 }) as StickerShape;
    expect(next.height).toBe(STICKER_MIN_SIZE);
    expect(next.width).toBe(STICKER_MIN_SIZE * 4);
  });

  it('ignores edge handles', () => {
    for (const dir of ['l', 'r', 't', 'b'] as const) {
      expect(applyHandleDrag(sticker, dir, { x: 300, y: 300 })).toBe(sticker);
    }
  });
});

describe('emojiRotationFromPointer', () => {
  const center = { x: 100, y: 100 };

  it('is 0° when the pointer is directly above the centre', () => {
    expect(emojiRotationFromPointer(center, { x: 100, y: 20 })).toBe(0);
  });

  it('is 90° to the right, 180° below, 270° to the left', () => {
    expect(emojiRotationFromPointer(center, { x: 180, y: 100 })).toBe(90);
    expect(emojiRotationFromPointer(center, { x: 100, y: 180 })).toBe(180);
    expect(emojiRotationFromPointer(center, { x: 20, y: 100 })).toBe(270);
  });
});

function anchorWorld(
  shape: { x: number; y: number; rotation: number },
  width: number,
  height: number,
  corner: 'tl' | 'br',
): { x: number; y: number } {
  // Rotate the unrotated corner about the box centre, by hand (clockwise, y down).
  const cx = shape.x + width / 2;
  const cy = shape.y + height / 2;
  const ox = corner === 'tl' ? -width / 2 : width / 2;
  const oy = corner === 'tl' ? -height / 2 : height / 2;
  const theta = (shape.rotation * Math.PI) / 180;
  return {
    x: cx + ox * Math.cos(theta) - oy * Math.sin(theta),
    y: cy + ox * Math.sin(theta) + oy * Math.cos(theta),
  };
}

describe('selection handles follow the shape rotation', () => {
  const wide: StickerShape = {
    id: 's',
    kind: 'sticker',
    x: 100,
    y: 100,
    width: 400,
    height: 80,
    src: 'data:image/svg+xml,',
    label: 'AI generated',
    rotation: 90,
  };

  it('places the br handle at the rotated box corner', () => {
    const host = document.createElement('div');
    const viewport = { displayRect: { x: 10, y: 20, width: 500, height: 500 }, scale: 0.5 };
    const store = createStore(initialAnnotateState({ imageSize: { width: 1000, height: 1000 } }));
    const layer = buildSelectionLayer({
      host,
      stageElement: host,
      toolContext: {
        store,
        toImageSpace: (p) => ({ x: p.clientX, y: p.clientY }),
        setLiveShape: () => {},
        commit: () => {},
      },
      getViewport: () => viewport,
    });
    layer.update(wide, viewport);
    const br = host.querySelector<HTMLElement>('[data-direction="br"]');
    // Centre (300, 140); br offset (200, 40) rotated 90° CW is (-40, 200), so image (260, 340).
    expect(br?.style.left).toBe(`${10 + 260 * 0.5}px`);
    expect(br?.style.top).toBe(`${20 + 340 * 0.5}px`);
    layer.destroy();
  });

  it('keeps the tl corner fixed on screen while dragging br of a rotated sticker', () => {
    const before = anchorWorld(wide, wide.width, wide.height, 'tl');
    // tl sits at (340, -60); the rotated diagonal is (-80, 400), so 1.5x lands at (220, 540).
    const next = applyHandleDrag(wide, 'br', { x: 220, y: 540 }) as StickerShape;
    expect(next.width).toBe(600);
    expect(next.height).toBe(120);
    const after = anchorWorld(next, next.width, next.height, 'tl');
    expect(Math.abs(after.x - before.x)).toBeLessThan(1);
    expect(Math.abs(after.y - before.y)).toBeLessThan(1);
  });

  it('keeps the br corner fixed while dragging tl of a rotated emoji', () => {
    const emoji: EmojiShape = {
      id: 'e',
      kind: 'emoji',
      x: 100,
      y: 100,
      emoji: '😀',
      size: 80,
      rotation: 90,
    };
    const before = anchorWorld(emoji, emoji.size, emoji.size, 'br');
    // Centre (140, 140): tl lands at (180, 100), br at (100, 180). The pointer 120px
    // from br along the rotated diagonal gives a side of 120.
    const next = applyHandleDrag(emoji, 'tl', { x: 220, y: 60 }) as EmojiShape;
    expect(next.size).toBe(120);
    const after = anchorWorld(next, next.size, next.size, 'br');
    expect(Math.abs(after.x - before.x)).toBeLessThan(1);
    expect(Math.abs(after.y - before.y)).toBeLessThan(1);
  });
});

describe('sticker corner drag on a wide label tracks the pointer', () => {
  const label: StickerShape = {
    id: 's',
    kind: 'sticker',
    x: 100,
    y: 100,
    width: 400,
    height: 80,
    src: 'data:image/svg+xml,',
    label: 'AI generated',
    rotation: 0,
  };

  it('does not overshoot when the pointer moves a little vertically', () => {
    // Anchor (100,100) + (420, 90): projection onto the (400, 80) diagonal is ~1.053.
    const next = applyHandleDrag(label, 'br', { x: 520, y: 190 }) as StickerShape;
    expect(next.width).toBeCloseTo(421.15, 1);
    expect(next.width).toBeLessThan(500);
    expect(next.width / next.height).toBeCloseTo(5, 1);
    expect(next).toMatchObject({ x: 100, y: 100 });
  });
});
