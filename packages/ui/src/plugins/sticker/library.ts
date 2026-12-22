/**
 * Session-scoped sticker library: which set and colourway the panel shows,
 * plus the user's uploads. Lives in the plugin closure so switching tabs
 * keeps the panel where the user left it.
 */

import {
  type EuLabelVariant,
  EXTRA_STICKERS,
  euLabelStickers,
  type LibrarySticker,
} from './assets.js';
import {
  LIBRARY_CHAR_BUDGET,
  libraryCharCount,
  loadCustomStickers,
  saveCustomStickers,
} from './library-storage.js';
import type { StickerSet } from './panel.js';
import { StickerUploadError, stickerFromFile } from './upload.js';

export interface StickerLibrary {
  set: StickerSet;
  variant: EuLabelVariant;
  stickersFor(set: StickerSet, variant: EuLabelVariant): ReadonlyArray<LibrarySticker>;
  /** Add an upload to "Yours"; resolves with a message for the live region. */
  upload(file: File): Promise<{ readonly ok: boolean; readonly message: string }>;
  /** Remove an upload; returns a message for the live region. */
  remove(sticker: LibrarySticker): string;
}

export function createStickerLibrary(siteScope: string): StickerLibrary {
  let custom: LibrarySticker[] = loadCustomStickers(siteScope);

  return {
    set: 'eu',
    variant: 'black',
    stickersFor(set, variant) {
      if (set === 'eu') return euLabelStickers(variant);
      if (set === 'extras') return EXTRA_STICKERS;
      return custom;
    },
    async upload(file) {
      let sticker: LibrarySticker;
      try {
        sticker = await stickerFromFile(file);
      } catch (error) {
        const message =
          error instanceof StickerUploadError ? error.message : 'That image could not be added.';
        return { ok: false, message };
      }
      if (libraryCharCount(custom) + sticker.src.length > LIBRARY_CHAR_BUDGET) {
        return {
          ok: false,
          message: 'Your sticker library is full. Remove a sticker to add another.',
        };
      }
      custom = [...custom, sticker];
      if (!saveCustomStickers(siteScope, custom)) {
        return {
          ok: true,
          message: `${sticker.label} added for this session. Your browser didn't let Kalotyp save it for next time.`,
        };
      }
      return { ok: true, message: `${sticker.label} added to your stickers.` };
    },
    remove(sticker) {
      custom = custom.filter((s) => s.id !== sticker.id);
      saveCustomStickers(siteScope, custom);
      return `${sticker.label} removed from your stickers.`;
    },
  };
}
