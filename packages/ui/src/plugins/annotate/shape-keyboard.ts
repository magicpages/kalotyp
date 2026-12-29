/**
 * Document-level keyboard handling for a selected shape: Esc deselects,
 * Delete/Backspace removes, arrow keys nudge (Shift = 10px). Shared by the
 * Annotate and Sticker tabs, which edit the same shape store.
 */

import {
  type AnnotateState,
  deleteShape,
  replaceShape,
  type Store,
  selectShape,
  translateShape,
} from '@magicpages/kalotyp-core';
import { onEscape } from '../../dom/escape.js';
import { selectedShapeOf } from './selection.js';

export interface ShapeKeyboardOptions {
  readonly store: Store<AnnotateState>;
  /** Record a history step after a delete or nudge. */
  readonly commit: () => void;
  /** Polite live-region announcement. */
  readonly announce: (message: string) => void;
}

/** Install the handler on `document`; returns the detach function. */
export function attachShapeKeyboard(options: ShapeKeyboardOptions): () => void {
  const { store, commit, announce } = options;
  const onKeyDown = (event: KeyboardEvent): void => {
    // `event.target` is an EventTarget; keydown on `document` always comes
    // from an Element (or the document itself, which isEditableTarget rejects).
    const target = event.target instanceof Element ? event.target : null;
    if (isEditableTarget(target)) return;
    // Popovers that handle their own keys (the emoji picker's grid uses the
    // arrows, Esc closes it) opt out of the canvas shortcuts.
    if (target?.closest('[data-kalotyp-own-keys]')) return;
    const state = store.get();
    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (state.selectedId === null) return;
      event.preventDefault();
      const id = state.selectedId;
      store.update((current) => deleteShape(current, id));
      commit();
      return;
    }
    if (
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight'
    ) {
      const selected = selectedShapeOf(state);
      if (!selected) return;
      // Leave Ctrl/Alt/Meta + Arrow to the OS and browser.
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      // There the arrows move between tools.
      if (target?.closest('[role="tablist"]')) return;
      const step = event.shiftKey ? 10 : 1;
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
      event.preventDefault();
      const moved = translateShape(selected, dx, dy);
      store.update((current) => replaceShape(current, moved));
      commit();
    }
  };
  const stopEscape = onEscape((event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (isEditableTarget(target) || target?.closest('[data-kalotyp-own-keys]')) return false;
    if (store.get().selectedId === null) return false;
    store.update((current) => selectShape(current, null));
    // Focus doesn't move, so a screen reader user needs a cue.
    announce('Selection cleared.');
    return true;
  });
  // Capture phase so the tab sees Delete before the editor's document-level
  // shortcut handler; ignored keys fall through.
  document.addEventListener('keydown', onKeyDown, true);
  return () => {
    stopEscape();
    document.removeEventListener('keydown', onKeyDown, true);
  };
}

/** Inputs, textareas, selects and contenteditable keep their own key handling. */
function isEditableTarget(target: Element | null): boolean {
  if (!target) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target instanceof HTMLElement && target.isContentEditable;
}
