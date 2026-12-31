import { expect, type Page, test } from '@playwright/test';

/**
 * The picture is what people edit, so it gets the space: it keeps its size when
 * you switch tools, and the controls stay in one row. Runs on the axe-host page
 * (no Ghost needed).
 */

test.use({ baseURL: 'http://localhost:5175' });

const TOOLS = [
  'crop',
  'rotate',
  'flip',
  'filter',
  'finetune',
  'annotate',
  'sticker',
  'redact',
  'resize',
  'frame',
] as const;

const tool = (page: Page, id: string) =>
  page.locator(`.kalotyp-util-nav-button[data-utility-id="${id}"]`);

async function openEditor(page: Page, size: { width: number; height: number }): Promise<void> {
  await page.setViewportSize(size);
  await page.goto('/');
  await page.waitForFunction(() => 'openEditor' in window);
  await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(0, 0, 1200, 800);
    (window as unknown as { openEditor: (o: object) => void }).openEditor({
      src: canvas.toDataURL('image/png'),
    });
  });
  await expect(tool(page, 'crop')).toBeEnabled();
}

for (const { name, size, share } of [
  { name: 'desktop', size: { width: 1280, height: 800 }, share: 0.84 },
  { name: 'narrow window', size: { width: 900, height: 700 }, share: 0.82 },
  { name: 'phone', size: { width: 390, height: 844 }, share: 0.78 },
  { name: 'phone held sideways', size: { width: 844, height: 390 }, share: 0.74 },
]) {
  test(`${name}: every tool leaves the picture its space`, async ({ page }) => {
    await openEditor(page, size);
    for (const id of TOOLS) {
      await tool(page, id).click();
      await expect(tool(page, id)).toHaveAttribute('aria-selected', 'true');
      const layout = await page.evaluate(() => {
        const stage = document.querySelector('.kalotyp-stage')?.getBoundingClientRect();
        const row = document.querySelector('.kalotyp-util-main');
        return {
          width: stage?.width,
          share: (stage?.height ?? 0) / window.innerHeight,
          rowCutOff: (row?.scrollHeight ?? 0) - (row?.clientHeight ?? 0),
          pageScrolls: document.documentElement.scrollWidth > window.innerWidth,
        };
      });
      expect(layout.width, id).toBe(size.width);
      expect(layout.share, id).toBeGreaterThan(share);
      expect(layout.rowCutOff, id).toBe(0);
      expect(layout.pageScrolls, id).toBe(false);
    }
  });
}

test('crop leaves the part you keep undimmed', async ({ page }) => {
  await openEditor(page, { width: 1280, height: 800 });
  const alphaInside = await page
    .locator('.kalotyp-stage-overlay')
    .evaluate((canvas: HTMLCanvasElement) => {
      // Off the thirds grid.
      const x = Math.round(canvas.width * 0.45);
      const y = Math.round(canvas.height * 0.45);
      return canvas.getContext('2d')?.getImageData(x, y, 1, 1).data[3];
    });
  expect(alphaInside).toBe(0);
});

test('phone: options replace the tools, and Back returns to them', async ({ page }) => {
  await openEditor(page, { width: 390, height: 844 });
  await tool(page, 'annotate').click();
  const box = page.locator('.kalotyp-annotate-tool[data-tool="rect"]');
  await box.click();
  await expect(box).toBeHidden();
  await expect(page.locator('.kalotyp-annotate-swatches')).toBeVisible();
  await page.getByRole('button', { name: 'Back to the tools' }).click();
  await expect(box).toBeVisible();
  await expect(page.locator('.kalotyp-annotate-swatches')).toBeHidden();
});

for (const size of [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test(`save settings fit on a ${size.width}×${size.height} screen`, async ({ page }) => {
    await openEditor(page, size);
    await page.locator('.kalotyp-button-output-settings').click();
    const surface = page.locator('.kalotyp-output-popover .kalotyp-nested-surface');
    await expect(surface).toBeInViewport({ ratio: 1 });
    await page.getByLabel('Remember the last annotation color').click();
    await expect(page.getByLabel('Remember the last annotation color')).not.toBeChecked();
  });
}

test('Escape deselects on a page that stops the key, like Ghost does', async ({ page }) => {
  await openEditor(page, { width: 1280, height: 800 });
  await page.evaluate(() => {
    window.addEventListener('keydown', (e) => e.key === 'Escape' && e.stopPropagation(), true);
  });
  await tool(page, 'redact').click();
  await page.locator('.kalotyp-redact-insert').click();
  // Insert moves the focus here a frame later.
  await expect(page.locator('.kalotyp-redact-coords-input').first()).toBeFocused();
  await tool(page, 'redact').focus();
  await expect(page.locator('.kalotyp-redact-delete')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.kalotyp-redact-delete')).toBeHidden();
  // With nothing left to close, the editor stays open.
  await page.keyboard.press('Escape');
  await expect(page.locator('.pintura-editor')).toBeVisible();
});

test('looking at a tab never changes the next picture', async ({ page }) => {
  await openEditor(page, { width: 1280, height: 800 });
  await tool(page, 'filter').click();
  await page.locator('.kalotyp-filter-thumb[data-preset-id="mono"]').click();
  await tool(page, 'frame').click();
  await page.locator('.kalotyp-frame-thumb[data-preset-id="polaroid"]').click();
  // Preferences are written a moment after a change.
  await page.waitForTimeout(400);
  await page.locator('.kalotyp-button-export').click();
  await expect(page.locator('.pintura-editor')).toHaveCount(0);

  await openEditor(page, { width: 1280, height: 800 });
  for (const id of TOOLS) await tool(page, id).click();
  await expect(page.locator('.kalotyp-frame-thumb[data-preset-id="none"]')).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await tool(page, 'filter').click();
  await expect(page.locator('.kalotyp-filter-thumb[data-preset-id="none"]')).toHaveAttribute(
    'aria-checked',
    'true',
  );
});

test('closing asks first, but only when there is something to lose', async ({ page }) => {
  const close = page.getByRole('button', { name: 'Close image editor' });
  let answer: 'accept' | 'dismiss' = 'dismiss';
  let asked = 0;
  page.on('dialog', (dialog) => {
    asked += 1;
    void dialog[answer]();
  });

  await openEditor(page, { width: 1280, height: 800 });
  for (const id of TOOLS) await tool(page, id).click();
  await close.click();
  await expect(page.locator('.pintura-editor')).toHaveCount(0);
  expect(asked).toBe(0);

  await openEditor(page, { width: 1280, height: 800 });
  await tool(page, 'flip').click();
  await page.getByRole('button', { name: 'Flip horizontal' }).click();
  await close.click();
  await expect(page.locator('.pintura-editor')).toBeVisible();
  answer = 'accept';
  await close.click();
  await expect(page.locator('.pintura-editor')).toHaveCount(0);
  expect(asked).toBe(2);
});

test('double-clicking a text edits it, dragging it does not', async ({ page }) => {
  await openEditor(page, { width: 1280, height: 800 });
  await tool(page, 'annotate').click();
  const editor = page.locator('.kalotyp-annotate-text-editor');
  await page.locator('.kalotyp-annotate-tool[data-tool="text"]').click();
  await page.mouse.click(500, 300);
  await page.keyboard.type('One');
  await page.keyboard.press('Control+Enter');
  await page.locator('.kalotyp-annotate-tool[data-tool="select"]').click();

  await page.mouse.move(515, 320);
  await page.mouse.down();
  await page.mouse.move(565, 320, { steps: 5 });
  await page.mouse.up();
  await expect(editor).toBeHidden();

  await page.mouse.dblclick(565, 320);
  await page.keyboard.type(' two');
  await expect(editor).toHaveValue('One two');
});

test('Escape during a composed word closes neither the text nor the editor', async ({ page }) => {
  let asked = 0;
  page.on('dialog', (dialog) => {
    asked += 1;
    void dialog.dismiss();
  });
  await openEditor(page, { width: 1280, height: 800 });
  await tool(page, 'annotate').click();
  await page.locator('.kalotyp-annotate-tool[data-tool="text"]').click();
  await page.mouse.click(500, 300);
  await page.keyboard.type('One');
  const text = page.locator('.kalotyp-annotate-text-editor');
  for (const composing of [{ isComposing: true }, { keyCode: 229 }]) {
    await text.evaluate((element, init) => {
      element.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...init }),
      );
    }, composing);
  }
  await expect(text).toBeVisible();
  expect(asked).toBe(0);
});

test('Escape closes an open text, even after pressing Bold', async ({ page }) => {
  await openEditor(page, { width: 1280, height: 800 });
  await tool(page, 'annotate').click();
  await page.locator('.kalotyp-annotate-tool[data-tool="text"]').click();
  await page.mouse.click(500, 300);
  await page.keyboard.type('One');
  await page.getByRole('button', { name: 'Bold' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.kalotyp-annotate-text-editor')).toBeHidden();
  await expect(page.locator('.kalotyp-annotate-delete')).toBeVisible();
});

test('changing the color of a shape keeps its width, also in the controls', async ({ page }) => {
  await openEditor(page, { width: 1280, height: 800 });
  await tool(page, 'annotate').click();
  const draw = async (y: number) => {
    await page.locator('.kalotyp-annotate-tool[data-tool="rect"]').click();
    await page.mouse.move(400, y);
    await page.mouse.down();
    await page.mouse.move(600, y + 100, { steps: 4 });
    await page.mouse.up();
  };
  const width = page.locator('.kalotyp-annotate-stroke');
  await draw(200);
  await width.fill('20');
  await draw(400);
  await width.fill('6');
  await page.locator('.kalotyp-annotate-tool[data-tool="select"]').click();
  await page.mouse.click(400, 250);
  await expect(width).toHaveValue('20');
  await page.locator('.kalotyp-annotate-swatch').nth(3).click();
  await expect(width).toHaveValue('20');
});

test('a small crop can still be moved', async ({ page }) => {
  await openEditor(page, { width: 1280, height: 800 });
  await page.locator('.kalotyp-crop-panel .kalotyp-numbers-button').click();
  const field = (name: string) => page.getByLabel(`${name} (pixels)`);
  for (const name of ['Width', 'Height']) {
    await field(name).fill('45');
    await field(name).press('Tab');
  }
  const body = page.locator('.kalotyp-stage-body');
  // The crop is redrawn a frame after the field changes.
  await expect
    .poll(async () => {
      const now = await body.boundingBox();
      return Math.max(now?.width ?? 999, now?.height ?? 999);
    })
    .toBeLessThan(48);
  const box = await body.boundingBox();
  if (!box) throw new Error('no crop');
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 200, y + 100, { steps: 4 });
  await page.mouse.up();
  await expect(field('Width')).toHaveValue('45');
  await expect(field('Left')).not.toHaveValue('0');
});

test('phone: Tab stays inside the editor when controls are hidden', async ({ page }) => {
  await openEditor(page, { width: 390, height: 844 });
  await tool(page, 'finetune').click();
  await page.getByRole('button', { name: 'Close image editor' }).focus();
  for (const key of ['Shift+Tab', 'Tab']) {
    await page.keyboard.press(key);
    await expect(page.locator('.pintura-editor :focus')).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Close image editor' })).toBeFocused();
  await page.getByRole('button', { name: 'Contrast', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Contrast adjustment')).toBeFocused();
});

test('undo after Escape takes back the last change to a text, not the text', async ({ page }) => {
  await openEditor(page, { width: 1280, height: 800 });
  await tool(page, 'annotate').click();
  const editor = page.locator('.kalotyp-annotate-text-editor');
  await page.locator('.kalotyp-annotate-tool[data-tool="text"]').click();
  await page.mouse.click(500, 300);
  await page.keyboard.type('One');
  await page.keyboard.press('Escape');
  await page.mouse.click(515, 320);
  await page.keyboard.type(' two');
  await page.keyboard.press('Escape');
  await page.locator('.kalotyp-history-undo').click();
  await page.locator('.kalotyp-annotate-tool[data-tool="text"]').click();
  await page.mouse.click(515, 320);
  await expect(editor).toHaveValue('One');
});
