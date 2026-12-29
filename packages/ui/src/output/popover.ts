/**
 * Save settings, anchored to the arrow next to Save: format, quality, metadata,
 * and what the editor remembers for next time.
 * State commits immediately; no apply button. Unsupported formats
 * (per async runtime probe) are disabled in-place when the probe resolves.
 */

import {
  canEncodeMime,
  type OutputMimeChoice,
  type OutputState,
  type Store,
  setOutputMime,
  setOutputQuality,
  setStripMetadata,
} from '@magicpages/kalotyp-core';
import { openNestedModal } from '../dom/nested-modal.js';
import type { KalotypPreferences } from '../preferences/storage.js';

export interface OpenOutputPopoverOptions {
  readonly host: HTMLElement;
  readonly anchor: HTMLElement;
  readonly store: Store<OutputState>;
  /** The "remember for next time" switches. The output settings live in `store`. */
  readonly preferences: {
    get(): KalotypPreferences;
    update(patch: Partial<KalotypPreferences>): void;
    reset(): void;
  };
  readonly onClose: () => void;
}

export interface OutputPopoverHandle {
  close(): void;
}

const REMEMBER_CHOICES = [
  { key: 'rememberAnnotationStyle', label: 'Annotation color and width' },
  { key: 'rememberFilter', label: 'Last filter' },
  { key: 'rememberFrame', label: 'Last frame' },
] as const;

interface FormatChoice {
  readonly value: OutputMimeChoice;
  readonly label: string;
  readonly description: string;
  /** Mime types the runtime must be able to encode for this option to be usable. */
  readonly requires: ReadonlyArray<string>;
}

const FORMAT_CHOICES: ReadonlyArray<FormatChoice> = [
  {
    value: 'auto',
    label: 'Same as original',
    description: '',
    requires: [],
  },
  {
    value: 'image/webp',
    label: 'WebP',
    description: 'Best compression for most images.',
    requires: ['image/webp'],
  },
  {
    value: 'image/avif',
    label: 'AVIF',
    description: 'Smallest size; slower encode.',
    requires: ['image/avif'],
  },
  {
    value: 'image/jpeg',
    label: 'JPEG',
    description: 'Universal; no transparency.',
    requires: ['image/jpeg'],
  },
  {
    value: 'image/png',
    label: 'PNG',
    description: 'Lossless; preserves transparency.',
    requires: ['image/png'],
  },
];

export function openOutputPopover(options: OpenOutputPopoverOptions): OutputPopoverHandle {
  const { host, anchor, store } = options;

  const body = document.createElement('div');
  body.className = 'kalotyp-output-popover-body';

  const formatLabel = document.createElement('label');
  formatLabel.className = 'kalotyp-output-row';
  const formatLabelText = document.createElement('span');
  formatLabelText.className = 'kalotyp-output-row-label';
  formatLabelText.textContent = 'Format';
  formatLabel.appendChild(formatLabelText);

  const formatSelect = document.createElement('select');
  formatSelect.className = 'kalotyp-input kalotyp-select kalotyp-output-format';
  formatSelect.setAttribute('aria-label', 'Output format');
  for (const choice of FORMAT_CHOICES) {
    const option = document.createElement('option');
    option.value = choice.value;
    option.textContent = choice.label;
    formatSelect.appendChild(option);
  }
  formatSelect.value = store.get().mimeChoice;
  formatSelect.addEventListener('change', () => {
    const value = formatSelect.value as OutputMimeChoice;
    store.update((current) => setOutputMime(current, value));
  });
  formatLabel.appendChild(formatSelect);

  const formatHint = document.createElement('p');
  formatHint.className = 'kalotyp-output-hint';
  formatHint.setAttribute('aria-live', 'polite');

  const qualityLabel = document.createElement('label');
  qualityLabel.className = 'kalotyp-output-row';
  const qualityLabelText = document.createElement('span');
  qualityLabelText.className = 'kalotyp-output-row-label';
  qualityLabelText.textContent = 'Quality';
  qualityLabel.appendChild(qualityLabelText);

  const qualitySlider = document.createElement('input');
  qualitySlider.type = 'range';
  qualitySlider.className = 'kalotyp-slider kalotyp-output-quality';
  qualitySlider.min = '50';
  qualitySlider.max = '100';
  qualitySlider.step = '1';
  qualitySlider.value = String(Math.round(store.get().quality * 100));
  qualitySlider.setAttribute('aria-label', 'Output quality');
  qualitySlider.addEventListener('input', () => {
    store.update((current) => setOutputQuality(current, qualitySlider.valueAsNumber / 100));
  });
  qualityLabel.appendChild(qualitySlider);

  const qualityReadout = document.createElement('span');
  qualityReadout.className = 'kalotyp-output-quality-readout';
  qualityReadout.setAttribute('aria-hidden', 'true');
  qualityReadout.textContent = `${Math.round(store.get().quality * 100)}`;
  qualityLabel.appendChild(qualityReadout);

  // Toggle stores intent; the encoder honours it only when source and output are both JPEG
  // (canvas re-encoding strips metadata otherwise). The hint below surfaces that constraint.
  const metadataRow = document.createElement('label');
  metadataRow.className = 'kalotyp-output-metadata-row';
  const metadataCheckbox = document.createElement('input');
  metadataCheckbox.type = 'checkbox';
  metadataCheckbox.className = 'kalotyp-output-metadata-checkbox';
  metadataCheckbox.checked = store.get().stripMetadata;
  metadataCheckbox.addEventListener('change', () => {
    store.update((current) => setStripMetadata(current, metadataCheckbox.checked));
  });
  const metadataText = document.createElement('span');
  metadataText.className = 'kalotyp-output-metadata-text';
  metadataText.textContent = 'Remove location and camera details';
  metadataRow.appendChild(metadataCheckbox);
  metadataRow.appendChild(metadataText);

  const metadataHint = document.createElement('p');
  metadataHint.className = 'kalotyp-output-metadata-hint';
  metadataHint.setAttribute('aria-live', 'polite');

  const remember = document.createElement('fieldset');
  remember.className = 'kalotyp-output-remember';
  const rememberTitle = document.createElement('legend');
  rememberTitle.textContent = 'Remember for next time';
  remember.appendChild(rememberTitle);
  const rememberBoxes = REMEMBER_CHOICES.map(({ key, label }) => {
    const row = document.createElement('label');
    row.className = 'kalotyp-output-metadata-row';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'kalotyp-output-metadata-checkbox';
    checkbox.addEventListener('change', () => {
      options.preferences.update({ [key]: checkbox.checked });
    });
    row.append(checkbox, label);
    remember.appendChild(row);
    return { key, checkbox };
  });
  function syncRemember(): void {
    const current = options.preferences.get();
    for (const { key, checkbox } of rememberBoxes) checkbox.checked = current[key];
  }
  syncRemember();

  const footer = document.createElement('footer');
  footer.className = 'kalotyp-output-footer';

  const resetButton = document.createElement('button');
  resetButton.type = 'button';
  resetButton.className = 'kalotyp-chip kalotyp-output-reset';
  resetButton.textContent = 'Reset to defaults';
  resetButton.addEventListener('click', () => {
    options.preferences.reset();
    syncRemember();
  });

  const doneButton = document.createElement('button');
  doneButton.type = 'button';
  doneButton.className = 'kalotyp-chip kalotyp-output-done';
  doneButton.textContent = 'Done';
  doneButton.setAttribute('aria-label', 'Close save settings');
  doneButton.addEventListener('click', () => handle.close());

  footer.append(resetButton, doneButton);

  body.appendChild(formatLabel);
  body.appendChild(formatHint);
  body.appendChild(qualityLabel);
  body.appendChild(metadataRow);
  body.appendChild(metadataHint);
  body.appendChild(remember);
  body.appendChild(footer);

  anchor.setAttribute('aria-expanded', 'true');

  const handle = openNestedModal({
    host,
    anchor,
    title: 'Save settings',
    body,
    variant: 'kalotyp-output-popover',
    showCloseButton: true,
    onClose: () => {
      anchor.setAttribute('aria-expanded', 'false');
      unsubscribe();
      options.onClose();
    },
  });

  function renderState(state: OutputState): void {
    if (formatSelect.value !== state.mimeChoice) formatSelect.value = state.mimeChoice;
    const percent = Math.round(state.quality * 100);
    if (qualitySlider.valueAsNumber !== percent) qualitySlider.value = String(percent);
    qualityReadout.textContent = String(percent);
    const choice = FORMAT_CHOICES.find((c) => c.value === state.mimeChoice);
    formatHint.textContent = choice?.description ?? '';
    // PNG ignores quality — visually disable the slider for that format.
    const qualityActive = state.mimeChoice !== 'image/png';
    qualitySlider.disabled = !qualityActive;
    qualityReadout.style.opacity = qualityActive ? '1' : '0.4';
    if (metadataCheckbox.checked !== state.stripMetadata) {
      metadataCheckbox.checked = state.stripMetadata;
    }
    metadataHint.textContent = describeMetadataHint(state);
  }

  renderState(store.get());
  const unsubscribe = store.subscribe(renderState);

  // 'auto' is always enabled because its resolver falls back to PNG internally.
  void (async () => {
    for (const choice of FORMAT_CHOICES) {
      if (choice.requires.length === 0) continue;
      const supported = (
        await Promise.all(choice.requires.map((mime) => canEncodeMime(mime)))
      ).every(Boolean);
      if (!supported) {
        const option = formatSelect.querySelector<HTMLOptionElement>(
          `option[value="${choice.value}"]`,
        );
        if (option) {
          option.disabled = true;
          option.textContent = `${choice.label} (unsupported)`;
        }
      }
    }
  })();

  return {
    close: () => handle.close(),
  };
}

/** When strip is off, surface the JPEG→JPEG constraint so EXIF loss doesn't surprise the user. */
function describeMetadataHint(state: OutputState): string {
  if (state.stripMetadata) return '';
  if (state.mimeChoice === 'image/jpeg') {
    return 'Kept if the original is a JPEG too.';
  }
  if (state.mimeChoice === 'auto') {
    return 'Only kept for JPEGs.';
  }
  return 'Can only be kept when you save as JPEG.';
}
