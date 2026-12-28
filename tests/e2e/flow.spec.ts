import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const FIRST = '/tests/e2e/pages/flow-1.html';
const tooltip = (page: Page) => page.locator('.guidemefast-tooltip');
const start = (page: Page, step = 0) =>
    page.evaluate((index) => (window as unknown as { tour: { start(i: number): unknown } }).tour.start(index), step);

test('advances on real clicks inside the spotlight and waits for late elements', async ({ page }) => {
    await page.goto(FIRST);
    await start(page);
    await expect(tooltip(page)).toContainText('Open the menu');
    await expect(page.locator('[data-gmf-action="next"]')).toHaveCount(0);

    // The rest of the page stays blocked.
    const outside = (await page.locator('#outside').boundingBox())!;
    await page.mouse.click(outside.x + outside.width / 2, outside.y + outside.height / 2);
    await expect(page.locator('body')).not.toHaveAttribute('data-outside', 'clicked');
    await expect(tooltip(page)).toContainText('Open the menu');

    await page.locator('#menu').click();
    await expect(tooltip(page)).toContainText('Late panel');
    await expect(tooltip(page)).toHaveAttribute('aria-busy', 'false');
});

test('lets the user type in the spotlight', async ({ page }) => {
    await page.goto(FIRST);
    await start(page, 2);
    await expect(tooltip(page)).toContainText('Your name');
    await page.locator('#name').click();
    await page.keyboard.type('Ad');
    await expect(tooltip(page)).toContainText('Your name');
    await page.keyboard.type('a');
    await page.waitForURL('**/flow-2.html');
    await expect(tooltip(page)).toContainText('Other page');
});

test('is reachable with the keyboard only', async ({ page }) => {
    await page.goto(FIRST);
    await start(page);
    await expect(tooltip(page)).toBeFocused();
    for (let i = 0; i < 6; i++) {
        await page.keyboard.press('Tab');
        if (await page.locator('#menu').evaluate((el) => el === document.activeElement)) {
            break;
        }
    }
    await expect(page.locator('#menu')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(tooltip(page)).toContainText('Late panel');
});

test('continues across pages, reloads and Previous, until it is closed', async ({ page }) => {
    await page.goto(FIRST);
    await start(page, 3);
    await page.waitForURL('**/flow-2.html');
    await expect(tooltip(page)).toContainText('Other page');

    await page.reload();
    await expect(tooltip(page)).toContainText('Other page');

    await page.locator('[data-gmf-action="prev"]').click();
    await page.waitForURL('**/flow-1.html');
    await expect(tooltip(page)).toContainText('Your name');

    await page.keyboard.press('Escape');
    await expect(tooltip(page)).toHaveCount(0);
    await page.reload();
    await page.waitForLoadState('load');
    await expect(tooltip(page)).toHaveCount(0);
});

test('reports events for analytics', async ({ page }) => {
    await page.goto(FIRST);
    await start(page);
    await expect(tooltip(page)).toContainText('Open the menu');
    await page.locator('[data-gmf-action="close"]').click();
    const events = await page.evaluate(() => (window as unknown as { events: string[] }).events);
    expect(events).toEqual(['tour_start', 'step_view', 'step_leave', 'tour_dismiss']);
});
