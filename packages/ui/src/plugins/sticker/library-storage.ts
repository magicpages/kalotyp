/**
 * The per-site "Your stickers" library, persisted to `localStorage` under its
 * own key (separate from preferences: stickers are image data and can run to
 * hundreds of KB, preferences stay tiny). Scoped by the same site scope as
 * preferences, so two Ghost installs on one origin keep separate libraries.
 */

import type { LibrarySticker } from './assets.js';

const STORAGE_KEY_PREFIX = 'kalotyp:stickers:v1';

/**
 * Character budget for the whole library. `localStorage` stores UTF-16, so
 * 1.5M characters is ~3 MB of the origin's ~5 MB quota, which Ghost admin
 * shares. Uploads that would push past this are refused up front.
 */
export const LIBRARY_CHAR_BUDGET = 1_500_000;

function storageKey(siteScope: string): string {
  return `${STORAGE_KEY_PREFIX}:${siteScope}`;
}

/** Read the library; malformed entries are dropped, unreadable storage yields `[]`. */
export function loadCustomStickers(siteScope: string): LibrarySticker[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(storageKey(siteScope));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isLibrarySticker);
  } catch {
    return [];
  }
}

/**
 * Write the library. Returns `false` when storage refuses the write (quota,
 * private mode, disabled storage) so the caller can tell the user the sticker
 * lasts only for this session.
 */
export function saveCustomStickers(
  siteScope: string,
  stickers: ReadonlyArray<LibrarySticker>,
): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    if (stickers.length === 0) localStorage.removeItem(storageKey(siteScope));
    else localStorage.setItem(storageKey(siteScope), JSON.stringify(stickers));
    return true;
  } catch {
    return false;
  }
}

/** Characters the library would occupy in storage. */
export function libraryCharCount(stickers: ReadonlyArray<LibrarySticker>): number {
  return stickers.reduce((sum, sticker) => sum + sticker.src.length + sticker.label.length, 0);
}

function isLibrarySticker(value: unknown): value is LibrarySticker {
  if (typeof value !== 'object' || value === null) return false;
  const v: Record<string, unknown> = { ...value };
  return (
    typeof v.id === 'string' &&
    typeof v.label === 'string' &&
    typeof v.src === 'string' &&
    // Only data: URLs: a stored remote URL would taint the bake canvas.
    v.src.startsWith('data:image/') &&
    typeof v.width === 'number' &&
    v.width > 0 &&
    typeof v.height === 'number' &&
    v.height > 0
  );
}
