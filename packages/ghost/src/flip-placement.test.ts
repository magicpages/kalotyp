import type {
  AnnotateState,
  CropState,
  RotateState,
  Shape,
  SourceImage,
  StickerShape,
} from '@magicpages/kalotyp-core';
import { describe, expect, it, vi } from 'vitest';
import {
  type ChainEntry,
  chainWithReadableFlip,
  createFlipPreview,
  readableFlipIndex,
} from './flip-placement.js';

const SIZE = { width: 1000, height: 500 };

const label: StickerShape = {
  id: 's_1',
  kind: 'sticker',
  x: 100,
  y: 50,
  width: 200,
  height: 40,
  src: 'data:image/png;base64,',
  label: 'AI generated',
  rotation: 0,
};

function annotate(shapes: Shape[], id: 'annotate' | 'sticker' = 'sticker'): ChainEntry {
  const state: AnnotateState = {
    shapes,
    selectedId: null,
    activeTool: 'select',
  } as unknown as AnnotateState; // only `shapes` matters to the placement
  return { id, state, inputSize: SIZE };
}

function crop(rect: CropState['rect']): ChainEntry {
  const state = { rect, imageSize: SIZE } as unknown as CropState; // presets etc. are irrelevant
  return { id: 'crop', state, inputSize: SIZE };
}

function rotate(state: RotateState): ChainEntry {
  return { id: 'rotate', state, inputSize: SIZE };
}

const finetune: ChainEntry = {
  id: 'finetune',
  state: { brightness: 10 },
  inputSize: SIZE,
};

const frame: ChainEntry = { id: 'frame', state: { presetId: 'polaroid' }, inputSize: SIZE };

describe('readableFlipIndex', () => {
  it('puts the flip in front of the first entry with a sticker, emoji or text', () => {
    expect(
      readableFlipIndex([crop({ x: 0, y: 0, width: 500, height: 500 }), annotate([label])]),
    ).toBe(1);
    expect(readableFlipIndex([annotate([label]), finetune])).toBe(0);
  });

  it('appends when no reachable entry holds readable shapes', () => {
    const box: Shape = {
      id: 'r_1',
      kind: 'rect',
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      strokeColor: '#000',
      strokeWidth: 2,
      fillColor: null,
    };
    expect(readableFlipIndex([annotate([box], 'annotate')])).toBe(-1);
    // A frame can be asymmetric, so the flip can't move past it.
    expect(readableFlipIndex([annotate([label]), frame])).toBe(-1);
    expect(readableFlipIndex([])).toBe(-1);
  });
});

describe('chainWithReadableFlip', () => {
  it('mirrors the sticker position but keeps the artwork upright and unmirrored', () => {
    const chain = chainWithReadableFlip([annotate([label])], { horizontal: true, vertical: false });
    expect(chain?.map((entry) => entry.id)).toEqual(['flip', 'sticker']);
    const moved = (chain?.[1]?.state as AnnotateState).shapes[0];
    expect(moved).toMatchObject({ x: 1000 - 100 - 200, y: 50, width: 200, rotation: 0 });
  });

  it('mirrors the tools the flip moves past so the image matches an appended flip', () => {
    const chain = chainWithReadableFlip(
      [
        annotate([label]),
        crop({ x: 100, y: 0, width: 300, height: 500 }),
        rotate({ quarterTurns: 1, freeAngle: 5 }),
      ],
      { horizontal: true, vertical: false },
    );
    expect(chain?.map((entry) => entry.id)).toEqual(['flip', 'sticker', 'crop', 'rotate']);
    expect((chain?.[2]?.state as CropState).rect).toEqual({
      x: 600,
      y: 0,
      width: 300,
      height: 500,
    });
    expect(chain?.[3]?.state).toEqual({ quarterTurns: 3, freeAngle: -5 });
  });

  it('leaves a rotation alone when both axes flip (a 180° turn commutes with it)', () => {
    const chain = chainWithReadableFlip(
      [annotate([label]), rotate({ quarterTurns: 1, freeAngle: 5 })],
      {
        horizontal: true,
        vertical: true,
      },
    );
    expect(chain?.[2]?.state).toEqual({ quarterTurns: 1, freeAngle: 5 });
  });

  it('returns null when the flip should simply be appended', () => {
    expect(chainWithReadableFlip([finetune], { horizontal: true, vertical: false })).toBeNull();
  });
});

describe('createFlipPreview', () => {
  const image = (name: string): SourceImage =>
    ({
      bitmap: { name },
      width: 1000,
      height: 500,
      mimeType: 'image/png',
    }) as unknown as SourceImage; // the stub runner never draws

  it('replays the entries in front of the flip once, then the flip and what follows', async () => {
    const run = vi.fn(async (entries: readonly ChainEntry[], source: SourceImage) =>
      image(
        `${(source.bitmap as unknown as { name: string }).name}+${entries.map((e) => e.id).join(',')}`,
      ),
    );
    const preview = createFlipPreview([finetune, annotate([label])], image('source'), run);

    const horizontal = await preview({ horizontal: true, vertical: false });
    await preview({ horizontal: false, vertical: true });

    expect((horizontal?.bitmap as unknown as { name: string }).name).toBe(
      'source+finetune+flip,sticker',
    );
    expect(run.mock.calls.filter(([entries]) => entries[0]?.id === 'finetune')).toHaveLength(1);
  });

  it('resolves null when mirroring the working image is already accurate', async () => {
    const run = vi.fn();
    const withSticker = createFlipPreview([annotate([label])], image('source'), run);
    expect(await withSticker({ horizontal: false, vertical: false })).toBeNull();
    const plain = createFlipPreview([finetune], image('source'), run);
    expect(await plain({ horizontal: true, vertical: false })).toBeNull();
    expect(run).not.toHaveBeenCalled();
  });
});
