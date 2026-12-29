import { expect } from '@playwright/test';
import { credentialsMissing, openFeatureImageInEditor, test } from './ghost-admin';

/**
 * Filter E2E. Picks the Vivid preset, saves, and verifies the uploaded
 * image has higher per-pixel chroma divergence than the source (Vivid
 * is +40 saturation / +10 contrast). Also verifies that switching to
 * Finetune applies the preset and starts its sliders at 0. Gated on
 * Ghost admin credentials.
 */

test.describe('Ghost integration — filter', () => {
  test.skip(
    credentialsMissing,
    'Set GHOST_ADMIN_EMAIL and GHOST_ADMIN_PASSWORD against a running Ghost (see README.md).',
  );

  test('Vivid preset → applied once on tab switch; upload is more saturated than source', async ({
    page,
  }) => {
    const sourceUrl = await openFeatureImageInEditor(page);

    await page.locator('.kalotyp-util-nav-button[data-utility-id="filter"]').click();
    await expect(page.locator('.kalotyp-filter-panel')).toBeVisible();
    await expect(page.locator('.kalotyp-filter-thumb')).toHaveCount(7);

    // None is active by default (source has zero adjustments).
    await expect(page.locator('.kalotyp-filter-thumb[data-preset-id="none"]')).toHaveAttribute(
      'aria-checked',
      'true',
    );

    await page.locator('.kalotyp-filter-thumb[data-preset-id="vivid"]').click();
    await expect(page.locator('.kalotyp-filter-thumb[data-preset-id="vivid"]')).toHaveAttribute(
      'aria-checked',
      'true',
    );

    // Leaving Filter bakes Vivid into the picture, so the Finetune sliders
    // start at 0. Anything else would apply the preset twice.
    await page.locator('.kalotyp-util-nav-button[data-utility-id="finetune"]').click();
    await expect(page.locator('.kalotyp-finetune-panel')).toBeVisible();

    const sliderValues = await page.evaluate(() => {
      const out: Record<string, number> = {};
      for (const row of document.querySelectorAll<HTMLElement>('.kalotyp-finetune-row')) {
        const key = row.dataset.adjustment;
        const slider = row.querySelector<HTMLInputElement>('.kalotyp-finetune-slider');
        if (key && slider) out[key] = Number(slider.value);
      }
      return out;
    });
    expect(sliderValues.saturation).toBe(0);
    expect(sliderValues.contrast).toBe(0);
    expect(sliderValues.clarity).toBe(0);

    // Filter is not in the bake chain; finetune applies the tone math,
    // so the upload is the Vivid-state finetune bake of the source.
    const [editedUpload] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().includes('/ghost/api/admin/images/upload') && response.status() === 201,
      ),
      page.locator('.kalotyp-button-export').click(),
    ]);

    await expect(page.locator('.pintura-editor')).toHaveCount(0);

    const uploadedUrl = ((await editedUpload.json()) as { images: Array<{ url: string }> })
      .images[0]?.url;
    expect(uploadedUrl).toBeTruthy();

    // Compute average chroma divergence (|R-Y|+|G-Y|+|B-Y|, Rec. 709
    // luminance) for source and edited. Vivid's +40 saturation should
    // produce meaningfully higher chroma than the source.
    const stats = await page.evaluate(
      ([originalUrl, editedUrl]) =>
        Promise.all(
          [originalUrl, editedUrl].map(
            (url) =>
              new Promise<{ chroma: number }>((resolveImg, rejectImg) => {
                const img = new Image();
                img.crossOrigin = 'anonymous';
                img.onload = () => {
                  const c = document.createElement('canvas');
                  c.width = img.naturalWidth;
                  c.height = img.naturalHeight;
                  const ctx = c.getContext('2d', { willReadFrequently: true });
                  if (!ctx) {
                    rejectImg(new Error('no 2d context'));
                    return;
                  }
                  ctx.drawImage(img, 0, 0);
                  const data = ctx.getImageData(0, 0, c.width, c.height).data;
                  let chromaSum = 0;
                  let samples = 0;
                  for (let i = 0; i < data.length; i += 400) {
                    const r = data[i] ?? 0;
                    const g = data[i + 1] ?? 0;
                    const b = data[i + 2] ?? 0;
                    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
                    chromaSum += Math.abs(r - y) + Math.abs(g - y) + Math.abs(b - y);
                    samples++;
                  }
                  resolveImg({ chroma: chromaSum / samples });
                };
                img.onerror = () => rejectImg(new Error(`Failed to fetch ${url}`));
                img.src = url;
              }),
          ),
        ),
      [sourceUrl, uploadedUrl] as const,
    );

    const [sourceStats, editedStats] = stats;
    expect(sourceStats).toBeDefined();
    expect(editedStats).toBeDefined();
    if (!sourceStats || !editedStats) throw new Error('image decode failed');

    // Conservative relative bound — robust to JPEG noise but still
    // catches "the bake didn't move bytes" regressions.
    expect(editedStats.chroma).toBeGreaterThan(sourceStats.chroma * 1.15);
  });
});
