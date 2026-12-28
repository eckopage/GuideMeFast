import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { FrameLocator, Page } from '@playwright/test';

const SITE = '/site-dist/';
const problems: string[] = [];

test.beforeAll(() => {
    if (!existsSync('site-dist/index.html')) {
        throw new Error('site-dist/ is missing: run `npm run build && node scripts/build-site.mjs` first.');
    }
});

test.beforeEach(({ page }) => {
    problems.length = 0;
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error') {
            problems.push(message.text());
        }
    });
});

test.afterEach(() => {
    expect(problems, 'errors in the page').toEqual([]);
});

/** Every page of the site, from the sitemap. */
const sitePages = (): string[] => {
    const urls = readFileSync('site-dist/sitemap.xml', 'utf8').matchAll(/<loc>https:\/\/eckopage\.github\.io\/GuideMeFast\/(.*?)<\/loc>/g);
    return Array.from(urls, ([, path]) => (path === '' || path.endsWith('/') ? `${path}index.html` : path));
};

test.describe('landing page', () => {
    const tip = (page: Page) => page.locator('.guidemefast-tooltip');
    const next = (page: Page) => page.locator('[data-gmf-action="next"]');

    test('editors create a report during the tour', async ({ page }) => {
        await page.goto(`${SITE}index.html`);
        await page.locator('#demo-start').click();
        await expect(tip(page)).toContainText('1 of 5');
        await next(page).click();
        await expect(tip(page)).toContainText('Create a report');
        await expect(next(page)).toHaveCount(0);

        await page.locator('#new-report').click();
        await expect(tip(page)).toContainText('Give it a name');
        await page.locator('#composer input').fill('Churn by plan');
        await page.locator('#composer [type="submit"]').click();
        await expect(tip(page)).toContainText('There it is');
        await expect(page.locator('#created-report')).toContainText('Churn by plan');
        await expect(page.locator('#demo-event')).toContainText('step_view · row · step 4 of 5');

        await next(page).click();
        await page.locator('#demo-locale').selectOption('ar');
        await expect(page.locator('.guidemefast-overlay')).toHaveAttribute('dir', 'rtl');
        await page.locator('#demo-theme').selectOption('dark');
        await expect(page.locator('.guidemefast-overlay')).toHaveClass(/guidemefast-theme-dark/);
        await next(page).click();
        await expect(tip(page)).toHaveCount(0);
        await expect(page.locator('#demo-event')).toContainText('tour_complete');
    });

    test('viewers take a shorter path', async ({ page }) => {
        await page.goto(`${SITE}index.html`);
        await page.locator('#demo-start').click();
        await page.getByRole('radio', { name: 'Viewer' }).check();
        await expect(tip(page)).toContainText('1 of 3');
        await next(page).click();
        await expect(tip(page)).toContainText('Narrow the list');
        await page.locator('#status-filter select').selectOption('draft');
        await expect(tip(page)).toContainText('3 of 3');
        await expect(page.locator('#reports li:visible')).toHaveCount(1);
    });

    test('a still of a step makes way for the tour or the app', async ({ page }) => {
        await page.goto(`${SITE}index.html`);
        const poster = page.locator('#demo-poster');
        const inside = () =>
            page.evaluate(() => {
                const area = document.querySelector('#demo-stage')!.getBoundingClientRect();
                const card = document.querySelector('.demo-step')!.getBoundingClientRect();
                return card.left >= area.left && card.right <= area.right && card.top >= area.top && card.bottom <= area.bottom;
            });
        const { width, height } = page.viewportSize()!;
        for (const size of [320, width]) {
            await page.setViewportSize({ width: size, height });
            for (const locale of ['pl', 'es', 'ar', 'en']) {
                await page.locator('#demo-locale').selectOption(locale);
                await expect.poll(inside, `${locale} at ${size}px`).toBe(true);
            }
        }

        await page.locator('#demo-start').click();
        await expect(poster).toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect(tip(page)).toHaveCount(0);
        await expect(page.locator('#demo-restart')).toBeFocused();

        await page.reload();
        await page.locator('#search input').focus();
        await expect(poster).toHaveCount(0);
        await page.locator('#demo-restart').click();
        await expect(tip(page)).toContainText('1 of 5');
    });

    test('the checklist follows what the visitor does', async ({ page }) => {
        await page.goto(`${SITE}index.html`);
        const checklist = page.locator('#first-steps');
        await expect(checklist).toContainText('0 of 3');
        await page.locator('#install-copy').click();
        await expect(checklist).toContainText('1 of 3');

        await checklist.getByRole('button', { name: 'Take the tour' }).click();
        await expect(tip(page)).toContainText('1 of 5');
        await page.getByRole('radio', { name: 'Viewer' }).check();
        await next(page).click();
        await page.locator('#status-filter select').selectOption('live');
        await next(page).click();
        await expect(checklist).toContainText('2 of 3');
        await page.reload();
        await expect(checklist).toContainText('2 of 3');
    });

    test('tabs work with the keyboard', async ({ page }) => {
        await page.goto(`${SITE}index.html`);
        await page.getByRole('tab', { name: 'Vanilla JS' }).focus();
        await page.keyboard.press('ArrowRight');
        await expect(page.getByRole('tab', { name: 'React' })).toBeFocused();
        await expect(page.getByRole('tabpanel')).toContainText('useState');
        await page.keyboard.press('End');
        await expect(page.getByRole('tabpanel')).toContainText('unpkg.com');
    });
});

test.describe('playground', () => {
    const preview = (page: Page): FrameLocator => page.frameLocator('#preview');
    const tip = (page: Page) => preview(page).locator('.guidemefast-tooltip');
    const link = (code: string): string => `${SITE}playground.html#code=${Buffer.from(code).toString('base64url')}`;

    test('applies edits and options while the editor keeps the focus', async ({ page }) => {
        await page.goto(`${SITE}playground.html`);
        await expect(tip(page)).toContainText('Welcome');

        const editor = page.locator('#code');
        await editor.fill('{\n    steps: [\n        { target: \'#search\', content: \'Edited text\' }, // keep me\n    ],\n}');
        await expect(tip(page)).toContainText('Edited text');
        await expect(editor).toBeFocused();

        await page.locator('#opt-theme').selectOption('dark');
        await expect(preview(page).locator('.guidemefast-overlay')).toHaveClass(/guidemefast-theme-dark/);
        await expect(editor).toHaveValue(/theme: 'dark',[\s\S]*\/\/ keep me/);
        await page.locator('#opt-theme').selectOption('light');
        await expect(editor).not.toHaveValue(/theme/);
        await expect(page.locator('#log')).toContainText('step_view');
    });

    test('explains mistakes', async ({ page }) => {
        await page.goto(`${SITE}playground.html`);
        await expect(tip(page)).toBeVisible();
        await page.locator('#code').fill('{\n    steps: [\n        { content: \'x\' },\n}');
        await expect(page.locator('#code-error')).toContainText('Line 4: found } where ] should close the [ from line 2.');
        await page.locator('#code').fill('{ title: \'x\' }');
        await expect(page.locator('#code-error')).toContainText('Add a list of steps');
        await page.locator('#code').fill('{ steps: [{ content: \'fixed\' }] }');
        await expect(page.locator('#code-error')).toBeHidden();
        await expect(tip(page)).toContainText('fixed');
    });

    test('code from a link waits for Run, even after edits, and stays in the sandbox', async ({ page }) => {
        const code = `{
            steps: [{ content: (() => {
                try { return 'origin ' + parent.document.title; } catch (error) { return 'isolated ' + window.origin; }
            })() }],
        }`;
        await page.goto(link(code));
        await expect(page.locator('#link-notice')).toBeVisible();
        await expect(page.locator('#code')).toHaveValue(code);

        await page.locator('#opt-theme').selectOption('dark');
        await page.locator('#code').press('End');
        await page.locator('#code').pressSequentially(' ');
        await page.waitForTimeout(1200);
        await expect(tip(page)).toHaveCount(0);
        await expect(page.locator('#log li')).toHaveCount(0);

        await expect(page.locator('#builder')).not.toBeEnabled();

        await page.locator('#run').click();
        await expect(tip(page)).toContainText('isolated null');
        await expect(page.locator('#link-notice')).toBeHidden();
    });

    test('the preview refuses to run code outside the sandbox', async ({ page }) => {
        await page.goto(`${SITE}404.html`);
        const answered = await page.evaluate(async () => {
            const frame = document.createElement('iframe');
            frame.src = 'preview.html';
            const loaded = new Promise((resolve) => frame.addEventListener('load', resolve));
            document.body.appendChild(frame);
            await loaded;
            let messages = 0;
            window.addEventListener('message', () => messages++);
            frame.contentWindow!.postMessage({ type: 'run', code: '{ steps: [{ content: "x" }] }', runId: 1 }, '*');
            await new Promise((resolve) => setTimeout(resolve, 500));
            return messages + frame.contentDocument!.querySelectorAll('.guidemefast-overlay').length;
        });
        expect(answered).toBe(0);
    });

    test('shares the code through the URL', async ({ page }) => {
        await page.goto(`${SITE}playground.html#preset=rtl`);
        await expect(tip(page)).toContainText('البحث');
        await page.locator('#share').click();
        await expect(page).toHaveURL(/#code=[\w-]+$/);
        const code = await page.locator('#code').inputValue();
        await page.reload();
        await expect(page.locator('#code')).toHaveValue(code);
        await expect(page.locator('#link-notice')).toBeVisible();
    });

    test('every example runs', async ({ page }) => {
        await page.goto(`${SITE}playground.html`);
        await expect(tip(page)).toBeVisible();
        const names = await page
            .locator('#preset option:not([value=""]):not([disabled])')
            .evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
        expect(names.length).toBeGreaterThanOrEqual(6);
        for (const name of names) {
            await page.locator('#preset').selectOption(name);
            const shown = { hints: '.guidemefast-hint', checklist: '.guidemefast-checklist' }[name] || '.guidemefast-tooltip';
            await expect(preview(page).locator(shown).first()).toBeVisible();
            await expect(page.locator('#code-error')).toBeHidden();
        }
    });
});

test.describe('config source', () => {
    test('edits options without touching the rest', async ({ page }) => {
        await page.goto(`${SITE}playground.html`);
        const results = await page.evaluate(() => {
            const { set, get, stringify } = (
                window as unknown as {
                    ConfigSource: {
                        set: (source: string, path: string[], text?: string) => string;
                        get: (source: string, path: string[]) => string | undefined;
                        stringify: (value: unknown) => string;
                    };
                }
            ).ConfigSource;
            const source = '{\n    // theme: \'no\'\n    a: `${{ theme: 1 }}`,\n    when(e) { return /[,/]}/.test(e); },\n    theme: \'x\', // c\n    steps: [],\n}';
            return {
                read: get(source, ['theme']),
                replaced: set(source, ['theme'], '\'y\'') === source.replace('\'x\'', '\'y\''),
                removed: get(set(source, ['theme']), ['theme']) === undefined,
                nested: set('{ steps: [] }', ['cssVariables', '--a'], '\'1\''),
                json: set('{"steps": []}', ['theme'], '"dark"'),
                emptied: set('{ steps: [], cssVariables: { \'--a\': 1 } }', ['cssVariables', '--a']),
                text: stringify({ a: 'it\'s "x"', b: [], c: () => 1 }),
            };
        });
        expect(results).toEqual({
            read: '\'x\'',
            replaced: true,
            removed: true,
            nested: '{ cssVariables: { \'--a\': \'1\' }, steps: [] }',
            json: '{ "theme": "dark","steps": []}',
            emptied: '{ steps: [] }',
            text: '{\n    a: \'it\\\'s "x"\',\n    b: [],\n    c: () => 1,\n}',
        });
    });
});

test('pages fit small screens and load nothing from elsewhere', async ({ page, baseURL }) => {
    const external: string[] = [];
    page.on('request', (request) => {
        if (!request.url().startsWith(baseURL!) && !request.url().startsWith('data:')) {
            external.push(request.url());
        }
    });
    for (const path of sitePages()) {
        await page.goto(SITE + path);
        for (const width of [320, 390]) {
            await page.setViewportSize({ width, height: 700 });
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
            expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
        }
    }
    expect(external).toEqual([]);
});

test('internal links and anchors lead somewhere', async ({ page, request }) => {
    const ids = new Map<string, string[]>();
    const links: Array<[string, URL]> = [];
    for (const path of sitePages()) {
        await page.goto(SITE + path);
        const url = new URL(page.url());
        ids.set(url.pathname, await page.locator('[id]').evaluateAll((nodes) => nodes.map((node) => node.id)));
        const hrefs = await page.locator('a[href]').evaluateAll((nodes) => nodes.map((node) => (node as HTMLAnchorElement).href));
        links.push(...hrefs.map((href): [string, URL] => [path, new URL(href)]).filter(([, target]) => target.origin === url.origin));
    }
    const checked = new Set<string>();
    for (const [path, { pathname, hash }] of links) {
        if (!ids.has(pathname) && !checked.has(pathname)) {
            checked.add(pathname);
            expect((await request.get(pathname)).status(), `${path} → ${pathname}`).toBe(200);
        }
        if (hash && !hash.includes('=')) {
            expect(ids.get(pathname) || [], `${path} → ${pathname}${hash}`).toContain(decodeURIComponent(hash.slice(1)));
        }
    }
});
