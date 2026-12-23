import { BitWriter } from './bit-writer.js';
import { buildPrefixCode, writePrefixCode, writeSymbol } from './prefix-code.js';

/**
 * Compress an alpha plane into a WebP lossless image-stream, the payload of
 * an `ALPH` chunk with compression method 1 (RFC 9649 §2.7.1.2). The stream
 * has no header: the decoder takes the dimensions from the VP8 frame and
 * reads each alpha value from the green channel.
 *
 * The encoder keeps to a small subset of the format: no transforms, no color
 * cache, one prefix code group, and LZ77 copies only of the previous pixel.
 * That is run-length coding, which suits alpha masks, whose large areas are
 * fully opaque or fully transparent.
 */
export function encodeAlphaLossless(alpha: Uint8Array): Uint8Array {
  const { tokens, count } = tokenize(alpha);

  const green = new Uint32Array(GREEN_ALPHABET);
  const distance = new Uint32Array(DISTANCE_ALPHABET);
  for (let i = 0; i < count; i += 1) {
    const token = tokens[i] ?? 0;
    if (token < LITERAL_ALPHABET) {
      green[token] += 1;
    } else {
      green[LITERAL_ALPHABET + lz77Prefix(token - COPY_TOKEN_OFFSET).prefix] += 1;
      distance[PREVIOUS_PIXEL_DISTANCE_PREFIX] += 1;
    }
  }
  const greenCode = buildPrefixCode(green, MAX_CODE_LENGTH);
  // Red, blue and alpha are always 0: each is a one-symbol code read for free.
  const zeroCode = buildPrefixCode(new Uint32Array(LITERAL_ALPHABET), MAX_CODE_LENGTH);
  const distanceCode = buildPrefixCode(distance, MAX_CODE_LENGTH);

  const writer = new BitWriter(Math.max(64, alpha.length >> 3));
  writer.write(0, 1); // no transform
  writer.write(0, 1); // no color cache
  writer.write(0, 1); // one meta prefix code for the whole image
  writePrefixCode(writer, greenCode);
  writePrefixCode(writer, zeroCode); // red
  writePrefixCode(writer, zeroCode); // blue
  writePrefixCode(writer, zeroCode); // alpha
  writePrefixCode(writer, distanceCode);

  for (let i = 0; i < count; i += 1) {
    const token = tokens[i] ?? 0;
    if (token < LITERAL_ALPHABET) {
      writeSymbol(writer, greenCode, token);
      continue;
    }
    const copy = lz77Prefix(token - COPY_TOKEN_OFFSET);
    writeSymbol(writer, greenCode, LITERAL_ALPHABET + copy.prefix);
    writer.write(copy.extraValue, copy.extraBits);
    writeSymbol(writer, distanceCode, PREVIOUS_PIXEL_DISTANCE_PREFIX);
  }
  return writer.finish();
}

const LITERAL_ALPHABET = 256;
const LENGTH_PREFIXES = 24;
const GREEN_ALPHABET = LITERAL_ALPHABET + LENGTH_PREFIXES;
const DISTANCE_ALPHABET = 40;
const MAX_CODE_LENGTH = 15;
const MAX_COPY_LENGTH = 4096;
/** Shorter runs cost more as a copy than as literals. */
const MIN_COPY_LENGTH = 3;
// Distance code 2 maps to the neighbour offset (1, 0), the pixel to the left,
// which is a scan-line distance of 1 (§3.6.2.2.1). As a prefix-coded value,
// 2 is prefix 1 with no extra bits.
const PREVIOUS_PIXEL_DISTANCE_PREFIX = 1;

// A token below 256 is a literal alpha value; anything else is a copy of the
// previous pixel, `token - COPY_TOKEN_OFFSET` pixels long. A typed array
// keeps a 12-megapixel plane from turning into millions of objects.
const COPY_TOKEN_OFFSET = LITERAL_ALPHABET;

function tokenize(alpha: Uint8Array): { tokens: Uint16Array; count: number } {
  const tokens = new Uint16Array(alpha.length);
  let count = 0;
  let i = 0;
  while (i < alpha.length) {
    let run = 0;
    if (i > 0) {
      const previous = alpha[i - 1];
      while (run < MAX_COPY_LENGTH && i + run < alpha.length && alpha[i + run] === previous) {
        run += 1;
      }
    }
    if (run >= MIN_COPY_LENGTH) {
      tokens[count] = COPY_TOKEN_OFFSET + run;
      i += run;
    } else {
      tokens[count] = alpha[i] ?? 0;
      i += 1;
    }
    count += 1;
  }
  return { tokens, count };
}

/**
 * Split a copy length into prefix code and extra bits, the inverse of the
 * decoder pseudocode in §3.6.2.2.
 */
export function lz77Prefix(value: number): {
  prefix: number;
  extraBits: number;
  extraValue: number;
} {
  const v = value - 1;
  if (v < 4) return { prefix: v, extraBits: 0, extraValue: 0 };
  const highestBit = 31 - Math.clz32(v);
  const secondBit = (v >> (highestBit - 1)) & 1;
  const extraBits = highestBit - 1;
  return {
    prefix: 2 * highestBit + secondBit,
    extraBits,
    extraValue: v & ((1 << extraBits) - 1),
  };
}
