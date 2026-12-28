import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const pageErrors: Error[] = [];

test.beforeEach(async ({ page }) => {
    pageErrors.length = 0;
    page.on('pageerror', (error) => pageErrors.push(error));
    await page.goto('/examples/builder.html');
});

test.afterEach(() => {
    expect(pageErrors, 'uncaught errors in the page').toEqual([]);
});

const NEW_ORDER = '[data-testid="new-order"]';

/** Click or tap where an element is, whatever covers it. */
async function pointAt(page: Page, selector: string, isMobile: boolean): Promise<void> {
    await page.locator(selector).evaluate((element) => element.scrollIntoView({ block: 'center' }));
    const box = (await page.locator(selector).boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    if (isMobile) {
        await page.touchscreen.tap(x, y);
    } else {
        await page.mouse.move(x, y);
        await expect(page.locator('.outline-label')).toBeVisible();
        await page.mouse.click(x, y);
    }
}

test('pick, edit, preview and export a tour', async ({ page, isMobile }) => {
    await page.locator('#open-builder').click();
    const panel = page.getByRole('dialog', { name: 'Tour builder' });
    await expect(panel).toBeFocused();

    await panel.getByRole('button', { name: 'Pick element' }).click();
    await expect(panel).toBeHidden();
    await pointAt(page, NEW_ORDER, isMobile);
    await expect(page.locator('#log')).toHaveText('No order created yet.');

    await expect(panel.getByLabel('Element (CSS selector)')).toHaveValue(NEW_ORDER);
    await expect(panel.getByLabel('Title')).toBeFocused();
    await page.keyboard.type('Create an order');
    await panel.getByLabel('Text', { exact: true }).fill('It takes <b>one minute</b>.');
    await panel.getByLabel('Placement').selectOption('top');

    await panel.getByRole('button', { name: 'Add a blank step' }).click();
    await panel.getByLabel('Element (CSS selector)').fill('.card');
    await expect(panel.locator('#matches')).toHaveText('4 matches: the first one is highlighted');
    await panel.getByLabel('Element (CSS selector)').fill('#latest');
    await panel.getByLabel('Title').fill('Latest orders');

    await panel.getByRole('button', { name: 'Move step 2 up' }).click();
    await panel.getByRole('button', { name: 'Move step 1 down' }).click();
    await panel.getByRole('button', { name: 'Preview', exact: true }).click();

    const tip = page.locator('.guidemefast-tooltip');
    await expect(tip).toContainText('Create an order');
    await expect(tip.locator('b')).toHaveText('one minute');
    await expect(panel).toBeHidden();
    await page.locator('[data-gmf-action="next"]').click();
    await expect(tip).toContainText('Latest orders');
    await page.locator('[data-gmf-action="next"]').click();
    await expect(tip).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Preview', exact: true })).toBeFocused();

    await panel.getByRole('tab', { name: 'Export' }).click();
    const steps = [
        { target: NEW_ORDER, title: 'Create an order', content: 'It takes <b>one minute</b>.', placement: 'top' },
        { target: '#latest', title: 'Latest orders', content: '' },
    ];
    expect(JSON.parse(await panel.getByLabel('Exported tour').inputValue())).toEqual({ theme: 'auto', steps });
    await panel.getByRole('button', { name: 'Copy' }).click();
    await expect(panel.locator('.status')).toContainText(/Copied|Press Ctrl/);

    // The exported HTML works as it is, with this build instead of the published one.
    await panel.getByRole('tab', { name: 'HTML' }).click();
    const html = await panel.getByLabel('Exported tour').inputValue();
    await page.route('**/exported.html', (route) =>
        route.fulfill({
            contentType: 'text/html',
            body: `<!doctype html><body><button data-testid="new-order">New</button>${html.replace(/https:\/\/unpkg\.com\/guidemefast@5/, '')}`,
        }));
    await page.goto('/exported.html');
    await expect(tip).toContainText('Create an order');
});

test('keeps the draft across a reload', async ({ page }) => {
    await page.locator('#open-builder').click();
    await page.getByRole('button', { name: 'Add a blank step' }).click();
    await page.getByLabel('Title').fill('Welcome');
    await page.reload();
    await page.locator('#open-builder').click();
    await expect(page.locator('#step-0')).toContainText('Welcome');
});

test('Escape cancels pick mode, and disabled buttons can be picked', async ({ page, isMobile }) => {
    await page.locator('#open-builder').click();
    await page.locator('#pick').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('#pick')).toBeFocused();
    await page.keyboard.press('Enter');
    await pointAt(page, '#export-orders', isMobile);
    await expect(page.locator('#target')).toHaveValue('#export-orders');
});

test('scrolls areas below the pick shield', async ({ page, isMobile }) => {
    test.skip(isMobile, 'needs a mouse wheel');
    await page.locator('#open-builder').click();
    await page.locator('#pick').click();
    const box = (await page.locator('.orders').boundingBox())!;
    await page.mouse.move(box.x + 40, box.y + 40);
    await page.mouse.wheel(0, 60);
    await expect.poll(() => page.locator('.orders').evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
});

test('fits a 360 px wide screen and ignores the styles of the page', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.addStyleTag({
        content: '* { letter-spacing: 9px !important; } button, div, section { display: none !important; } body > * { position: static !important; opacity: 0.2 !important; }',
    });
    await page.evaluate(() => document.getElementById('open-builder')!.click());
    await page.evaluate(() => (window as unknown as { builder: { setSteps(steps: unknown[]): void } }).builder
        .setSteps([{ target: '#latest', title: 'A rather long title that has to be cut somewhere', content: '' }]));
    await page.locator('#step-0').click();
    const overflow = await page.locator('.panel').evaluate((panel) => {
        const { left, right } = panel.getBoundingClientRect();
        const outside = Array.from(panel.querySelectorAll('button, input, textarea, select')).filter((el) => {
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && (rect.left < left || rect.right > right);
        });
        return { left, right, outside: outside.map((el) => el.id || el.textContent) };
    });
    expect(overflow).toEqual({ left: 8, right: 352, outside: [] });
    await page.getByRole('button', { name: 'Move to the other side' }).click();
    expect((await page.locator('.panel').boundingBox())!.y).toBe(8);
    await expect(page.locator('guidemefast-builder')).toHaveCSS('opacity', '1');
});
