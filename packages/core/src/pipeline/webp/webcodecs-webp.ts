import { type BakeCanvas, getBakeContext2D } from '../../canvas/bake-canvas.js';
import { encodeAlphaLossless } from './alpha-lossless.js';
import { ALPHA_HEADER_LOSSLESS, muxWebP } from './riff.js';
import { alphaPlane, rgbaToI420 } from './yuv.js';

// WebP export for browsers whose canvas can't encode WebP (Safari). A lossy
// WebP is one VP8 keyframe in a RIFF container, and browsers ship a VP8
// encoder behind WebCodecs, so the editor needs no codec of its own and makes
// no network request.

const PROBE_SIZE = 256;
let defaultProbe: Promise<boolean> | undefined;

/**
 * Whether the WebCodecs `VideoEncoder` can produce a VP8 frame of this size.
 * The answer for the default probe size is cached; pass the real image size
 * before encoding, since encoders cap the frame dimensions.
 */
export function webCodecsCanEncodeWebP(width = PROBE_SIZE, height = PROBE_SIZE): Promise<boolean> {
  if (width !== PROBE_SIZE || height !== PROBE_SIZE) return isVp8Supported(width, height);
  defaultProbe ??= isVp8Supported(width, height);
  return defaultProbe;
}

/** Encode the bake canvas as a lossy WebP, keeping any transparency. */
export async function encodeWebPWithWebCodecs(bake: BakeCanvas, quality: number): Promise<Blob> {
  const { width, height } = bake.canvas;
  const pixels = getBakeContext2D(bake).getImageData(0, 0, width, height).data;
  const vp8 = await encodeKeyframe(rgbaToI420(pixels, width, height), width, height, quality);
  const alpha = alphaPlane(pixels);
  const bytes = muxWebP(
    alpha ? { vp8, width, height, alpha: alphaChunk(alpha) } : { vp8, width, height },
  );
  return new Blob([bytes], { type: 'image/webp' });
}

async function isVp8Supported(width: number, height: number): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return false;
  try {
    const { supported } = await VideoEncoder.isConfigSupported(vp8Config(width, height, 1));
    return supported === true;
  } catch {
    return false;
  }
}

function vp8Config(width: number, height: number, quality: number): VideoEncoderConfig {
  // One frame per second makes the bitrate the byte budget of the keyframe.
  return { codec: 'vp8', width, height, bitrate: bitrateFor(width, height, quality), framerate: 1 };
}

/**
 * Map the 0..1 quality slider to a bit budget. WebCodecs has no portable
 * per-frame quantizer for VP8, so quality steers the encoder's rate control.
 * The curve is fitted so the colour error at each slider value matches what
 * Chromium's canvas WebP encoder gives at the same value; files come out
 * about a third larger, because the video encoder is tuned for speed.
 */
export function bitrateFor(width: number, height: number, quality: number): number {
  const q = Math.min(1, Math.max(0, quality));
  const bitsPerPixel = 0.2 + 2 * q * q;
  return Math.max(100_000, Math.round(width * height * bitsPerPixel));
}

async function encodeKeyframe(
  i420: Uint8Array,
  width: number,
  height: number,
  quality: number,
): Promise<Uint8Array> {
  let keyframe: Uint8Array | undefined;
  let failure: DOMException | undefined;
  const encoder = new VideoEncoder({
    output: (chunk) => {
      if (keyframe) return;
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      keyframe = data;
    },
    error: (error) => {
      failure = error;
    },
  });
  try {
    encoder.configure(vp8Config(width, height, quality));
    const frame = new VideoFrame(i420, {
      format: 'I420',
      codedWidth: width,
      codedHeight: height,
      timestamp: 0,
    });
    try {
      encoder.encode(frame, { keyFrame: true });
    } finally {
      frame.close();
    }
    await encoder.flush();
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
  if (failure) throw failure;
  if (!keyframe) throw new Error('The VP8 encoder produced no frame');
  return keyframe;
}

function alphaChunk(alpha: Uint8Array): Uint8Array {
  const bitstream = encodeAlphaLossless(alpha);
  const payload = new Uint8Array(1 + bitstream.length);
  payload[0] = ALPHA_HEADER_LOSSLESS;
  payload.set(bitstream, 1);
  return payload;
}
