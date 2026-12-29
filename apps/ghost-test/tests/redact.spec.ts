import { expect, type Page, test } from '@playwright/test';

/** What a redaction hides must be gone from the saved file, not only from the preview. */

test.use({
  baseURL: 'http://localhost:5175',
  contextOptions: { reducedMotion: 'reduce' },
});

const TEXT = 'Card 4929 1234 5678 9001';

async function redact(page: Page, mode: string, transparent: boolean): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(
    ([text, transparent]) => {
      const canvas = document.createElement('canvas');
      canvas.width = 4000;
      canvas.height = 3000;
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      if (!transparent) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, 4000, 3000);
      }
      ctx.fillStyle = '#000';
      ctx.font = '110px Arial';
      ctx.fillText(text as string, 1300, 1520);
      (window as unknown as { openEditor: (o: object) => void }).openEditor({
        src: canvas.toDataURL('image/png'),
      });
    },
    [TEXT, transparent] as const,
  );
  await expect(page.locator('.kalotyp-util-nav-button[data-utility-id="crop"]')).toBeEnabled();
  await page.locator('.kalotyp-util-nav-button[data-utility-id="redact"]').click();
  await page.locator(`.kalotyp-redact-mode[data-mode="${mode}"]`).click();
  // Choosing a mode can resize the stage; the picture follows a frame later.
  const height = async (selector: string) =>
    (await page.locator(selector).boundingBox())?.height ?? Number.NaN;
  await expect
    .poll(async () => (await height('.kalotyp-redact-image')) - (await height('.kalotyp-stage')))
    .toBe(0);
  const stage = await page.locator('.kalotyp-redact-image').boundingBox();
  if (!stage) throw new Error('no stage');
  const x = stage.x + stage.width / 2;
  const y = stage.y + stage.height / 2;
  await page.mouse.move(x - 150, y - 25);
  await page.mouse.down();
  await page.mouse.move(x + 150, y + 25, { steps: 6 });
  await page.mouse.up();
}

async function save(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Save and close' }).click();
  await page.waitForFunction(() => (window as unknown as { __lastProcess: File }).__lastProcess);
}

/** Mean difference between where the text was and the gaps between its letters; 255 is untouched. */
function textContrast(page: Page): Promise<number> {
  return page.evaluate(async (text) => {
    const draw = (paint: (ctx: CanvasRenderingContext2D) => void): Uint8ClampedArray => {
      const canvas = document.createElement('canvas');
      canvas.width = 4000;
      canvas.height = 3000;
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 4000, 3000);
      paint(ctx);
      return ctx.getImageData(1300, 1440, 1240, 80).data;
    };
    const original = draw((ctx) => {
      ctx.fillStyle = '#000';
      ctx.font = '110px Arial';
      ctx.fillText(text, 1300, 1520);
    });
    const file = (window as unknown as { __lastProcess: File }).__lastProcess;
    const bitmap = await createImageBitmap(file);
    const saved = draw((ctx) => ctx.drawImage(bitmap, 0, 0));
    const sum = { ink: 0, gap: 0 };
    const count = { ink: 0, gap: 0 };
    for (let i = 0; i < original.length; i += 4) {
      const part = (original[i] as number) < 128 ? 'ink' : 'gap';
      sum[part] += saved[i] as number;
      count[part]++;
    }
    return Math.abs(sum.ink / count.ink - sum.gap / count.gap);
  }, TEXT);
}

for (const mode of ['pixelate', 'blur', 'solid']) {
  for (const transparent of [false, true]) {
    test(`${mode} hides text on ${transparent ? 'a transparent' : 'an opaque'} picture`, async ({
      page,
    }) => {
      await redact(page, mode, transparent);
      await save(page);
      expect(await textContrast(page)).toBeLessThan(15);
    });
  }
}

for (const leaveTab of [false, true]) {
  test(`a redacted picture gets a random file name${leaveTab ? ' after leaving the tab' : ''}`, async ({
    page,
  }) => {
    await redact(page, 'solid', false);
    if (leaveTab) await page.locator('.kalotyp-util-nav-button[data-utility-id="frame"]').click();
    await save(page);
    const name = await page.evaluate(
      () => (window as unknown as { __lastProcess: File }).__lastProcess.name,
    );
    expect(name).toMatch(/^image-[0-9a-f]{16}\.png$/);
  });
}

for (const mode of ['pixelate', 'blur']) {
  test(`${mode} hides a tiny area`, async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => 'openEditor' in window);
    await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 200;
      canvas.height = 100;
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 200, 100);
      ctx.fillStyle = '#000';
      for (let x = 0; x < 200; x += 2) ctx.fillRect(x, 0, 1, 100);
      (window as unknown as { openEditor: (o: object) => void }).openEditor({
        src: canvas.toDataURL('image/png'),
      });
    });
    await expect(page.locator('.kalotyp-util-nav-button[data-utility-id="crop"]')).toBeEnabled();
    await page.locator('.kalotyp-util-nav-button[data-utility-id="redact"]').click();
    await page.locator(`.kalotyp-redact-mode[data-mode="${mode}"]`).click();
    await page.locator('.kalotyp-redact-insert').click();
    for (const [field, value] of Object.entries({ x: 40, y: 40, width: 16, height: 4 })) {
      const input = page.locator(`.kalotyp-redact-coords-input[data-field="${field}"]`);
      await input.fill(String(value));
      await input.press('Tab');
    }
    await save(page);
    const shades = await page.evaluate(async () => {
      const file = (window as unknown as { __lastProcess: File }).__lastProcess;
      const canvas = document.createElement('canvas');
      canvas.width = 200;
      canvas.height = 100;
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      ctx.drawImage(await createImageBitmap(file), 0, 0);
      const { data } = ctx.getImageData(40, 40, 16, 4);
      return new Set(data.filter((_, i) => i % 4 === 0)).size;
    });
    expect(shades).toBe(1);
  });
}
