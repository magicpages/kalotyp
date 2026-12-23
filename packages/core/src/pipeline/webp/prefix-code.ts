import type { BitWriter } from './bit-writer.js';

/**
 * A canonical prefix (Huffman) code as the WebP lossless format stores it
 * (RFC 9649 §3.7).
 */
export interface PrefixCode {
  /** Code length per symbol; 0 means the symbol never occurs. */
  readonly lengths: Uint8Array;
  /** Bit-reversed canonical code per symbol, ready for the LSB-first writer. */
  readonly codes: Uint16Array;
  /** One symbol owns the whole code, so reading it consumes no bits. */
  readonly singleSymbol: boolean;
}

const CODE_LENGTH_ALPHABET = 19;
const MAX_CODE_LENGTH_CODE_LENGTH = 7;
const CODE_LENGTH_ORDER = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

/**
 * Build a length-limited canonical prefix code for `histogram`. An empty
 * histogram yields a code holding only symbol 0, which the format accepts
 * for a code that is never read (§3.7.2.1.1).
 */
export function buildPrefixCode(histogram: ArrayLike<number>, maxLength: number): PrefixCode {
  const lengths = huffmanLengths(histogram, maxLength);
  let used = 0;
  for (const length of lengths) if (length > 0) used += 1;
  if (used === 0) lengths[0] = 1;
  return { lengths, codes: canonicalCodes(lengths), singleSymbol: used <= 1 };
}

export function writeSymbol(writer: BitWriter, code: PrefixCode, symbol: number): void {
  if (code.singleSymbol) return;
  writer.write(code.codes[symbol] ?? 0, code.lengths[symbol] ?? 0);
}

/** Serialise the code lengths of `code` (§3.7.2.1). */
export function writePrefixCode(writer: BitWriter, code: PrefixCode): void {
  const used: number[] = [];
  code.lengths.forEach((length, symbol) => {
    if (length > 0) used.push(symbol);
  });
  const [first = 0, second] = used;
  if (used.length <= 2 && used.every((symbol) => symbol < 256)) {
    writer.write(1, 1);
    writer.write(used.length - 1, 1);
    const firstIsEightBits = first > 1 ? 1 : 0;
    writer.write(firstIsEightBits, 1);
    writer.write(first, firstIsEightBits ? 8 : 1);
    if (second !== undefined) writer.write(second, 8);
    return;
  }

  writer.write(0, 1);
  const tokens = codeLengthTokens(code.lengths);
  const histogram = new Uint32Array(CODE_LENGTH_ALPHABET);
  for (const token of tokens) histogram[token.symbol] = (histogram[token.symbol] ?? 0) + 1;
  const lengthCode = buildPrefixCode(histogram, MAX_CODE_LENGTH_CODE_LENGTH);
  let count = CODE_LENGTH_ORDER.length;
  while (count > 4 && lengthCode.lengths[CODE_LENGTH_ORDER[count - 1] ?? 0] === 0) count -= 1;
  writer.write(count - 4, 4);
  for (let i = 0; i < count; i += 1) {
    writer.write(lengthCode.lengths[CODE_LENGTH_ORDER[i] ?? 0] ?? 0, 3);
  }
  // 0: the lengths cover the whole alphabet, no `max_symbol` follows.
  writer.write(0, 1);
  for (const token of tokens) {
    writeSymbol(writer, lengthCode, token.symbol);
    writer.write(token.extraValue, token.extraBits);
  }
}

interface CodeLengthToken {
  readonly symbol: number;
  readonly extraBits: number;
  readonly extraValue: number;
}

/** Literal lengths 0..15 plus zero runs (17: 3..10, 18: 11..138). */
function codeLengthTokens(lengths: Uint8Array): CodeLengthToken[] {
  const tokens: CodeLengthToken[] = [];
  let i = 0;
  while (i < lengths.length) {
    const length = lengths[i] ?? 0;
    if (length !== 0) {
      tokens.push({ symbol: length, extraBits: 0, extraValue: 0 });
      i += 1;
      continue;
    }
    let run = 0;
    while (i + run < lengths.length && lengths[i + run] === 0) run += 1;
    i += run;
    while (run > 0) {
      if (run >= 11) {
        const take = Math.min(run, 138);
        tokens.push({ symbol: 18, extraBits: 7, extraValue: take - 11 });
        run -= take;
      } else if (run >= 3) {
        tokens.push({ symbol: 17, extraBits: 3, extraValue: run - 3 });
        run = 0;
      } else {
        tokens.push({ symbol: 0, extraBits: 0, extraValue: 0 });
        run -= 1;
      }
    }
  }
  return tokens;
}

/**
 * Huffman code lengths, capped at `maxLength` by flattening the weights and
 * rebuilding until the deepest leaf fits. Halving converges: equal weights
 * give depth ceil(log2(n)), which fits every alphabet this encoder uses.
 */
function huffmanLengths(histogram: ArrayLike<number>, maxLength: number): Uint8Array {
  const lengths = new Uint8Array(histogram.length);
  const symbols: number[] = [];
  const weights: number[] = [];
  for (let symbol = 0; symbol < histogram.length; symbol += 1) {
    const count = histogram[symbol] ?? 0;
    if (count > 0) {
      symbols.push(symbol);
      weights.push(count);
    }
  }
  if (symbols.length === 1) lengths[symbols[0] ?? 0] = 1;
  if (symbols.length <= 1) return lengths;

  for (;;) {
    const depths = treeDepths(weights);
    let deepest = 0;
    for (const depth of depths) deepest = Math.max(deepest, depth);
    if (deepest <= maxLength) {
      depths.forEach((depth, i) => {
        lengths[symbols[i] ?? 0] = depth;
      });
      return lengths;
    }
    for (let i = 0; i < weights.length; i += 1) {
      weights[i] = Math.max(1, Math.floor((weights[i] ?? 1) / 2));
    }
  }
}

/** Leaf depths of a Huffman tree over `weights` (two or more leaves). */
function treeDepths(weights: readonly number[]): number[] {
  const nodeWeight = [...weights];
  const parent = weights.map(() => -1);
  const active = weights.map((_, i) => i);
  while (active.length > 1) {
    // Ties break on node index so the result is deterministic.
    active.sort((a, b) => (nodeWeight[a] ?? 0) - (nodeWeight[b] ?? 0) || a - b);
    const [a = 0, b = 0] = active.splice(0, 2);
    const merged = nodeWeight.length;
    nodeWeight.push((nodeWeight[a] ?? 0) + (nodeWeight[b] ?? 0));
    parent.push(-1);
    parent[a] = merged;
    parent[b] = merged;
    active.push(merged);
  }
  return weights.map((_, leaf) => {
    let depth = 0;
    for (let node = parent[leaf] ?? -1; node !== -1; node = parent[node] ?? -1) depth += 1;
    return depth;
  });
}

/** Canonical codes in symbol order within each length, bit-reversed for writing. */
function canonicalCodes(lengths: Uint8Array): Uint16Array {
  let maxLength = 0;
  for (const length of lengths) maxLength = Math.max(maxLength, length);
  const countPerLength = new Uint16Array(maxLength + 1);
  for (const length of lengths) if (length > 0) countPerLength[length] += 1;
  const nextCode = new Uint16Array(maxLength + 1);
  let code = 0;
  for (let length = 1; length <= maxLength; length += 1) {
    code = (code + (countPerLength[length - 1] ?? 0)) << 1;
    nextCode[length] = code;
  }
  const codes = new Uint16Array(lengths.length);
  lengths.forEach((length, symbol) => {
    if (length === 0) return;
    const canonical = nextCode[length] ?? 0;
    nextCode[length] = canonical + 1;
    codes[symbol] = reverseBits(canonical, length);
  });
  return codes;
}

function reverseBits(value: number, bits: number): number {
  let reversed = 0;
  for (let i = 0; i < bits; i += 1) reversed |= ((value >> i) & 1) << (bits - 1 - i);
  return reversed;
}
