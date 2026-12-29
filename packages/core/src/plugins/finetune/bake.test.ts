import { afterEach, describe, expect, it, vi } from 'vitest';
import * as bakeCanvas from '../../canvas/bake-canvas.js';
import type { SourceImage } from '../utility.js';
import { bakeFinetune } from './bake.js';
import { buildFinetuneLut } from './math.js';
import { DEFAULT_FINETUNE_STATE, setFinetune } from './state.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('bakeFinetune', () => {
  it('returns the source unchanged when state is the default', async () => {
    const fakeBitmap = {} as unknown as SourceImage['bitmap'];
    const source: SourceImage = {
      bitmap: fakeBitmap,
      width: 64,
      height: 48,
      mimeType: 'image/png',
    };
    const result = await bakeFinetune(DEFAULT_FINETUNE_STATE, source);
    expect(result).toBe(source);
  });

  it('returns the source unchanged when state collapses back to default', async () => {
    const fakeBitmap = {} as unknown as SourceImage['bitmap'];
    const source: SourceImage = {
      bitmap: fakeBitmap,
      width: 32,
      height: 32,
      mimeType: 'image/jpeg',
    };
    let state = setFinetune(DEFAULT_FINETUNE_STATE, 'brightness', 25);
    state = setFinetune(state, 'brightness', 0);
    const result = await bakeFinetune(state, source);
    expect(result).toBe(source);
  });

  it('adjusts every row of a big picture in its place, and lets the page react in between', async () => {
    const [width, height] = [2000, 2500];
    const saved = new Uint8Array(height);
    // A picture whose rows are grey 0, 1, 2, … read and written through a fake canvas.
    const fakeCanvas = () => {
      let top = 0;
      const ctx = {
        clearRect: () => {},
        drawImage: (_bitmap: unknown, _x: number, y: number) => {
          top = -y;
        },
        getImageData: (_x: number, _y: number, w: number, rows: number) => {
          const data = new Uint8ClampedArray(w * rows * 4);
          for (let row = 0; row < rows; row++) {
            data.fill((top + row) % 256, row * w * 4, (row + 1) * w * 4);
          }
          return { data, width: w, height: rows };
        },
        putImageData: (
          image: ImageData,
          _x: number,
          y: number,
          _dirtyX: number,
          from: number,
          _w: number,
          count: number,
        ) => {
          for (let row = from; row < from + count; row++) {
            saved[y + row] = image.data[row * image.width * 4] ?? 0;
          }
        },
      };
      return { kind: 'offscreen', canvas: { height, getContext: () => ctx } };
    };
    vi.spyOn(bakeCanvas, 'createBakeCanvas').mockImplementation(
      () => fakeCanvas() as unknown as bakeCanvas.BakeCanvas,
    );

    let turns = 0;
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      turns++;
      port2.postMessage(null);
    };
    port2.postMessage(null);

    const state = setFinetune(DEFAULT_FINETUNE_STATE, 'brightness', 30);
    const bitmap = {} as unknown as SourceImage['bitmap'];
    await bakeFinetune(state, { bitmap, width, height, mimeType: 'image/png' });
    port1.close();

    const lut = buildFinetuneLut(state);
    expect(Array.from(saved)).toEqual(Array.from({ length: height }, (_, row) => lut[row % 256]));
    expect(turns).toBeGreaterThan(0);
  });
});
