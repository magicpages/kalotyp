import { describe, expect, it } from 'vitest';
import { muxWebP } from './riff.js';

interface Chunk {
  fourCc: string;
  size: number;
  payload: Uint8Array;
}

function uint32(bytes: Uint8Array, offset: number): number {
  return new DataView(bytes.buffer, bytes.byteOffset).getUint32(offset, true);
}

function uint24(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8) | ((bytes[offset + 2] ?? 0) << 16);
}

function fourCc(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(...bytes.subarray(offset, offset + 4));
}

/** Walk the chunks the way a RIFF reader does, skipping pad bytes. */
function parse(file: Uint8Array): { riffSize: number; chunks: Chunk[] } {
  expect(fourCc(file, 0)).toBe('RIFF');
  expect(fourCc(file, 8)).toBe('WEBP');
  const riffSize = uint32(file, 4);
  const chunks: Chunk[] = [];
  let offset = 12;
  while (offset < file.length) {
    const size = uint32(file, offset + 4);
    chunks.push({
      fourCc: fourCc(file, offset),
      size,
      payload: file.subarray(offset + 8, offset + 8 + size),
    });
    offset += 8 + size + (size & 1);
  }
  expect(offset).toBe(file.length);
  return { riffSize, chunks };
}

describe('muxWebP', () => {
  it('writes the simple lossy layout for an opaque image', () => {
    const vp8 = Uint8Array.of(1, 2, 3, 4);
    const file = muxWebP({ vp8, width: 10, height: 20 });
    const { riffSize, chunks } = parse(file);
    expect(riffSize).toBe(file.length - 8);
    expect(chunks.map((c) => c.fourCc)).toEqual(['VP8 ']);
    expect(chunks[0]?.payload).toEqual(vp8);
  });

  it('pads an odd chunk without counting the pad byte in its size', () => {
    const vp8 = Uint8Array.of(9, 8, 7);
    const file = muxWebP({ vp8, width: 1, height: 1 });
    expect(file.length).toBe(12 + 8 + 4);
    expect(file[file.length - 1]).toBe(0);
    const { riffSize, chunks } = parse(file);
    expect(chunks[0]?.size).toBe(3);
    expect(riffSize).toBe(file.length - 8);
  });

  it('writes VP8X with the alpha flag and canvas size, then ALPH, then VP8', () => {
    const vp8 = Uint8Array.of(1, 2, 3, 4, 5, 6);
    const alpha = Uint8Array.of(1, 0xaa, 0xbb);
    const file = muxWebP({ vp8, width: 4000, height: 3000, alpha });
    const { chunks } = parse(file);
    expect(chunks.map((c) => c.fourCc)).toEqual(['VP8X', 'ALPH', 'VP8 ']);
    const header = chunks[0]?.payload ?? new Uint8Array();
    expect(header.length).toBe(10);
    expect(header[0]).toBe(0b0001_0000);
    expect(uint24(header, 4)).toBe(3999);
    expect(uint24(header, 7)).toBe(2999);
    expect(chunks[1]?.payload).toEqual(alpha);
    expect(chunks[2]?.payload).toEqual(vp8);
  });
});
