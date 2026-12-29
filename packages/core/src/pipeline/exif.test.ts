import { describe, expect, it } from 'vitest';
import { copyJpegExif } from './exif.js';

function bytesToBlob(bytes: number[], type: string): Blob {
  return new Blob([new Uint8Array(bytes)], { type });
}

/** Some jsdom versions lack `Blob.arrayBuffer()`, so the test reads via FileReader. */
function readBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (result instanceof ArrayBuffer) {
        resolve(new Uint8Array(result));
      } else {
        reject(new Error('FileReader returned a non-ArrayBuffer result'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader failed'));
    reader.readAsArrayBuffer(blob);
  });
}

function makeUnreadableExif(): Blob {
  return bytesToBlob(
    [
      0xff,
      0xd8,
      0xff,
      0xe1,
      0x00,
      0x0c, // APP1 marker, length=12 (includes the 2 length bytes)
      0x45,
      0x78,
      0x69,
      0x66,
      0x00,
      0x00, // "Exif\0\0"
      0x41,
      0x42,
      0x43,
      0x44, // payload
      0xff,
      0xd9, // EOI
    ],
    'image/jpeg',
  );
}

function makeJpegWithoutExif(): Blob {
  return bytesToBlob([0xff, 0xd8, 0xff, 0xd9], 'image/jpeg');
}

/** Orientation 6, a maker note and an embedded thumbnail, each marked with 0xaa bytes. */
function makeCameraJpeg(thumbnailTags: [number, number] = [0x0201, 0x0202]): Blob {
  const u16 = (v: number) => [v >> 8, v & 255];
  const u32 = (v: number) => [0, 0, ...u16(v)];
  const entry = (tag: number, type: number, count: number, value: number[]) => [
    ...u16(tag),
    ...u16(type),
    ...u32(count),
    ...value,
  ];
  const tiff = [
    ...[0x4d, 0x4d, 0, 42],
    ...u32(8),
    ...u16(2), // IFD0 at 8
    ...entry(0x0112, 3, 1, [...u16(6), 0, 0]),
    ...entry(0x8769, 4, 1, u32(38)),
    ...u32(56),
    ...u16(1), // Exif IFD at 38
    ...entry(0x927c, 7, 8, u32(86)),
    ...u32(0),
    ...u16(2), // IFD1 at 56
    ...entry(thumbnailTags[0], 4, 1, u32(94)),
    ...entry(thumbnailTags[1], 4, 1, u32(8)),
    ...u32(0),
    ...Array<number>(16).fill(0xaa), // maker note at 86, thumbnail at 94
  ];
  const payload = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const segment = [0xff, 0xe1, ...u16(payload.length + 2), ...payload];
  return bytesToBlob([0xff, 0xd8, ...segment, 0xff, 0xd9], 'image/jpeg');
}

describe('copyJpegExif', () => {
  it('sets the copy upright and removes embedded pictures', async () => {
    const merged = await copyJpegExif({
      source: makeCameraJpeg(),
      output: makeJpegWithoutExif(),
    });
    const bytes = await readBytes(merged);
    const tiff = bytes.subarray(12);
    expect(Array.from(tiff.subarray(10, 20))).toEqual([1, 0x12, 0, 3, 0, 0, 0, 1, 0, 1]);
    expect(Array.from(tiff.subarray(34, 38))).toEqual([0, 0, 0, 0]);
    expect(bytes).not.toContain(0xaa);
  });

  it.each<[string, [number, number]]>([
    ['is not a JPEG', [0x0111, 0x0117]],
    ['has no length', [0x0201, 0x0103]],
  ])('drops all metadata when the thumbnail %s, as it could not be erased', async (_why, tags) => {
    const output = makeJpegWithoutExif();
    expect(await copyJpegExif({ source: makeCameraJpeg(tags), output })).toBe(output);
  });

  it('drops metadata it cannot read', async () => {
    const output = makeJpegWithoutExif();
    expect(await copyJpegExif({ source: makeUnreadableExif(), output })).toBe(output);
  });

  it('returns the output unchanged when the source is not a JPEG', async () => {
    const source = bytesToBlob([0x89, 0x50, 0x4e, 0x47], 'image/png');
    const output = makeJpegWithoutExif();
    const merged = await copyJpegExif({ source, output });
    expect(merged).toBe(output);
  });

  it('returns the output unchanged when the source has no EXIF segment', async () => {
    const source = makeJpegWithoutExif();
    const output = makeJpegWithoutExif();
    const merged = await copyJpegExif({ source, output });
    expect(merged).toBe(output);
  });

  it('returns the output unchanged when the output is not a JPEG', async () => {
    const source = makeCameraJpeg();
    const output = bytesToBlob([0x89, 0x50, 0x4e, 0x47], 'image/png');
    const merged = await copyJpegExif({ source, output });
    expect(merged).toBe(output);
  });

  it('returns the output unchanged when the source is too short', async () => {
    const source = bytesToBlob([0xff], 'image/jpeg');
    const output = makeJpegWithoutExif();
    const merged = await copyJpegExif({ source, output });
    expect(merged).toBe(output);
  });

  it('skips a non-EXIF APP1 segment (e.g. XMP) and returns unchanged when no EXIF segment follows', async () => {
    const source = bytesToBlob(
      [
        0xff,
        0xd8,
        0xff,
        0xe1,
        0x00,
        0x0c,
        0x68,
        0x74,
        0x74,
        0x70,
        0x3a,
        0x2f, // "http:/"
        0x41,
        0x42,
        0x43,
        0x44,
        0xff,
        0xd9,
      ],
      'image/jpeg',
    );
    const output = makeJpegWithoutExif();
    const merged = await copyJpegExif({ source, output });
    expect(merged).toBe(output);
  });
});
