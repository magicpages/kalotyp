import { icon } from '../icons.js';

/**
 * Leaves a tool's options for its list of tools. Only shown on narrow screens,
 * where the two don't fit next to each other (see `.kalotyp-panel` in controls.css).
 */
export function buildBackButton(label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'kalotyp-chip kalotyp-panel-back';
  button.innerHTML = icon('back');
  button.setAttribute('aria-label', label);
  button.title = label;
  button.addEventListener('click', onClick);
  return button;
}
