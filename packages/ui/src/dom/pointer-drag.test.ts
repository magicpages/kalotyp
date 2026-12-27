/* @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attachPointerDrag, type DragPoint } from './pointer-drag.js';

function press(target: EventTarget, type: string, pointerId: number, clientX = 0): void {
  const event = new MouseEvent(type, { clientX, bubbles: true, cancelable: true });
  Object.defineProperty(event, 'pointerId', { value: pointerId });
  Object.defineProperty(event, 'isPrimary', { value: pointerId === 1 });
  target.dispatchEvent(event);
}

describe('attachPointerDrag', () => {
  let stage: HTMLElement;
  let handle: HTMLElement;
  let log: string[];
  let detach: () => void;

  beforeEach(() => {
    document.body.innerHTML = '<div class="kalotyp-stage" tabindex="-1"><div></div></div>';
    stage = document.querySelector('.kalotyp-stage') as HTMLElement;
    handle = stage.firstElementChild as HTMLElement;
    log = [];
    detach = attachPointerDrag(handle, () => ({
      onMove: ({ clientX }: DragPoint) => log.push(`move ${clientX}`),
      onCommit: () => log.push('commit'),
      onCancel: () => log.push('cancel'),
    }));
  });

  afterEach(() => detach());

  it('lands the last move before it commits', () => {
    press(handle, 'pointerdown', 1);
    press(handle, 'pointermove', 1, 30);
    press(handle, 'pointerup', 1, 30);
    expect(log).toEqual(['move 30', 'commit']);
  });

  it('cancels when a second finger comes down anywhere, and ignores both from then on', () => {
    press(handle, 'pointerdown', 1);
    press(document.body, 'pointerdown', 2);
    press(handle, 'pointermove', 1, 30);
    press(handle, 'pointerup', 1, 30);
    expect(log).toEqual(['cancel']);
  });

  it('never starts a drag with a second finger', () => {
    press(handle, 'pointerdown', 2);
    press(handle, 'pointerup', 2);
    expect(log).toEqual([]);
  });

  it('lets the stage see the press, so it can recognise a pinch', () => {
    const seen = vi.fn();
    stage.addEventListener('pointerdown', seen);
    press(handle, 'pointerdown', 1);
    expect(seen).toHaveBeenCalledOnce();
  });

  it('moves focus to the stage, so the arrow keys act on the picture', () => {
    press(handle, 'pointerdown', 1);
    expect(document.activeElement).toBe(stage);
  });

  it('drops a drag that is still going when detached', () => {
    press(handle, 'pointerdown', 1);
    press(handle, 'pointermove', 1, 30);
    detach();
    press(handle, 'pointerup', 1, 30);
    expect(log).toEqual([]);
  });
});
