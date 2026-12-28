import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { tokenizer } from 'acorn';
import { emulateIe } from '../../scripts/legacy-css.mjs';

/**
 * The Internet Explorer 11 bundle. IE itself cannot be automated here: one half checks
 * the bundle in current browsers, the other in Chromium without the APIs, the CSS and
 * the style properties IE lacks. That is an emulation, not proof for the real browser.
 */

const PAGE = '/examples/legacy.html';
const tip = (page: Page) => page.locator('.guidemefast-tooltip');
const next = (page: Page) => page.locator('[data-gmf-action="next"]');

// Tracing injects a recorder that needs built-ins the emulation removes.
test.use({ trace: 'off' });

const pageErrors: Error[] = [];

test.beforeEach(({ page }) => {
    pageErrors.length = 0;
    page.on('pageerror', (error) => pageErrors.push(error));
});

test.afterEach(() => {
    expect(pageErrors, 'uncaught errors in the page').toEqual([]);
});

/** Runs in the page before any script: takes away what IE 11 does not have. */
function removeModernApis(): void {
    const drop = (owner: object, ...names: string[]): void => {
        names.forEach((name) => {
            delete (owner as Record<string, unknown>)[name];
        });
    };

    // IE 11 has a minimal Map, but the ponyfill needs a test as well.
    drop(window, 'Promise', 'Map', 'ResizeObserver', 'IntersectionObserver', 'visualViewport', 'CSS', 'fetch', 'Symbol');
    drop(window, 'Set', 'WeakSet', 'Proxy', 'Reflect', 'AbortController', 'queueMicrotask', 'structuredClone');
    // `URL` exists for blobs, but is not a constructor.
    Object.defineProperty(window, 'URL', { value: {}, configurable: true, writable: true });
    drop(Object, 'assign', 'entries', 'values', 'fromEntries');
    drop(Number, 'isInteger');
    drop(Array, 'from', 'of');
    drop(Array.prototype, 'find', 'findIndex', 'includes', 'fill', 'flat', 'flatMap', 'at', 'keys', 'entries', 'values');
    drop(String.prototype, 'includes', 'startsWith', 'endsWith', 'repeat', 'padStart', 'padEnd', 'replaceAll');
    drop(NodeList.prototype, 'forEach', 'entries', 'keys', 'values');
    drop(Node.prototype, 'isConnected', 'getRootNode');
    drop(Element.prototype, 'closest', 'matches', 'append', 'prepend', 'remove', 'before', 'after', 'replaceWith');

    // `contains()` only on HTML elements.
    const contains = Node.prototype.contains;
    drop(Node.prototype, 'contains');
    Object.defineProperty(HTMLElement.prototype, 'contains', { value: contains, configurable: true });

    const toggle = DOMTokenList.prototype.toggle;
    DOMTokenList.prototype.toggle = function (token: string): boolean {
        return toggle.call(this, token);
    };

    // Options are ignored; an object counts as `true`.
    const focus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (): void {
        focus.call(this);
    };
    const scrollIntoView = Element.prototype.scrollIntoView;
    drop(Element.prototype, 'scrollIntoView');
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
        value(this: HTMLElement, top?: unknown): void {
            scrollIntoView.call(this, top === undefined || !!top);
        },
        configurable: true,
        writable: true,
    });
    (['addEventListener', 'removeEventListener'] as const).forEach((name) => {
        const original = EventTarget.prototype[name];
        EventTarget.prototype[name] = function (type: string, listener: never, options?: unknown): void {
            original.call(this, type, listener, !!options);
        };
    });

    window.addEventListener('load', () => {
        const w = window as unknown as Record<string, unknown>;
        document.documentElement.setAttribute('data-globals', `${typeof w.Promise} ${typeof w.Map} ${typeof w.URL}`);
    });

    // Unknown style properties become plain values that can be read back.
    const style = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'style') as PropertyDescriptor;
    const unsupported = ['clipPath', 'webkitClipPath', 'inset', 'gap'];
    Object.defineProperty(HTMLElement.prototype, 'style', {
        configurable: true,
        set(value: string) {
            this.setAttribute('style', value);
        },
        get(this: HTMLElement & { ieStyle?: object }) {
            if (!this.ieStyle) {
                const real = style.get?.call(this) as CSSStyleDeclaration;
                const facade = {
                    setProperty: (name: string, value: string): void => {
                        if (name.indexOf('--') !== 0) {
                            real.setProperty(name, value);
                        }
                    },
                    removeProperty: (name: string): string => real.removeProperty(name),
                    getPropertyValue: (name: string): string => real.getPropertyValue(name),
                };
                for (const name in real) {
                    if (unsupported.indexOf(name) === -1 && !(name in facade)) {
                        Object.defineProperty(facade, name, {
                            enumerable: true,
                            get: () => (real as unknown as Record<string, string>)[name],
                            set: (value: string) => {
                                (real as unknown as Record<string, string>)[name] = value;
                            },
                        });
                    }
                }
                Object.defineProperty(this, 'ieStyle', { value: facade });
            }
            return this.ieStyle;
        },
    });
}

/** Cut the bundle's stylesheet down to what IE would keep of it. */
function withIeCss(bundle: string): string {
    let result = '';
    for (const token of tokenizer(bundle, { ecmaVersion: 5 })) {
        const { value } = token as unknown as { value: unknown };
        if (typeof value === 'string' && value.includes('.guidemefast-overlay{')) {
            result = bundle.slice(0, token.start) + JSON.stringify(emulateIe(value)) + bundle.slice(token.end);
        }
    }
    expect(result, 'the bundle contains its stylesheet').not.toBe('');
    return result;
}

test.describe('legacy bundle in current browsers', () => {
    test('runs the tour with the regular styles and leaves the page alone', async ({ page }) => {
        await page.goto(PAGE);
        await page.locator('#theme').selectOption('dark');
        await page.locator('#start').click();
        await expect(tip(page)).toContainText('Welcome to Ledger');
        await expect(page.locator('.guidemefast-overlay')).not.toHaveClass(/guidemefast-legacy/);
        await expect(page.locator('.guidemefast-legacy-theme')).toHaveCount(0);
        await expect(next(page)).toHaveCSS('background-color', 'rgb(129, 140, 248)');

        await next(page).click();
        await expect(tip(page)).toContainText('Bookings by week');
        await next(page).click();
        await page.locator('#export').click();
        await expect(tip(page)).toContainText('Need help?');
        await next(page).click();
        await expect(page.locator('body')).toHaveAttribute('data-last-close', 'complete');
    });
});

test.describe('legacy bundle, Internet Explorer 11 emulated', () => {
    test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'emulated in desktop Chromium');

    // Playwright's own scripts in the page need the removed built-ins, so these tests
    // cannot use `page.evaluate()`. Locators work: they run in an isolated world.
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.addInitScript(removeModernApis);
        await page.route('**/guidemefast.legacy.min.js', async (route) => {
            const response = await route.fetch();
            await route.fulfill({ response, body: withIeCss(await response.text()) });
        });
        await page.goto(PAGE);
    });

    const box = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!;

    test('keeps its Promise, Map and URL to itself', async ({ page }) => {
        // Written by the init script once the page has loaded.
        await expect(page.locator('html')).toHaveAttribute('data-globals', 'undefined undefined object');
    });

    test('walks through a full tour', async ({ page }) => {
        await page.locator('#start').click();
        const overlay = page.locator('.guidemefast-overlay');
        await expect(tip(page)).toContainText('Welcome to Ledger');
        await expect(overlay).toHaveClass(/guidemefast-legacy/);
        await expect(overlay).toHaveClass(/guidemefast-no-target/);
        await expect(page.locator('.guidemefast-backdrop')).toHaveCSS('background-color', 'rgba(15, 23, 42, 0.65)');
        await expect(tip(page)).toBeFocused();

        await page.keyboard.press('ArrowRight');
        await expect(tip(page)).toContainText('Bookings by week');
        await expect(overlay).not.toHaveClass(/guidemefast-no-target/);
        await expect(tip(page)).toHaveAttribute('data-placement', 'right');
        await expect(page.locator('.guidemefast-highlight')).toHaveCSS('box-shadow', /5000px/);
        // Let the step glide into place.
        await page.waitForTimeout(500);
        const chart = await box(page, '#chart');
        const tooltip = await box(page, '.guidemefast-tooltip');
        const highlight = await box(page, '.guidemefast-highlight');
        expect(tooltip.width).toBe(360);
        expect(tooltip.x).toBeGreaterThan(chart.x + chart.width);
        expect(Math.round(chart.x - highlight.x)).toBe(8);

        // Margins stand in for `gap` and logical margins.
        const [skip, prev, forward, close] = await Promise.all(
            ['skip', 'prev', 'next', 'close'].map((name) => box(page, `[data-gmf-action="${name}"]`)),
        );
        expect(forward.x - (prev.x + prev.width)).toBeCloseTo(8, 0);
        expect(prev.x - (skip.x + skip.width)).toBeGreaterThan(20);
        expect(close.x + close.width).toBeCloseTo(forward.x + forward.width, 0);

        // The close icon is an SVG: finding its button needs `closest()` on SVG elements.
        await page.mouse.click(close.x + close.width / 2, close.y + close.height / 2);
        await expect(overlay).toHaveCount(0);
        await expect(page.locator('body')).toHaveAttribute('data-last-close', 'close');
        await expect(page.locator('#start')).toBeFocused();
    });

    test('lets the user operate the target, advances and finishes', async ({ page }) => {
        await page.locator('#start').click();
        await next(page).click();
        await next(page).click();
        await expect(tip(page)).toContainText('Try the export');
        await expect(next(page)).toHaveCount(0);
        // The bundle must notice that `clipPath` reads back but does nothing.
        await expect(page.locator('.guidemefast-backdrop')).toHaveCSS('pointer-events', 'none');

        await page.locator('#export').click();
        await expect(page.locator('#export-status')).toHaveText('Exported ledger.csv');
        await expect(tip(page)).toContainText('Need help?');
        await expect(page.locator('.guidemefast-backdrop')).toHaveCSS('pointer-events', 'auto');

        // Centered, although IE only knows how to align to the top.
        await expect
            .poll(async () => {
                const { y, height } = await box(page, '#footer');
                return y > 0 && y + height <= 720;
            })
            .toBe(true);

        await next(page).click();
        await expect(page.locator('body')).toHaveAttribute('data-last-close', 'complete');
        // Focus returned to the button at the top without scrolling there.
        await expect(page.locator('#start')).toBeFocused();
        expect((await box(page, '#start')).y).toBeLessThan(0);
    });

    test('applies themes, a brand color and the backdrop opacity', async ({ page }) => {
        await page.locator('#theme').selectOption('dark');
        await page.locator('#start').click();
        await expect(tip(page)).toHaveCSS('background-color', 'rgb(17, 24, 39)');
        await expect(next(page)).toHaveCSS('background-color', 'rgb(129, 140, 248)');
        await expect(page.locator('.guidemefast-backdrop')).toHaveCSS('background-color', 'rgba(2, 6, 23, 0.65)');
        await page.keyboard.press('Escape');

        await page.locator('#theme').selectOption('material');
        await page.locator('#brand').selectOption('#e11d48');
        await page.locator('#start').click();
        await expect(next(page)).toHaveCSS('background-color', 'rgb(225, 29, 72)');
        await expect(next(page)).toHaveCSS('text-transform', 'uppercase');
        await expect(next(page)).toHaveCSS('border-radius', '4px');

        await page.keyboard.press('Escape');

        await page.locator('#backdrop').selectOption('0.3');
        await page.locator('#start').click();
        await next(page).click();
        await expect(page.locator('.guidemefast-highlight')).toHaveCSS('box-shadow', /rgba\(15, 23, 42, 0\.3\)/);
    });

    test('mirrors the layout for right-to-left languages', async ({ page }) => {
        await page.locator('#locale').selectOption('ar');
        await page.locator('#start').click();
        await expect(page.locator('.guidemefast-overlay')).toHaveAttribute('dir', 'rtl');
        await next(page).click();
        await page.waitForTimeout(500);

        const [skip, prev, forward, close, counter] = await Promise.all(
            [
                '[data-gmf-action="skip"]',
                '[data-gmf-action="prev"]',
                '[data-gmf-action="next"]',
                '[data-gmf-action="close"]',
                '.guidemefast-step-counter',
            ].map((selector) => box(page, selector)),
        );
        expect(prev.x - (forward.x + forward.width)).toBeCloseTo(8, 0);
        expect(skip.x).toBeGreaterThan(prev.x + prev.width + 20);
        expect(close.x).toBeLessThan(counter.x);
    });

    test('continues after a reload', async ({ page }) => {
        await page.locator('#start').click();
        await next(page).click();
        await expect(tip(page)).toContainText('Bookings by week');
        await page.reload();
        await expect(tip(page)).toContainText('Bookings by week');
        await page.keyboard.press('Escape');
        await expect(page.locator('.guidemefast-overlay')).toHaveCount(0);
    });
});

test('the page of the example does not depend on modern CSS either', () => {
    const html = readFileSync(new URL('../../examples/legacy.html', import.meta.url), 'utf8');
    const css = /<style>([\s\S]*?)<\/style>/.exec(html)![1];
    expect(css).not.toMatch(/var\(|\bgap:|grid|min\(|max\(|inline-start|inline-end/);
});
