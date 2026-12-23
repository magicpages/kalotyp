import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStickerLibrary } from './library.js';
import { LIBRARY_CHAR_BUDGET, loadCustomStickers, saveCustomStickers } from './library-storage.js';
import { labelFromFileName, svgAsset } from './upload.js';

const SVG_FILE = (markup: string, name = 'logo.svg') =>
  new File([markup], name, { type: 'image/svg+xml' });

describe('custom sticker storage', () => {
  beforeEach(() => localStorage.clear());

  it('keeps each site library separate and round-trips stickers', () => {
    const sticker = {
      id: 'c1',
      label: 'Logo',
      src: 'data:image/png;base64,AA',
      width: 10,
      height: 5,
    };
    expect(saveCustomStickers('site-a', [sticker])).toBe(true);
    expect(loadCustomStickers('site-a')).toEqual([sticker]);
    expect(loadCustomStickers('site-b')).toEqual([]);
  });

  it('drops malformed entries and anything that is not an image data: URL', () => {
    localStorage.setItem(
      'kalotyp:stickers:v1:site-a',
      JSON.stringify([
        { id: 'ok', label: 'Ok', src: 'data:image/png;base64,AA', width: 1, height: 1 },
        { id: 'remote', label: 'Remote', src: 'https://example.com/a.png', width: 1, height: 1 },
        { id: 'nosize', label: 'No size', src: 'data:image/png;base64,AA', width: 0, height: 1 },
        'junk',
      ]),
    );
    expect(loadCustomStickers('site-a').map((s) => s.id)).toEqual(['ok']);
  });

  it('survives unreadable JSON', () => {
    localStorage.setItem('kalotyp:stickers:v1:site-a', '{not json');
    expect(loadCustomStickers('site-a')).toEqual([]);
  });
});

describe('sticker library uploads', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('adds an SVG upload to "Yours" and persists it for the site', async () => {
    const library = createStickerLibrary('site-a');
    const result = await library.upload(
      SVG_FILE(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><rect width="20" height="10"/></svg>',
      ),
    );
    expect(result).toEqual({ status: 'saved', message: 'logo added to your stickers.' });
    expect(library.stickersFor('custom', 'black').map((s) => s.label)).toEqual(['logo']);
    expect(createStickerLibrary('site-a').stickersFor('custom', 'black')).toHaveLength(1);
  });

  it('keeps the sticker for the session when storage refuses the write', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const library = createStickerLibrary('site-a');
    const result = await library.upload(
      SVG_FILE('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>'),
    );
    expect(result.status).toBe('session');
    expect(result.message).toContain('for this session');
    expect(library.stickersFor('custom', 'black')).toHaveLength(1);
  });

  it('refuses an upload that would overflow the library budget', async () => {
    const big = 'x'.repeat(LIBRARY_CHAR_BUDGET);
    saveCustomStickers('site-a', [
      { id: 'big', label: 'Big', src: `data:image/png;base64,${big}`, width: 1, height: 1 },
    ]);
    const library = createStickerLibrary('site-a');
    const result = await library.upload(
      SVG_FILE('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>'),
    );
    expect(result).toEqual({
      status: 'refused',
      message: 'Your sticker library is full. Remove a sticker to add another.',
    });
  });

  it('removes an upload and persists the removal', async () => {
    const library = createStickerLibrary('site-a');
    await library.upload(
      SVG_FILE('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>'),
    );
    const [sticker] = library.stickersFor('custom', 'black');
    if (!sticker) throw new Error('upload missing');
    expect(library.remove(sticker)).toEqual({
      status: 'saved',
      message: 'logo removed from your stickers.',
    });
    expect(loadCustomStickers('site-a')).toEqual([]);
  });

  it('hides a sticker for the session when storage refuses the removal', async () => {
    const library = createStickerLibrary('site-a');
    await library.upload(
      SVG_FILE('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>'),
    );
    const [sticker] = library.stickersFor('custom', 'black');
    if (!sticker) throw new Error('upload missing');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    const result = library.remove(sticker);
    expect(result.status).toBe('session');
    expect(result.message).toContain('for this session');
    expect(library.stickersFor('custom', 'black')).toEqual([]);
    expect(loadCustomStickers('site-a')).toHaveLength(1);
  });

  it('keeps uploads and removals made by another editor on the same site', async () => {
    const first = createStickerLibrary('site-a');
    const second = createStickerLibrary('site-a');
    await first.upload(SVG_FILE('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>'));
    await second.upload(
      SVG_FILE('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>', 'badge.svg'),
    );
    expect(loadCustomStickers('site-a').map((s) => s.label)).toEqual(['logo', 'badge']);
    expect(first.stickersFor('custom', 'black').map((s) => s.label)).toEqual(['logo', 'badge']);

    const [logo] = first.stickersFor('custom', 'black');
    if (!logo) throw new Error('upload missing');
    first.remove(logo);
    await second.upload(
      SVG_FILE('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>', 'seal.svg'),
    );
    expect(loadCustomStickers('site-a').map((s) => s.label)).toEqual(['badge', 'seal']);
  });

  it('tells subscribers when "Yours" changes, until they unsubscribe', async () => {
    const library = createStickerLibrary('site-a');
    const listener = vi.fn();
    const stop = library.subscribe(listener);
    await library.upload(
      SVG_FILE('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>'),
    );
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    await library.upload(
      SVG_FILE('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>', 'badge.svg'),
    );
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('svgAsset', () => {
  it('strips scripts and foreignObject and gives the root a 1024 px intrinsic size', () => {
    const asset = svgAsset(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><script>alert(1)</script><foreignObject/><rect width="1" height="1"/></svg>',
    );
    expect(asset).toMatchObject({ width: 1024, height: 512 });
    const markup = decodeURIComponent(
      asset.src.replace(/^data:image\/svg\+xml;charset=utf-8,/, ''),
    );
    expect(markup).not.toContain('script');
    expect(markup).not.toContain('foreignObject');
    expect(markup).toContain('width="1024"');
  });

  it('derives the size from width/height when there is no viewBox', () => {
    expect(
      svgAsset('<svg xmlns="http://www.w3.org/2000/svg" width="50px" height="25"/>'),
    ).toMatchObject({
      width: 1024,
      height: 512,
    });
  });

  it('sizes by the root width/height before the viewBox, keeping the viewBox as is', () => {
    const asset = svgAsset(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 200 100" preserveAspectRatio="none"/>',
    );
    expect(asset).toMatchObject({ width: 1024, height: 1024 });
    const markup = decodeURIComponent(
      asset.src.replace(/^data:image\/svg\+xml;charset=utf-8,/, ''),
    );
    expect(markup).toContain('viewBox="0 0 200 100"');
  });

  it('adds the SVG namespace when the file leaves out xmlns, so an <img> can draw it', () => {
    const asset = svgAsset('<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="5"/></svg>');
    const markup = decodeURIComponent(
      asset.src.replace(/^data:image\/svg\+xml;charset=utf-8,/, ''),
    );
    const root = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;
    expect(root.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(root.firstElementChild?.namespaceURI).toBe('http://www.w3.org/2000/svg');
  });

  it('rejects an SVG with no usable size or markup that is not SVG', () => {
    expect(() => svgAsset('<svg xmlns="http://www.w3.org/2000/svg" width="100%"/>')).toThrow(
      'needs a viewBox',
    );
    expect(() => svgAsset('<html></html>')).toThrow('could not be read');
  });
});

describe('labelFromFileName', () => {
  it('drops the extension and falls back for empty names', () => {
    expect(labelFromFileName('acme-logo.final.png')).toBe('acme-logo.final');
    expect(labelFromFileName('.png')).toBe('Custom sticker');
  });
});
