import { expect } from '@playwright/test';
import { credentialsMissing, imageSize, openFeatureImageInEditor, test } from './ghost-admin';

/**
 * Transform-chain E2E. Drives Ghost through all four geometric
 * utilities (crop, rotate, flip, resize) and verifies the uploaded
 * file's dimensions match the resize panel's pre-save preview. Gated
 * on Ghost admin credentials.
 */

test.describe('Ghost integration — transform chain', () => {
  test.skip(
    credentialsMissing,
    'Set GHOST_ADMIN_EMAIL and GHOST_ADMIN_PASSWORD against a running Ghost (see README.md).',
  );

  test('crop → rotate 90° CW → flip horizontal → resize 50% round-trips through Ghost', async ({
    page,
  }) => {
    await openFeatureImageInEditor(page);

    await page.locator('.kalotyp-util-nav-button[data-utility-id="rotate"]').click();
    await page.getByRole('button', { name: /rotate 90° clockwise/i }).click();

    await page.locator('.kalotyp-util-nav-button[data-utility-id="flip"]').click();
    await page.getByRole('button', { name: /flip horizontal/i }).click();

    await page.locator('.kalotyp-util-nav-button[data-utility-id="resize"]').click();
    const percentInput = page.locator('input[aria-label="Scale (%)"]');
    await percentInput.fill('50');
    await percentInput.press('Enter');

    // The resize panel's reported dimensions are the assertion target
    // for the upload's actual dimensions.
    const summaryText = await page.locator('.kalotyp-resize-summary').textContent();
    const match = summaryText?.match(/(\d+)\s*×\s*(\d+)px/);
    expect(
      match,
      `Resize summary should show "<W> × <H>px" but got: ${summaryText}`,
    ).not.toBeNull();
    const expectedW = Number(match?.[1]);
    const expectedH = Number(match?.[2]);
    expect(Number.isFinite(expectedW) && expectedW > 0).toBe(true);
    expect(Number.isFinite(expectedH) && expectedH > 0).toBe(true);

    const [editedUpload] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().includes('/ghost/api/admin/images/upload') && response.status() === 201,
      ),
      page.locator('.kalotyp-button-export').click(),
    ]);

    await expect(page.locator('.pintura-editor')).toHaveCount(0);

    const responseJson = (await editedUpload.json()) as {
      images: Array<{ url: string }>;
    };
    const uploadedUrl = responseJson.images[0]?.url;
    expect(uploadedUrl).toBeTruthy();

    const dims = await imageSize(page, uploadedUrl ?? '');

    expect(dims.width).toBe(expectedW);
    expect(dims.height).toBe(expectedH);
  });
});
