/**
 * Minimal JPEG EXIF segment copier. Extracts the EXIF APP1 segment from
 * the source JPEG and splices it into the output JPEG right after the
 * SOI marker. JPEG → JPEG only; any other combination returns the output
 * untouched. Canvas-encoded JPEGs never carry EXIF, so no duplicate-APP1
 * risk.
 */

const SOI = [0xff, 0xd8];
const APP1_MARKER = [0xff, 0xe1];
const EXIF_HEADER = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // "Exif\0\0"

export interface CopyJpegExifOptions {
  /** The source JPEG bytes (with EXIF). */
  readonly source: Blob;
  /** The freshly-encoded canvas output (no EXIF). */
  readonly output: Blob;
}

/** Splice the source's EXIF APP1 segment into the output JPEG. Returns the output unchanged on any mismatch. */
export async function copyJpegExif(options: CopyJpegExifOptions): Promise<Blob> {
  if (options.output.type && options.output.type !== 'image/jpeg') return options.output;

  const sourceBytes = await readBlobBytes(options.source);
  if (!startsWith(sourceBytes, SOI)) return options.output;

  const exifSegment = findExifApp1(sourceBytes);
  if (!exifSegment || !cleanExif(exifSegment)) return options.output;

  const outputBytes = await readBlobBytes(options.output);
  if (!startsWith(outputBytes, SOI)) return options.output;

  // [SOI][EXIF segment][rest of output after SOI]
  const merged = new Uint8Array(outputBytes.length + exifSegment.length);
  merged.set(outputBytes.subarray(0, 2), 0);
  merged.set(exifSegment, 2);
  merged.set(outputBytes.subarray(2), 2 + exifSegment.length);

  return new Blob([merged], { type: 'image/jpeg' });
}

/** `Blob.arrayBuffer()` path; falls back to `FileReader` for jsdom which lacks `arrayBuffer`. */
async function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer());
  }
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

function startsWith(bytes: Uint8Array, prefix: ReadonlyArray<number>): boolean {
  if (bytes.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

/** Walk JPEG segments and return the EXIF APP1 segment (FF E1 + length + payload), or undefined. */
function findExifApp1(bytes: Uint8Array): Uint8Array | undefined {
  let i = 2; // skip SOI
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) return undefined;
    const marker = bytes[i + 1];
    if (marker === undefined) return undefined;
    // SOS (FF DA) starts compressed data; EOI (FF D9) ends the stream.
    if (marker === 0xda) return undefined;
    if (marker === 0xd9) return undefined;
    const length =
      bytes[i + 2] !== undefined && bytes[i + 3] !== undefined
        ? (bytes[i + 2] as number) * 256 + (bytes[i + 3] as number)
        : 0;
    if (length < 2) return undefined;
    const segmentEnd = i + 2 + length;
    if (segmentEnd > bytes.length) return undefined;

    if (
      bytes[i] === APP1_MARKER[0] &&
      bytes[i + 1] === APP1_MARKER[1] &&
      hasExifHeader(bytes, i + 4)
    ) {
      return bytes.slice(i, segmentEnd);
    }

    i = segmentEnd;
  }
  return undefined;
}

const TAG_STRIP_OFFSETS = 0x0111;
const TAG_ORIENTATION = 0x0112;
const TAG_THUMBNAIL_OFFSET = 0x0201;
const TAG_THUMBNAIL_LENGTH = 0x0202;
const TAG_EXIF_IFD = 0x8769;
const TAG_MAKER_NOTE = 0x927c;

/**
 * Make a copied segment fit the edited picture, in place: upright orientation
 * (the pixels are already turned), and no thumbnail or maker note, which can
 * hold the picture from before it was cropped or redacted. False if unreadable.
 */
function cleanExif(segment: Uint8Array): boolean {
  const tiff = segment.subarray(10);
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  try {
    const order = view.getUint16(0);
    if (order !== 0x4949 && order !== 0x4d4d) return false;
    const little = order === 0x4949;
    const entries = (ifd: number): Map<number, number> => {
      const found = new Map<number, number>();
      const count = view.getUint16(ifd, little);
      for (let i = 0; i < count; i++) {
        const at = ifd + 2 + i * 12;
        found.set(view.getUint16(at, little), at);
      }
      return found;
    };
    const value = (at: number | undefined): number =>
      at === undefined ? 0 : view.getUint32(at + 8, little);

    const ifd0 = view.getUint32(4, little);
    const main = entries(ifd0);
    const orientation = main.get(TAG_ORIENTATION);
    if (orientation !== undefined) view.setUint16(orientation + 8, 1, little);

    const nextIfd = ifd0 + 2 + view.getUint16(ifd0, little) * 12;
    const ifd1 = view.getUint32(nextIfd, little);
    if (ifd1 !== 0) {
      const thumbnail = entries(ifd1);
      // Without the place and length of a JPEG there is nothing to erase by, and uncompressed
      // thumbnails keep their pixels elsewhere: leave all metadata out then.
      const start = value(thumbnail.get(TAG_THUMBNAIL_OFFSET));
      const length = value(thumbnail.get(TAG_THUMBNAIL_LENGTH));
      if (start === 0 || length === 0 || thumbnail.has(TAG_STRIP_OFFSETS)) return false;
      tiff.fill(0, start, start + length);
      view.setUint32(nextIfd, 0, little);
    }

    const exifIfd = value(main.get(TAG_EXIF_IFD));
    const makerNote = exifIfd === 0 ? undefined : entries(exifIfd).get(TAG_MAKER_NOTE);
    if (makerNote !== undefined) {
      const length = view.getUint32(makerNote + 4, little);
      const start = value(makerNote);
      if (length > 4) tiff.fill(0, start, start + length);
    }
    return true;
  } catch {
    return false;
  }
}

function hasExifHeader(bytes: Uint8Array, offset: number): boolean {
  for (let j = 0; j < EXIF_HEADER.length; j++) {
    if (bytes[offset + j] !== EXIF_HEADER[j]) return false;
  }
  return true;
}
