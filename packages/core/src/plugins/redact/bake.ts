import { createBakeCanvas, getBakeContext2D } from '../../canvas/bake-canvas.js';
import type { Rect, Size } from '../../geometry/rect.js';
import type { SourceImage } from '../utility.js';
import { normaliseRegionExtent, type RedactMode, type RedactRegion } from './state.js';

export interface RedactBakeInput {
  readonly regions: ReadonlyArray<RedactRegion>;
}

/** Paint every redaction region onto a copy of `source` in creation order. */
export async function bakeRedact(
  state: RedactBakeInput,
  source: SourceImage,
): Promise<SourceImage> {
  if (state.regions.length === 0) return source;

  const bake = createBakeCanvas(source.width, source.height);
  const ctx = getBakeContext2D(bake);

  ctx.drawImage(source.bitmap, 0, 0, source.width, source.height);

  // Pixelate/blur read from the post-source canvas, so overlapping
  // earlier regions are redacted again — "redact wins".
  for (const region of state.regions) paintRegion(ctx, bake.canvas, region, source);

  return {
    bitmap: bake.canvas,
    width: source.width,
    height: source.height,
    mimeType: source.mimeType,
  };
}

/**
 * Paint a single redaction region. `canvas` is the one behind `ctx`, holding the
 * image at `scale`. The grid comes from image pixels, so a scaled-down preview
 * hides exactly as much as the saved picture.
 */
export function paintRegion(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  canvas: HTMLCanvasElement | OffscreenCanvas,
  region: RedactRegion,
  image: Size,
  scale = 1,
): void {
  const area = redactedArea(region, image);
  if (!area) return;
  const x = area.x * scale;
  const y = area.y * scale;
  const w = area.width * scale;
  const h = area.height * scale;
  const grid = redactionGrid(region.mode, area);
  const small = grid && averaged(canvas, { x, y, width: w, height: h }, grid);

  ctx.save();
  // Without this the original shows through wherever the average is transparent.
  ctx.clearRect(x, y, w, h);
  if (small && grid) {
    ctx.imageSmoothingEnabled = region.mode === 'blur';
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, grid.width, grid.height, x, y, w, h);
  } else {
    ctx.fillStyle = region.color;
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

/** The part of a region inside the image, grown to whole pixels so no edge is left half covered. */
export function redactedArea(region: Rect, image: Size): Rect | null {
  const { x, y, width, height } = normaliseRegionExtent(region);
  const left = Math.max(0, Math.floor(x));
  const top = Math.max(0, Math.floor(y));
  const right = Math.min(image.width, Math.ceil(x + width));
  const bottom = Math.min(image.height, Math.ceil(y + height));
  if (right <= left || bottom <= top) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Fewest image pixels averaged into one, or a tiny area would come out as it was. */
const MIN_CELL = 16;

/**
 * How few colours an area is averaged down to. Relative to the area, not a
 * fixed pixel size alone: a fixed blur leaves text readable on a large photo.
 */
export function redactionGrid(mode: RedactMode, area: Size): Size | null {
  if (mode === 'solid') return null;
  const longer = Math.max(area.width, area.height);
  const shorter = Math.min(area.width, area.height);
  const relative =
    mode === 'blur'
      ? Math.max(longer / 16, shorter / 4)
      : longer / Math.max(4, Math.round(8 * Math.min(1, longer / 240)));
  const cell = Math.max(MIN_CELL, relative);
  return {
    width: Math.max(1, Math.round(area.width / cell)),
    height: Math.max(1, Math.round(area.height / cell)),
  };
}

/** Halve until the grid is reached: browsers pick single pixels when shrinking a lot at once. */
function averaged(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  from: Rect,
  grid: Size,
): HTMLCanvasElement | OffscreenCanvas | null {
  let step = 1;
  while (grid.width * step * 2 < from.width || grid.height * step * 2 < from.height) step *= 2;
  let source = canvas;
  let rect = from;
  for (; step >= 1; step /= 2) {
    const width = grid.width * step;
    const height = grid.height * step;
    const next = createSmallCanvas(width, height);
    if (!next) return null;
    next.ctx.imageSmoothingEnabled = true;
    next.ctx.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, width, height);
    source = next.canvas;
    rect = { x: 0, y: 0, width, height };
  }
  return source;
}

interface SmallCanvas {
  readonly canvas: HTMLCanvasElement | OffscreenCanvas;
  readonly ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
}

/** Small intermediate canvas; prefers OffscreenCanvas, falls back to detached `<canvas>`. */
function createSmallCanvas(width: number, height: number): SmallCanvas | null {
  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      const offscreen = new OffscreenCanvas(width, height);
      const ctx = offscreen.getContext('2d');
      if (ctx) return { canvas: offscreen, ctx };
    } catch {
      // Some engines throw on zero-size construction.
    }
  }
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}
