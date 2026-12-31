import { afterEach, describe, expect, it, vi } from 'vitest';
import { onEscape } from './escape.js';

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function press(): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  document.body.dispatchEvent(event);
  return event;
}

describe('onEscape', () => {
  it('works on a page that stops Escape the way Ghost does', () => {
    const ghost = (event: KeyboardEvent): void => event.stopPropagation();
    window.addEventListener('keydown', ghost, { capture: true });
    cleanups.push(() => window.removeEventListener('keydown', ghost, { capture: true }));
    const handler = vi.fn(() => true);
    cleanups.push(onEscape(handler));
    press();
    expect(handler).toHaveBeenCalledOnce();
  });

  it('asks the newest handler first and stops at the one that uses the key', () => {
    const calls: string[] = [];
    const add = (name: string, used: boolean) =>
      cleanups.push(
        onEscape(() => {
          calls.push(name);
          return used;
        }),
      );
    add('selection', true);
    add('dialog', true);
    add('nothing open', false);
    expect(press().defaultPrevented).toBe(true);
    expect(calls).toEqual(['nothing open', 'dialog']);
  });

  it.each([{ isComposing: true }, { keyCode: 229 }])(
    'leaves it to the input method while a word is being composed (%o)',
    (composing) => {
      const handler = vi.fn(() => true);
      cleanups.push(onEscape(handler));
      const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, ...composing });
      document.body.dispatchEvent(event);
      expect(handler).not.toHaveBeenCalled();
    },
  );

  it('leaves the key alone when nobody uses it', () => {
    cleanups.push(onEscape(() => false));
    const page = vi.fn();
    document.addEventListener('keydown', page, { once: true });
    expect(press().defaultPrevented).toBe(false);
    expect(page).toHaveBeenCalledOnce();
  });
});
