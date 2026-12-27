import { createBakeCanvas, getBakeContext2D } from '../../canvas/bake-canvas.js';
import type { SourceImage } from '../utility.js';
import { bandsOf } from './bands.js';
import { applyFinetuneToImageData, boxBlur, clarityRadius } from './math.js';
import { type FinetuneState, isFinetuneNoOp } from './state.js';

/**
 * Apply the six finetune adjustments at full resolution. Shares the math with the live preview.
 * Works in bands, so a very big photo neither freezes the page nor needs a second full copy.
 */
export async function bakeFinetune(
  state: FinetuneState,
  source: SourceImage,
): Promise<SourceImage> {
  if (isFinetuneNoOp(state)) return source;

  const { width, height, mimeType } = source;
  const radius = clarityRadius(width, height);
  const bands = bandsOf(width, height, state.clarity === 0 ? 0 : radius);
  const bake = createBakeCanvas(width, height);
  const out = getBakeContext2D(bake);
  const scratch = createBakeCanvas(width, Math.max(...bands.map((band) => band.rows)));
  const ctx = getBakeContext2D(scratch, { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  for (const [index, { top, rows, from, count }] of bands.entries()) {
    if (index > 0) await breathe();
    ctx.clearRect(0, 0, width, scratch.canvas.height);
    ctx.drawImage(source.bitmap, 0, -top, width, height);
    const baseline = ctx.getImageData(0, 0, width, rows);
    if (state.clarity === 0) {
      applyFinetuneToImageData(state, baseline, baseline);
      out.putImageData(baseline, 0, top, 0, from, width, count);
    } else {
      // Clarity compares the result with the blurred original, so it can't work in place.
      const toned = new ImageData(width, rows);
      const blurred = boxBlur(baseline.data, width, rows, radius);
      applyFinetuneToImageData(state, baseline, toned, blurred);
      out.putImageData(toned, 0, top, 0, from, width, count);
    }
  }

  return { bitmap: bake.canvas, width, height, mimeType };
}

/** Let the page paint and answer touches. Unlike a timer, not slowed down in a hidden tab. */
function breathe(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}
