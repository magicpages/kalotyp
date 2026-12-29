import {
  type BakeCanvas,
  bakeCanvasToBlob,
  canvasCanEncodeMime,
  createBakeCanvas,
} from '../canvas/bake-canvas.js';
import { clampQuality, DEFAULT_OUTPUT_STATE, type OutputState } from '../output/state.js';
import type { SourceImage } from '../plugins/utility.js';
import { copyJpegExif } from './exif.js';
import { encodeWebPWithWebCodecs, webCodecsCanEncodeWebP } from './webp/webcodecs-webp.js';

const FALLBACK_MIME = 'image/png';
const WEBP = 'image/webp';

// Source formats Kalotyp can re-encode one-to-one. `'auto'` keeps the source's
// own format so an edit never silently changes an image's type: Ghost serves
// the saved file straight into newsletters, and email clients (notably Outlook
// Classic, whose Word engine renders no WebP/AVIF) cannot decode those formats.
// A JPEG must stay a JPEG even though WebP would be smaller.
const SOURCE_FORMAT_BY_MIME: Partial<Record<string, string>> = {
  'image/jpeg': 'image/jpeg',
  'image/png': 'image/png',
  'image/webp': 'image/webp',
  'image/avif': 'image/avif',
};

// Sources with no canvas encoder (GIF, SVG, BMP, …) and unrecognised formats
// fall back by alpha. SVG is included because it routinely carries transparency
// and rasterises onto an alpha canvas; GIF likewise. Resolving those to JPEG
// would flatten the background to black. WebP/AVIF stay listed for the case
// where the runtime cannot encode them and they fall through to the fallback.
const ALPHA_CARRYING_SOURCE_MIMES: Record<string, true> = {
  'image/png': true,
  'image/webp': true,
  'image/avif': true,
  'image/gif': true,
  'image/svg+xml': true,
};

export interface EncodeOptions {
  /** Original source URL or filename, if any — used to derive the output name. */
  readonly sourceName?: string;
  /** Output format + quality. Defaults to the auto-resolved mime at default quality. */
  readonly output?: OutputState;
  /**
   * Original source blob, retained so EXIF can be preserved on JPEG → JPEG
   * when the user opts out of stripping. Optional; when missing, EXIF is
   * always stripped (the canvas re-encode strips unconditionally).
   */
  readonly sourceBlob?: Blob;
  /**
   * Part of the picture was redacted: give the file a random name and leave the
   * source's metadata out, such as where and when it was taken.
   */
  readonly redacted?: boolean;
}

/**
 * Whether Kalotyp can produce `mimeType` in this browser: through the canvas
 * encoder, or for WebP through WebCodecs when the canvas can't (Safari).
 */
export async function canEncodeMime(mimeType: string): Promise<boolean> {
  if (await canvasCanEncodeMime(mimeType)) return true;
  return mimeType === WEBP && webCodecsCanEncodeWebP();
}

/**
 * Resolve the concrete output mime from `OutputState` against runtime support.
 * Explicit choices fall back to WebP then PNG. `'auto'` preserves the source
 * format when the runtime can encode it (JPEG stays JPEG — never silently
 * rewritten to WebP, which Ghost would then serve into newsletters that email
 * clients cannot decode); otherwise it falls back by alpha: JPEG for opaque
 * sources, PNG otherwise.
 *
 * The only later change is in `encodeSourceImage`: if the WebCodecs encoder
 * fails mid-encode, the save comes out as PNG.
 */
export async function resolveOutputMime(state: OutputState, source: SourceImage): Promise<string> {
  const canEncode = (mime: string) => canEncodeMimeAtSize(mime, source.width, source.height);
  if (state.mimeChoice !== 'auto') {
    if (await canEncode(state.mimeChoice)) return state.mimeChoice;
    if (await canEncode(WEBP)) return WEBP;
    return FALLBACK_MIME;
  }
  const sourceFormat = SOURCE_FORMAT_BY_MIME[source.mimeType];
  if (sourceFormat && (await canEncode(sourceFormat))) return sourceFormat;
  const sourceHasAlpha = ALPHA_CARRYING_SOURCE_MIMES[source.mimeType] === true;
  if (!sourceHasAlpha && (await canEncode('image/jpeg'))) return 'image/jpeg';
  return FALLBACK_MIME;
}

/**
 * `canEncodeMime` for one image. Video encoders cap the frame size (VP8
 * stops at 16383 px), so the WebCodecs path is checked at the real size.
 */
async function canEncodeMimeAtSize(
  mimeType: string,
  width: number,
  height: number,
): Promise<boolean> {
  if (await canvasCanEncodeMime(mimeType)) return true;
  return mimeType === WEBP && webCodecsCanEncodeWebP(width, height);
}

/**
 * Derive the output filename. `name.ext` → `name.<ext-of-mime>`,
 * otherwise `kalotyp-image.<ext>`. `hideSourceName` gives a random name, because
 * the source's name leads readers to the original file, which stays online.
 */
export function deriveOutputName(
  sourceName: string | undefined,
  mimeType: string,
  hideSourceName = false,
): string {
  const ext = extensionForMime(mimeType);
  if (hideSourceName) return `image-${randomId()}.${ext}`;
  if (!sourceName) return `kalotyp-image.${ext}`;
  const basename = lastPathSegment(sourceName);
  if (!basename) return `kalotyp-image.${ext}`;
  const stem = stripExtension(basename);
  if (!stem) return `kalotyp-image.${ext}`;
  return `${stem}.${ext}`;
}

export async function encodeSourceImage(
  source: SourceImage,
  options: EncodeOptions = {},
): Promise<File> {
  const outputState = options.output ?? DEFAULT_OUTPUT_STATE;
  const quality = clampQuality(outputState.quality);
  const resolvedMime = await resolveOutputMime(outputState, source);
  const bake = createBakeCanvas(source.width, source.height);
  if (bake.kind === 'offscreen') {
    const ctx = bake.canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context is not available');
    ctx.drawImage(source.bitmap, 0, 0);
  } else {
    const ctx = bake.canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context is not available');
    ctx.drawImage(source.bitmap, 0, 0);
  }
  const { blob: baseBlob, mimeType } = await encodeBake(bake, resolvedMime, quality);
  const name = deriveOutputName(options.sourceName, mimeType, options.redacted);
  // EXIF can only be re-attached on JPEG → JPEG; canvas re-encoding strips
  // unconditionally, so this is the only place metadata can survive.
  const shouldPreserveMetadata =
    options.output?.stripMetadata === false &&
    !options.redacted &&
    mimeType === 'image/jpeg' &&
    source.mimeType === 'image/jpeg' &&
    options.sourceBlob !== undefined;
  const blob = shouldPreserveMetadata
    ? await copyJpegExif({ source: options.sourceBlob as Blob, output: baseBlob })
    : baseBlob;
  return new File([blob], name, { type: mimeType });
}

async function encodeBake(
  bake: BakeCanvas,
  mimeType: string,
  quality: number,
): Promise<{ blob: Blob; mimeType: string }> {
  if (mimeType !== WEBP || (await canvasCanEncodeMime(WEBP))) {
    return { blob: await bakeCanvasToBlob(bake, mimeType, quality), mimeType };
  }
  try {
    return { blob: await encodeWebPWithWebCodecs(bake, quality), mimeType };
  } catch {
    // The probe passed, but a video encoder can still fail mid-encode (out of
    // memory, a lost GPU). The canvas always writes PNG, so the user's edit
    // is still saved instead of lost.
    return { blob: await bakeCanvasToBlob(bake, FALLBACK_MIME, quality), mimeType: FALLBACK_MIME };
  }
}

function extensionForMime(mime: string): string {
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/avif') return 'avif';
  const subtype = mime.split('/')[1];
  return subtype && subtype.length > 0 ? subtype : 'bin';
}

function randomId(): string {
  // Not `randomUUID`: it is missing on http:// pages.
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function lastPathSegment(name: string): string | undefined {
  const trimmed = stripQuery(name);
  const segments = trimmed.split(/[/\\]/);
  return segments[segments.length - 1];
}

function stripQuery(name: string): string {
  const q = name.indexOf('?');
  return q === -1 ? name : name.slice(0, q);
}

function stripExtension(basename: string): string {
  const dot = basename.lastIndexOf('.');
  if (dot <= 0) return basename;
  return basename.slice(0, dot);
}
