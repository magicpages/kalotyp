import { describe, expect, it } from 'vitest';
import { BitWriter } from './bit-writer.js';
import { buildPrefixCode, writePrefixCode, writeSymbol } from './prefix-code.js';
import { BitReader, readPrefixCode } from './test-decoder.js';

function kraftSum(lengths: Uint8Array): number {
  let sum = 0;
  for (const length of lengths) if (length > 0) sum += 2 ** -length;
  return sum;
}

/** Write the code and a message with it, then read both back. */
function roundTrip(histogram: Uint32Array, message: number[]): number[] {
  const code = buildPrefixCode(histogram, 15);
  const writer = new BitWriter(64);
  writePrefixCode(writer, code);
  for (const symbol of message) writeSymbol(writer, code, symbol);
  const reader = new BitReader(writer.finish());
  const decoded = readPrefixCode(reader, histogram.length);
  expect(decoded.lengths).toEqual(code.lengths);
  return message.map(() => decoded.readSymbol(reader));
}

describe('buildPrefixCode', () => {
  it('builds a complete code for two or more symbols', () => {
    const histogram = Uint32Array.from({ length: 280 }, (_, i) => (i % 7 === 0 ? i + 1 : 0));
    expect(kraftSum(buildPrefixCode(histogram, 15).lengths)).toBe(1);
  });

  it('keeps every length within the limit for a heavily skewed histogram', () => {
    // Fibonacci weights give the deepest possible Huffman tree.
    const histogram = new Uint32Array(19);
    let a = 1;
    let b = 1;
    for (let i = 0; i < histogram.length; i += 1) {
      histogram[i] = a;
      [a, b] = [b, a + b];
    }
    const { lengths } = buildPrefixCode(histogram, 7);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(7);
    expect(kraftSum(lengths)).toBe(1);
  });

  it('gives an unused alphabet a single zero symbol that costs no bits', () => {
    const code = buildPrefixCode(new Uint32Array(256), 15);
    expect(code.singleSymbol).toBe(true);
    const writer = new BitWriter(4);
    writeSymbol(writer, code, 0);
    expect(writer.finish().length).toBe(0);
  });
});

describe('writePrefixCode', () => {
  it('round-trips a one-symbol simple code', () => {
    const histogram = new Uint32Array(256);
    histogram[200] = 5;
    expect(roundTrip(histogram, [200, 200])).toEqual([200, 200]);
  });

  it('round-trips a two-symbol simple code', () => {
    const histogram = new Uint32Array(256);
    histogram[0] = 3;
    histogram[255] = 1;
    expect(roundTrip(histogram, [0, 255, 0])).toEqual([0, 255, 0]);
  });

  it('uses a normal code when a symbol is above 255', () => {
    const histogram = new Uint32Array(280);
    histogram[255] = 4;
    histogram[279] = 1;
    expect(roundTrip(histogram, [279, 255, 279])).toEqual([279, 255, 279]);
  });

  it('round-trips a normal code with long zero runs between symbols', () => {
    const histogram = new Uint32Array(280);
    const message: number[] = [];
    for (const symbol of [0, 1, 2, 50, 51, 200, 260, 279]) {
      histogram[symbol] = symbol + 1;
      message.push(symbol);
    }
    expect(roundTrip(histogram, message)).toEqual(message);
  });
});
