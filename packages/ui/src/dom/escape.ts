/**
 * Escape for the parts of the editor that can be open or selected. Ghost stops
 * the key on `window` in the capture phase while the editor is open, so that only
 * the close button closes it. Listeners on `document` or deeper never get the key
 * there. Listeners on `window` itself still do.
 *
 * The newest handler goes first. Return `true` when you used the key, `false` to
 * pass it on.
 */
type EscapeHandler = (event: KeyboardEvent) => boolean;

const handlers: EscapeHandler[] = [];

function onKeyDown(event: KeyboardEvent): void {
  // While composing (Japanese, Chinese, ...) Escape belongs to the input method.
  if (event.key !== 'Escape' || event.isComposing) return;
  for (const handler of [...handlers].reverse()) {
    if (!handler(event)) continue;
    event.preventDefault();
    event.stopPropagation();
    return;
  }
}

/** Returns the function that removes the handler. */
export function onEscape(handler: EscapeHandler): () => void {
  if (handlers.length === 0) window.addEventListener('keydown', onKeyDown, true);
  handlers.push(handler);
  return () => {
    const index = handlers.indexOf(handler);
    if (index === -1) return;
    handlers.splice(index, 1);
    if (handlers.length === 0) window.removeEventListener('keydown', onKeyDown, true);
  };
}
