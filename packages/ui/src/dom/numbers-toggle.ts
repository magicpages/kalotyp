/**
 * Number fields for exact positions and sizes, folded behind a button. Most
 * people drag; the fields are for precise values and for working without a
 * mouse. They open inside the settings row, so they never cover the picture.
 */

export interface NumbersToggle {
  readonly container: HTMLDivElement;
  readonly button: HTMLButtonElement;
  open(): void;
}

let nextId = 0;

/** `fields` may hide itself (nothing selected); the button then hides with it. */
export function buildNumbersToggle(fields: HTMLElement, label: string): NumbersToggle {
  const container = document.createElement('div');
  container.className = 'kalotyp-numbers';

  const slot = document.createElement('div');
  slot.className = 'kalotyp-numbers-fields';
  slot.id = `kalotyp-numbers-${++nextId}`;
  slot.hidden = true;
  slot.appendChild(fields);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'kalotyp-chip kalotyp-numbers-button';
  button.textContent = label;
  button.setAttribute('aria-controls', slot.id);
  button.setAttribute('aria-expanded', 'false');

  function setOpen(open: boolean): void {
    slot.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  }
  button.addEventListener('click', () => {
    const opening = slot.hidden === true;
    setOpen(opening);
    // On a narrow screen the fields open past the edge of the row.
    if (opening) slot.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  });

  container.append(button, slot);
  return { container, button, open: () => setOpen(true) };
}
