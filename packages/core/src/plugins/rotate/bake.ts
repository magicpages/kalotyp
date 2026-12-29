import { createBakeCanvas, getBakeContext2D } from '../../canvas/bake-canvas.js';
import type { SourceImage } from '../utility.js';
import { rotatedOutputSize } from './output-size.js';
import { effectiveAngleDeg, isRotateNoOp, type RotateState } from './state.js';

/**
 * Apply rotation = quarter-turns + free-angle in one `drawImage`. Free
 * angles auto-crop to the largest same-aspect rect inside the rotated
 * bounding box so transparent corners stay out of the output.
 */
export async function bakeRotate(state: RotateState, source: SourceImage): Promise<SourceImage> {
  if (isRotateNoOp(state)) return source;

  const angleDeg = effectiveAngleDeg(state);
  const angleRad = (angleDeg * Math.PI) / 180;

  const { width: outWidth, height: outHeight } = rotatedOutputSize(source, state);

  const bake = createBakeCanvas(outWidth, outHeight);
  const ctx = getBakeContext2D(bake);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.translate(outWidth / 2, outHeight / 2);
  ctx.rotate(angleRad);
  ctx.drawImage(source.bitmap, -source.width / 2, -source.height / 2);

  return {
    bitmap: bake.canvas,
    width: outWidth,
    height: outHeight,
    mimeType: source.mimeType,
  };
}
