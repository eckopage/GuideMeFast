import { expect, test } from '@playwright/test';

const pageErrors: Error[] = [];

test.beforeEach(async ({ page }) => {
    pageErrors.length = 0;
    page.on('pageerror', (error) => pageErrors.push(error));
});

test.afterEach(() => {
    expect(pageErrors, 'uncaught errors in the page').toEqual([]);
});

test.describe('tour', () => {
    test('walks through every step and finishes', async ({ page }) => {
        await page.goto('/examples/index.html');
        await page.locator('#start-tour').click();
        const tip = page.locator('.guidemefast-tooltip');
        await expect(tip).toContainText('Welcome to Lumen');
        await expect(page.locator('.guidemefast-overlay')).toHaveClass(/guidemefast-no-target/);

        const titles = ['Find anything', 'Your key numbers', 'Spot the trend', 'Create a report', 'Make it yours'];
        for (const title of titles) {
            await page.locator('[data-gmf-action="next"]').click();
            await expect(tip).toContainText(title);
        }
        await expect(page.locator('[data-gmf-action="next"]')).toHaveText('Finish');
        await page.locator('[data-gmf-action="next"]').click();
        await expect(page.locator('.guidemefast-overlay')).toHaveCount(0);
        await expect(page.locator('body')).toHaveAttribute('data-last-close', 'complete');
    });

    test('places the tooltip next to its target, inside the viewport', async ({ page }) => {
        await page.goto('/examples/index.html?autostart&step=2');
        const tip = page.locator('.guidemefast-tooltip');
        await expect(tip).toContainText('Your key numbers');

        const geometry = async () => {
            const [box, target, highlight] = await Promise.all([
                tip.boundingBox(),
                page.locator('#kpis').boundingBox(),
                page.locator('.guidemefast-highlight').boundingBox(),
            ]);
            return { box: box!, target: target!, highlight: highlight! };
        };
        // The spotlight surrounds the target once the layout has settled.
        await expect
            .poll(async () => {
                const { target, highlight } = await geometry();
                return (
                    highlight.x <= target.x &&
                    highlight.y <= target.y &&
                    highlight.x + highlight.width >= target.x + target.width &&
                    highlight.y + highlight.height >= target.y + target.height
                );
            })
            .toBe(true);

        const viewport = page.viewportSize()!;
        const { box, target } = await geometry();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
        expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);

        const placement = await tip.getAttribute('data-placement');
        if (placement === 'bottom') {
            expect(box.y).toBeGreaterThan(target.y + target.height);
        } else if (placement === 'top') {
            expect(box.y + box.height).toBeLessThan(target.y);
        }
    });

    test('supports the keyboard: arrows, Tab trap and Escape', async ({ page }) => {
        await page.goto('/examples/index.html');
        const start = page.locator('#start-tour');
        await start.focus();
        await page.keyboard.press('Enter');
        const tip = page.locator('.guidemefast-tooltip');
        await expect(tip).toBeFocused();

        await page.keyboard.press('ArrowRight');
        await expect(tip).toContainText('Find anything');
        await page.keyboard.press('ArrowLeft');
        await expect(tip).toContainText('Welcome to Lumen');

        for (let i = 0; i < 6; i++) {
            await page.keyboard.press('Tab');
            const inside = await page.evaluate(() =>
                document.querySelector('.guidemefast-tooltip')!.contains(document.activeElement),
            );
            expect(inside).toBe(true);
        }

        await page.keyboard.press('Escape');
        await expect(page.locator('.guidemefast-overlay')).toHaveCount(0);
        await expect(start).toBeFocused();
        await expect(page.locator('body')).toHaveAttribute('data-last-close', 'escape');
    });

    test('closes on backdrop click when enabled', async ({ page }) => {
        await page.goto('/examples/index.html?autostart&step=1');
        await expect(page.locator('.guidemefast-tooltip')).toBeVisible();
        await page.mouse.click(5, (page.viewportSize()!.height) - 5);
        await expect(page.locator('.guidemefast-overlay')).toHaveCount(0);
        await expect(page.locator('body')).toHaveAttribute('data-last-close', 'backdrop');
    });

    test('scrolls targets below the fold into view', async ({ page }) => {
        await page.setViewportSize({ width: 1000, height: 420 });
        await page.goto('/examples/index.html?autostart&step=5');
        await expect(page.locator('.guidemefast-tooltip')).toContainText('Make it yours');
        await expect
            .poll(async () => {
                const box = await page.locator('#playground').boundingBox();
                return !!box && box.y >= 0 && box.y + box.height <= 420;
            })
            .toBe(true);
    });

    test('applies themes, brand colour and translations', async ({ page }) => {
        await page.goto('/examples/index.html');
        await page.locator('#theme').selectOption('dark');
        await page.locator('#locale').selectOption('pl');
        await page.locator('#start-tour').click();

        const overlay = page.locator('.guidemefast-overlay');
        await expect(overlay).toHaveClass(/guidemefast-theme-dark/);
        await expect(page.locator('[data-gmf-action="next"]')).toHaveText('Dalej');
        await expect(page.locator('.guidemefast-step-counter')).toHaveText('1 z 6');

        const background = await page
            .locator('.guidemefast-tooltip')
            .evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(background).toBe('rgb(17, 24, 39)');

        await page.locator('#primary').evaluate((el: HTMLInputElement) => {
            el.value = '#e11d48';
            el.dispatchEvent(new Event('change'));
        });
        const primary = await page
            .locator('[data-gmf-action="next"]')
            .evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(primary).toBe('rgb(225, 29, 72)');
    });

    test('mirrors the layout for right-to-left languages', async ({ page }) => {
        await page.goto('/examples/index.html');
        await page.locator('#locale').selectOption('ar');
        await page.locator('#start-tour').click();
        await expect(page.locator('.guidemefast-overlay')).toHaveAttribute('dir', 'rtl');
        await expect(page.locator('[data-gmf-action="next"]')).toHaveText('التالي');
    });

    test('renders a custom template with working actions', async ({ page }) => {
        await page.goto('/examples/index.html');
        await page.locator('#template').selectOption('minimal');
        await page.locator('#start-tour').click();
        const tip = page.locator('.guidemefast-tooltip');
        await expect(tip).toHaveClass(/guidemefast-tooltip--custom/);
        await expect(page.locator('.guidemefast-progress')).toHaveCount(0);
        await tip.locator('[data-gmf-action="next"]').click();
        await expect(tip).toContainText('Find anything');
    });

    test('injects its stylesheet exactly once', async ({ page }) => {
        await page.goto('/examples/index.html');
        await expect(page.locator('#guidemefast-styles')).toHaveCount(1);
        const version = await page.evaluate(() => (window as unknown as { GuideMeFast: { version: string } }).GuideMeFast.version);
        expect(version).toMatch(/^\d+\.\d+\.\d+/);
    });

    test('keeps step transitions smooth', async ({ page, browserName }) => {
        test.skip(browserName !== 'chromium', 'frame timing is only reliable in Chromium');
        await page.goto('/examples/index.html?autostart&step=1');
        await expect(page.locator('.guidemefast-tooltip')).toBeVisible();

        const frames = await page.evaluate(async () => {
            const times: number[] = [];
            const done = new Promise<void>((resolve) => {
                const tick = (t: number) => {
                    times.push(t);
                    if (times.length < 40) {
                        requestAnimationFrame(tick);
                    } else {
                        resolve();
                    }
                };
                requestAnimationFrame(tick);
            });
            (window as unknown as { demoTour: { next(): void } }).demoTour.next();
            await done;
            return times.slice(1).map((t, i) => t - times[i]);
        });
        const sorted = frames.slice().sort((a, b) => a - b);
        const p90 = sorted[Math.floor(sorted.length * 0.9)];
        // 60 fps ≈ 16.7 ms per frame; allow headroom for CI machines.
        expect(p90).toBeLessThan(34);
    });
});

test.describe('mobile', () => {
    test('fits the tooltip on a phone screen', async ({ page, isMobile }) => {
        test.skip(!isMobile, 'mobile projects only');
        await page.goto('/examples/index.html?autostart&step=2');
        const tip = page.locator('.guidemefast-tooltip');
        await expect(tip).toBeVisible();
        await page.waitForTimeout(450);
        const box = (await tip.boundingBox())!;
        const viewport = page.viewportSize()!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 0.5);

        await page.locator('[data-gmf-action="next"]').tap();
        await expect(tip).toContainText('Spot the trend');
    });
});
