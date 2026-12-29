import { DEFAULT_FINETUNE_STATE } from '@magicpages/kalotyp-core';
import { describe, expect, it, vi } from 'vitest';
import { buildFinetunePanel } from './panel.js';

function build() {
  const options = {
    onSliderInput: vi.fn(),
    onSliderCommit: vi.fn(),
    onNumberCommit: vi.fn(),
    onRowReset: vi.fn(),
    onResetAll: vi.fn(),
  };
  const panel = buildFinetunePanel(options);
  const row = (key: string) =>
    panel.container.querySelector<HTMLElement>(`.kalotyp-finetune-row[data-adjustment="${key}"]`);
  const pick = (key: string) =>
    panel.container.querySelector<HTMLButtonElement>(
      `.kalotyp-finetune-pick[data-adjustment="${key}"]`,
    );
  return { panel, options, row, pick };
}

describe('finetune panel', () => {
  it('shows one slider, for the picked adjustment', () => {
    const { panel, row, pick } = build();
    pick('contrast')?.click();
    const visible = [...panel.container.querySelectorAll<HTMLElement>('.kalotyp-finetune-row')];
    expect(visible.filter((el) => !el.hidden)).toEqual([row('contrast')]);
    expect(pick('contrast')?.getAttribute('aria-pressed')).toBe('true');
    expect(pick('brightness')?.getAttribute('aria-pressed')).toBe('false');
  });

  it('keeps a changed value visible when another adjustment is picked', () => {
    const { panel, pick } = build();
    panel.sync({ ...DEFAULT_FINETUNE_STATE, contrast: 20 });
    pick('gamma')?.click();
    expect(pick('contrast')?.textContent).toContain('20');
    expect(pick('brightness')?.textContent).not.toContain('0');
  });

  it('goes back from the slider to the list', () => {
    const { panel, pick } = build();
    pick('contrast')?.click();
    expect(panel.container.hasAttribute('data-editing')).toBe(true);
    panel.container.querySelector<HTMLButtonElement>('.kalotyp-panel-back')?.click();
    expect(panel.container.hasAttribute('data-editing')).toBe(false);
  });
});
