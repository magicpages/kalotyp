/**
 * Sticker tab behaviour a user relies on: picking a tile places that sticker
 * centred and selected (one undo step), the colourway select swaps which EU
 * label variant gets placed, the Emoji set places a picked emoji, and Delete
 * removes the selection.
 */

import {
  type AnnotateState,
  createStore,
  type EmojiShape,
  initialAnnotateState,
  type SourceImage,
  type StickerShape,
} from '@magicpages/kalotyp-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { euLabelStickers } from './assets.js';
import { createStickerLibrary } from './library.js';
import { saveCustomStickers } from './library-storage.js';
import { mountStickerUtility } from './mount.js';

class StubResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

// Only the dimensions matter to placement; nothing paints in jsdom.
const SOURCE = {
  width: 1600,
  height: 900,
  bitmap: undefined as unknown as CanvasImageSource,
  mimeType: 'image/png',
} as unknown as SourceImage;

describe('sticker mount', () => {
  let stageHost: HTMLElement;
  let utilHost: HTMLElement;
  let destroy: () => void;

  beforeEach(() => {
    localStorage.clear();
    // jsdom lacks ResizeObserver.
    vi.stubGlobal('ResizeObserver', StubResizeObserver);
    stageHost = document.createElement('div');
    utilHost = document.createElement('div');
    document.body.append(stageHost, utilHost);
  });

  afterEach(() => {
    destroy();
    vi.unstubAllGlobals();
    stageHost.remove();
    utilHost.remove();
  });

  function mount() {
    const store = createStore<AnnotateState>(
      initialAnnotateState({ imageSize: { width: SOURCE.width, height: SOURCE.height } }),
    );
    const onCommit = vi.fn();
    const onAnnounce = vi.fn();
    const handle = mountStickerUtility({
      stageHost,
      utilHost,
      source: SOURCE,
      store,
      library: createStickerLibrary('test-site'),
      onCommit,
      onAnnounce,
    });
    destroy = () => handle.destroy();
    return { store, onCommit, onAnnounce };
  }

  function tile(label: string): HTMLButtonElement {
    const el = utilHost.querySelector<HTMLButtonElement>(
      `button[aria-label="Add ${label} sticker"]`,
    );
    if (!el) throw new Error(`no tile for ${label}`);
    return el;
  }

  it('places the picked EU label centred and selected, as one commit', () => {
    const { store, onCommit, onAnnounce } = mount();
    tile('AI generated').click();

    const state = store.get();
    expect(state.shapes).toHaveLength(1);
    const shape = state.shapes[0] as StickerShape;
    expect(shape.kind).toBe('sticker');
    expect(state.selectedId).toBe(shape.id);
    expect(shape.src).toBe(euLabelStickers('black')[1]?.src);
    expect(shape.x + shape.width / 2).toBeCloseTo(800, 0);
    expect(shape.y + shape.height / 2).toBeCloseTo(450, 0);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onAnnounce).toHaveBeenCalledWith(expect.stringContaining('AI generated sticker placed'));
  });

  it('places the colourway chosen in the Style select', () => {
    const { store } = mount();
    const select = utilHost.querySelector<HTMLSelectElement>('.kalotyp-sticker-variant-select');
    if (!select) throw new Error('no variant select');
    select.value = 'white-50';
    select.dispatchEvent(new Event('change'));
    tile('AI').click();
    expect((store.get().shapes[0] as StickerShape).src).toBe(euLabelStickers('white-50')[0]?.src);
  });

  it('removes the selected sticker with the Delete key', () => {
    const { store, onCommit } = mount();
    tile('AI modified').click();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    expect(store.get().shapes).toEqual([]);
    expect(onCommit).toHaveBeenCalledTimes(2);
  });

  it('opens the emoji picker from the Emoji set and places the pick centred, then closes it', () => {
    const { store, onCommit } = mount();
    const picker = stageHost.querySelector<HTMLElement>('[aria-label="Emoji picker"]');
    expect(picker?.hidden).toBe(true);
    utilHost.querySelector<HTMLButtonElement>('.kalotyp-sticker-set[data-set="emoji"]')?.click();
    expect(picker?.hidden).toBe(false);

    const cell = stageHost.querySelector<HTMLButtonElement>('.kalotyp-sticker-emoji-cell');
    if (!cell) throw new Error('no emoji cell');
    cell.click();

    const state = store.get();
    expect(state.shapes).toHaveLength(1);
    const shape = state.shapes[0] as EmojiShape;
    expect(shape.kind).toBe('emoji');
    expect(shape.emoji).toBe(cell.dataset.char);
    expect(state.selectedId).toBe(shape.id);
    expect(shape.x + shape.size / 2).toBeCloseTo(800, 0);
    expect(shape.y + shape.size / 2).toBeCloseTo(450, 0);
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(picker?.hidden).toBe(true);
    // Focus comes back to the strip instead of vanishing with the picker.
    expect(document.activeElement?.classList.contains('kalotyp-sticker-choose-emoji')).toBe(true);

    // The strip's tile reopens it for the next emoji.
    utilHost.querySelector<HTMLButtonElement>('.kalotyp-sticker-choose-emoji')?.click();
    expect(picker?.hidden).toBe(false);
  });

  it('shows an upload button and a hint in an empty "Yours" set', () => {
    mount();
    utilHost.querySelector<HTMLButtonElement>('.kalotyp-sticker-set[data-set="custom"]')?.click();
    expect(utilHost.querySelector('.kalotyp-sticker-upload')).toBeTruthy();
    expect(utilHost.querySelector('.kalotyp-sticker-hint')).toBeTruthy();
  });

  it('leaves the selected sticker alone while arrow keys move through the emoji grid', () => {
    const { store } = mount();
    tile('AI').click();
    const before = store.get().shapes[0];
    utilHost.querySelector<HTMLButtonElement>('.kalotyp-sticker-set[data-set="emoji"]')?.click();
    const cell = stageHost.querySelector<HTMLButtonElement>('.kalotyp-sticker-emoji-cell');
    cell?.focus();
    cell?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    cell?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    expect(store.get().shapes[0]).toBe(before);
  });

  it('shows a failed upload in the panel, not only to screen readers', async () => {
    mount();
    utilHost.querySelector<HTMLButtonElement>('.kalotyp-sticker-set[data-set="custom"]')?.click();
    const input = utilHost.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('no file input');
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File(['nope'], 'broken.svg', { type: 'image/svg+xml' })],
    });
    input.dispatchEvent(new Event('change'));
    const notice = utilHost.querySelector<HTMLElement>('.kalotyp-sticker-notice');
    await vi.waitFor(() => expect(notice?.hidden).toBe(false));
    expect(notice?.textContent).toBe('That SVG file could not be read.');

    // Switching sets clears it.
    utilHost.querySelector<HTMLButtonElement>('.kalotyp-sticker-set[data-set="eu"]')?.click();
    expect(notice?.hidden).toBe(true);
  });

  it('moves focus to the neighbouring tile after removing an upload', () => {
    saveCustomStickers('test-site', [
      { id: 'a', label: 'Alpha', src: 'data:image/png;base64,AAAA', width: 1, height: 1 },
      { id: 'b', label: 'Beta', src: 'data:image/png;base64,AAAA', width: 1, height: 1 },
    ]);
    mount();
    utilHost.querySelector<HTMLButtonElement>('.kalotyp-sticker-set[data-set="custom"]')?.click();
    const removeAlpha = utilHost.querySelector<HTMLButtonElement>(
      'button[aria-label="Remove Alpha from your stickers"]',
    );
    removeAlpha?.click();
    expect(document.activeElement?.getAttribute('aria-label')).toBe(
      'Remove Beta from your stickers',
    );
    const removeBeta = document.activeElement;
    if (removeBeta instanceof HTMLButtonElement) removeBeta.click();
    expect(document.activeElement?.classList.contains('kalotyp-sticker-upload')).toBe(true);
  });

  it('moves focus off the Delete button once the selection is gone', () => {
    mount();
    tile('AI').click();
    const deleteButton = utilHost.querySelector<HTMLButtonElement>('.kalotyp-annotate-delete');
    deleteButton?.focus();
    deleteButton?.click();
    expect(deleteButton?.disabled).toBe(true);
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Add AI sticker');
  });
});
