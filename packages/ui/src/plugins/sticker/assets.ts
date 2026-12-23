/**
 * Bundled sticker artwork: the European Commission's icons for labelling
 * AI-generated and AI-modified content, "publicly available for everyone to
 * use freely, without the need for attribution"
 * (https://digital-strategy.ec.europa.eu/en/policies/eu-icons-labelling-ai-generated-content).
 * The viewBoxes are trimmed to the artwork; the paths are unchanged.
 */

import type { StickerAsset } from '@magicpages/kalotyp-core';
import aiBlack from './assets/eu/ai-black.svg?raw';
import aiBlack50 from './assets/eu/ai-black-50.svg?raw';
import aiGeneratedBlack from './assets/eu/ai-generated-black.svg?raw';
import aiGeneratedBlack50 from './assets/eu/ai-generated-black-50.svg?raw';
import aiGeneratedWhite from './assets/eu/ai-generated-white.svg?raw';
import aiGeneratedWhite50 from './assets/eu/ai-generated-white-50.svg?raw';
import aiModifiedBlack from './assets/eu/ai-modified-black.svg?raw';
import aiModifiedBlack50 from './assets/eu/ai-modified-black-50.svg?raw';
import aiModifiedWhite from './assets/eu/ai-modified-white.svg?raw';
import aiModifiedWhite50 from './assets/eu/ai-modified-white-50.svg?raw';
import aiWhite from './assets/eu/ai-white.svg?raw';
import aiWhite50 from './assets/eu/ai-white-50.svg?raw';

/** A sticker the panel can place: a `StickerAsset` with a stable id for the tile. */
export interface LibrarySticker extends StickerAsset {
  readonly id: string;
}

/** The four colourways the Commission publishes for each label. */
export type EuLabelVariant = 'black' | 'white' | 'black-50' | 'white-50';

export const EU_LABEL_VARIANTS: ReadonlyArray<{
  readonly id: EuLabelVariant;
  readonly label: string;
}> = [
  { id: 'black', label: 'Black' },
  { id: 'white', label: 'White' },
  { id: 'black-50', label: 'Black, 50% transparent' },
  { id: 'white-50', label: 'White, 50% transparent' },
];

const EU_LABEL_MARKUP: Readonly<
  Record<
    EuLabelVariant,
    { readonly ai: string; readonly generated: string; readonly modified: string }
  >
> = {
  black: { ai: aiBlack, generated: aiGeneratedBlack, modified: aiModifiedBlack },
  white: { ai: aiWhite, generated: aiGeneratedWhite, modified: aiModifiedWhite },
  'black-50': { ai: aiBlack50, generated: aiGeneratedBlack50, modified: aiModifiedBlack50 },
  'white-50': { ai: aiWhite50, generated: aiGeneratedWhite50, modified: aiModifiedWhite50 },
};

/** The three EU AI labels in one colourway. */
export function euLabelStickers(variant: EuLabelVariant): ReadonlyArray<LibrarySticker> {
  const markup = EU_LABEL_MARKUP[variant];
  return [
    svgSticker(`eu-ai-${variant}`, 'AI', markup.ai),
    svgSticker(`eu-ai-generated-${variant}`, 'AI generated', markup.generated),
    svgSticker(`eu-ai-modified-${variant}`, 'AI modified', markup.modified),
  ];
}

/**
 * Wrap SVG markup as a sticker. Every bundled file carries explicit
 * `width`/`height` on its root (Firefox won't draw an SVG `<img>` to a canvas
 * without an intrinsic size); those set the aspect ratio.
 */
export function svgSticker(id: string, label: string, markup: string): LibrarySticker {
  const root = /<svg\b[^>]*>/.exec(markup)?.[0] ?? '';
  const width = Number(/\swidth="([\d.]+)"/.exec(root)?.[1] ?? 0);
  const height = Number(/\sheight="([\d.]+)"/.exec(root)?.[1] ?? 0);
  return {
    id,
    label,
    src: svgDataUrl(markup),
    width: width > 0 ? width : 1,
    height: height > 0 ? height : 1,
  };
}

/** SVG markup → `data:` URL. Percent-encoding beats base64 on size for SVG text. */
export function svgDataUrl(markup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup.trim())}`;
}
