/**
 * Finetune controls: one button per adjustment and a single slider for the
 * picked one, so six adjustments fit in the settings row. On narrow screens the
 * slider takes the row over and a back button returns to the list.
 */

import {
  FINETUNE_ADJUSTMENTS,
  FINETUNE_MAX,
  FINETUNE_MIN,
  FINETUNE_STEP,
  type FinetuneKey,
  type FinetuneState,
} from '@magicpages/kalotyp-core';
import { buildBackButton } from '../../dom/back-button.js';
import { icon } from '../../icons.js';

export interface FinetunePanelOptions {
  onSliderInput(key: FinetuneKey, value: number): void;
  onSliderCommit(): void;
  onNumberCommit(key: FinetuneKey, value: number): void;
  onRowReset(key: FinetuneKey): void;
  onResetAll(): void;
}

export interface FinetunePanel {
  readonly container: HTMLDivElement;
  sync(state: FinetuneState): void;
}

interface AdjustmentControls {
  readonly pick: HTMLButtonElement;
  readonly value: HTMLSpanElement;
  readonly row: HTMLDivElement;
  readonly slider: HTMLInputElement;
  readonly input: HTMLInputElement;
}

export function buildFinetunePanel(options: FinetunePanelOptions): FinetunePanel {
  const container = document.createElement('div');
  container.className = 'kalotyp-panel kalotyp-finetune-panel';
  container.setAttribute('role', 'group');
  container.setAttribute('aria-label', 'Finetune adjustments');

  const list = document.createElement('div');
  list.className = 'kalotyp-panel-tools';

  const detail = document.createElement('div');
  detail.className = 'kalotyp-panel-options';

  const controls = new Map<FinetuneKey, AdjustmentControls>();
  for (const { key, label } of FINETUNE_ADJUSTMENTS) {
    const pick = document.createElement('button');
    pick.type = 'button';
    pick.className = 'kalotyp-chip kalotyp-finetune-pick';
    pick.dataset.adjustment = key;
    const value = document.createElement('span');
    value.className = 'kalotyp-finetune-value';
    pick.append(label, value);
    pick.addEventListener('click', () => {
      show(key);
      container.dataset.editing = '';
      // On narrow screens the slider replaces the list, and the button with it.
      if (pick.offsetParent === null) controls.get(key)?.slider.focus();
    });
    list.appendChild(pick);

    const entry = { pick, value, ...buildRow(key, label, options) };
    detail.appendChild(entry.row);
    controls.set(key, entry);
  }

  const back = buildBackButton('Back to all adjustments', () => {
    delete container.dataset.editing;
    list.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
  });

  const resetAll = document.createElement('button');
  resetAll.type = 'button';
  resetAll.className = 'kalotyp-chip kalotyp-finetune-reset-all';
  resetAll.textContent = 'Reset all';
  resetAll.title = 'Reset every adjustment to 0';
  resetAll.addEventListener('click', options.onResetAll);
  detail.appendChild(resetAll);

  container.append(back, list, detail);

  function show(key: FinetuneKey): void {
    for (const [id, entry] of controls) {
      entry.pick.setAttribute('aria-pressed', String(id === key));
      entry.row.hidden = id !== key;
    }
  }
  const first = FINETUNE_ADJUSTMENTS[0];
  if (first) show(first.key);

  return {
    container,
    sync(state) {
      for (const [key, { slider, input, value }] of controls) {
        const next = state[key];
        if (slider.valueAsNumber !== next) slider.valueAsNumber = next;
        if (Number.parseFloat(input.value || '0') !== next) input.value = String(next);
        value.textContent = next === 0 ? '' : String(next);
      }
    },
  };
}

function buildRow(
  key: FinetuneKey,
  label: string,
  options: FinetunePanelOptions,
): Pick<AdjustmentControls, 'row' | 'slider' | 'input'> {
  const row = document.createElement('div');
  row.className = 'kalotyp-finetune-row';
  row.dataset.adjustment = key;

  // Only needed once the list is hidden (narrow screens); the slider has its own name.
  const name = document.createElement('span');
  name.className = 'kalotyp-finetune-label';
  name.setAttribute('aria-hidden', 'true');
  name.textContent = label;

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.className = 'kalotyp-slider kalotyp-finetune-slider';
  slider.min = String(FINETUNE_MIN);
  slider.max = String(FINETUNE_MAX);
  slider.step = String(FINETUNE_STEP);
  slider.value = '0';
  slider.setAttribute('aria-label', `${label} adjustment`);
  slider.addEventListener('input', () => options.onSliderInput(key, slider.valueAsNumber));
  slider.addEventListener('change', () => options.onSliderCommit());

  const input = document.createElement('input');
  input.type = 'number';
  input.className = 'kalotyp-input kalotyp-finetune-input';
  input.min = String(FINETUNE_MIN);
  input.max = String(FINETUNE_MAX);
  input.step = String(FINETUNE_STEP);
  input.value = '0';
  input.inputMode = 'numeric';
  input.setAttribute('aria-label', `${label} value`);
  input.addEventListener('change', () => {
    const v = input.valueAsNumber;
    if (Number.isFinite(v)) options.onNumberCommit(key, v);
  });

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'kalotyp-chip kalotyp-finetune-row-reset';
  reset.setAttribute('aria-label', `Reset ${label}`);
  reset.title = `Reset ${label}`;
  reset.innerHTML = icon('rotateBack');
  reset.addEventListener('click', () => options.onRowReset(key));

  row.append(name, slider, input, reset);
  return { row, slider, input };
}
