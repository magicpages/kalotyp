/** Inputs for {@link muxWebP}. */
export interface WebPParts {
  /** One VP8 keyframe, exactly as the encoder emitted it. */
  readonly vp8: Uint8Array;
  readonly width: number;
  readonly height: number;
  /**
   * `ALPH` chunk payload: the header byte followed by the alpha bitstream.
   * Omit for an opaque image.
   */
  readonly alpha?: Uint8Array;
}

/**
 * Wrap a VP8 keyframe in a WebP container (RFC 9649 §2). An opaque image
 * uses the simple lossy layout, `RIFF` + `VP8 `. With alpha it uses the
 * extended layout, `RIFF` + `VP8X` + `ALPH` + `VP8 `, since VP8 itself
 * has no alpha channel.
 */
export function muxWebP(parts: WebPParts): Uint8Array<ArrayBuffer> {
  const chunks = parts.alpha
    ? [
        chunk('VP8X', extendedHeader(parts.width, parts.height)),
        chunk('ALPH', parts.alpha),
        chunk('VP8 ', parts.vp8),
      ]
    : [chunk('VP8 ', parts.vp8)];
  let bodyLength = 4; // "WEBP"
  for (const part of chunks) bodyLength += part.length;
  const out = new Uint8Array(8 + bodyLength);
  writeFourCc(out, 0, 'RIFF');
  writeUint32(out, 4, bodyLength);
  writeFourCc(out, 8, 'WEBP');
  let offset = 12;
  for (const part of chunks) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** `ALPH` header byte for an unfiltered alpha plane in WebP lossless format. */
export const ALPHA_HEADER_LOSSLESS = 0b0000_0001;

/** VP8X flag bit L: the image contains transparency. */
const VP8X_ALPHA_FLAG = 0b0001_0000;

function extendedHeader(width: number, height: number): Uint8Array {
  const header = new Uint8Array(10);
  header[0] = VP8X_ALPHA_FLAG;
  writeUint24(header, 4, width - 1);
  writeUint24(header, 7, height - 1);
  return header;
}

/** Chunk header + payload, padded to an even length as RIFF requires. */
function chunk(fourCc: string, payload: Uint8Array): Uint8Array {
  const padding = payload.length & 1;
  const out = new Uint8Array(8 + payload.length + padding);
  writeFourCc(out, 0, fourCc);
  // The size field counts the payload only, never the padding byte.
  writeUint32(out, 4, payload.length);
  out.set(payload, 8);
  return out;
}

function writeFourCc(out: Uint8Array, offset: number, fourCc: string): void {
  for (let i = 0; i < 4; i += 1) out[offset + i] = fourCc.charCodeAt(i);
}

function writeUint32(out: Uint8Array, offset: number, value: number): void {
  out[offset] = value & 0xff;
  out[offset + 1] = (value >>> 8) & 0xff;
  out[offset + 2] = (value >>> 16) & 0xff;
  out[offset + 3] = (value >>> 24) & 0xff;
}

function writeUint24(out: Uint8Array, offset: number, value: number): void {
  out[offset] = value & 0xff;
  out[offset + 1] = (value >>> 8) & 0xff;
  out[offset + 2] = (value >>> 16) & 0xff;
}
