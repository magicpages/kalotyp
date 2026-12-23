import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bakeAnnotate, paintShape } from './bake.js';
import type { StickerShape } from './state.js';
import { loadStickerImage, onStickerImageReady, readyStickerImage } from './sticker-images.js';

/**
 * jsdom never fires load events for <img>, so stand in an Image whose decode
 * outcome the test controls by `src`: "ok" loads, "bad" errors, "flaky" hangs
 * on its first decode and loads on the next, anything else never settles. The
 * cache is module-level and keyed by `src`, so every test uses its own sources.
 */
const decodeAttempts = new Map<string, number>();
class FakeImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(value: string) {
    const attempt = (decodeAttempts.get(value) ?? 0) + 1;
    decodeAttempts.set(value, attempt);
    queueMicrotask(() => {
      if (value.includes('ok') || (value.includes('flaky') && attempt > 1)) this.onload?.();
      else if (value.includes('bad')) this.onerror?.();
    });
  }
}

beforeEach(() => {
  vi.stubGlobal('Image', FakeImage);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('sticker image cache', () => {
  it('decodes once, caches, and notifies listeners so previews can repaint', async () => {
    const listener = vi.fn();
    const stop = onStickerImageReady(listener);

    expect(readyStickerImage('data:ok-1')).toBeNull();
    const image = await loadStickerImage('data:ok-1');
    expect(image).toBeInstanceOf(FakeImage);
    expect(readyStickerImage('data:ok-1')).toBe(image);
    expect(await loadStickerImage('data:ok-1')).toBe(image);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  it('resolves null for an image that fails to decode, without notifying', async () => {
    const listener = vi.fn();
    const stop = onStickerImageReady(listener);
    expect(await loadStickerImage('data:bad-1')).toBeNull();
    expect(readyStickerImage('data:bad-1')).toBeNull();
    expect(listener).not.toHaveBeenCalled();
    stop();
  });

  it('gives up on a decode that never settles so a bake cannot hang', async () => {
    vi.useFakeTimers();
    const pending = loadStickerImage('data:hang-1');
    await vi.advanceTimersByTimeAsync(5000);
    expect(await pending).toBeNull();
  });

  it('decodes again after a timed-out decode, so the sticker is not lost for good', async () => {
    vi.useFakeTimers();
    const listener = vi.fn();
    const stop = onStickerImageReady(listener);
    const first = loadStickerImage('data:flaky-1');
    await vi.advanceTimersByTimeAsync(5000);
    expect(await first).toBeNull();

    const second = await loadStickerImage('data:flaky-1');
    expect(second).toBeInstanceOf(FakeImage);
    expect(readyStickerImage('data:flaky-1')).toBe(second);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  it('drops the least recently used image once more than 32 are cached', async () => {
    const sources = Array.from({ length: 33 }, (_, i) => `data:ok-lru-${i}`);
    for (const src of sources.slice(0, 32)) await loadStickerImage(src);
    // Using lru-0 makes lru-1 the oldest entry.
    const kept = readyStickerImage('data:ok-lru-0');
    await loadStickerImage('data:ok-lru-32');

    expect(readyStickerImage('data:ok-lru-0')).toBe(kept);
    expect(readyStickerImage('data:ok-lru-32')).toBeInstanceOf(FakeImage);
    // Evicted: the lookup misses and starts a fresh decode.
    expect(readyStickerImage('data:ok-lru-1')).toBeNull();
  });
});

describe('paintShape for stickers', () => {
  const sticker = (src: string): StickerShape => ({
    id: 's',
    kind: 'sticker',
    x: 10,
    y: 20,
    width: 100,
    height: 40,
    src,
    label: 'AI',
    rotation: 90,
  });

  function recordingCtx() {
    const draws: Array<{ image: unknown; x: number; y: number; w: number; h: number }> = [];
    const ops: string[] = [];
    const ctx = {
      save() {},
      restore() {},
      translate: (x: number, y: number) => ops.push(`translate(${x},${y})`),
      rotate: (a: number) => ops.push(`rotate(${a.toFixed(4)})`),
      drawImage: (image: unknown, x: number, y: number, w: number, h: number) =>
        draws.push({ image, x, y, w, h }),
    };
    // The stub implements only the context members paintSticker touches.
    return { ctx: ctx as unknown as CanvasRenderingContext2D, draws, ops };
  }

  it('draws the decoded image into its box, rotated about the box centre', async () => {
    const image = await loadStickerImage('data:ok-paint');
    const { ctx, draws, ops } = recordingCtx();
    paintShape(ctx, sticker('data:ok-paint'));
    expect(draws).toEqual([{ image, x: 10, y: 20, w: 100, h: 40 }]);
    expect(ops).toEqual(['translate(60,40)', 'rotate(1.5708)', 'translate(-60,-40)']);
  });

  it('draws nothing while the image is still decoding', () => {
    const { ctx, draws } = recordingCtx();
    paintShape(ctx, sticker('data:hang-paint'));
    expect(draws).toEqual([]);
  });

  it('fails the bake when a sticker image still fails after the retry', async () => {
    const source = { bitmap: document.createElement('canvas'), width: 200, height: 100 };
    await expect(
      bakeAnnotate({ shapes: [sticker('data:bad-bake')] }, { ...source, mimeType: 'image/png' }),
    ).rejects.toThrow("A sticker image couldn't be loaded.");
    expect(decodeAttempts.get('data:bad-bake')).toBe(2);
  });
});
