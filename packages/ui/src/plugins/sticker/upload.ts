/**
 * Turn a user-picked file into a library sticker: an image `data:` URL small
 * enough for `localStorage`, plus its intrinsic size.
 */

import { type LibrarySticker, svgDataUrl } from './assets.js';

/** Refuse anything bigger before decoding it at all. */
const MAX_INPUT_BYTES = 10 * 1024 * 1024;
/** Longest edge a raster sticker is stored at. Larger uploads are downscaled. */
export const MAX_RASTER_EDGE = 1024;
/** Intrinsic long edge given to uploaded SVGs so they rasterise crisply when drawn large. */
const SVG_INTRINSIC_EDGE = 1024;
/** Largest single sticker `data:` URL we'll keep (characters). */
export const MAX_STICKER_CHARS = 600_000;

/** Upload failure with a message fit for the live region. */
export class StickerUploadError extends Error {}

export const ACCEPTED_STICKER_TYPES = 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml';

export async function stickerFromFile(file: File): Promise<LibrarySticker> {
  if (file.size > MAX_INPUT_BYTES) {
    throw new StickerUploadError('That file is over 10 MB. Pick a smaller image.');
  }
  const label = labelFromFileName(file.name);
  const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
  const asset = isSvg ? await svgAsset(await file.text()) : await rasterAsset(file);
  if (asset.src.length > MAX_STICKER_CHARS) {
    throw new StickerUploadError(
      'That image is too detailed to save as a sticker. Try a smaller file.',
    );
  }
  return { id, label, ...asset };
}

interface ProcessedAsset {
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Normalise SVG markup: drop `<script>` and `<foreignObject>` (an `<img>`
 * never runs scripts, but some engines taint the canvas for foreignObject),
 * and give the root an explicit width/height so every engine can draw it.
 */
export function svgAsset(markup: string): ProcessedAsset {
  const root = parseSvgRoot(markup);
  for (const el of Array.from(root.querySelectorAll('script, foreignObject'))) el.remove();

  const size = svgIntrinsicSize(root);
  if (!size) {
    throw new StickerUploadError('That SVG has no size. It needs a viewBox or width and height.');
  }
  const scale = SVG_INTRINSIC_EDGE / Math.max(size.width, size.height);
  const width = Math.max(1, Math.round(size.width * scale));
  const height = Math.max(1, Math.round(size.height * scale));
  if (!root.hasAttribute('viewBox')) {
    root.setAttribute('viewBox', `0 0 ${size.width} ${size.height}`);
  }
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));
  return { src: svgDataUrl(new XMLSerializer().serializeToString(root)), width, height };
}

/**
 * Parse markup to an `<svg>` root in the SVG namespace. Hand-written files
 * often omit `xmlns`; parsed as XML that gives a plain element an `<img>`
 * refuses to draw, so the namespace is added and the markup parsed again.
 */
function parseSvgRoot(markup: string): Element {
  const parse = (text: string): Element | null => {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    const root = doc.documentElement;
    if (root.localName !== 'svg' || doc.getElementsByTagName('parsererror').length > 0) {
      return null;
    }
    return root;
  };
  let root = parse(markup);
  if (root && root.namespaceURI !== SVG_NS) {
    root = parse(markup.replace(/<svg\b/, `<svg xmlns="${SVG_NS}"`));
  }
  if (!root || root.namespaceURI !== SVG_NS) {
    throw new StickerUploadError('That SVG file could not be read.');
  }
  return root;
}

/**
 * The root's own width/height define its viewport, so they win when both are
 * plain lengths: with `preserveAspectRatio="none"` the viewBox ratio can
 * differ, and sizing by it would stretch the artwork. The viewBox size is the
 * fallback (percentages and other units have no intrinsic size).
 */
function svgIntrinsicSize(root: Element): { width: number; height: number } | null {
  const pxOnly = (v: string | null): boolean => v !== null && /^\s*[\d.]+(px)?\s*$/.test(v);
  if (pxOnly(root.getAttribute('width')) && pxOnly(root.getAttribute('height'))) {
    const width = Number.parseFloat(root.getAttribute('width') ?? '');
    const height = Number.parseFloat(root.getAttribute('height') ?? '');
    if (width > 0 && height > 0) return { width, height };
  }
  const viewBox = root
    .getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if (viewBox && viewBox.length === 4) {
    const [, , w = 0, h = 0] = viewBox;
    if (w > 0 && h > 0) return { width: w, height: h };
  }
  return null;
}

async function rasterAsset(file: File): Promise<ProcessedAsset> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new StickerUploadError('That file is not an image Kalotyp can read.');
  }
  try {
    const { width, height } = bitmap;
    const scale = Math.min(1, MAX_RASTER_EDGE / Math.max(width, height));
    // Small enough already: keep the original bytes (a JPEG re-encoded as PNG
    // can triple in size).
    if (scale === 1 && file.size * 1.4 < MAX_STICKER_CHARS) {
      return { src: await readAsDataUrl(file), width, height };
    }
    const outW = Math.max(1, Math.round(width * scale));
    const outH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new StickerUploadError('Your browser could not process that image.');
    ctx.drawImage(bitmap, 0, 0, outW, outH);
    // PNG keeps transparency (logos); fall back to WebP, which also has alpha,
    // when a photo-like image makes the PNG too large.
    let src = canvas.toDataURL('image/png');
    if (src.length > MAX_STICKER_CHARS) src = canvas.toDataURL('image/webp', 0.9);
    return { src, width: outW, height: outH };
  } finally {
    bitmap.close();
  }
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new StickerUploadError('That file could not be read.'));
    };
    reader.onerror = () => reject(new StickerUploadError('That file could not be read.'));
    reader.readAsDataURL(file);
  });
}

/** "acme-logo_final.png" → "acme-logo_final"; capped so tiles and announcements stay short. */
export function labelFromFileName(name: string): string {
  const base = name.replace(/\.[^.]+$/, '').trim();
  return (base || 'Custom sticker').slice(0, 60);
}
