/**
 * Sticker tab behaviour a user relies on: picking a tile places that sticker
 * centred and selected (one undo step), the colourway select swaps which EU
 * label variant gets placed, and Delete removes the selection.
 */

import {
  type AnnotateState,
  createStore,
  initialAnnotateState,
  type SourceImage,
  type StickerShape,
} from '@magicpages/kalotyp-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { euLabelStickers } from './assets.js';
import { createStickerLibrary } from './library.js';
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

  it('shows the bundled extras and an upload button for your own stickers', () => {
    mount();
    utilHost.querySelector<HTMLButtonElement>('.kalotyp-sticker-set[data-set="extras"]')?.click();
    expect(tile('Rocket')).toBeTruthy();
    utilHost.querySelector<HTMLButtonElement>('.kalotyp-sticker-set[data-set="custom"]')?.click();
    expect(utilHost.querySelector('.kalotyp-sticker-upload')).toBeTruthy();
    expect(utilHost.querySelector('.kalotyp-sticker-hint')).toBeTruthy();
  });
});
