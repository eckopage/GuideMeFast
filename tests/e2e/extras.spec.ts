import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const pageErrors: Error[] = [];

test.beforeEach(({ page }) => {
    pageErrors.length = 0;
    page.on('pageerror', (error) => pageErrors.push(error));
});

test.afterEach(() => {
    expect(pageErrors, 'uncaught errors in the page').toEqual([]);
});

const beacon = (page: Page, name: string) => page.getByRole('button', { name: `Hint: ${name}` });
const popover = (page: Page) => page.locator('.guidemefast-hint-popover');
const launcher = (page: Page) => page.locator('.guidemefast-checklist-launcher');
const panel = (page: Page) => page.locator('.guidemefast-checklist-panel');

async function expectInViewport(page: Page, selector: string): Promise<void> {
    const box = (await page.locator(selector).boundingBox())!;
    const viewport = page.viewportSize()!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
}

/** Distance between the center of a beacon and the top right corner of its target. */
const drift = (page: Page, name: string, target: string) => async (): Promise<number> => {
    const dot = (await beacon(page, name).boundingBox())!;
    const box = (await page.locator(target).boundingBox())!;
    return Math.max(
        Math.abs(dot.x + dot.width / 2 - (box.x + box.width)),
        Math.abs(dot.y + dot.height / 2 - box.y),
    );
};

test.describe('hints', () => {
    test('open next to their beacon and close with Escape', async ({ page }) => {
        await page.goto('/examples/extras.html');
        await beacon(page, 'Live numbers').click();
        await expect(popover(page)).toContainText('Updated every minute.');
        await expect(popover(page)).toBeFocused();
        await expectInViewport(page, '.guidemefast-hint-popover');

        await page.keyboard.press('Escape');
        await expect(popover(page)).toHaveCount(0);
        await expect(beacon(page, 'Live numbers')).toBeFocused();
    });

    test('close on a click elsewhere, without swallowing it', async ({ page }) => {
        await page.goto('/examples/extras.html');
        await beacon(page, 'Live numbers').click();
        await expect(popover(page)).toBeVisible();
        await page.evaluate(() => {
            document.querySelector('#billing')!.addEventListener('click', () => {
                document.body.setAttribute('data-clicked', '');
            });
        });
        await page.locator('#billing').click();
        await expect(page.locator('body')).toHaveAttribute('data-clicked', '');
        await expect(popover(page)).toHaveCount(0);
    });

    test('follow scrolling and layout changes', async ({ page }) => {
        await page.goto('/examples/extras.html');
        await page.evaluate(() => window.scrollTo(0, 40));
        await expect.poll(drift(page, 'Live numbers', '#revenue')).toBeLessThanOrEqual(1);
        await page.evaluate(() => {
            document.querySelector('header')!.style.paddingBottom = '90px';
        });
        await expect.poll(drift(page, 'Live numbers', '#revenue')).toBeLessThanOrEqual(1);
    });

    test('hide with their target and come back', async ({ page }) => {
        await page.goto('/examples/extras.html');
        await expect(beacon(page, 'Live numbers')).toBeVisible();
        await page.evaluate(() => {
            document.querySelector<HTMLElement>('#revenue')!.style.display = 'none';
        });
        await expect(beacon(page, 'Live numbers')).toBeHidden();
        await page.evaluate(() => {
            document.querySelector<HTMLElement>('#revenue')!.style.display = '';
        });
        await expect(beacon(page, 'Live numbers')).toBeVisible();
    });

    test('are invisible while clipped, and scroll into view on focus', async ({ page }) => {
        await page.goto('/examples/extras.html');
        await expect(beacon(page, 'Archive')).toHaveCSS('opacity', '0');
        await beacon(page, 'Archive').focus();
        await expect(beacon(page, 'Archive')).toHaveCSS('opacity', '1');
    });

    test('stay dismissed after a reload', async ({ page }) => {
        await page.goto('/examples/extras.html');
        await beacon(page, 'Live numbers').click();
        await popover(page).getByRole('button', { name: 'Got it' }).click();
        await expect(beacon(page, 'Live numbers')).toHaveCount(0);
        await page.reload();
        await expect(beacon(page, 'New: PDF export')).toBeVisible();
        await expect(beacon(page, 'Live numbers')).toHaveCount(0);
        await page.locator('#reset').click();
        await expect(beacon(page, 'Live numbers')).toBeVisible();
    });
});

test.describe('checklist', () => {
    test('opens, runs a tour and ticks the item off', async ({ page }) => {
        await page.goto('/examples/extras.html');
        await launcher(page).click();
        await expect(panel(page)).toContainText('1 of 4');
        await expectInViewport(page, '.guidemefast-checklist-panel');

        await panel(page).getByRole('button', { name: /Take the tour/ }).click();
        await expect(page.locator('.guidemefast-tooltip')).toContainText('Your key number.');
        await expect(launcher(page)).toBeHidden();
        await page.locator('[data-gmf-action="next"]').click();
        await expect(page.locator('.guidemefast-tooltip')).toContainText('Invite people');
        await page.locator('[data-gmf-action="next"]').click();

        await expect(panel(page)).toContainText('2 of 4');
        await expect(panel(page).getByRole('button', { name: /^Done: Take the tour/ })).toBeFocused();
        await page.reload();
        await expect(launcher(page)).toContainText('2 of 4');
    });

    test('finishes and can be dismissed for good', async ({ page }) => {
        await page.goto('/examples/extras.html');
        await launcher(page).click();
        await panel(page).getByRole('button', { name: /Invite your team/ }).click();
        await panel(page).getByRole('link', { name: /Read the guide/ }).click();
        await page.evaluate(() => {
            (window as unknown as { demo: { checklist: { complete(id: string): void } } }).demo.checklist.complete('tour');
        });
        await expect(panel(page)).toContainText('All done!');
        await expect(page.locator('body')).toHaveAttribute('data-checklist', 'complete');
        await panel(page).getByRole('button', { name: 'Dismiss' }).click();
        await expect(launcher(page)).toHaveCount(0);
        await page.goto('/examples/extras.html');
        await expect(beacon(page, 'Live numbers')).toBeVisible();
        await expect(launcher(page)).toHaveCount(0);
    });

    test('works with the keyboard', async ({ page }) => {
        await page.goto('/examples/extras.html');
        await launcher(page).focus();
        await page.keyboard.press('Enter');
        await expect(panel(page)).toBeVisible();
        await panel(page).getByRole('button', { name: 'Close' }).focus();
        await page.keyboard.press('Escape');
        await expect(panel(page)).toBeHidden();
        await expect(launcher(page)).toBeFocused();
    });

    test('renders inline and mirrors in right-to-left pages', async ({ page }) => {
        await page.goto('/examples/extras.html?inline');
        await expect(page.locator('#setup .guidemefast-checklist-panel')).toBeVisible();
        await expect(launcher(page)).toHaveCount(0);

        await page.goto('/examples/extras.html?locale=ar');
        const box = (await launcher(page).boundingBox())!;
        expect(box.x).toBeLessThan(40);
        await launcher(page).click();
        await expectInViewport(page, '.guidemefast-checklist-panel');
    });
});
