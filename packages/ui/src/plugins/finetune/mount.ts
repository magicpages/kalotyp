import {
  type FinetuneState,
  resetAllFinetune,
  resetFinetune,
  type SourceImage,
  type Store,
  setFinetune,
  type ViewportController,
} from '@magicpages/kalotyp-core';
import { buildPreviewCanvas, previewViewportFor } from '../../canvas/preview-canvas.js';
import { buildFinetunePanel } from './panel.js';
import { buildFinetunePreviewPipeline } from './preview.js';

export interface MountFinetuneOptions {
  readonly stageHost: HTMLElement;
  readonly utilHost: HTMLElement;
  readonly source: SourceImage;
  readonly store: Store<FinetuneState>;
  /** Editor-level zoom + pan controller. Optional in jsdom tests. */
  readonly viewport?: ViewportController;
  /** Fires on slider `change` / number `change` / reset (one undo entry per drag, not per `input`). */
  readonly onCommit?: () => void;
}

export interface MountFinetuneHandle {
  destroy(): void;
}

export function mountFinetuneUtility(options: MountFinetuneOptions): MountFinetuneHandle {
  const { stageHost, utilHost, source, store, viewport: controller } = options;
  const commit = options.onCommit ?? noop;

  const preview = buildPreviewCanvas();
  stageHost.appendChild(preview.container);

  const pipeline = buildFinetunePreviewPipeline({
    canvas: preview.canvas,
    sourceBitmap: source.bitmap,
  });

  const panel = buildFinetunePanel({
    onSliderInput: (key, value) => store.set(setFinetune(store.get(), key, value)),
    onSliderCommit: () => commit(),
    onNumberCommit: (key, value) => {
      store.set(setFinetune(store.get(), key, value));
      commit();
    },
    onRowReset: (key) => {
      store.set(resetFinetune(store.get(), key));
      commit();
    },
    onResetAll: () => {
      store.update(() => resetAllFinetune());
      commit();
    },
  });
  utilHost.appendChild(panel.container);

  let upstreamSize = { width: 0, height: 0 };

  function repaint(): void {
    const v = previewViewportFor(
      preview.container,
      { width: source.width, height: source.height },
      controller,
    );
    if (!v) return;
    const display = v.viewport.displayRect;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const pxW = Math.max(1, Math.round(display.width * dpr));
    const pxH = Math.max(1, Math.round(display.height * dpr));

    // Canvas is the math's surface (pipeline does getImageData/putImageData) — no transformed ctx, so paintPreview's DPR dance doesn't apply.
    preview.canvas.style.width = `${display.width}px`;
    preview.canvas.style.height = `${display.height}px`;
    preview.canvas.style.position = 'absolute';
    preview.canvas.style.left = `${display.x}px`;
    preview.canvas.style.top = `${display.y}px`;

    // Skip the CPU rebuild during pinch — CSS interp on the existing buffer is good enough; post-gesture repaint sharpens.
    const pinching = controller?.getPinching() ?? false;
    if (!pinching && (upstreamSize.width !== pxW || upstreamSize.height !== pxH)) {
      upstreamSize = { width: pxW, height: pxH };
      pipeline.rebuild(pxW, pxH);
    }

    pipeline.paint(store.get());
  }

  panel.sync(store.get());
  repaint();

  const resizeObserver = new ResizeObserver(() => repaint());
  resizeObserver.observe(preview.container);

  let viewportRafScheduled = false;
  const unsubscribeViewport = controller?.subscribe(() => {
    if (viewportRafScheduled) return;
    viewportRafScheduled = true;
    requestAnimationFrame(() => {
      viewportRafScheduled = false;
      repaint();
    });
  });

  let rafScheduled = false;
  const unsubscribe = store.subscribe((next) => {
    panel.sync(next);
    if (rafScheduled) return;
    rafScheduled = true;
    requestAnimationFrame(() => {
      rafScheduled = false;
      pipeline.paint(store.get());
    });
  });

  return {
    destroy() {
      unsubscribe();
      unsubscribeViewport?.();
      resizeObserver.disconnect();
      pipeline.dispose();
      preview.container.remove();
      panel.container.remove();
    },
  };
}

function noop(): void {}
