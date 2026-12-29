import type { Size } from '../../geometry/rect.js';
import { largestInscribedRect } from './inscribe.js';
import type { RotateState } from './state.js';

/** Pixel size of the image `bakeRotate` produces: the straightened frame, swapped on odd quarter turns. */
export function rotatedOutputSize(source: Size, state: RotateState): Size {
  const straightened =
    Math.abs(state.freeAngle) < 1e-6
      ? source
      : largestInscribedRect(source, (state.freeAngle * Math.PI) / 180);
  const width = Math.max(1, Math.round(straightened.width));
  const height = Math.max(1, Math.round(straightened.height));
  return state.quarterTurns % 2 === 0 ? { width, height } : { width: height, height: width };
}
