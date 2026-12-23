/**
 * Session-scoped sticker library: which set and colourway the panel shows,
 * plus the user's uploads. Lives in the plugin closure so switching tabs
 * keeps the panel where the user left it.
 *
 * Storage is the source of truth for "Yours": another editor in another
 * browser tab may have changed it since this one opened, so every read and
 * every write starts from what storage holds now. Only changes storage
 * refused live here, for the rest of the session.
 */

import { type EuLabelVariant, euLabelStickers, type LibrarySticker } from './assets.js';
import {
  LIBRARY_CHAR_BUDGET,
  libraryCharCount,
  loadCustomStickers,
  saveCustomStickers,
} from './library-storage.js';
import type { ImageStickerSet, StickerSet } from './panel.js';
import { StickerUploadError, stickerFromFile } from './upload.js';

/**
 * Outcome of an upload or removal: `saved` to the site library, applied for
 * this `session` only (storage refused the write), or `refused` (nothing
 * changed).
 */
export interface StickerLibraryResult {
  readonly status: 'saved' | 'session' | 'refused';
  readonly message: string;
}

export interface StickerLibrary {
  set: StickerSet;
  variant: EuLabelVariant;
  stickersFor(set: ImageStickerSet, variant: EuLabelVariant): ReadonlyArray<LibrarySticker>;
  /** Add an upload to "Yours"; resolves with the outcome and a message for the user. */
  upload(file: File): Promise<StickerLibraryResult>;
  /** Remove an upload; returns the outcome and a message for the user. */
  remove(sticker: LibrarySticker): StickerLibraryResult;
  /**
   * Called after every change to "Yours", so the panel on screen can
   * re-render even if an upload started under an earlier mount.
   */
  subscribe(listener: () => void): () => void;
}

export function createStickerLibrary(siteScope: string): StickerLibrary {
  // Uploads storage refused to save, and saved stickers whose removal it
  // refused to save: both apply on top of storage for this session.
  let sessionOnly: LibrarySticker[] = [];
  const hiddenIds = new Set<string>();
  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of listeners) listener();
  }

  function custom(): LibrarySticker[] {
    const saved = loadCustomStickers(siteScope).filter((s) => !hiddenIds.has(s.id));
    const savedIds = new Set(saved.map((s) => s.id));
    return [...saved, ...sessionOnly.filter((s) => !savedIds.has(s.id))];
  }

  return {
    set: 'eu',
    variant: 'black',
    stickersFor(set, variant) {
      return set === 'eu' ? euLabelStickers(variant) : custom();
    },
    async upload(file) {
      let sticker: LibrarySticker;
      try {
        sticker = await stickerFromFile(file);
      } catch (error) {
        const message =
          error instanceof StickerUploadError ? error.message : 'That image could not be added.';
        return { status: 'refused', message };
      }
      if (libraryCharCount(custom()) + sticker.src.length > LIBRARY_CHAR_BUDGET) {
        return {
          status: 'refused',
          message: 'Your sticker library is full. Remove a sticker to add another.',
        };
      }
      const saved = saveCustomStickers(siteScope, [...loadCustomStickers(siteScope), sticker]);
      if (!saved) sessionOnly = [...sessionOnly, sticker];
      notify();
      return saved
        ? { status: 'saved', message: `${sticker.label} added to your stickers.` }
        : {
            status: 'session',
            message: `${sticker.label} added for this session. Your browser didn't let Kalotyp save it for next time.`,
          };
    },
    remove(sticker) {
      const removed: StickerLibraryResult = {
        status: 'saved',
        message: `${sticker.label} removed from your stickers.`,
      };
      if (sessionOnly.some((s) => s.id === sticker.id)) {
        sessionOnly = sessionOnly.filter((s) => s.id !== sticker.id);
        notify();
        return removed;
      }
      const stored = loadCustomStickers(siteScope);
      const remaining = stored.filter((s) => s.id !== sticker.id);
      // Already gone (another editor removed it) counts as removed.
      if (remaining.length === stored.length || saveCustomStickers(siteScope, remaining)) {
        notify();
        return removed;
      }
      hiddenIds.add(sticker.id);
      notify();
      return {
        status: 'session',
        message: `${sticker.label} removed for this session. Your browser didn't let Kalotyp save the change, so it will be back next time.`,
      };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
