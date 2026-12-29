/* @vitest-environment jsdom */
import type { Shape } from '@magicpages/kalotyp-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ensureAnnotateFontsLoaded, prepareTextFonts } from './fonts-loader.js';

// jsdom's `document.fonts` doesn't implement the FontFaceSet event API, so
// install a minimal EventTarget-backed stub to exercise the load→repaint path.
beforeEach(() => {
  const target = new EventTarget() as EventTarget & { ready: Promise<unknown> };
  target.ready = Promise.resolve();
  Object.defineProperty(document, 'fonts', { configurable: true, value: target });
});

afterEach(() => {
  document.getElementById('kalotyp-annotate-fonts')?.remove();
  vi.restoreAllMocks();
});

describe('ensureAnnotateFontsLoaded', () => {
  it('injects the Bunny stylesheet link once (idempotent)', () => {
    ensureAnnotateFontsLoaded();
    ensureAnnotateFontsLoaded();
    const links = document.querySelectorAll('#kalotyp-annotate-fonts');
    expect(links.length).toBe(1);
    expect((links[0] as HTMLLinkElement).href).toContain('fonts.bunny.net');
  });

  it('calls onFontsChanged when a font batch finishes loading', () => {
    const onChanged = vi.fn();
    const stop = ensureAnnotateFontsLoaded(onChanged);
    // A web font swaps in async with different metrics; the canvas must repaint
    // on this event or committed text renders stale and "jumps" on next interaction.
    document.fonts.dispatchEvent(new Event('loadingdone'));
    expect(onChanged).toHaveBeenCalled();
    stop();
  });

  it('stops notifying after cleanup', () => {
    const onChanged = vi.fn();
    const stop = ensureAnnotateFontsLoaded(onChanged);
    stop();
    onChanged.mockClear();
    document.fonts.dispatchEvent(new Event('loadingdone'));
    expect(onChanged).not.toHaveBeenCalled();
  });
});

describe('fonts of texts to bake', () => {
  const TEXT: Shape = {
    id: 's_1',
    kind: 'text',
    x: 0,
    y: 0,
    text: 'Hi',
    fontSize: 20,
    color: '#000',
    textAlign: 'left',
    fontFamily: 'inter',
    fontWeight: 'normal',
    fontStyle: 'normal',
  };
  const load = vi.fn(async () => []);
  const link = (): HTMLElement | null => document.getElementById('kalotyp-annotate-fonts');
  beforeEach(() => {
    load.mockClear();
    Object.assign(document.fonts, { load });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('are asked for first, for the letters in the text', async () => {
    const ready = prepareTextFonts([TEXT]);
    expect(load).not.toHaveBeenCalled();
    link()?.dispatchEvent(new Event('load'));
    await ready;
    expect(load).toHaveBeenCalledWith(expect.stringContaining('Inter'), 'Hi');
  });

  it('never keep the picture waiting for long', async () => {
    vi.useFakeTimers();
    load.mockImplementationOnce(() => new Promise(() => {}));
    const ready = prepareTextFonts([TEXT]);
    await vi.advanceTimersByTimeAsync(6000);
    await ready;
  });

  it('are still waited for when the list was asked for long before', async () => {
    vi.useFakeTimers();
    ensureAnnotateFontsLoaded();
    await vi.advanceTimersByTimeAsync(3500);
    const ready = prepareTextFonts([TEXT]);
    await vi.advanceTimersByTimeAsync(1500);
    expect(load).not.toHaveBeenCalled();
    link()?.dispatchEvent(new Event('load'));
    await ready;
    expect(load).toHaveBeenCalledOnce();
  });

  it('are asked for again after a failure', async () => {
    const ready = prepareTextFonts([TEXT]);
    link()?.dispatchEvent(new Event('error'));
    await ready;
    expect(link()).toBeNull();
  });

  it('are not asked for when no text needs them', async () => {
    await prepareTextFonts([{ ...TEXT, fontFamily: 'system' }]);
    await prepareTextFonts([]);
    expect(link()).toBeNull();
  });
});
