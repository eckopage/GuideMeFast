# Testing tours

A tour breaks silently: someone renames an id, the selector stops matching and the step loses its spotlight. No error, no failing build. GuideMeFast checks your tours in a real browser and tells you which steps are broken, either [in your Playwright tests](#in-playwright-tests) or [from the command line](#command-line).

Both need [Playwright](https://playwright.dev) 1.40 or newer in your project:

```bash
npm install --save-dev @playwright/test
npx playwright install chromium
```

## In Playwright tests

Keep the steps in a module that both your app and your tests can import.

```ts
import { test } from '@playwright/test';
import { expectTour } from 'guidemefast/testing';
import { introTour } from '../src/tours/intro';

test('the intro tour matches the page', async ({ page }) => {
    await page.goto('/');
    await expectTour(page, introTour);
});
```

`expectTour()` accepts an array of steps or a whole tour config. When something is wrong, it throws one error that lists every problem:

```text
Tour is broken: 1 problem, 1 warning, 6 steps
  FAIL  steps[1] "Find anything" (id: search): missing
        selector: #search
        page: http://localhost:3000/
        No element matches after 5000 ms.
  warn  steps[4] "Your reports" (id: reports): ambiguous
        selector: .card
        page: http://localhost:3000/
        Matches 3 elements, the tour highlights the first one.
```

### Menus, dialogs and tabs

Steps are checked in order, without clicking through the tour. If a target only exists after some interaction, do that in `prepare`:

```ts
await expectTour(page, introTour, {
    prepare: async (page, step) => {
        if (step.id === 'export') {
            await page.getByRole('button', { name: 'Menu' }).click();
        }
    },
});
```

### Options

| Option | Default | Description |
| --- | --- | --- |
| `baseURL` | current page | Opened first when the page is still blank. Step urls are resolved against its origin. |
| `timeout` | `5000` | Milliseconds to wait for each target. By default, a longer `waitForTarget` in the tour is respected. |
| `viewport` | unchanged | `{ width, height }`: resize the page first, e.g. to check the mobile layout. |
| `ignore` | `[]` | Ids or indices (starting at 0) of steps to leave out. |
| `strict` | `false` | Treat a selector that matches several elements as an error. |
| `user` | `{}` | User context for `showIf`, like `setUserContext()` in the app. |
| `prepare` | none | `(page, step, index)`: runs before each step is checked, after its page was opened. |

### API

- `expectTour(page, stepsOrConfig, options?)`: throws when a step is broken.
- `checkTour(page, stepsOrConfig, options?)`: resolves to a report, `{ ok, steps }`, and leaves the verdict to you.
- `formatReport(report)`: the report as plain text.

Each entry of `report.steps` has `index`, `status`, `level` (`ok`, `warning` or `error`) and, where known, `id`, `title`, `target`, `url`, `matches` and `message`.

| Status | Meaning | Level |
| --- | --- | --- |
| `ok` | The selector matches one visible element. | ok |
| `centered` | The step has no target. | ok, or a warning when its `url` answers with an error or redirects |
| `missing` | Nothing matches, the step's `url` could not be opened, or `prepare` failed. | error |
| `hidden` | The first match takes up no space, e.g. because of `display: none`. | error |
| `invalid-selector` | The browser cannot parse the selector. | error |
| `ambiguous` | Several elements match; the tour uses the first one. | warning, or error with `strict` |
| `skipped` | Not checked: ignored, `showIf` returned `false`, or the target is not a selector. | ok, or a warning when the target is not a selector |

A step with `onMissingTarget: 'skip'` is expected to be absent at times, so `missing` and `hidden` are only warnings there.

### What is checked

- Selectors go through the browser's `querySelector` rules, exactly like in the tour. Playwright's own selector syntax does not apply.
- A step's `url` is opened with a full page load, not with your `navigate` function, and only if the browser is not there yet.
- `showIf` runs in Node. If it throws, for instance because it reads `window`, the step is checked anyway.
- Targets that are functions or elements cannot be sent to the browser and are reported as `skipped`. Prefer selectors, ideally stable ones such as `[data-tour="search"]`.
- `nextStep` and `advanceOn` are not followed or checked.

## Command line

`guidemefast check` does the same without a test suite:

```bash
npx guidemefast check --url http://localhost:3000 --tour tours/intro.json --tour tours/reports.mjs
```

A tour file is JSON, or a JavaScript module that exports the steps or the tour config as `default`, `config` or `steps`. TypeScript files work if your Node version runs them natively (22.18 or newer). The files are loaded in Node, so browser code belongs inside functions.

| Option | Description |
| --- | --- |
| `--url <url>` | Page the tours start on. Required. |
| `--tour <file>` | Tour to check. Required, can be repeated. |
| `--browser <name>` | `chromium` (default), `firefox` or `webkit`. |
| `--viewport <size>` | For example `390x844`. |
| `--timeout <ms>` | How long to wait for each target. Default: `5000`. |
| `--strict` | Fail when a selector matches several elements. |
| `--json` | Print `{ ok, tours: [{ file, ok, steps }] }` instead of text. |
| `--storage-state <file>` | A Playwright [storage state](https://playwright.dev/docs/auth), for pages behind a login. |

| Exit code | Meaning |
| --- | --- |
| `0` | All tours are fine. |
| `1` | At least one tour is broken. |
| `2` | Nothing could be concluded: wrong usage, unreadable tour, app not running or browser missing. |

The command cannot open menus or dialogs. For tours that need it, use `prepare` in a [Playwright test](#menus-dialogs-and-tabs).

## GitHub Actions

Adapt the build and start commands to your app:

```yaml
name: Tours
on: pull_request

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npx playwright install --with-deps chromium
      - run: npm run build
      - name: Check tours
        run: |
          npm start &
          curl --silent --fail --output /dev/null --retry 30 --retry-delay 1 --retry-connrefused http://localhost:3000
          npx guidemefast check --url http://localhost:3000 --tour tours/intro.json
```
