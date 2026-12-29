/**
 * Sticker tab. Edits the annotate store (stickers and emoji are annotate
 * shapes), reusing the annotate stage, selection handles, coordinate inputs
 * and keyboard handling. The canvas only selects and moves; placing happens
 * from the library panel or the emoji picker.
 */

import {
  type AnnotateState,
  addShape,
  computeViewport,
  createCenteredEmoji,
  createCenteredSticker,
  deleteShape,
  mintShapeId,
  onStickerImageReady,
  type Point,
  pickShape,
  pointDisplayToImage,
  replaceShape,
  type Shape,
  type SourceImage,
  type Store,
  selectShape,
  translateShape,
  type Viewport,
  type ViewportController,
} from '@magicpages/kalotyp-core';
import { STAGE_PADDING_PX } from '../../canvas/stage-padding.js';
import { attachPointerDrag, clientToElement } from '../../dom/pointer-drag.js';
import { buildCoordInputs } from '../annotate/coord-inputs.js';
import { paintImageLayer, paintShapesLayer } from '../annotate/render.js';
import { buildSelectionLayer, selectedShapeOf } from '../annotate/selection.js';
import { attachShapeKeyboard } from '../annotate/shape-keyboard.js';
import { buildAnnotateStage } from '../annotate/stage.js';
import { startBodyMoveGesture, type ToolGestureContext } from '../annotate/tools.js';
import type { LibrarySticker } from './assets.js';
import { buildEmojiPicker } from './emoji-picker.js';
import type { StickerLibrary } from './library.js';
import { buildStickerPanel } from './panel.js';

export interface MountStickerOptions {
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  readonly source: SourceImage;
  readonly store: Store<AnnotateState>;
  readonly library: StickerLibrary;
  readonly viewport?: ViewportController;
  readonly onCommit?: () => void;
  readonly onAnnounce?: (message: string) => void;
}

export interface MountStickerHandle {
  destroy(): void;
}

export function mountStickerUtility(options: MountStickerOptions): MountStickerHandle {
  const { stageHost, utilHost, source, store, library, viewport: controller } = options;
  const commit = options.onCommit ?? (() => {});
  const announce = options.onAnnounce ?? (() => {});
  const imageSize = { width: source.width, height: source.height };

  const stage = buildAnnotateStage();
  // The canvas only selects and moves here; reuse annotate's select cursor.
  stage.container.dataset.tool = 'select';
  stageHost.appendChild(stage.container);

  let viewport: Viewport = computeViewport(
    { width: 1, height: 1, padding: STAGE_PADDING_PX },
    imageSize,
  );

  function recomputeViewport(): void {
    const rect = stage.container.getBoundingClientRect();
    const stageDims = { width: rect.width, height: rect.height, padding: STAGE_PADDING_PX };
    viewport = controller
      ? controller.computeViewport(stageDims, imageSize)
      : computeViewport(stageDims, imageSize);
  }

  function paintShapes(): void {
    const rect = stage.container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    paintShapesLayer(stage.shapesCanvas, store.get().shapes, rect.width, rect.height, viewport);
  }

  function paintAll(): void {
    const rect = stage.container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    paintImageLayer(stage.imageCanvas, source, rect.width, rect.height, viewport);
    paintShapes();
    selectionLayer.update(selectedShapeOf(store.get()), viewport);
  }

  function toImageSpace(point: { clientX: number; clientY: number }): Point {
    return pointDisplayToImage(
      clientToElement(stage.container, point.clientX, point.clientY),
      viewport,
    );
  }

  const toolContext: ToolGestureContext = {
    store,
    toImageSpace,
    // No drawing tools on this tab, so nothing paints to the live layer.
    setLiveShape: () => {},
    commit,
  };

  const selectionLayer = buildSelectionLayer({
    host: stage.handlesLayer,
    stageElement: stage.container,
    toolContext,
    getViewport: () => viewport,
  });

  const removeHitDrag = attachPointerDrag(stage.hitArea, (event) => {
    const picked = pickShape(store.get().shapes, toImageSpace(event));
    if (!picked) {
      if (store.get().selectedId !== null) store.update((current) => selectShape(current, null));
      return null;
    }
    if (store.get().selectedId !== picked.id) {
      store.update((current) => selectShape(current, picked.id));
    }
    return startBodyMoveGesture(toolContext, event, picked.id, picked, translateShape, (next) =>
      store.update((current) => replaceShape(current, next)),
    );
  });

  const coordInputs = buildCoordInputs({
    onShapeChanged: (shape) => {
      store.update((current) => replaceShape(current, shape));
      commit();
    },
  });
  // A pointer gesture on the stage ends typing: blur so the typed value
  // commits and the gesture's geometry syncs back (see annotate mount).
  const blurCoordInputOnStagePointer = (): void => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && coordInputs.container.contains(active)) active.blur();
  };
  stage.container.addEventListener('pointerdown', blurCoordInputOnStagePointer, true);

  function addCentred(create: (id: string) => Shape, label: string): void {
    store.update((current) => {
      const { id, nextShapeNumber } = mintShapeId(current);
      return { ...addShape(current, create(id)), nextShapeNumber };
    });
    commit();
    announce(`${label} placed at center. Use arrow keys to nudge, or edit coordinates below.`);
  }

  function place(sticker: LibrarySticker): void {
    addCentred(
      (id) => createCenteredSticker(sticker, { imageSize, id }),
      `${sticker.label} sticker`,
    );
  }

  // Emoji picker: an overlay on the stage. Picking places the emoji and closes
  // the picker so the placed emoji is visible and its handles are reachable.
  // Closing returns focus to the "Choose emoji" tile so it isn't lost with the
  // hidden picker.
  const emojiPicker = buildEmojiPicker({
    host: stage.container,
    onSelect: (char) => {
      emojiPicker.hide();
      addCentred((id) => createCenteredEmoji(char, { imageSize, id }), `${char} emoji`);
      panel.focusEmojiTile();
    },
    onClose: () => {
      emojiPicker.hide();
      panel.focusEmojiTile();
    },
  });

  const panel = buildStickerPanel({
    initialSet: library.set,
    initialVariant: library.variant,
    stickersFor: (set, variant) => library.stickersFor(set, variant),
    coordInputs: coordInputs.container,
    onPick: place,
    onChooseEmoji: () => emojiPicker.show(),
    onUpload: (file) => {
      panel.setBusy(true);
      panel.setNotice(null);
      void library.upload(file).then((result) => {
        // The library notifies the panel on screen (see `subscribe` below);
        // if the user left the tab meanwhile, this panel is gone and only the
        // announcement still matters.
        announce(result.message);
        if (disposed) return;
        panel.setBusy(false);
        // Problems stay on screen; a plain success only needs the announcement.
        panel.setNotice(result.status === 'saved' ? null : result.message);
      });
    },
    onRemoveCustom: (sticker) => {
      const result = library.remove(sticker);
      panel.setNotice(result.status === 'saved' ? null : result.message);
      announce(result.message);
    },
    onDeleteSelected: () => {
      const id = store.get().selectedId;
      if (!id) return;
      store.update((current) => deleteShape(current, id));
      commit();
    },
    onSetChange: (set) => {
      library.set = set;
      if (set === 'emoji') emojiPicker.show();
      else emojiPicker.hide();
    },
    onVariantChange: (variant) => {
      library.variant = variant;
    },
  });
  let disposed = false;
  const unsubscribeLibrary = library.subscribe(() => panel.refresh());
  utilHost.appendChild(panel.container);
  panel.setCanDelete(store.get().selectedId !== null);
  coordInputs.updateForShape(selectedShapeOf(store.get()));

  recomputeViewport();
  paintAll();

  const resizeObserver = new ResizeObserver(() => {
    recomputeViewport();
    paintAll();
  });
  resizeObserver.observe(stage.container);

  let viewportRafScheduled = false;
  const unsubscribeViewport = controller?.subscribe(() => {
    if (viewportRafScheduled) return;
    viewportRafScheduled = true;
    requestAnimationFrame(() => {
      viewportRafScheduled = false;
      recomputeViewport();
      paintAll();
    });
  });

  let lastShapes = store.get().shapes;
  let lastSelected = store.get().selectedId;
  const unsubscribe = store.subscribe((next) => {
    const shapesChanged = next.shapes !== lastShapes;
    const selectionChanged = next.selectedId !== lastSelected;
    if (shapesChanged) {
      lastShapes = next.shapes;
      paintShapes();
    }
    if (selectionChanged) {
      lastSelected = next.selectedId;
      panel.setCanDelete(next.selectedId !== null);
    }
    selectionLayer.update(selectedShapeOf(next), viewport);
    if (selectionChanged || shapesChanged) coordInputs.updateForShape(selectedShapeOf(next));
  });

  const detachKeyboard = attachShapeKeyboard({ store, commit, announce });
  const stopStickerWatch = onStickerImageReady(paintShapes);

  return {
    destroy() {
      disposed = true;
      unsubscribeLibrary();
      detachKeyboard();
      stopStickerWatch();
      removeHitDrag();
      unsubscribe();
      unsubscribeViewport?.();
      resizeObserver.disconnect();
      stage.container.removeEventListener('pointerdown', blurCoordInputOnStagePointer, true);
      coordInputs.destroy();
      emojiPicker.destroy();
      selectionLayer.destroy();
      stage.container.remove();
      panel.container.remove();
    },
  };
}
