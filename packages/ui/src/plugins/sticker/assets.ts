/**
 * Bundled sticker artwork.
 *
 * EU AI labels: the European Commission's icons for labelling AI-generated
 * and AI-modified content, "publicly available for everyone to use freely,
 * without the need for attribution"
 * (https://digital-strategy.ec.europa.eu/en/policies/eu-icons-labelling-ai-generated-content).
 * The viewBoxes are trimmed to the artwork; the paths are unchanged.
 *
 * Extras: a selection from Microsoft's Fluent Emoji (flat style), MIT-licensed;
 * the licence notice below travels with the bundle.
 */

/*! Fluent Emoji (https://github.com/microsoft/fluentui-emoji)
 * MIT License
 * Copyright (c) Microsoft Corporation.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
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
import cameraWithFlash from './assets/fluent/camera-with-flash.svg?raw';
import checkMarkButton from './assets/fluent/check-mark-button.svg?raw';
import collision from './assets/fluent/collision.svg?raw';
import crossMark from './assets/fluent/cross-mark.svg?raw';
import fire from './assets/fluent/fire.svg?raw';
import glowingStar from './assets/fluent/glowing-star.svg?raw';
import hundredPoints from './assets/fluent/hundred-points.svg?raw';
import lightBulb from './assets/fluent/light-bulb.svg?raw';
import megaphone from './assets/fluent/megaphone.svg?raw';
import newButton from './assets/fluent/new-button.svg?raw';
import partyPopper from './assets/fluent/party-popper.svg?raw';
import pushpin from './assets/fluent/pushpin.svg?raw';
import redHeart from './assets/fluent/red-heart.svg?raw';
import rocket from './assets/fluent/rocket.svg?raw';
import sparkles from './assets/fluent/sparkles.svg?raw';
import speechBalloon from './assets/fluent/speech-balloon.svg?raw';
import star from './assets/fluent/star.svg?raw';
import warning from './assets/fluent/warning.svg?raw';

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

export const EXTRA_STICKERS: ReadonlyArray<LibrarySticker> = [
  svgSticker('fluent-red-heart', 'Red heart', redHeart),
  svgSticker('fluent-star', 'Star', star),
  svgSticker('fluent-glowing-star', 'Glowing star', glowingStar),
  svgSticker('fluent-sparkles', 'Sparkles', sparkles),
  svgSticker('fluent-fire', 'Fire', fire),
  svgSticker('fluent-collision', 'Collision', collision),
  svgSticker('fluent-hundred-points', 'Hundred points', hundredPoints),
  svgSticker('fluent-check-mark-button', 'Check mark', checkMarkButton),
  svgSticker('fluent-cross-mark', 'Cross mark', crossMark),
  svgSticker('fluent-warning', 'Warning', warning),
  svgSticker('fluent-light-bulb', 'Light bulb', lightBulb),
  svgSticker('fluent-pushpin', 'Pushpin', pushpin),
  svgSticker('fluent-megaphone', 'Megaphone', megaphone),
  svgSticker('fluent-speech-balloon', 'Speech balloon', speechBalloon),
  svgSticker('fluent-party-popper', 'Party popper', partyPopper),
  svgSticker('fluent-rocket', 'Rocket', rocket),
  svgSticker('fluent-camera-with-flash', 'Camera with flash', cameraWithFlash),
  svgSticker('fluent-new-button', 'New', newButton),
];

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
