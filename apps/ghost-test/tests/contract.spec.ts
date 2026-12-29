import { expect, type Locator } from '@playwright/test';
import { credentialsMissing, imageSize, openFeatureImageInEditor, test } from './ghost-admin';

/**
 * Crop round-trip E2E against a real Ghost admin, verifying the upload
 * to `/ghost/api/admin/images/upload/`. Gated on GHOST_ADMIN_EMAIL /
 * GHOST_ADMIN_PASSWORD; skipped when unset.
 */

test.describe('Ghost integration — crop round-trip', () => {
  test.skip(
    credentialsMissing,
    'Set GHOST_ADMIN_EMAIL and GHOST_ADMIN_PASSWORD against a running Ghost (see README.md).',
  );

  test('Edit button mounts the Kalotyp shell, crops the image, and uploads the result', async ({
    page,
  }) => {
    const sourceUrl = await openFeatureImageInEditor(page);
    await expect(page.locator('.kalotyp-root[data-env~="landscape"]')).toBeVisible();

    await dragHandle(page.locator('.kalotyp-handle[data-direction="br"]'), {
      dx: -120,
      dy: -120,
    });

    const [editedUpload] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.url().includes('/ghost/api/admin/images/upload') && response.status() === 201,
      ),
      page.locator('.kalotyp-button-export').click(),
    ]);
    await expect(page.locator('.pintura-editor')).toHaveCount(0);

    const { images } = (await editedUpload.json()) as { images: Array<{ url: string }> };
    const source = await imageSize(page, sourceUrl);
    const edited = await imageSize(page, images[0]?.url ?? '');
    expect(edited.width).toBeLessThan(source.width);
    expect(edited.height).toBeLessThan(source.height);
  });
});

async function dragHandle(handle: Locator, delta: { dx: number; dy: number }): Promise<void> {
  const box = await handle.boundingBox();
  if (!box) throw new Error('handle has no bounding box');
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  const page = handle.page();
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(startX + (delta.dx * i) / steps, startY + (delta.dy * i) / steps);
  }
  await page.mouse.up();
}
