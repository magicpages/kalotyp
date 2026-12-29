import {
  type CropState,
  type HandleDirection,
  pointDisplayToImage,
  type Rect,
  resizeRectFromHandle,
  type Store,
  translateClampedRect,
  type Viewport,
} from '@magicpages/kalotyp-core';
import { attachPointerDrag } from '../../dom/pointer-drag.js';

export interface CropInteractionElements {
  readonly stageElement: HTMLElement;
  readonly handles: Readonly<Record<HandleDirection, HTMLElement>>;
  readonly bodyHitArea: HTMLElement;
}

export interface CropInteractionContext {
  getViewport(): Viewport;
  /** Called once on pointerup so editor history can snapshot. Optional for tests. */
  onCommit?: () => void;
}

export interface CropInteractionHandle {
  destroy(): void;
}

/** Wire eight-handle resize + body translate onto the crop rect. Per-frame rAF-coalesced. */
export function bindCropInteractions(
  elements: CropInteractionElements,
  store: Store<CropState>,
  ctx: CropInteractionContext,
): CropInteractionHandle {
  const cleanups: Array<() => void> = [];

  for (const direction of Object.keys(elements.handles) as HandleDirection[]) {
    const handle = elements.handles[direction];
    cleanups.push(attachResizeGesture(handle, direction, store, ctx));
  }
  cleanups.push(attachTranslateGesture(elements.bodyHitArea, store, ctx));

  return {
    destroy() {
      for (const cleanup of cleanups) cleanup();
    },
  };
}

function attachResizeGesture(
  element: HTMLElement,
  direction: HandleDirection,
  store: Store<CropState>,
  ctx: CropInteractionContext,
): () => void {
  return attachPointerDrag(element, () => {
    const viewport = ctx.getViewport();
    const initial = store.get();
    const bounds: Rect = {
      x: 0,
      y: 0,
      width: initial.imageSize.width,
      height: initial.imageSize.height,
    };
    const aspectRatio = initial.aspectRatio;

    return {
      onMove(point) {
        const stagePoint = clientToStage(element, point.clientX, point.clientY);
        const imagePoint = pointDisplayToImage(stagePoint, viewport);
        const next = resizeRectFromHandle(initial.rect, direction, imagePoint, {
          bounds,
          ...(aspectRatio !== undefined ? { aspectRatio } : {}),
        });
        store.set({ rect: next });
      },
      onCommit() {
        ctx.onCommit?.();
      },
      onCancel() {
        store.set({ rect: initial.rect });
      },
    };
  });
}

function attachTranslateGesture(
  element: HTMLElement,
  store: Store<CropState>,
  ctx: CropInteractionContext,
): () => void {
  return attachPointerDrag(element, (event) => {
    const viewport = ctx.getViewport();
    const initial = store.get();
    const bounds: Rect = {
      x: 0,
      y: 0,
      width: initial.imageSize.width,
      height: initial.imageSize.height,
    };
    const originStage = clientToStage(element, event.clientX, event.clientY);

    return {
      onMove(point) {
        const here = clientToStage(element, point.clientX, point.clientY);
        const dxImage = (here.x - originStage.x) / viewport.scale;
        const dyImage = (here.y - originStage.y) / viewport.scale;
        const next = translateClampedRect(initial.rect, dxImage, dyImage, bounds);
        store.set({ rect: next });
      },
      onCommit() {
        ctx.onCommit?.();
      },
      onCancel() {
        store.set({ rect: initial.rect });
      },
    };
  });
}

function clientToStage(
  element: HTMLElement,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  // Walk up to the stage container so coords are stage-relative regardless of handle nesting.
  const stage = element.closest<HTMLElement>('.kalotyp-stage-container') ?? element;
  const rect = stage.getBoundingClientRect();
  return { x: clientX - rect.left, y: clientY - rect.top };
}
