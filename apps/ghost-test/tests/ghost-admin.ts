import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type BrowserContextOptions, test as base, expect, type Page } from '@playwright/test';

/**
 * Shared setup for the specs that run inside a real Ghost admin. Works on
 * Ghost 5 (Ember editor) and Ghost 6 (React editor); where their markup
 * differs, the locator lists the Ghost 6 variant first.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = resolve(HERE, 'fixtures/feature.png');
const DIST = resolve(HERE, '../../../packages/ghost/dist');

const adminEmail = process.env.GHOST_ADMIN_EMAIL ?? '';
const adminPassword = process.env.GHOST_ADMIN_PASSWORD ?? '';

export const credentialsMissing = !adminEmail || !adminPassword;

type StorageState = NonNullable<BrowserContextOptions['storageState']>;

/**
 * `test` with a signed-in admin and Kalotyp installed. Both happen once per
 * worker, because Ghost can take 20 seconds to answer a repeated sign-in.
 */
export const test = base.extend<object, { ghostSession: StorageState }>({
  ghostSession: [
    async ({ browser }, use, workerInfo) => {
      const { baseURL } = workerInfo.project.use;
      if (!baseURL) throw new Error('playwright.config.ts sets no baseURL');
      const context = await browser.newContext({ baseURL });
      const page = await context.newPage();
      await signIn(page);
      await installKalotyp(page);
      const state = await context.storageState();
      await context.close();
      await use(state);
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  storageState: async ({ ghostSession }, use) => {
    await use(ghostSession);
  },
});

async function signIn(page: Page): Promise<void> {
  await page.goto('/ghost/#/signin');
  await page.getByLabel('Email address').fill(adminEmail);
  await page.getByRole('textbox', { name: 'Password' }).fill(adminPassword);
  await page.getByRole('button', { name: /sign in/i }).click();
  // Ghost 6 passes through a bare `#/` before the sign-in is done.
  await page.waitForURL(/\/ghost\/#\/(?!signin)\w/, { timeout: 60_000 });
}

/** Uploads the built bundle the way a site owner does. */
async function installKalotyp(page: Page): Promise<void> {
  await page.goto('/ghost/#/settings/integrations/pintura');
  const modal = page.getByTestId('pintura-modal');
  const toggle = modal.getByRole('switch');
  await expect(toggle).toBeVisible();
  // Ghost hides the upload buttons while the integration is off.
  if (!(await toggle.isChecked())) {
    await toggle.click();
    await Promise.all([
      settingsSaved(page),
      modal.getByRole('button', { name: 'Save', exact: true }).click(),
    ]);
  }
  for (const extension of ['js', 'css']) {
    await Promise.all([
      settingsSaved(page),
      modal
        .locator(`input[type="file"][accept*=".${extension}"]`)
        .setInputFiles(resolve(DIST, `kalotyp.${extension}`)),
    ]);
  }
}

async function settingsSaved(page: Page): Promise<void> {
  await page.waitForResponse(
    (response) =>
      response.url().includes('/ghost/api/admin/settings/') &&
      response.request().method() === 'PUT' &&
      response.ok(),
  );
}

/**
 * Starts a post, gives it the test picture as feature image and opens that
 * picture in Kalotyp. Returns the URL of the unedited picture.
 */
export async function openFeatureImageInEditor(page: Page): Promise<string> {
  await page.goto('/ghost/#/editor/post');
  const [upload] = await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes('/ghost/api/admin/images/upload') && response.ok(),
    ),
    page
      .getByLabel('Add feature image')
      .or(page.locator('[data-test-file-input="feature-image"] input'))
      .setInputFiles(FIXTURE),
  ]);
  const { images } = (await upload.json()) as { images: Array<{ url: string }> };
  const sourceUrl = images[0]?.url;
  if (!sourceUrl) throw new Error('Ghost returned no URL for the feature image');

  await page
    .getByRole('button', { name: 'Edit feature image' })
    .or(page.locator('.gh-editor-feature-image .image-edit'))
    .click();
  await expect(page.locator('.pintura-editor')).toBeVisible();

  return sourceUrl;
}

/** Decodes in the browser, so the test runner needs no image decoder. */
export async function imageSize(
  page: Page,
  url: string,
): Promise<{ width: number; height: number }> {
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight };
  }, url);
}
