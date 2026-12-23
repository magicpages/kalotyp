/**
 * Where a committed flip goes in the edit chain.
 *
 * The chain records tools in the order the user left their tabs. Appending a
 * flip after a sticker, emoji or text mirrors that artwork too, so a label
 * reads backwards (#58). Instead the flip moves left past the tools it
 * commutes with, each of which is mirrored to match, and lands in front of
 * the first entry holding such shapes. Their positions still mirror; their
 * artwork stays readable. The saved image is otherwise identical to an
 * appended flip.
 */

import {
  type AnnotateState,
  type CropState,
  cssFontString,
  type FlipState,
  mirrorRedactRegions,
  mirrorShape,
  normalizeTextShape,
  type RedactState,
  type RotateState,
  type Shape,
  type SourceImage,
  type TextShape,
  type UtilityId,
} from '@magicpages/kalotyp-core';

export interface ImageSize {
  readonly width: number;
  readonly height: number;
}

/** One committed tool: its state and the size of the image it was applied to. */
export interface ChainEntry {
  readonly id: UtilityId;
  readonly state: object;
  readonly inputSize: ImageSize;
}

/** Rendered width of one line of a text shape, in image pixels. */
export type MeasureLine = (line: string, shape: TextShape) => number;

/** Replays chain entries on an image. */
export type RunEntries = (
  entries: readonly ChainEntry[],
  source: SourceImage,
) => Promise<SourceImage>;

type Axis = 'horizontal' | 'vertical';

const READABLE_KINDS: ReadonlySet<Shape['kind']> = new Set(['text', 'emoji', 'sticker']);

export function isFlipState(state: object): state is FlipState {
  return (
    'horizontal' in state &&
    typeof state.horizontal === 'boolean' &&
    'vertical' in state &&
    typeof state.vertical === 'boolean'
  );
}

/**
 * Index to insert a committed flip at so text, emoji and stickers stay
 * readable, or -1 when no entry the flip can reach holds any (append as usual).
 */
export function readableFlipIndex(chain: readonly ChainEntry[]): number {
  let start = chain.length;
  while (start > 0 && commutesWithFlip(chain[start - 1]?.id)) start -= 1;
  for (let i = start; i < chain.length; i++) {
    const entry = chain[i];
    if (entry && holdsReadableShapes(entry)) return i;
  }
  return -1;
}

/** `chain` with `flip` inserted at `index` and every later entry mirrored to match. */
export function insertFlip(
  chain: readonly ChainEntry[],
  index: number,
  flip: FlipState,
  measureLine?: MeasureLine,
): ChainEntry[] {
  const at = chain[index];
  if (!at) throw new RangeError(`No chain entry at ${index}`);
  const axes: Axis[] = [];
  if (flip.horizontal) axes.push('horizontal');
  if (flip.vertical) axes.push('vertical');
  const mirrored = chain.slice(index).map((entry) => {
    let state = entry.state;
    for (const axis of axes)
      state = mirrorState(entry.id, state, axis, entry.inputSize, measureLine);
    return { ...entry, state };
  });
  return [
    ...chain.slice(0, index),
    { id: 'flip', state: flip, inputSize: at.inputSize },
    ...mirrored,
  ];
}

/**
 * The chain after committing `state` from the Flip tab, when the flip has to
 * move in front of text, emoji or stickers. `null` means append it as usual.
 */
export function chainWithReadableFlip(
  chain: readonly ChainEntry[],
  state: object,
  measureLine?: MeasureLine,
): ChainEntry[] | null {
  if (!isFlipState(state)) return null;
  const index = readableFlipIndex(chain);
  return index < 0 ? null : insertFlip(chain, index, state, measureLine);
}

/**
 * Preview for the Flip tab: the image a commit of each flip state produces.
 * Resolves `null` when the flip would simply be appended, so the tab's own
 * mirrored drawing is accurate. Replays the entries in front of the flip once.
 */
export function createFlipPreview(
  chain: readonly ChainEntry[],
  source: SourceImage,
  run: RunEntries,
  measureLine?: MeasureLine,
): (state: object) => Promise<SourceImage | null> {
  const snapshot = chain.slice();
  const index = readableFlipIndex(snapshot);
  let base: Promise<SourceImage> | undefined;
  return async (state) => {
    if (index < 0 || !isFlipState(state) || (!state.horizontal && !state.vertical)) return null;
    base ??= run(snapshot.slice(0, index), source);
    const rewritten = insertFlip(snapshot, index, state, measureLine);
    return run(rewritten.slice(index), await base);
  };
}

/** Real text widths from a 2D canvas, or `undefined` where there is none (jsdom). */
export function canvasMeasureLine(): MeasureLine | undefined {
  if (typeof OffscreenCanvas === 'undefined') return undefined;
  const ctx = new OffscreenCanvas(1, 1).getContext('2d');
  if (!ctx) return undefined;
  return (line, shape) => {
    ctx.font = cssFontString(normalizeTextShape(shape));
    return ctx.measureText(line).width;
  };
}

function commutesWithFlip(id: UtilityId | undefined): boolean {
  switch (id) {
    case 'flip':
    case 'finetune':
    case 'filter':
    case 'resize':
    case 'crop':
    case 'rotate':
    case 'redact':
    case 'annotate':
    case 'sticker':
      return true;
    default:
      // Frame borders can be asymmetric, so a flip can't move past one.
      return false;
  }
}

function holdsReadableShapes(entry: ChainEntry): boolean {
  if (entry.id !== 'annotate' && entry.id !== 'sticker') return false;
  const shapes = (entry.state as Partial<AnnotateState>).shapes; // annotate and sticker entries hold AnnotateState
  return Array.isArray(shapes) && shapes.some((shape) => READABLE_KINDS.has(shape.kind));
}

/** State that, applied before a flip, gives the image `state` gives after it. */
function mirrorState(
  id: UtilityId,
  state: object,
  axis: Axis,
  size: ImageSize,
  measureLine: MeasureLine | undefined,
): object {
  // Each cast below reads the state shape of the plugin named by `id`; the
  // chain only ever pairs an id with its own plugin's state.
  switch (id) {
    case 'annotate':
    case 'sticker': {
      const s = state as AnnotateState;
      return { ...s, shapes: s.shapes.map((shape) => mirrorShape(shape, axis, size, measureLine)) };
    }
    case 'redact':
      return mirrorRedactRegions(state as RedactState, axis, size);
    case 'crop': {
      const s = state as CropState;
      const rect =
        axis === 'horizontal'
          ? { ...s.rect, x: size.width - s.rect.x - s.rect.width }
          : { ...s.rect, y: size.height - s.rect.y - s.rect.height };
      return { ...s, rect };
    }
    case 'rotate': {
      // A mirror reverses the turn direction: flip ∘ rotate(a) = rotate(-a) ∘ flip.
      const s = state as RotateState;
      const quarterTurns = ((4 - s.quarterTurns) % 4) as RotateState['quarterTurns']; // 0..3 stays 0..3
      return { ...s, quarterTurns, freeAngle: s.freeAngle === 0 ? 0 : -s.freeAngle };
    }
    default:
      return state;
  }
}
