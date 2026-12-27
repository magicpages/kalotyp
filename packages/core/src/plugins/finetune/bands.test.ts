import { describe, expect, it } from 'vitest';
import { bandsOf } from './bands.js';
import { applyFinetuneToImageData, boxBlur, clarityRadius } from './math.js';
import { DEFAULT_FINETUNE_STATE, setFinetune } from './state.js';

const bytes = ({ buffer, byteOffset, length }: Uint8ClampedArray) =>
  new Uint8Array(buffer, byteOffset, length);

describe('bandsOf', () => {
  it('covers every row exactly once', () => {
    const rows = bandsOf(8160, 6120, 7).flatMap(({ top, from, count }) =>
      Array.from({ length: count }, (_, i) => top + from + i),
    );
    expect(rows).toEqual(Array.from({ length: 6120 }, (_, i) => i));
  });

  it('gives the same clarity as working on the whole picture', () => {
    const [width, height] = [2000, 2500];
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < data.length; i++) data[i] = i % 4 === 3 ? 255 : (i * 7919) % 256;
    const state = setFinetune(DEFAULT_FINETUNE_STATE, 'clarity', 60);
    const radius = clarityRadius(width, height);
    const whole = new Uint8ClampedArray(data.length);
    applyFinetuneToImageData(state, { data, width, height }, { data: whole, width, height });

    const bands = bandsOf(width, height, radius);
    expect(bands.length).toBeGreaterThan(1);
    const row = width * 4;
    for (const { top, rows, from, count } of bands) {
      const part = data.slice(top * row, (top + rows) * row);
      const toned = new Uint8ClampedArray(part.length);
      applyFinetuneToImageData(
        state,
        { data: part, width, height: rows },
        { data: toned, width, height: rows },
        boxBlur(part, width, rows, radius),
      );
      const kept = toned.subarray(from * row, (from + count) * row);
      const expected = whole.subarray((top + from) * row, (top + from + count) * row);
      expect(Buffer.compare(bytes(kept), bytes(expected))).toBe(0);
    }
  });
});
