/**
 * Sticker tab panel: a set switcher (EU AI labels / Emoji / Yours), a
 * horizontally scrolling strip of tiles for the active set, and the
 * selection row (coordinate inputs + delete). Clicking a tile places that
 * sticker; the Emoji set's tile opens the emoji picker. Every action is a
 * plain button, so the whole tab is keyboard-usable.
 */

import { buildNumbersToggle } from '../../dom/numbers-toggle.js';
import { icon } from '../../icons.js';
import { EU_LABEL_VARIANTS, type EuLabelVariant, type LibrarySticker } from './assets.js';
import { ACCEPTED_STICKER_TYPES } from './upload.js';

/** Sets whose tiles are image stickers from the library. */
export type ImageStickerSet = 'eu' | 'custom';
export type StickerSet = ImageStickerSet | 'emoji';

const SETS: ReadonlyArray<{ readonly id: StickerSet; readonly label: string }> = [
  { id: 'eu', label: 'AI labels' },
  { id: 'emoji', label: 'Emoji' },
  { id: 'custom', label: 'Yours' },
];

export interface StickerPanelOptions {
  readonly initialSet: StickerSet;
  readonly initialVariant: EuLabelVariant;
  /** Stickers shown for a set (the EU set depends on the colourway). */
  readonly stickersFor: (
    set: ImageStickerSet,
    variant: EuLabelVariant,
  ) => ReadonlyArray<LibrarySticker>;
  readonly coordInputs: HTMLElement;
  readonly onPick: (sticker: LibrarySticker) => void;
  /** The Emoji set's "Choose emoji" tile was pressed. */
  readonly onChooseEmoji: () => void;
  readonly onUpload: (file: File) => void;
  readonly onRemoveCustom: (sticker: LibrarySticker) => void;
  readonly onDeleteSelected: () => void;
  readonly onSetChange: (set: StickerSet) => void;
  readonly onVariantChange: (variant: EuLabelVariant) => void;
}

export interface StickerPanel {
  readonly container: HTMLDivElement;
  /** Re-render the tiles (after an upload or removal). */
  refresh(): void;
  setCanDelete(canDelete: boolean): void;
  setBusy(busy: boolean): void;
  /** Show an upload problem under the tiles; `null` clears it. */
  setNotice(message: string | null): void;
  /** Return focus to the "Choose emoji" tile (after the picker closes). */
  focusEmojiTile(): void;
}

export function buildStickerPanel(options: StickerPanelOptions): StickerPanel {
  let activeSet = options.initialSet;
  let variant = options.initialVariant;

  const container = document.createElement('div');
  container.className = 'kalotyp-panel kalotyp-sticker-panel';

  const header = document.createElement('div');
  header.className = 'kalotyp-sticker-header';

  const setGroup = document.createElement('div');
  setGroup.className = 'kalotyp-sticker-sets';
  setGroup.setAttribute('role', 'group');
  setGroup.setAttribute('aria-label', 'Sticker set');
  const setButtons = new Map<StickerSet, HTMLButtonElement>();
  for (const set of SETS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'kalotyp-chip kalotyp-sticker-set';
    button.dataset.set = set.id;
    button.textContent = set.label;
    button.addEventListener('click', () => {
      if (activeSet === set.id) return;
      activeSet = set.id;
      setNotice(null);
      options.onSetChange(set.id);
      render();
    });
    setButtons.set(set.id, button);
    setGroup.appendChild(button);
  }

  const variantField = document.createElement('label');
  variantField.className = 'kalotyp-sticker-variant';
  const variantText = document.createElement('span');
  variantText.textContent = 'Style';
  const variantSelect = document.createElement('select');
  variantSelect.className = 'kalotyp-input kalotyp-select kalotyp-sticker-variant-select';
  for (const option of EU_LABEL_VARIANTS) {
    const el = document.createElement('option');
    el.value = option.id;
    el.textContent = option.label;
    variantSelect.appendChild(el);
  }
  variantSelect.value = variant;
  variantSelect.addEventListener('change', () => {
    const next = EU_LABEL_VARIANTS.find((v) => v.id === variantSelect.value);
    if (!next) return;
    variant = next.id;
    options.onVariantChange(variant);
    render();
  });
  variantField.append(variantText, variantSelect);
  header.append(setGroup, variantField);

  const strip = document.createElement('div');
  strip.className = 'kalotyp-sticker-strip';
  strip.setAttribute('role', 'group');

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = ACCEPTED_STICKER_TYPES;
  fileInput.hidden = true;
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    // Reset so picking the same file again still fires `change`.
    fileInput.value = '';
    if (file) options.onUpload(file);
  });

  const uploadButton = document.createElement('button');
  uploadButton.type = 'button';
  uploadButton.className = 'kalotyp-sticker-tile kalotyp-sticker-action kalotyp-sticker-upload';
  uploadButton.innerHTML = `<span class="kalotyp-sticker-tile-art">${icon('upload', { width: 20, height: 20 })}</span><span class="kalotyp-sticker-tile-label">Upload</span>`;
  uploadButton.setAttribute('aria-label', 'Upload an image to your stickers');
  uploadButton.addEventListener('click', () => fileInput.click());

  const emojiButton = document.createElement('button');
  emojiButton.type = 'button';
  emojiButton.className =
    'kalotyp-sticker-tile kalotyp-sticker-action kalotyp-sticker-choose-emoji';
  emojiButton.innerHTML = `<span class="kalotyp-sticker-tile-art">${icon('emoji', { width: 20, height: 20 })}</span><span class="kalotyp-sticker-tile-label">Choose emoji</span>`;
  emojiButton.setAttribute('aria-label', 'Choose an emoji');
  emojiButton.addEventListener('click', () => options.onChooseEmoji());

  const selectionRow = document.createElement('div');
  selectionRow.className = 'kalotyp-sticker-selection';
  const deleteButton = document.createElement('button');
  deleteButton.type = 'button';
  deleteButton.className = 'kalotyp-chip kalotyp-sticker-delete';
  deleteButton.innerHTML = icon('delete');
  deleteButton.title = 'Delete (Del)';
  deleteButton.setAttribute('aria-label', 'Delete selected sticker');
  deleteButton.disabled = true;
  deleteButton.addEventListener('click', () => {
    options.onDeleteSelected();
    // The button disables itself once nothing is selected; move focus to the
    // tiles so it isn't left on a disabled control.
    if (deleteButton.disabled) strip.querySelector('button')?.focus();
  });
  const numbers = buildNumbersToggle(options.coordInputs, 'Exact size');
  selectionRow.append(deleteButton, numbers.container);

  const notice = document.createElement('p');
  notice.className = 'kalotyp-sticker-notice';
  notice.hidden = true;

  container.append(header, strip, notice, selectionRow, fileInput);

  function setNotice(message: string | null): void {
    notice.textContent = message ?? '';
    notice.hidden = message === null;
  }

  function render(): void {
    for (const [id, button] of setButtons) {
      button.setAttribute('aria-pressed', String(id === activeSet));
    }
    variantField.hidden = activeSet !== 'eu';
    const setLabel = SETS.find((s) => s.id === activeSet)?.label ?? '';
    strip.setAttribute('aria-label', setLabel);
    strip.dataset.set = activeSet;

    if (activeSet === 'emoji') {
      strip.replaceChildren(emojiButton);
      return;
    }
    const tiles: HTMLElement[] = [];
    if (activeSet === 'custom') tiles.push(uploadButton);
    for (const sticker of options.stickersFor(activeSet, variant)) {
      tiles.push(activeSet === 'custom' ? customTile(sticker) : stickerTile(sticker));
    }
    strip.replaceChildren(...tiles);
    if (activeSet === 'custom' && tiles.length === 1) {
      const hint = document.createElement('p');
      hint.className = 'kalotyp-sticker-hint';
      hint.textContent = 'Upload a logo or graphic. It stays in your library on this site.';
      strip.appendChild(hint);
    }
  }

  function stickerTile(sticker: LibrarySticker): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'kalotyp-sticker-tile';
    button.dataset.stickerId = sticker.id;
    button.title = sticker.label;
    button.setAttribute('aria-label', `Add ${sticker.label} sticker`);
    const art = document.createElement('span');
    art.className = 'kalotyp-sticker-tile-art';
    const img = document.createElement('img');
    img.src = sticker.src;
    img.alt = '';
    img.draggable = false;
    art.appendChild(img);
    button.appendChild(art);
    button.addEventListener('click', () => options.onPick(sticker));
    return button;
  }

  function customTile(sticker: LibrarySticker): HTMLDivElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'kalotyp-sticker-custom';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'kalotyp-sticker-remove';
    remove.innerHTML = icon('close', { width: 12, height: 12 });
    remove.setAttribute('aria-label', `Remove ${sticker.label} from your stickers`);
    remove.addEventListener('click', () => {
      const index = removeButtons().indexOf(remove);
      options.onRemoveCustom(sticker);
      // The strip re-rendered without this tile: focus the tile that took its
      // place (or the new last one), or the Upload tile once the library is empty.
      const remaining = removeButtons();
      (remaining[Math.min(index, remaining.length - 1)] ?? uploadButton).focus();
    });
    wrapper.append(stickerTile(sticker), remove);
    return wrapper;
  }

  function removeButtons(): HTMLButtonElement[] {
    return Array.from(strip.querySelectorAll<HTMLButtonElement>('.kalotyp-sticker-remove'));
  }

  render();

  return {
    container,
    refresh: render,
    setCanDelete(canDelete) {
      deleteButton.disabled = !canDelete;
    },
    setBusy(busy) {
      uploadButton.disabled = busy;
      uploadButton.setAttribute('aria-busy', String(busy));
    },
    setNotice,
    focusEmojiTile() {
      if (emojiButton.isConnected) emojiButton.focus();
    },
  };
}
