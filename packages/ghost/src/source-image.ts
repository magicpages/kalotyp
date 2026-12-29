/**
 * Resolve any source input into a `File`. A `File` (not a `Blob`) is
 * required so the upload gets a sensible name: `gh-uploader.js:330` calls
 * `formData.append(this.paramName, file, file.name)` (contract §4.2).
 */
export async function sourceToFile(src: string | Blob | File): Promise<File> {
  if (src instanceof File && src.type.startsWith('image/')) return src;
  if (typeof src === 'string') return fetchUrlAsFile(src);
  const type = await imageTypeOf(src);
  return new File([src], src instanceof File ? src.name : inferFileName('', type), { type });
}

async function fetchUrlAsFile(src: string): Promise<File> {
  const url = new URL(
    src,
    typeof window !== 'undefined' ? window.location.href : 'http://localhost',
  );
  const response = await fetch(url.href, { credentials: 'omit', mode: 'cors' });
  if (!response.ok) {
    throw new Error(`Source fetch failed: ${response.status} ${response.statusText}`);
  }
  const blob = await response.blob();
  const type = await imageTypeOf(blob);
  return new File([blob], inferFileName(url.pathname, type), { type });
}

/** Some storage serves pictures without a type, or with a wrong one; their first bytes tell. */
async function imageTypeOf(blob: Blob): Promise<string> {
  if (blob.type.startsWith('image/')) return blob.type;
  // An SVG can start with a long list of entities.
  const head = String.fromCharCode(...new Uint8Array(await blob.slice(0, 4096).arrayBuffer()));
  if (head.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (head.startsWith('GIF8')) return 'image/gif';
  if (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') return 'image/webp';
  if (head.slice(4, 8) === 'ftyp' && head.slice(8, 32).includes('avif')) return 'image/avif';
  if (/<svg[\s>]/i.test(head)) return 'image/svg+xml';
  return 'image/png';
}

function inferFileName(pathname: string, mime: string): string {
  const last = pathname.split('/').pop();
  if (last && /\.[a-z0-9]{2,5}$/i.test(last)) return last;
  const ext = mime.slice('image/'.length).replace('+xml', '');
  return `kalotyp-image.${ext}`;
}
