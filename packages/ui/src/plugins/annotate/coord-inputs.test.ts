/**
 * Unit tests for the per-selection coordinate inputs. The row is store-free; the test exercises the field
 * geometry and the onShapeChanged emission path.
 */

import type {
  ArrowShape,
  EllipseShape,
  EmojiShape,
  RectShape,
  Shape,
  StickerShape,
  TextShape,
} from '@magicpages/kalotyp-core';
import { EMOJI_MAX_SIZE, STICKER_MIN_SIZE } from '@magicpages/kalotyp-core';
import { afterEach, describe, expect, it } from 'vitest';
import { applyCoordEdit, buildCoordInputs } from './coord-inputs.js';

const RECT: RectShape = {
  id: 'r',
  kind: 'rect',
  x: 100,
  y: 50,
  width: 200,
  height: 150,
  strokeColor: '#000',
  strokeWidth: 4,
  fillColor: null,
};

const ELLIPSE: EllipseShape = {
  id: 'e',
  kind: 'ellipse',
  x: 0,
  y: 0,
  width: 50,
  height: 50,
  strokeColor: '#000',
  strokeWidth: 4,
  fillColor: null,
};

const ARROW: ArrowShape = {
  id: 'a',
  kind: 'arrow',
  x1: 10,
  y1: 20,
  x2: 110,
  y2: 120,
  color: '#000',
  strokeWidth: 4,
};

const TEXT: TextShape = {
  id: 't',
  kind: 'text',
  x: 200,
  y: 80,
  text: 'hi',
  fontSize: 24,
  color: '#000',
  textAlign: 'center',
  fontFamily: 'system',
  fontWeight: 'normal',
  fontStyle: 'normal',
};

const EMOJI: EmojiShape = {
  id: 'em',
  kind: 'emoji',
  x: 40,
  y: 60,
  emoji: '😀',
  size: 96,
  rotation: 0,
};

describe('coord-inputs row (Phase 6.3 keyboard placement)', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('hides itself when no shape is selected', () => {
    const handle = buildCoordInputs({ onShapeChanged: () => {} });
    document.body.appendChild(handle.container);
    handle.updateForShape(null);
    expect(handle.container.hidden).toBe(true);
    expect(handle.container.children.length).toBe(0);
  });

  it.each([
    ['rect', RECT, ['Left (pixels)', 'Top (pixels)', 'Width (pixels)', 'Height (pixels)']],
    ['ellipse', ELLIPSE, ['Left (pixels)', 'Top (pixels)', 'Width (pixels)', 'Height (pixels)']],
    ['arrow', ARROW, ['Start X (pixels)', 'Start Y (pixels)', 'End X (pixels)', 'End Y (pixels)']],
    ['text', TEXT, ['X (pixels)', 'Y (pixels)']],
    ['emoji', EMOJI, ['X (pixels)', 'Y (pixels)', 'Size (pixels)', 'Angle (degrees)']],
  ] as const)('renders the right field set and labels for %s', (_kind, shape, expectedLabels) => {
    const handle = buildCoordInputs({ onShapeChanged: () => {} });
    document.body.appendChild(handle.container);
    handle.updateForShape(shape);
    expect(handle.container.hidden).toBe(false);
    const inputs = handle.container.querySelectorAll<HTMLInputElement>(
      '.kalotyp-annotate-coords-input',
    );
    expect(inputs.length).toBe(expectedLabels.length);
    const labels = Array.from(inputs).map((i) => i.getAttribute('aria-label'));
    expect(labels).toEqual([...expectedLabels]);
  });

  it('hides for freehand and highlight (pointer-only kinds)', () => {
    const handle = buildCoordInputs({ onShapeChanged: () => {} });
    document.body.appendChild(handle.container);
    handle.updateForShape({
      id: 'f',
      kind: 'freehand',
      points: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
      color: '#000',
      strokeWidth: 4,
    } as Shape);
    expect(handle.container.hidden).toBe(true);
  });

  it('emits onShapeChanged when an input commits', () => {
    const seen: Shape[] = [];
    const handle = buildCoordInputs({ onShapeChanged: (shape) => seen.push(shape) });
    document.body.appendChild(handle.container);
    handle.updateForShape(RECT);
    const widthInput = handle.container.querySelector<HTMLInputElement>(
      '.kalotyp-annotate-coords-input[data-field="width"]',
    );
    expect(widthInput).not.toBeNull();
    if (!widthInput) return;
    widthInput.value = '320';
    widthInput.dispatchEvent(new Event('change'));
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ id: 'r', kind: 'rect', width: 320 });
  });

  it('reflects external shape mutations into the inputs (pointer↔keyboard parity)', () => {
    const handle = buildCoordInputs({ onShapeChanged: () => {} });
    document.body.appendChild(handle.container);
    handle.updateForShape(RECT);
    handle.updateForShape({ ...RECT, x: 999, y: 888 });
    const xInput = handle.container.querySelector<HTMLInputElement>(
      '.kalotyp-annotate-coords-input[data-field="x"]',
    );
    const yInput = handle.container.querySelector<HTMLInputElement>(
      '.kalotyp-annotate-coords-input[data-field="y"]',
    );
    expect(xInput?.valueAsNumber).toBe(999);
    expect(yInput?.valueAsNumber).toBe(888);
  });

  it('does not overwrite a focused, partially-typed input', () => {
    const handle = buildCoordInputs({ onShapeChanged: () => {} });
    document.body.appendChild(handle.container);
    handle.updateForShape(RECT);
    const widthInput = handle.container.querySelector<HTMLInputElement>(
      '.kalotyp-annotate-coords-input[data-field="width"]',
    );
    if (!widthInput) throw new Error('widthInput missing');
    widthInput.focus();
    widthInput.value = '4'; // user mid-type
    handle.updateForShape({ ...RECT, width: 200 }); // store sync
    // The user's in-progress value survives the sync.
    expect(widthInput.value).toBe('4');
  });

  it('rebuilds the field set when the selection switches kinds', () => {
    const handle = buildCoordInputs({ onShapeChanged: () => {} });
    document.body.appendChild(handle.container);
    handle.updateForShape(RECT);
    expect(handle.container.querySelectorAll('.kalotyp-annotate-coords-input').length).toBe(4);
    handle.updateForShape(TEXT);
    expect(handle.container.querySelectorAll('.kalotyp-annotate-coords-input').length).toBe(2);
  });
});

function fieldOf(container: HTMLElement, id: string): HTMLInputElement {
  const input = container.querySelector<HTMLInputElement>(
    `.kalotyp-annotate-coords-input[data-field="${id}"]`,
  );
  if (!input) throw new Error(`${id} input missing`);
  return input;
}

describe('coord-inputs invalid and clamped values', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('restores the field from the shape when the input is not a number', () => {
    const seen: Shape[] = [];
    const handle = buildCoordInputs({ onShapeChanged: (shape) => seen.push(shape) });
    document.body.appendChild(handle.container);
    handle.updateForShape(RECT);
    const x = fieldOf(handle.container, 'x');
    x.focus();
    // A number input sanitises non-numeric text to an empty string.
    x.value = 'abc';
    expect(x.value).toBe('');
    x.dispatchEvent(new Event('change'));
    expect(seen).toHaveLength(0);
    expect(x.value).toBe('100');
  });

  it('restores a cleared field even while it has focus', () => {
    const handle = buildCoordInputs({ onShapeChanged: () => {} });
    document.body.appendChild(handle.container);
    handle.updateForShape(RECT);
    const width = fieldOf(handle.container, 'width');
    width.focus();
    width.value = '';
    width.dispatchEvent(new Event('change'));
    expect(width.value).toBe('200');
  });

  it('shows the clamped value when an emoji size is capped', () => {
    const seen: Shape[] = [];
    const handle = buildCoordInputs({ onShapeChanged: (shape) => seen.push(shape) });
    document.body.appendChild(handle.container);
    handle.updateForShape(EMOJI);
    const size = fieldOf(handle.container, 'size');
    size.focus();
    size.value = String(EMOJI_MAX_SIZE + 500);
    size.dispatchEvent(new Event('change'));
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ kind: 'emoji', size: EMOJI_MAX_SIZE });
    expect(size.value).toBe(String(EMOJI_MAX_SIZE));
  });

  it('shows the clamped value when an emoji size is already at the cap', () => {
    const seen: Shape[] = [];
    const handle = buildCoordInputs({ onShapeChanged: (shape) => seen.push(shape) });
    document.body.appendChild(handle.container);
    handle.updateForShape({ ...EMOJI, size: EMOJI_MAX_SIZE });
    const size = fieldOf(handle.container, 'size');
    size.value = String(EMOJI_MAX_SIZE + 500);
    size.dispatchEvent(new Event('change'));
    expect(size.value).toBe(String(EMOJI_MAX_SIZE));
  });
});

describe('coord-inputs Enter key', () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  function pressEnter(input: HTMLInputElement): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    input.dispatchEvent(event);
    return event;
  }

  it('applies the typed value on Enter without a change event and keeps focus', () => {
    const seen: Shape[] = [];
    const handle = buildCoordInputs({ onShapeChanged: (shape) => seen.push(shape) });
    document.body.appendChild(handle.container);
    handle.updateForShape(RECT);
    const x = fieldOf(handle.container, 'x');
    x.focus();
    x.value = '320';
    const event = pressEnter(x);
    expect(event.defaultPrevented).toBe(true);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ id: 'r', kind: 'rect', x: 320 });
    expect(document.activeElement).toBe(x);
    expect(x.value).toBe('320');
  });

  it('does not commit twice when the blur change follows Enter', () => {
    const seen: Shape[] = [];
    const handle = buildCoordInputs({ onShapeChanged: (shape) => seen.push(shape) });
    document.body.appendChild(handle.container);
    handle.updateForShape(RECT);
    const y = fieldOf(handle.container, 'y');
    y.focus();
    y.value = '75';
    pressEnter(y);
    y.dispatchEvent(new Event('change'));
    expect(seen).toHaveLength(1);
  });

  it('restores the field on Enter when the value is not a number', () => {
    const seen: Shape[] = [];
    const handle = buildCoordInputs({ onShapeChanged: (shape) => seen.push(shape) });
    document.body.appendChild(handle.container);
    handle.updateForShape(RECT);
    const x = fieldOf(handle.container, 'x');
    x.focus();
    x.value = '';
    pressEnter(x);
    expect(seen).toHaveLength(0);
    expect(x.value).toBe('100');
  });

  it('ignores other keys', () => {
    const seen: Shape[] = [];
    const handle = buildCoordInputs({ onShapeChanged: (shape) => seen.push(shape) });
    document.body.appendChild(handle.container);
    handle.updateForShape(RECT);
    const x = fieldOf(handle.container, 'x');
    x.value = '320';
    const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
    x.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(seen).toHaveLength(0);
  });
});

describe('applyCoordEdit', () => {
  it('applies the edit to the matching shape kind', () => {
    expect(applyCoordEdit(RECT, { kind: 'rect', x: 1, y: 2, width: 3, height: 4 })).toMatchObject({
      kind: 'rect',
      x: 1,
      y: 2,
      width: 3,
      height: 4,
      // Other fields preserved.
      strokeColor: RECT.strokeColor,
    });
  });

  it('returns the original shape when the edit kind does not match', () => {
    expect(applyCoordEdit(RECT, { kind: 'arrow', x1: 0, y1: 0, x2: 0, y2: 0 })).toBe(RECT);
  });

  it('applies x/y/size/rotation to an emoji shape', () => {
    expect(
      applyCoordEdit(EMOJI, { kind: 'emoji', x: 5, y: 6, size: 120, rotation: 45 }),
    ).toMatchObject({ kind: 'emoji', x: 5, y: 6, size: 120, rotation: 45, emoji: '😀' });
  });

  it('floors an emoji size edit at the minimum so it never collapses', () => {
    const next = applyCoordEdit(EMOJI, {
      kind: 'emoji',
      x: 5,
      y: 6,
      size: 0,
      rotation: 0,
    }) as EmojiShape;
    expect(next.size).toBeGreaterThan(0);
  });

  it('caps an emoji size edit at EMOJI_MAX_SIZE so it stays crisp', () => {
    const next = applyCoordEdit(EMOJI, {
      kind: 'emoji',
      x: 5,
      y: 6,
      size: 9999,
      rotation: 0,
    }) as EmojiShape;
    expect(next.size).toBe(EMOJI_MAX_SIZE);
  });

  it('wraps an out-of-range emoji angle into [0, 360)', () => {
    const next = applyCoordEdit(EMOJI, {
      kind: 'emoji',
      x: 5,
      y: 6,
      size: 96,
      rotation: 400,
    }) as EmojiShape;
    expect(next.rotation).toBe(40);
  });

  it('keeps a sticker undistorted: a width edit rescales the height', () => {
    const sticker: StickerShape = {
      id: 's',
      kind: 'sticker',
      x: 0,
      y: 0,
      width: 200,
      height: 50,
      src: 'data:image/svg+xml,',
      label: 'AI modified',
      rotation: 0,
    };
    expect(
      applyCoordEdit(sticker, { kind: 'sticker', x: 7, y: 8, width: 100, rotation: -90 }),
    ).toMatchObject({ x: 7, y: 8, width: 100, height: 25, rotation: 270 });
  });

  it('clamps a too-small sticker width without squashing the aspect ratio', () => {
    const wide: StickerShape = {
      id: 's',
      kind: 'sticker',
      x: 0,
      y: 0,
      width: 400,
      height: 100,
      src: 'data:image/svg+xml,',
      label: 'AI generated',
      rotation: 0,
    };
    const shrunk = applyCoordEdit(wide, { kind: 'sticker', x: 0, y: 0, width: 1, rotation: 0 });
    expect(shrunk).toMatchObject({ width: 4 * STICKER_MIN_SIZE, height: STICKER_MIN_SIZE });
    const regrown = applyCoordEdit(shrunk, {
      kind: 'sticker',
      x: 0,
      y: 0,
      width: 400,
      rotation: 0,
    });
    expect(regrown).toMatchObject({ width: 400, height: 100 });
  });

  it('keeps a sticker ratio across width edits that do not divide evenly', () => {
    const wide: StickerShape = {
      id: 's',
      kind: 'sticker',
      x: 0,
      y: 0,
      width: 400,
      height: 100,
      src: 'data:image/svg+xml,',
      label: 'AI generated',
      rotation: 0,
    };
    const edit = (shape: StickerShape, width: number): StickerShape => {
      const next = applyCoordEdit(shape, { kind: 'sticker', x: 0, y: 0, width, rotation: 0 });
      if (next.kind !== 'sticker') throw new Error('expected a sticker');
      return next;
    };
    const narrow = edit(wide, 34);
    expect(narrow.height).toBeCloseTo(8.5);
    const back = edit(narrow, 400);
    expect(back.width).toBe(400);
    expect(back.height).toBeCloseTo(100);
  });
});
