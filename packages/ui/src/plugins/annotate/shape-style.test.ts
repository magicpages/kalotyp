import { HIGHLIGHT_DEFAULT_COLOR, type HighlightShape } from '@magicpages/kalotyp-core';
import { describe, expect, it } from 'vitest';
import { applyColorToShape, shapeStyle } from './shape-style.js';

const highlight: HighlightShape = {
  id: 'h',
  kind: 'highlight',
  points: [{ x: 0, y: 0 }],
  color: HIGHLIGHT_DEFAULT_COLOR,
  strokeWidth: 20,
};

describe('highlighter color', () => {
  it('stays see-through in any color, and shows up as that color in the controls', () => {
    const blue = applyColorToShape(highlight, '#007aff');
    expect(blue).toMatchObject({ color: 'rgba(0, 122, 255, 0.35)' });
    expect(shapeStyle(blue).color).toBe('#007aff');
  });

  it('shows its yellow in the controls', () => {
    expect(shapeStyle(highlight).color).toBe('#ffeb3b');
  });
});
