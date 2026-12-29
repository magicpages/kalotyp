/** Pixels handled between two pauses: about 50 ms of work on a mid-range phone. */
const BAND_PIXELS = 2_000_000;

export interface Band {
  /** First row read from the picture. */
  readonly top: number;
  /** How many rows are read, including the margin a blur needs. */
  readonly rows: number;
  /** The rows to keep, counted from `top`. */
  readonly from: number;
  readonly count: number;
}

/** Split a picture into bands of rows, each read with `margin` extra rows around it. */
export function bandsOf(width: number, height: number, margin: number): Band[] {
  const step = Math.max(1, Math.floor(BAND_PIXELS / width));
  const bands: Band[] = [];
  for (let start = 0; start < height; start += step) {
    const count = Math.min(step, height - start);
    const top = Math.max(0, start - margin);
    const bottom = Math.min(height, start + count + margin);
    bands.push({ top, rows: bottom - top, from: start - top, count });
  }
  return bands;
}
