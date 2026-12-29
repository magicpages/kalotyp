import { afterEach, describe, expect, it, vi } from 'vitest';
import * as bakeCanvas from '../canvas/bake-canvas.js';
import type { OutputState } from '../output/state.js';
import type { SourceImage } from '../plugins/utility.js';
import { canEncodeMime, deriveOutputName, encodeSourceImage, resolveOutputMime } from './encode.js';
import * as exif from './exif.js';
import * as webCodecs from './webp/webcodecs-webp.js';

const VP8_MAX_DIMENSION = 16383;

function stubSupport(canvas: Record<string, boolean>, webCodecsWebP = false): void {
  vi.spyOn(bakeCanvas, 'canvasCanEncodeMime').mockImplementation((mime: string) =>
    Promise.resolve(canvas[mime] ?? false),
  );
  vi.spyOn(webCodecs, 'webCodecsCanEncodeWebP').mockImplementation((width = 1, height = 1) =>
    Promise.resolve(webCodecsWebP && width <= VP8_MAX_DIMENSION && height <= VP8_MAX_DIMENSION),
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

const FAKE_SOURCE: Pick<SourceImage, 'mimeType' | 'width' | 'height'> = {
  mimeType: 'image/jpeg',
  width: 100,
  height: 100,
};

describe('resolveOutputMime', () => {
  it('honours an explicit choice when the runtime can encode it', async () => {
    stubSupport({ 'image/webp': true, 'image/png': true });
    const state: OutputState = { mimeChoice: 'image/webp', quality: 0.8, stripMetadata: true };
    expect(await resolveOutputMime(state, FAKE_SOURCE as SourceImage)).toBe('image/webp');
  });

  it('falls back to WebP when the explicit choice (AVIF) is unsupported', async () => {
    stubSupport({ 'image/webp': true, 'image/png': true });
    const state: OutputState = { mimeChoice: 'image/avif', quality: 0.8, stripMetadata: true };
    expect(await resolveOutputMime(state, FAKE_SOURCE as SourceImage)).toBe('image/webp');
  });

  it('falls back to PNG when the explicit choice and WebP are both unsupported', async () => {
    stubSupport({ 'image/png': true });
    const state: OutputState = { mimeChoice: 'image/avif', quality: 0.8, stripMetadata: true };
    expect(await resolveOutputMime(state, FAKE_SOURCE as SourceImage)).toBe('image/png');
  });

  it('auto preserves a JPEG source instead of transcoding it to WebP', async () => {
    stubSupport({ 'image/jpeg': true, 'image/webp': true, 'image/png': true });
    const state: OutputState = { mimeChoice: 'auto', quality: 0.8, stripMetadata: true };
    const jpegSource = { ...FAKE_SOURCE, mimeType: 'image/jpeg' };
    expect(await resolveOutputMime(state, jpegSource as SourceImage)).toBe('image/jpeg');
  });

  it('auto preserves a PNG source', async () => {
    stubSupport({ 'image/jpeg': true, 'image/webp': true, 'image/png': true });
    const state: OutputState = { mimeChoice: 'auto', quality: 0.8, stripMetadata: true };
    const pngSource = { ...FAKE_SOURCE, mimeType: 'image/png' };
    expect(await resolveOutputMime(state, pngSource as SourceImage)).toBe('image/png');
  });

  it('auto preserves a WebP source when the runtime can encode WebP', async () => {
    stubSupport({ 'image/jpeg': true, 'image/webp': true, 'image/png': true });
    const state: OutputState = { mimeChoice: 'auto', quality: 0.8, stripMetadata: true };
    const webpSource = { ...FAKE_SOURCE, mimeType: 'image/webp' };
    expect(await resolveOutputMime(state, webpSource as SourceImage)).toBe('image/webp');
  });

  it('auto falls back to PNG for an alpha-carrying source with no encoder (SVG)', async () => {
    stubSupport({ 'image/jpeg': true, 'image/png': true });
    const state: OutputState = { mimeChoice: 'auto', quality: 0.8, stripMetadata: true };
    const svgSource = { ...FAKE_SOURCE, mimeType: 'image/svg+xml' };
    expect(await resolveOutputMime(state, svgSource as SourceImage)).toBe('image/png');
  });

  it('auto falls back to JPEG for an opaque unrecognised source', async () => {
    stubSupport({ 'image/jpeg': true, 'image/png': true });
    const state: OutputState = { mimeChoice: 'auto', quality: 0.8, stripMetadata: true };
    const bmpSource = { ...FAKE_SOURCE, mimeType: 'image/bmp' };
    expect(await resolveOutputMime(state, bmpSource as SourceImage)).toBe('image/jpeg');
  });

  it('auto falls back by alpha when the source format itself cannot be encoded', async () => {
    stubSupport({ 'image/jpeg': true, 'image/png': true });
    const state: OutputState = { mimeChoice: 'auto', quality: 0.8, stripMetadata: true };
    const avifSource = { ...FAKE_SOURCE, mimeType: 'image/avif' };
    expect(await resolveOutputMime(state, avifSource as SourceImage)).toBe('image/png');
  });

  it('auto keeps a WebP source when only WebCodecs can encode WebP (Safari)', async () => {
    stubSupport({ 'image/jpeg': true, 'image/png': true }, true);
    const state: OutputState = { mimeChoice: 'auto', quality: 0.8, stripMetadata: true };
    const webpSource = { ...FAKE_SOURCE, mimeType: 'image/webp' };
    expect(await resolveOutputMime(state, webpSource as SourceImage)).toBe('image/webp');
  });

  it('resolves to PNG when the image is too large for WebCodecs WebP', async () => {
    stubSupport({ 'image/jpeg': true, 'image/png': true }, true);
    const state: OutputState = { mimeChoice: 'image/webp', quality: 0.8, stripMetadata: true };
    const hugeSource = { ...FAKE_SOURCE, width: VP8_MAX_DIMENSION + 1 };
    expect(await resolveOutputMime(state, hugeSource as SourceImage)).toBe('image/png');
  });
});

describe('canEncodeMime', () => {
  it('reports WebP when only WebCodecs can encode it', async () => {
    stubSupport({ 'image/png': true }, true);
    expect(await canEncodeMime('image/webp')).toBe(true);
  });

  it('does not report AVIF through WebCodecs', async () => {
    stubSupport({ 'image/png': true }, true);
    expect(await canEncodeMime('image/avif')).toBe(false);
  });
});

describe('encodeSourceImage', () => {
  const webpState: OutputState = { mimeChoice: 'image/webp', quality: 0.7, stripMetadata: true };

  function stubCanvas() {
    // jsdom has no canvas; the encoders under test only need these two.
    const fakeBake = {
      kind: 'offscreen',
      canvas: { getContext: () => ({ drawImage: () => undefined, fillRect: () => undefined }) },
    } as unknown as bakeCanvas.BakeCanvas;
    vi.spyOn(bakeCanvas, 'createBakeCanvas').mockReturnValue(fakeBake);
    const canvasEncode = vi
      .spyOn(bakeCanvas, 'bakeCanvasToBlob')
      .mockImplementation((_bake, mime) => Promise.resolve(new Blob(['canvas'], { type: mime })));
    const webCodecsEncode = vi
      .spyOn(webCodecs, 'encodeWebPWithWebCodecs')
      .mockResolvedValue(new Blob(['vp8'], { type: 'image/webp' }));
    return { canvasEncode, webCodecsEncode };
  }

  function sourceOf(width: number, height: number): SourceImage {
    // The stubbed bake canvas never reads the bitmap.
    return { ...FAKE_SOURCE, width, height, bitmap: {} } as unknown as SourceImage;
  }

  it('encodes WebP through WebCodecs when the canvas cannot', async () => {
    stubSupport({ 'image/png': true }, true);
    const { canvasEncode, webCodecsEncode } = stubCanvas();
    const file = await encodeSourceImage(sourceOf(800, 600), {
      sourceName: 'photo.jpg',
      output: webpState,
    });
    expect(file.name).toBe('photo.webp');
    expect(file.type).toBe('image/webp');
    expect(webCodecsEncode).toHaveBeenCalledWith(expect.anything(), 0.7);
    expect(canvasEncode).not.toHaveBeenCalled();
  });

  it('saves a PNG when the image is too large for the VP8 encoder', async () => {
    stubSupport({ 'image/png': true }, true);
    const { canvasEncode, webCodecsEncode } = stubCanvas();
    const file = await encodeSourceImage(sourceOf(VP8_MAX_DIMENSION + 1, 600), {
      sourceName: 'photo.jpg',
      output: webpState,
    });
    expect(file.name).toBe('photo.png');
    expect(canvasEncode).toHaveBeenCalledWith(expect.anything(), 'image/png', 0.7);
    expect(webCodecsEncode).not.toHaveBeenCalled();
  });

  it('keeps the canvas encoder when it can write WebP itself', async () => {
    stubSupport({ 'image/png': true, 'image/webp': true }, true);
    const { canvasEncode, webCodecsEncode } = stubCanvas();
    await encodeSourceImage(sourceOf(800, 600), { output: webpState });
    expect(canvasEncode).toHaveBeenCalledWith(expect.anything(), 'image/webp', 0.7);
    expect(webCodecsEncode).not.toHaveBeenCalled();
  });

  it.each([
    ['image/jpeg', ['fill #ffffff', 'draw']],
    ['image/png', ['draw']],
  ] as const)(
    'puts white under the picture only for a format without transparency (%s)',
    async (mimeChoice, expected) => {
      stubSupport({ 'image/png': true, 'image/jpeg': true });
      stubCanvas();
      const calls: string[] = [];
      const ctx = {
        fillStyle: '',
        fillRect: () => calls.push(`fill ${ctx.fillStyle}`),
        drawImage: () => calls.push('draw'),
      };
      vi.mocked(bakeCanvas.createBakeCanvas).mockReturnValue({
        kind: 'offscreen',
        canvas: { getContext: () => ctx },
      } as unknown as bakeCanvas.BakeCanvas);
      await encodeSourceImage(sourceOf(800, 600), {
        output: { mimeChoice, quality: 0.9, stripMetadata: true },
      });
      expect(calls).toEqual(expected);
    },
  );

  it('saves a PNG when the WebCodecs encoder fails mid-encode', async () => {
    stubSupport({ 'image/png': true }, true);
    const { canvasEncode, webCodecsEncode } = stubCanvas();
    webCodecsEncode.mockRejectedValue(new DOMException('Encoder failure', 'EncodingError'));
    const file = await encodeSourceImage(sourceOf(800, 600), {
      sourceName: 'photo.jpg',
      output: webpState,
    });
    expect(file.name).toBe('photo.png');
    expect(file.type).toBe('image/png');
    expect(canvasEncode).toHaveBeenCalledWith(expect.anything(), 'image/png', 0.7);
  });

  it.each([
    [false, 1],
    [true, 0],
  ])(
    'keeps the metadata when asked to, but never for a redacted picture (redacted: %s)',
    async (redacted, copies) => {
      stubSupport({ 'image/png': true, 'image/jpeg': true });
      stubCanvas();
      const copy = vi.spyOn(exif, 'copyJpegExif').mockImplementation(async ({ output }) => output);
      await encodeSourceImage(
        { ...sourceOf(800, 600), mimeType: 'image/jpeg' },
        {
          output: { mimeChoice: 'auto', quality: 0.9, stripMetadata: false },
          sourceBlob: new Blob(['photo'], { type: 'image/jpeg' }),
          redacted,
        },
      );
      expect(copy).toHaveBeenCalledTimes(copies);
    },
  );
});

describe('deriveOutputName', () => {
  it('can hide the source name behind a random one', () => {
    const name = deriveOutputName('https://cdn.example/passport.jpg', 'image/jpeg', true);
    expect(name).toMatch(/^image-[0-9a-f]{16}\.jpg$/);
    expect(deriveOutputName('passport.jpg', 'image/jpeg', true)).not.toBe(name);
  });

  it('keeps the basename of a URL, replacing the extension to match MIME', () => {
    expect(deriveOutputName('https://cdn.example/path/photo-123.jpg', 'image/jpeg')).toBe(
      'photo-123.jpg',
    );
  });

  it('replaces the extension when the source format differs from the chosen MIME', () => {
    expect(deriveOutputName('https://cdn.example/path/photo.webp', 'image/png')).toBe('photo.png');
  });

  it('renames to .webp when the chosen MIME is WebP', () => {
    expect(deriveOutputName('https://cdn.example/path/photo.png', 'image/webp')).toBe('photo.webp');
  });

  it('renames to .avif when the chosen MIME is AVIF', () => {
    expect(deriveOutputName('https://cdn.example/path/photo.png', 'image/avif')).toBe('photo.avif');
  });

  it('strips a query string from a URL before deriving the basename', () => {
    expect(
      deriveOutputName('https://cdn.example/photo-1761839257469.jpg?v=1777654601688', 'image/jpeg'),
    ).toBe('photo-1761839257469.jpg');
  });

  it('handles a bare filename without a path', () => {
    expect(deriveOutputName('avatar.png', 'image/png')).toBe('avatar.png');
  });

  it('falls back to a default when no source name is given', () => {
    expect(deriveOutputName(undefined, 'image/jpeg')).toBe('kalotyp-image.jpg');
    expect(deriveOutputName(undefined, 'image/png')).toBe('kalotyp-image.png');
    expect(deriveOutputName(undefined, 'image/webp')).toBe('kalotyp-image.webp');
  });

  it('falls back to a default when the path has no segments', () => {
    expect(deriveOutputName('https://cdn.example/', 'image/png')).toBe('kalotyp-image.png');
  });

  it('keeps a stem with no extension and adds the right one', () => {
    expect(deriveOutputName('https://cdn.example/path/photo', 'image/png')).toBe('photo.png');
  });
});
