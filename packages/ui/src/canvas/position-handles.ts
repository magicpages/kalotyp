import {
  type CornerHandle,
  type EdgeHandle,
  type Rect,
  rectImageToDisplay,
  type Viewport,
} from '@magicpages/kalotyp-core';

/**
 * Position corner anchors, edge handles, and body hit-area to match the crop rect.
 *
 * Corner buttons aren't positioned directly: they live inside an anchor that sits at the
 * corner point, and crop.css places the bracket on the inside of that corner. Edges are
 * inset by 12px on each end so they don't overlap the corner brackets.
 */
export interface PositionHandlesInput {
  readonly cropRectImage: Rect;
  readonly viewport: Viewport;
  readonly cornerAnchors: Readonly<Record<CornerHandle, HTMLElement>>;
  readonly edgeHandles: Readonly<Record<EdgeHandle, HTMLElement>>;
  readonly bodyHitArea: HTMLElement;
}

const CORNER_INSET = 12;
const BRACKET_MAX = 24;
const BRACKET_MIN = 8;

export function positionHandles(input: PositionHandlesInput): void {
  const display = rectImageToDisplay(input.cropRectImage, input.viewport);
  const { cornerAnchors, edgeHandles, bodyHitArea } = input;

  bodyHitArea.style.left = `${display.x}px`;
  bodyHitArea.style.top = `${display.y}px`;
  bodyHitArea.style.width = `${display.width}px`;
  bodyHitArea.style.height = `${display.height}px`;

  setAnchor(cornerAnchors.tl, display.x, display.y);
  setAnchor(cornerAnchors.tr, display.x + display.width, display.y);
  setAnchor(cornerAnchors.bl, display.x, display.y + display.height);
  setAnchor(cornerAnchors.br, display.x + display.width, display.y + display.height);

  // The brackets sit inside the crop, so they shrink with it: a small crop still
  // has a middle to move it by.
  const bracket = Math.min(display.width, display.height) / 3;
  for (const anchor of Object.values(cornerAnchors)) {
    anchor.style.setProperty(
      '--kalotyp-bracket',
      `${Math.round(Math.min(BRACKET_MAX, Math.max(BRACKET_MIN, bracket)))}px`,
    );
    // Room for a finger on the inside as well, once the crop is large enough: at
    // the edge of the stage, part of the outside is cut off.
    anchor.style.setProperty('--kalotyp-bracket-reach', bracket >= 40 ? '8px' : '0px');
  }

  const horizontalLength = Math.max(0, display.width - CORNER_INSET * 2);
  const verticalLength = Math.max(0, display.height - CORNER_INSET * 2);

  setHorizontalEdge(edgeHandles.t, display.x + CORNER_INSET, display.y, horizontalLength);
  setHorizontalEdge(
    edgeHandles.b,
    display.x + CORNER_INSET,
    display.y + display.height,
    horizontalLength,
  );
  setVerticalEdge(edgeHandles.l, display.x, display.y + CORNER_INSET, verticalLength);
  setVerticalEdge(
    edgeHandles.r,
    display.x + display.width,
    display.y + CORNER_INSET,
    verticalLength,
  );
}

function setAnchor(anchor: HTMLElement, x: number, y: number): void {
  anchor.style.left = `${x}px`;
  anchor.style.top = `${y}px`;
}

function setHorizontalEdge(handle: HTMLElement, x: number, y: number, length: number): void {
  handle.style.left = `${x}px`;
  handle.style.top = `${y}px`;
  handle.style.width = `${length}px`;
}

function setVerticalEdge(handle: HTMLElement, x: number, y: number, length: number): void {
  handle.style.left = `${x}px`;
  handle.style.top = `${y}px`;
  handle.style.height = `${length}px`;
}
