import { createStore, type OutputState } from '@magicpages/kalotyp-core';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES, type KalotypPreferences } from '../preferences/storage.js';
import { openOutputPopover } from './popover.js';

function open(initial: Partial<KalotypPreferences> = {}) {
  let preferences: KalotypPreferences = { ...DEFAULT_PREFERENCES, ...initial };
  const host = document.createElement('div');
  const anchor = document.createElement('button');
  host.appendChild(anchor);
  document.body.appendChild(host);
  openOutputPopover({
    host,
    anchor,
    store: createStore<OutputState>({ mimeChoice: 'auto', quality: 0.85, stripMetadata: true }),
    preferences: {
      get: () => preferences,
      update: (patch) => {
        preferences = { ...preferences, ...patch };
      },
      reset: () => {
        preferences = { ...DEFAULT_PREFERENCES };
      },
    },
    onClose: () => {},
  });
  const box = (label: string) =>
    [...host.querySelectorAll('label')]
      .find((el) => el.textContent?.includes(label))
      ?.querySelector<HTMLInputElement>('input[type="checkbox"]');
  return { host, box, preferences: () => preferences };
}

afterEach(() => document.body.replaceChildren());

describe('save settings', () => {
  it('stores what the editor should remember', () => {
    const { box, preferences } = open();
    box('Last filter')?.click();
    expect(preferences().rememberFilter).toBe(false);
    expect(preferences().rememberFrame).toBe(true);
  });

  it('shows the defaults again after a reset', () => {
    const { host, box } = open({ rememberFrame: false });
    expect(box('Last frame')?.checked).toBe(false);
    host.querySelector<HTMLButtonElement>('.kalotyp-output-reset')?.click();
    expect(box('Last frame')?.checked).toBe(true);
  });
});
