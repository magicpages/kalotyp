/**
 * Decoded-image cache for sticker shapes. Painting is synchronous (preview and
 * bake share `paintShape`), so a sticker draws only once its image is decoded:
 * the preview calls `readyStickerImage` and repaints on `onStickerImageReady`,
 * the bake awaits `loadStickerImage` for every sticker first.
 */

/**
 * Upper bound on one sticker decode. A data: URL decodes locally, so this only
 * trips on a broken image or an environment that never fires load events
 * (jsdom); either way Save must not hang.
 */
const STICKER_LOAD_TIMEOUT_MS = 5000;

interface CacheEntry {
  image: HTMLImageElement | null;
  readonly promise: Promise<HTMLImageElement | null>;
}

const cache = new Map<string, CacheEntry>();
const readyListeners = new Set<() => void>();

/**
 * Decode `src` once and cache it. Resolves `null` when the image can't load
 * (corrupt data, no `Image` constructor in this context, or timeout); callers
 * skip drawing in that case rather than failing the bake. A failure is not
 * cached, so the next call (a repaint, or the bake) decodes again: a decode
 * that timed out on a busy main thread must not drop the sticker for good.
 */
export function loadStickerImage(src: string): Promise<HTMLImageElement | null> {
  const cached = cache.get(src);
  if (cached) return cached.promise;
  const entry: CacheEntry = {
    image: null,
    promise: decode(src).then((image) => {
      if (!image) {
        if (cache.get(src) === entry) cache.delete(src);
        return null;
      }
      entry.image = image;
      for (const listener of readyListeners) listener();
      return image;
    }),
  };
  cache.set(src, entry);
  return entry.promise;
}

/** The decoded image if it's ready; otherwise starts the decode and returns `null`. */
export function readyStickerImage(src: string): HTMLImageElement | null {
  const cached = cache.get(src);
  if (cached) return cached.image;
  void loadStickerImage(src);
  return null;
}

/** Subscribe to "a sticker image finished decoding" so a preview can repaint. */
export function onStickerImageReady(listener: () => void): () => void {
  readyListeners.add(listener);
  return () => {
    readyListeners.delete(listener);
  };
}

function decode(src: string): Promise<HTMLImageElement | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    const timer = setTimeout(() => resolve(null), STICKER_LOAD_TIMEOUT_MS);
    image.onload = () => {
      clearTimeout(timer);
      resolve(image);
    };
    image.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    image.src = src;
  });
}
