/**
 * Per-axis scale factors. `lockAspect` makes the editor keep `scaleX === scaleY`.
 * Output pixels are computed at bake time as `round(upstream * scale)`,
 * kept within the size limits.
 */
export interface ResizeState {
  readonly scaleX: number;
  readonly scaleY: number;
  readonly lockAspect: boolean;
}

export const MAX_DIMENSION = 8000;
export const MIN_DIMENSION = 1;

export function initialResizeState(): ResizeState {
  return { scaleX: 1, scaleY: 1, lockAspect: true };
}

export function isResizeNoOp(state: ResizeState): boolean {
  return Math.abs(state.scaleX - 1) < 1e-9 && Math.abs(state.scaleY - 1) < 1e-9;
}

/** Largest side allowed: 8000 px, or more when the picture is already larger. */
function maxSide(side: number): number {
  return Math.max(MAX_DIMENSION, side);
}

/** The largest scale that keeps both sides within the limit. */
function maxScale({ width, height }: { readonly width: number; readonly height: number }): number {
  return Math.min(maxSide(width) / width, maxSide(height) / height);
}

/** Whole output size for a picture. A locked ratio holds even at the size limit. */
export function resolveOutputSize(
  state: ResizeState,
  upstream: { readonly width: number; readonly height: number },
): { width: number; height: number } {
  const locked = state.lockAspect && state.scaleX === state.scaleY;
  const limit = locked ? maxScale(upstream) : Number.POSITIVE_INFINITY;
  return {
    width: clampInt(upstream.width * Math.min(state.scaleX, limit), upstream.width),
    height: clampInt(upstream.height * Math.min(state.scaleY, limit), upstream.height),
  };
}

/** Set width via a pixel value; with `lockAspect` the vertical scale follows. */
export function setWidthPx(
  state: ResizeState,
  widthPx: number,
  upstream: { readonly width: number; readonly height: number },
): ResizeState {
  if (upstream.width <= 0) return state;
  const scale = clampInt(widthPx, upstream.width) / upstream.width;
  if (!state.lockAspect) return { ...state, scaleX: scale };
  const both = Math.min(scale, maxScale(upstream));
  return { ...state, scaleX: both, scaleY: both };
}

export function setHeightPx(
  state: ResizeState,
  heightPx: number,
  upstream: { readonly width: number; readonly height: number },
): ResizeState {
  if (upstream.height <= 0) return state;
  const scale = clampInt(heightPx, upstream.height) / upstream.height;
  if (!state.lockAspect) return { ...state, scaleY: scale };
  const both = Math.min(scale, maxScale(upstream));
  return { ...state, scaleX: both, scaleY: both };
}

/** Uniform percentage change; always touches both axes regardless of `lockAspect`. */
export function setPercent(
  state: ResizeState,
  percent: number,
  upstream: { readonly width: number; readonly height: number },
): ResizeState {
  const scale = Math.min(clampScaleForPercent(percent / 100), maxScale(upstream));
  return { ...state, scaleX: scale, scaleY: scale };
}

export function setLockAspect(
  state: ResizeState,
  locked: boolean,
  upstream: { readonly width: number; readonly height: number },
): ResizeState {
  if (state.lockAspect === locked) return state;
  if (!locked) return { ...state, lockAspect: false };
  // Average the two scales so neither axis arbitrarily wins on lock.
  const merged = Math.min((state.scaleX + state.scaleY) / 2, maxScale(upstream));
  return { scaleX: merged, scaleY: merged, lockAspect: true };
}

/** Percent display value; when axes differ, returns the larger scale. */
export function effectivePercent(state: ResizeState): number {
  const max = Math.max(state.scaleX, state.scaleY);
  return Math.round(max * 1000) / 10;
}

/** A whole number of pixels within the limits for a side that starts at `upstream`. */
function clampInt(n: number, upstream: number): number {
  if (!Number.isFinite(n)) return MIN_DIMENSION;
  return Math.max(MIN_DIMENSION, Math.min(Math.trunc(maxSide(upstream)), Math.round(n)));
}

function clampScaleForPercent(scale: number): number {
  if (!Number.isFinite(scale) || scale <= 0) return 0.01;
  return Math.max(0.01, Math.min(scale, MAX_DIMENSION));
}
