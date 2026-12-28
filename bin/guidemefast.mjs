#!/usr/bin/env node
/**
 * `guidemefast check`: open an app in a real browser and find the tour steps whose
 * target is gone. Exit codes: 0 fine, 1 broken tour, 2 wrong usage or environment.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL, URL } from 'node:url';
import { parseArgs } from 'node:util';

const BROWSERS = ['chromium', 'firefox', 'webkit'];

const HELP = `Usage: guidemefast check --url <url> --tour <file> [--tour <file> ...] [options]

Opens your app in a real browser and reports tour steps whose target is missing.

Options:
  --url <url>              Page the tours start on, e.g. http://localhost:3000
  --tour <file>            .json, .js, .mjs or .cjs file (.ts where Node can run it) that
                           exports steps or a tour config: default, "config" or "steps"
  --browser <name>         chromium (default), firefox or webkit
  --viewport <size>        Width x height in pixels, e.g. 390x844
  --timeout <ms>           How long to wait for each target (default: 5000)
  --strict                 Fail when a selector matches several elements
  --json                   Print the report as JSON
  --storage-state <file>   Playwright storage state, e.g. to be logged in
  -h, --help               Show this help
  -v, --version            Show the version

Exit codes: 0 all tours are fine, 1 a tour is broken, 2 wrong usage or environment.
`;

/** Something the user has to fix before tours can be checked: exit code 2, no stack trace. */
class UsageError extends Error {}

const messageOf = (error) => (error instanceof Error ? error.message : String(error));

function isHttpUrl(value) {
    try {
        return /^https?:$/.test(new URL(value).protocol);
    } catch {
        return false;
    }
}

function parseOptions(argv) {
    let parsed;
    try {
        parsed = parseArgs({
            args: argv,
            allowPositionals: true,
            options: {
                url: { type: 'string' },
                tour: { type: 'string', multiple: true },
                browser: { type: 'string', default: 'chromium' },
                viewport: { type: 'string' },
                timeout: { type: 'string' },
                strict: { type: 'boolean', default: false },
                json: { type: 'boolean', default: false },
                'storage-state': { type: 'string' },
                help: { type: 'boolean', short: 'h', default: false },
                version: { type: 'boolean', short: 'v', default: false },
            },
        });
    } catch (error) {
        throw new UsageError(`${messageOf(error)}\nRun "guidemefast --help" to see all options.`);
    }
    return { ...parsed.values, positionals: parsed.positionals };
}

function validate(options) {
    const [command, ...rest] = options.positionals;
    const fail = (message) => {
        throw new UsageError(`${message}\nRun "guidemefast --help" to see all options.`);
    };

    if (command !== 'check') {
        fail(command ? `Unknown command "${command}".` : 'Missing command, did you mean "guidemefast check"?');
    }
    if (rest.length) {
        fail(`Unexpected argument "${rest[0]}". Pass each tour with --tour.`);
    }
    if (!options.url) {
        fail('Missing --url, e.g. --url http://localhost:3000');
    }
    if (!isHttpUrl(options.url)) {
        fail(`--url must be a full http(s) address, got "${options.url}".`);
    }
    if (!options.tour?.length) {
        fail('Missing --tour, e.g. --tour tours/intro.json');
    }
    if (!BROWSERS.includes(options.browser)) {
        fail(`--browser must be ${BROWSERS.join(', ')}, got "${options.browser}".`);
    }
    const size = options.viewport === undefined ? null : /^([1-9]\d*)x([1-9]\d*)$/i.exec(options.viewport);
    if (options.viewport !== undefined && !size) {
        fail(`--viewport must look like 390x844, got "${options.viewport}".`);
    }
    if (options.timeout !== undefined && !/^\d+$/.test(options.timeout)) {
        fail(`--timeout must be a number of milliseconds, got "${options.timeout}".`);
    }
    const storageState = options['storage-state'];
    if (storageState !== undefined && !existsSync(storageState)) {
        fail(`--storage-state file not found: ${storageState}`);
    }

    return {
        url: options.url,
        tours: options.tour,
        browser: options.browser,
        viewport: size ? { width: Number(size[1]), height: Number(size[2]) } : undefined,
        timeout: options.timeout === undefined ? undefined : Number(options.timeout),
        strict: options.strict,
        json: options.json,
        storageState,
    };
}

/** Read a tour from a module or JSON file: `default`, `config` or `steps`. */
async function loadTour(file) {
    const path = resolve(file);
    const extension = extname(path);
    if (!existsSync(path)) {
        throw new UsageError(`Tour file not found: ${file}`);
    }
    if (!/^\.(json|[cm]?js|[cm]?ts)$/.test(extension)) {
        throw new UsageError(`Cannot read ${file}: use a .json, .js, .mjs, .cjs or .ts file.`);
    }
    if (/ts$/.test(extension) && !process.features.typescript) {
        throw new UsageError(
            `Cannot read ${file}: Node ${process.versions.node} does not run TypeScript. ` +
                'Use Node 22.18 or newer, or pass a .js or .json file.',
        );
    }

    let source;
    try {
        source = extension === '.json' ? JSON.parse(readFileSync(path, 'utf8')) : await import(pathToFileURL(path).href);
    } catch (error) {
        const hint = /\b(window|document|localStorage) is not defined/.test(messageOf(error))
            ? '\nTour files are loaded in Node: keep browser code inside functions.'
            : '';
        throw new UsageError(`Cannot read ${file}: ${messageOf(error)}${hint}`);
    }

    // `default.default`: transpiled CommonJS.
    const candidates = [source, source?.default, source?.default?.default, source?.default?.config, source?.config];
    const tour = candidates.find((value) => Array.isArray(value) || Array.isArray(value?.steps));
    const steps = Array.isArray(tour) ? tour : tour?.steps;
    if (!steps?.length) {
        throw new UsageError(
            `${file} has no steps. Export an array of steps or a tour config as default, "config" or "steps".`,
        );
    }
    return tour;
}

/** Playwright from the project the command runs in, whichever package it uses. */
async function loadPlaywright() {
    const require = createRequire(join(process.cwd(), 'package.json'));
    for (const name of ['playwright', '@playwright/test', 'playwright-core']) {
        let path;
        try {
            path = require.resolve(name);
        } catch {
            continue;
        }
        // Playwright ends the process with code 1 when Node is too old for it. That is not a broken tour.
        const onExit = () => {
            process.exitCode = 2;
        };
        process.once('exit', onExit);
        try {
            const module = await import(pathToFileURL(path).href);
            return module.chromium ? module : module.default;
        } catch (error) {
            throw new UsageError(`Cannot load ${name}: ${messageOf(error)}`);
        } finally {
            process.off('exit', onExit);
        }
    }
    throw new UsageError(
        'Playwright is not installed in this project. Install it with:\n' +
            '  npm install --save-dev playwright\n' +
            '  npx playwright install chromium',
    );
}

async function launch(playwright, name) {
    try {
        return await playwright[name].launch();
    } catch (error) {
        const reason = /Executable doesn't exist/.test(messageOf(error))
            ? 'the browser is not installed. Install it with:'
            : `${messageOf(error)}\nIf the browser is missing, install it with:`;
        throw new UsageError(`Cannot start ${name}: ${reason}\n  npx playwright install ${name}`);
    }
}

async function open(browser, { url, viewport, storageState }) {
    let context;
    try {
        context = await browser.newContext({ storageState, ...(viewport ? { viewport } : {}) });
    } catch (error) {
        throw new UsageError(`Cannot open a browser context: ${messageOf(error)}`);
    }
    const page = await context.newPage();
    let response;
    try {
        response = await page.goto(url, { waitUntil: 'domcontentloaded' });
    } catch (error) {
        throw new UsageError(`Cannot open ${url}: ${messageOf(error).split('\n')[0]}\nIs your app running?`);
    }
    if (response && response.status() >= 400) {
        process.stderr.write(`Warning: ${url} answered with HTTP ${response.status()}.\n`);
    }
    return { context, page };
}

async function check(options) {
    const { checkTour, formatReport } = await import('../dist/testing.esm.js');
    const tours = [];
    for (const file of options.tours) {
        tours.push({ file, tour: await loadTour(file) });
    }

    const browser = await launch(await loadPlaywright(), options.browser);
    const reports = [];
    try {
        for (const { file, tour } of tours) {
            // A fresh context per tour: one tour cannot leave state behind for the next.
            const { context, page } = await open(browser, options);
            const { timeout, strict } = options;
            const report = await checkTour(page, tour, { baseURL: options.url, timeout, strict });
            reports.push({ file, ...report });
            if (!options.json) {
                process.stdout.write(`${reports.length > 1 ? '\n' : ''}${file}\n${formatReport(report)}\n`);
            }
            await context.close();
        }
    } finally {
        await browser.close();
    }

    const ok = reports.every((report) => report.ok);
    if (options.json) {
        process.stdout.write(`${JSON.stringify({ ok, tours: reports }, null, 2)}\n`);
    }
    return ok ? 0 : 1;
}

async function main() {
    const options = parseOptions(process.argv.slice(2));
    if (options.help) {
        process.stdout.write(HELP);
        return 0;
    }
    if (options.version) {
        const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
        process.stdout.write(`${version}\n`);
        return 0;
    }
    return check(validate(options));
}

main()
    .catch((error) => {
        process.stderr.write(`${error instanceof UsageError ? error.message : (error?.stack ?? error)}\n`);
        return 2;
    })
    // Leave even if a tour file keeps a timer or connection open, but only once stdout is flushed.
    .then((code) => process.stdout.write('', () => process.exit(code)));
