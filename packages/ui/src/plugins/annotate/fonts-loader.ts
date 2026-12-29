/**
 * Loads the text-annotation web fonts from fonts.bunny.net — the same
 * GDPR-friendly CDN and family set Ghost's own admin uses, so annotations can
 * match a site's typography. Injection is idempotent: if the link is already
 * present (Ghost may have loaded these, or we ran before), it's a no-op.
 *
 * A slow or missing font falls back to the generic family, after a limited wait.
 */

import { fontDefFor, loadShapeFonts, type Shape, TEXT_FONTS } from '@magicpages/kalotyp-core';

const LINK_ID = 'kalotyp-annotate-fonts';

/** Build the combined Bunny CSS URL requesting regular+bold, roman+italic per family. */
function buildBunnyUrl(): string {
  const families = TEXT_FONTS.flatMap((f) => (f.bunnyName ? [f.bunnyName] : []));
  // Request 400/700 with italics so bold + italic render as real faces, not
  // synthesized obliques.
  const familyParam = families.map((name) => `${name}:400,400i,700,700i`).join('|');
  return `https://fonts.bunny.net/css?family=${familyParam}&display=swap`;
}

/** A font that never comes must not keep a picture from being saved. */
const LONGEST_WAIT_MS = 3000;

let listing: Promise<void> | undefined;

/**
 * Ask for the fonts, once for the whole page. Resolves when the browser knows them, though
 * their files only load once a text uses them, or when that failed.
 */
function requestAnnotateFonts(): Promise<void> {
  if (listing && document.getElementById(LINK_ID)) return listing;
  const link = document.createElement('link');
  link.id = LINK_ID;
  link.rel = 'stylesheet';
  link.href = buildBunnyUrl();
  listing = new Promise((resolve) => {
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener('error', () => {
      // So that the next one to ask tries again.
      link.remove();
      resolve();
    });
  });
  document.head.appendChild(link);
  return listing;
}

/**
 * Have the fonts of these texts ready. A picture baked without them is kept, so it would
 * be saved with the wrong ones.
 */
export async function prepareTextFonts(shapes: readonly Shape[]): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const isFromService = (shape: Shape): boolean =>
    shape.kind === 'text' && fontDefFor(shape.fontFamily).bunnyName !== null;
  if (!shapes.some(isFromService)) return;
  // Counted from now: the list may have been on its way since the tab was opened.
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, LONGEST_WAIT_MS));
  await Promise.race([requestAnnotateFonts(), timeout]);
  await loadShapeFonts(shapes, LONGEST_WAIT_MS);
}

/**
 * Inject the Bunny stylesheet once (idempotent) and invoke `onFontsChanged`
 * whenever font faces finish loading. Web fonts arrive asynchronously: the
 * canvas first paints with a fallback face, then the real face swaps in with
 * different metrics — so the caller must repaint the shapes when fonts load,
 * or committed text appears to shift on the next interaction. `loadingdone`
 * fires for each batch the document loads (including fonts Ghost or other tools
 * trigger), and `fonts.ready` covers any already-pending load. Returns a
 * cleanup that detaches the listener.
 */
export function ensureAnnotateFontsLoaded(onFontsChanged?: () => void): () => void {
  if (typeof document === 'undefined') return () => {};
  void requestAnnotateFonts();
  if (!onFontsChanged || !('fonts' in document)) return () => {};
  const onLoadingDone = (): void => onFontsChanged();
  document.fonts.addEventListener('loadingdone', onLoadingDone);
  // Also catch fonts already pending when we mount.
  void document.fonts.ready.then(() => onFontsChanged());
  return () => document.fonts.removeEventListener('loadingdone', onLoadingDone);
}
