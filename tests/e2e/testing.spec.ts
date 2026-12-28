import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { checkTour, expectTour } from '../../src/testing';

const APP = '/tests/fixtures/app.html';

test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || !!isMobile, 'does not depend on the browser');

test.describe('checkTour', () => {
    test('finds every kind of problem on real pages', async ({ page }) => {
        await page.goto(APP);
        const report = await checkTour(
            page,
            [
                { content: 'Centered' },
                { target: '#search', content: '' },
                { target: '#late', content: '' },
                { target: '.card', content: '' },
                { target: '#gone', content: '' },
                { target: '#export', content: '' },
                { target: 'button:contains("Search")', content: '' },
                { url: 'settings.html', target: '#save', content: '' },
            ],
            { timeout: 1000 },
        );
        expect(report.ok).toBe(false);
        expect(report.steps.map((step) => step.status)).toEqual([
            'centered',
            'ok',
            'ok',
            'ambiguous',
            'missing',
            'hidden',
            'invalid-selector',
            'ok',
        ]);
        expect(report.steps[7].url).toMatch(/settings\.html$/);
    });

    test('opens the app through baseURL and menus through prepare', async ({ page, baseURL }) => {
        await expectTour(page, [{ id: 'export', target: '#export', content: '' }], {
            baseURL: `${baseURL}${APP}`,
            prepare: async (current, step) => {
                if (step.id === 'export') {
                    await current.getByRole('button', { name: 'Menu' }).click();
                }
            },
        });
    });

    test('follows client-side redirects and names them', async ({ page }) => {
        await page.goto(APP);
        await expectTour(page, [{ url: 'redirect.html', target: '#save', content: '' }]);

        await page.goto(APP);
        const gone = [{ url: 'redirect.html', target: '#gone', content: '' }];
        await expect(expectTour(page, gone, { timeout: 500 })).rejects.toThrow(/redirect\.html redirected to .*settings\.html/);
    });

    test('works under a strict content security policy', async ({ page }) => {
        await page.route('**/csp', (route) =>
            route.fulfill({
                contentType: 'text/html',
                headers: { 'Content-Security-Policy': "default-src 'none'" },
                body: '<button id="a">A</button>',
            }),
        );
        await page.goto('/csp');
        await expectTour(page, [{ target: '#a', content: '' }]);
    });
});

test.describe('guidemefast check', () => {
    interface Result {
        code: number;
        stdout: string;
        stderr: string;
    }

    const cli = (args: string[], cwd = resolve('.')): Promise<Result> =>
        new Promise((done) => {
            execFile(process.execPath, [resolve('bin/guidemefast.mjs'), ...args], { cwd }, (error, stdout, stderr) => {
                done({ code: error ? Number(error.code) : 0, stdout, stderr });
            });
        });
    const tour = (name: string): string[] => ['--tour', `tests/fixtures/tours/${name}`];

    test('exits with 0 when every tour works', async ({ baseURL }) => {
        const url = `${baseURL}${APP}`;
        const { code, stdout, stderr } = await cli(['check', '--url', url, ...tour('ok.json'), ...tour('ambiguous.mjs')]);
        expect(stderr).toBe('');
        expect(stdout).toContain('Tour is fine, 4 steps');
        expect(stdout).toContain('Tour is fine, 1 warning, 1 step');
        expect(code).toBe(0);
    });

    test('exits with 1 when a tour is broken', async ({ baseURL }) => {
        const check = ['check', '--url', `${baseURL}${APP}`, '--timeout', '300'];
        const [broken, strict] = await Promise.all([
            cli([...check, ...tour('broken.json'), '--viewport', '390x844']),
            cli([...check, ...tour('ambiguous.mjs'), '--strict', '--json']),
        ]);
        expect(broken.stdout).toContain('FAIL  steps[1] "Reports" (id: gone): missing');
        expect(broken.code).toBe(1);

        const report = JSON.parse(strict.stdout);
        expect(report.ok).toBe(false);
        expect(report.tours[0].steps[0]).toMatchObject({ id: 'card', status: 'ambiguous', level: 'error' });
        expect(strict.code).toBe(1);
    });

    test('runs TypeScript tours where Node does', async ({ baseURL }) => {
        const { code, stderr } = await cli(['check', '--url', `${baseURL}${APP}`, ...tour('typed.ts')]);
        if ((process.features as { typescript?: unknown }).typescript) {
            expect(code).toBe(0);
        } else {
            expect(stderr).toContain('does not run TypeScript');
            expect(code).toBe(2);
        }
    });

    test('exits with 2 when it cannot check', async ({ baseURL }) => {
        const url = ['--url', `${baseURL}${APP}`];
        const cases: [string[], string][] = [
            [[], 'Missing command'],
            [['chekc'], 'Unknown command "chekc"'],
            [['check', ...tour('ok.json')], 'Missing --url'],
            [['check', '--url', 'localhost:3000', ...tour('ok.json')], 'full http(s) address'],
            [['check', ...url], 'Missing --tour'],
            [['check', ...url, '--nope'], "Unknown option '--nope'"],
            [['check', ...url, ...tour('nope.json')], 'not found'],
            [['check', ...url, ...tour('ok.json'), '--browser', 'ie'], 'chromium, firefox, webkit'],
            [['check', ...url, ...tour('ok.json'), '--viewport', 'phone'], '390x844'],
            [['check', '--url', 'http://localhost:1', ...tour('ok.json')], 'Is your app running?'],
        ];
        for (const [args, message] of cases) {
            const { code, stdout, stderr } = await cli(args);
            expect(stderr).toContain(message);
            expect(stdout).toBe('');
            expect(code, args.join(' ')).toBe(2);
        }
    });

    test('explains how to install Playwright', async ({ baseURL }) => {
        const cwd = mkdtempSync(join(tmpdir(), 'guidemefast-'));
        try {
            writeFileSync(join(cwd, 'tour.json'), '[{ "content": "Hi" }]');
            const { code, stderr } = await cli(['check', '--url', `${baseURL}${APP}`, '--tour', 'tour.json'], cwd);
            expect(stderr).toContain('npm install --save-dev playwright');
            expect(code).toBe(2);
        } finally {
            rmSync(cwd, { recursive: true, force: true });
        }
    });

    test('prints help and version', async () => {
        const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
        expect(await cli(['--help'])).toMatchObject({ code: 0, stdout: expect.stringContaining('--storage-state') });
        expect(await cli(['--version'])).toEqual({ code: 0, stdout: `${version}\n`, stderr: '' });
    });
});
