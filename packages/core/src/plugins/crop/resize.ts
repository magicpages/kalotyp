import { clampRectInside, type Point, type Rect } from '../../geometry/rect.js';
import { type AspectAnchor, applyAspectRatio } from './aspect-ratio.js';

export type CornerHandle = 'tl' | 'tr' | 'bl' | 'br';
export type EdgeHandle = 't' | 'r' | 'b' | 'l';
export type HandleDirection = CornerHandle | EdgeHandle;

export interface ResizeOptions {
  /** Image-space bounds the rect must stay inside. */
  readonly bounds: Rect;
  /** Aspect ratio to enforce, or `undefined` for free crop. */
  readonly aspectRatio?: number;
  /** Minimum size on either axis, in image-space units. Defaults to 1. */
  readonly minSize?: number;
}

/**
 * Resize a rect from one of its eight handles to `target`. Opposite
 * corner/edge anchors; result clamped to `bounds` and reshaped to
 * `aspectRatio` (anchored at the same opposite corner) when supplied.
 */
export function resizeRectFromHandle(
  rect: Rect,
  handle: HandleDirection,
  target: Point,
  options: ResizeOptions,
): Rect {
  const { bounds } = options;
  // Past the edge of the picture the side stops there, and doesn't push the others.
  const pointer = {
    x: Math.min(Math.max(target.x, bounds.x), bounds.x + bounds.width),
    y: Math.min(Math.max(target.y, bounds.y), bounds.y + bounds.height),
  };
  const minSize = options.minSize ?? 1;
  const left = rect.x;
  const top = rect.y;
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;

  // Pointer may swap sides (drag through the anchor); recompute from anchor + live edge.
  let newLeft = left;
  let newTop = top;
  let newRight = right;
  let newBottom = bottom;

  if (handle === 'tl' || handle === 'l' || handle === 'bl') {
    newLeft = pointer.x;
  }
  if (handle === 'tr' || handle === 'r' || handle === 'br') {
    newRight = pointer.x;
  }
  if (handle === 'tl' || handle === 't' || handle === 'tr') {
    newTop = pointer.y;
  }
  if (handle === 'bl' || handle === 'b' || handle === 'br') {
    newBottom = pointer.y;
  }

  if (handle === 'l' || handle === 'r') {
    newTop = top;
    newBottom = bottom;
  }
  if (handle === 't' || handle === 'b') {
    newLeft = left;
    newRight = right;
  }

  let nx = Math.min(newLeft, newRight);
  let ny = Math.min(newTop, newBottom);
  let nw = Math.abs(newRight - newLeft);
  let nh = Math.abs(newBottom - newTop);

  if (nw < minSize) {
    nw = minSize;
    if (handle === 'tl' || handle === 'l' || handle === 'bl') {
      nx = right - minSize;
    } else if (handle === 'tr' || handle === 'r' || handle === 'br') {
      nx = left;
    }
  }
  if (nh < minSize) {
    nh = minSize;
    if (handle === 'tl' || handle === 't' || handle === 'tr') {
      ny = bottom - minSize;
    } else if (handle === 'bl' || handle === 'b' || handle === 'br') {
      ny = top;
    }
  }

  let resized: Rect = { x: nx, y: ny, width: nw, height: nh };
  resized = clampRectInside(resized, bounds);

  if (options.aspectRatio !== undefined && options.aspectRatio > 0) {
    if (handle === 'l' || handle === 'r' || handle === 't' || handle === 'b') {
      return resizeEdgeWithRatio(rect, resized, handle, options.aspectRatio, bounds);
    }
    const fixed = {
      x: handle === 'tl' || handle === 'bl' ? right : left,
      y: handle === 'tl' || handle === 'tr' ? bottom : top,
    };
    resized = applyAspectRatio(resized, options.aspectRatio, cornerAt(resized, fixed), bounds);
  }

  return resized;
}

/** The dragged side sets the size and the opposite one stays; the others move evenly, as far as the bounds allow. */
function resizeEdgeWithRatio(
  before: Rect,
  dragged: Rect,
  handle: EdgeHandle,
  ratio: number,
  bounds: Rect,
): Rect {
  const cx = before.x + before.width / 2;
  const cy = before.y + before.height / 2;
  if (handle === 'l' || handle === 'r') {
    const room = 2 * Math.min(cy - bounds.y, bounds.y + bounds.height - cy);
    const height = Math.min(dragged.width / ratio, room);
    const width = height * ratio;
    const fixed = handle === 'l' ? before.x + before.width : before.x;
    const x = dragged.x < fixed ? fixed - width : fixed;
    return { x, y: cy - height / 2, width, height };
  }
  const room = 2 * Math.min(cx - bounds.x, bounds.x + bounds.width - cx);
  const width = Math.min(dragged.height * ratio, room);
  const height = width / ratio;
  const fixed = handle === 't' ? before.y + before.height : before.y;
  const y = dragged.y < fixed ? fixed - height : fixed;
  return { x: cx - width / 2, y, width, height };
}

/** Which corner of `rect` sits on the fixed point. It changes once the drag goes past that point. */
function cornerAt(rect: Rect, fixed: Point): AspectAnchor {
  if (rect.y < fixed.y) return rect.x < fixed.x ? 'br' : 'bl';
  return rect.x < fixed.x ? 'tr' : 'tl';
}
