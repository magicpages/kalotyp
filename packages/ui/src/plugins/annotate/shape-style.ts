/** Reads and writes color and line width across the different kinds of shapes. */

import type { Shape, StylePalette } from '@magicpages/kalotyp-core';

/** Alpha of the highlighter, so what's under it stays readable. */
const HIGHLIGHT_ALPHA = 0.35;

export function applyColorToShape(shape: Shape, color: string): Shape {
  switch (shape.kind) {
    case 'rect':
    case 'ellipse':
      return { ...shape, strokeColor: color };
    case 'text':
    case 'arrow':
    case 'freehand':
      return { ...shape, color };
    case 'highlight':
      return { ...shape, color: seeThrough(color) };
    case 'emoji':
    case 'sticker':
      // They carry their own colors.
      return shape;
  }
}

export function applyStrokeWidthToShape(shape: Shape, strokeWidth: number): Shape {
  switch (shape.kind) {
    case 'rect':
    case 'ellipse':
    case 'arrow':
    case 'freehand':
    case 'highlight':
      return { ...shape, strokeWidth };
    case 'text':
    case 'emoji':
    case 'sticker':
      return shape;
  }
}

/** The style of a shape, for the controls to show. */
export function shapeStyle(shape: Shape): Partial<Pick<StylePalette, 'color' | 'strokeWidth'>> {
  switch (shape.kind) {
    case 'rect':
    case 'ellipse':
      return { color: shape.strokeColor, strokeWidth: shape.strokeWidth };
    case 'arrow':
    case 'freehand':
      return { color: shape.color, strokeWidth: shape.strokeWidth };
    case 'highlight':
      return { color: opaqueHex(shape.color), strokeWidth: shape.strokeWidth };
    case 'text':
      return { color: shape.color };
    case 'emoji':
    case 'sticker':
      return {};
  }
}

function seeThrough(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${HIGHLIGHT_ALPHA})`;
}

function opaqueHex(color: string): string {
  const rgb = color.match(/^rgba?\((\d+), ?(\d+), ?(\d+)/);
  if (!rgb) return color;
  return `#${rgb
    .slice(1, 4)
    .map((part) => Number(part).toString(16).padStart(2, '0'))
    .join('')}`;
}
