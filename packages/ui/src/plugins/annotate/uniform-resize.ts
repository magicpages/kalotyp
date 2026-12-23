/**
 * Corner geometry for the uniformly scaled annotate shapes (emoji and
 * stickers). Both carry a `rotation` (degrees, clockwise) about their box
 * centre, while `boundingBoxOf` returns the unrotated box. Everything here
 * therefore works in two frames: image space (what the pointer reports and
 * what the handles are drawn in) and the shape's local frame (the box with the
 * rotation undone about its original centre).
 */

import {
  EMOJI_MAX_SIZE,
  EMOJI_MIN_SIZE,
  type EmojiShape,
  type Rect,
  type SelectionHandle,
  STICKER_MIN_SIZE,
  type StickerShape,
} from '@magicpages/kalotyp-core';

interface Vec {
  readonly x: number;
  readonly y: number;
}

type CornerHandle = 'tl' | 'tr' | 'bl' | 'br';

/** Rotate `v` clockwise (screen space, y down) by `degrees` about the origin. */
function rotateVector(v: Vec, degrees: number): Vec {
  const theta = (degrees * Math.PI) / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  return { x: v.x * cos - v.y * sin, y: v.x * sin + v.y * cos };
}

function rotateAbout(point: Vec, center: Vec, degrees: number): Vec {
  const r = rotateVector({ x: point.x - center.x, y: point.y - center.y }, degrees);
  return { x: center.x + r.x, y: center.y + r.y };
}

function isCorner(direction: SelectionHandle): direction is CornerHandle {
  return direction === 'tl' || direction === 'tr' || direction === 'bl' || direction === 'br';
}

/** Image-space positions of the four box corners after rotating about the box centre. */
export function rotatedCornerPositions(box: Rect, rotation: number): Record<CornerHandle, Vec> {
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  return {
    tl: rotateAbout({ x: box.x, y: box.y }, center, rotation),
    tr: rotateAbout({ x: right, y: box.y }, center, rotation),
    bl: rotateAbout({ x: box.x, y: bottom }, center, rotation),
    br: rotateAbout({ x: right, y: bottom }, center, rotation),
  };
}

interface CornerDrag {
  /** Sign (+1/-1) of the dragged corner along each local axis, relative to the centre. */
  readonly dragSignX: number;
  readonly dragSignY: number;
  /** Pointer minus the anchor corner, in the shape's unrotated local frame. */
  readonly local: Vec;
  /** Image-space position of the anchor corner; it must not move during the drag. */
  readonly anchorWorld: Vec;
}

function cornerDrag(box: Rect, rotation: number, direction: CornerHandle, image: Vec): CornerDrag {
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const dragSignX = direction === 'tr' || direction === 'br' ? 1 : -1;
  const dragSignY = direction === 'bl' || direction === 'br' ? 1 : -1;
  const anchorLocal = {
    x: center.x - (dragSignX * box.width) / 2,
    y: center.y - (dragSignY * box.height) / 2,
  };
  const pointerLocal = rotateAbout(image, center, -rotation);
  return {
    dragSignX,
    dragSignY,
    local: { x: pointerLocal.x - anchorLocal.x, y: pointerLocal.y - anchorLocal.y },
    anchorWorld: rotateAbout(anchorLocal, center, rotation),
  };
}

/**
 * Top-left of a `width` x `height` box rotated by `rotation` about its own
 * centre, positioned so the corner opposite the drag stays on `anchorWorld`.
 */
function anchoredOrigin(drag: CornerDrag, width: number, height: number, rotation: number): Vec {
  // Centre to anchor corner in the new box's local frame, then into image space.
  const offset = rotateVector(
    { x: (-drag.dragSignX * width) / 2, y: (-drag.dragSignY * height) / 2 },
    rotation,
  );
  return {
    x: drag.anchorWorld.x - offset.x - width / 2,
    y: drag.anchorWorld.y - offset.y - height / 2,
  };
}

/**
 * Uniform corner resize for an emoji. The opposite corner stays fixed on
 * screen and the side follows the larger local pointer delta, clamped to the
 * emoji size range. Edge handles are hidden for emoji and no-op here.
 */
export function resizeEmojiFromCorner(
  shape: EmojiShape,
  direction: SelectionHandle,
  image: Vec,
): EmojiShape {
  if (!isCorner(direction)) return shape;
  const box = { x: shape.x, y: shape.y, width: shape.size, height: shape.size };
  const drag = cornerDrag(box, shape.rotation, direction, image);
  const dx = drag.dragSignX * drag.local.x;
  const dy = drag.dragSignY * drag.local.y;
  // Clamp to [MIN, MAX]: the upper bound keeps the OS-font glyph within its
  // native bitmap strike so it stays crisp rather than upscaled (see #31).
  const size = Math.min(EMOJI_MAX_SIZE, Math.max(EMOJI_MIN_SIZE, Math.round(Math.max(dx, dy))));
  const origin = anchoredOrigin(drag, size, size, shape.rotation);
  return { ...shape, x: origin.x, y: origin.y, size };
}

/**
 * Aspect-locked corner resize for a sticker. The anchor-to-pointer vector is
 * projected onto the box diagonal, so the dragged corner tracks the pointer
 * for any drag direction and a narrow strip never overshoots. The opposite
 * corner stays fixed on screen. Edge handles are hidden for stickers and
 * no-op here.
 */
export function resizeStickerFromCorner(
  shape: StickerShape,
  direction: SelectionHandle,
  image: Vec,
): StickerShape {
  if (!isCorner(direction)) return shape;
  const box = { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
  const drag = cornerDrag(box, shape.rotation, direction, image);
  const diagX = drag.dragSignX * shape.width;
  const diagY = drag.dragSignY * shape.height;
  const projected = (drag.local.x * diagX + drag.local.y * diagY) / (diagX * diagX + diagY * diagY);
  const minScale = STICKER_MIN_SIZE / Math.min(shape.width, shape.height);
  const scale = Math.max(minScale, projected);
  // Unrounded on purpose: rounding each step would drift the aspect ratio.
  const width = shape.width * scale;
  const height = shape.height * scale;
  const origin = anchoredOrigin(drag, width, height, shape.rotation);
  return { ...shape, x: origin.x, y: origin.y, width, height };
}
