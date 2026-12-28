# GuideMeFast

Beautiful, lightweight product tours and onboarding for any web app: vanilla JS, React, Vue, Svelte, Angular and Material-UI.

**[Live demo](https://eckopage.github.io/GuideMeFast/)** · **[Playground](https://eckopage.github.io/GuideMeFast/playground.html)** · **[Documentation](https://github.com/eckopage/GuideMeFast/blob/main/docs/README.md)** · **[Comparison](https://github.com/eckopage/GuideMeFast/blob/main/docs/comparison.md)**

[![npm](https://img.shields.io/npm/v/guidemefast.svg)](https://www.npmjs.com/package/guidemefast)
[![bundle size](https://img.shields.io/badge/gzip-%3C%2015%20KB-brightgreen)](#bundle-size)
[![license](https://img.shields.io/npm/l/guidemefast.svg)](LICENSE)

<p align="center">
  <img src="https://raw.githubusercontent.com/eckopage/GuideMeFast/main/public/banner.png" width="640" alt="GuideMeFast: a product tour step highlighting the search field of a dashboard, with key facts: under 15 KB gzipped, no runtime dependencies, 8 languages with RTL, MIT license">
</p>

## Features

- **Polished UI**: spotlight with a soft cut-out, smooth step transitions and an arrow that always points at the target.
- **Vanilla JS**: one framework-free engine; also available as a single CDN script.
- **React**: a declarative `<GuideMeFast />` component and hooks, safe under StrictMode and SSR.
- **Material-UI**: a spotlight tour styled from your MUI theme, or a native MUI `Dialog`.
- **Vue, Svelte, Angular**: thin, typed bindings with reactive state.
- **Tours that survive real apps**: wait for late elements, branch per user, span several pages, remember progress and advance when the user does the real thing.
- **More than tours**: [hints](https://github.com/eckopage/GuideMeFast/blob/main/docs/hints.md) and an [onboarding checklist](https://github.com/eckopage/GuideMeFast/blob/main/docs/checklist.md) as separate, optional modules.
- **Tours that do not rot**: [`guidemefast check`](https://github.com/eckopage/GuideMeFast/blob/main/docs/testing.md) fails your CI when a step's element is gone.
- **Analytics**: one `onEvent` callback, with adapters for GA4, PostHog and Segment.
- **Visual builder**: [click elements on your own page](https://github.com/eckopage/GuideMeFast/blob/main/docs/builder.md) and export the tour.
- **Smart positioning**: flips to the side with room, stays inside the viewport and follows scrolling, resizing and layout changes.
- **Customizable**: themes (`light`, `dark`, `auto`, `material`), CSS variables, custom classes and styles, or your own tooltip template.
- **Responsive**: mobile layout, touch-sized buttons, `visualViewport` aware.
- **Accessible**: dialog semantics, focus trap and focus restore, screen reader announcements, keyboard navigation, reduced motion and forced colors support.
- **i18n**: 8 bundled languages, custom texts per tour or step, automatic right-to-left layout.
- **TypeScript**: fully typed API.
- **MIT**: free in commercial and closed-source products, with nothing to buy.
- **Lightweight**: the all-in-one CDN bundle, JavaScript and CSS together, is under 15 KB gzipped, with no runtime dependencies.
- **Optional AI helpers**: personalize steps, reorder a tour or draft steps through your own backend.

Tested in Chrome, Edge, Opera (Chromium), Firefox and Safari (WebKit), on desktop and mobile.

## Contents

- [Installation](#installation)
- [Quick start](#quick-start): [vanilla JS](#vanilla-js), [CDN](#cdn), [React](#react), [Material-UI](#material-ui)
- [Steps](#steps)
- [Flow](#flow): [late elements](#late-elements), [interactive steps](#interactive-steps), [branching](#branching), [saved progress](#saved-progress), [several pages](#several-pages), [analytics](#analytics)
- [Configuration](#configuration)
- [Instance API](#instance-api)
- [Customizing the look](#customizing-the-look)
- [Languages](#languages)
- [Keyboard](#keyboard)
- [Accessibility](#accessibility)
- [Hints, checklist and builder](#hints-checklist-and-builder)
- [Testing tours in CI](#testing-tours-in-ci)
- [AI helpers](#ai-helpers)
- [Framework notes](#framework-notes)
- [Browser support](#browser-support)
- [Migrating from another library](#migrating-from-another-library)
- [Migrating from v4](#migrating-from-v4)
- [Development](#development)

## Installation

```bash
npm install guidemefast
```

The frameworks are optional peer dependencies: install them only if you use those bindings.

| Import | Contents | Needs |
| --- | --- | --- |
| `guidemefast` | Engine and React bindings | `react`, `react-dom` |
| `guidemefast/vanilla` | Engine only | nothing |
| `guidemefast/material-ui` | Material-UI components | `@mui/material` v5+, `@emotion/react`, `@emotion/styled` |
| `guidemefast/vue` | Composable and component | `vue` 3 |
| `guidemefast/svelte` | Store and action | nothing |
| `guidemefast/angular` | `injectGuideMeFast()` with signals | `@angular/core` v16+ |
| `guidemefast/hints` | Beacons with popovers (plus `hints.css`) | nothing |
| `guidemefast/checklist` | Onboarding checklist (plus `checklist.css`) | nothing |
| `guidemefast/analytics` | Adapters for `onEvent` | nothing |
| `guidemefast/testing` | Checks tours against your app | Playwright |
| `guidemefast/builder` | Visual tour builder | nothing |
| `guidemefast/styles.css` | Default theme | nothing |

## Quick start

### Vanilla JS

```js
import GuideMeFast from 'guidemefast/vanilla';
import 'guidemefast/styles.css';

const tour = new GuideMeFast({
    steps: [
        { title: 'Welcome!', content: 'Let us show you around.' },
        { target: '#search', title: 'Search', content: 'Find anything from here.', placement: 'bottom' },
        { target: '#new-report', title: 'Create', content: 'Start a new report.', placement: 'left' },
    ],
    onComplete: () => localStorage.setItem('tour-done', '1'),
});

document.querySelector('#help').addEventListener('click', () => tour.start());
```

### CDN

The CDN build injects its styles itself and exposes `window.GuideMeFast`.

```html
<script src="https://unpkg.com/guidemefast@5/dist/guidemefast.min.js"></script>
<script>
    const tour = new GuideMeFast({
        steps: [{ target: '#search', title: 'Search', content: 'Find anything from here.' }],
    });
    tour.start();
</script>
```

Tours can also be declared in HTML. The tour starts when the trigger is clicked, or straight away when there is no trigger:

```html
<button id="help">Help</button>
<div
    data-guidemefast-auto
    data-guidemefast-trigger="#help"
    data-guidemefast-config='{"steps": [{"target": "#search", "content": "Search here"}]}'
></div>
```

### React

```tsx
import { useState } from 'react';
import { GuideMeFast, type TourConfig } from 'guidemefast';
import 'guidemefast/styles.css';

const tour: TourConfig = {
    steps: [
        { target: '#search', title: 'Search', content: 'Find anything from here.' },
        { target: '#profile', title: 'Your profile', content: 'Settings live here.' },
    ],
};

export function App() {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button onClick={() => setOpen(true)}>Take the tour</button>
            <GuideMeFast isOpen={open} config={tour} onClose={() => setOpen(false)} />
        </>
    );
}
```

`onClose(reason)` is called whenever the tour closes itself. `reason` is one of `complete`, `skip`, `close`, `escape`, `backdrop`, `missing` (see `onMissingTarget`) or `api` (nothing to show). The component renders nothing in your tree; the overlay is appended to `document.body`.

Hooks:

```tsx
import { useGuideMeFast, useEnhancedGuideMeFast } from 'guidemefast';

// State plus a ready-made element.
const { startTour, endTour, isOpen, TourComponent } = useGuideMeFast(tour);

// Imperative control with React state.
const { startTour, next, prev, goToStep, currentStep, isOpen, tourInstance } = useEnhancedGuideMeFast(tour);
```

Changes to `config` are applied to a running tour, and callbacks always see your latest props.

### Material-UI

```tsx
import { MaterialUITour } from 'guidemefast/material-ui';
import 'guidemefast/styles.css'; // only needed for variant="overlay"

<MaterialUITour isOpen={open} config={tour} onClose={() => setOpen(false)} />;
```

- `variant="overlay"` (default): the spotlight tour, styled from your MUI theme (primary color, paper, text, typography and shape).
- `variant="dialog"`: a centered MUI `Dialog` that scrolls each target into view. It supports `showIf`, but not the other [flow](#flow) options.

`useMaterialUITour(config, variant)` and the presentational `MaterialUITourStep` are also exported.

### Vue, Svelte, Angular

```ts
import { useGuideMeFast } from 'guidemefast/vue';          // in setup()
import { createTour } from 'guidemefast/svelte';           // a readable store
import { injectGuideMeFast } from 'guidemefast/angular';   // in an injection context

const tour = useGuideMeFast({ steps });
tour.start();
```

Guides: [Vue](https://github.com/eckopage/GuideMeFast/blob/main/docs/vue.md), [Svelte](https://github.com/eckopage/GuideMeFast/blob/main/docs/svelte.md), [Angular](https://github.com/eckopage/GuideMeFast/blob/main/docs/angular.md), [React](https://github.com/eckopage/GuideMeFast/blob/main/docs/react.md).

## Steps

```ts
interface TourStep {
    id?: string;                                       // for nextStep, goToStep() and events
    target?: string | Element | (() => Element | null); // omitted or not found → centered step
    title?: string | ((texts: TourTexts) => string);     // plain text
    content: string | ((texts: TourTexts) => string);    // HTML
    placement?: 'top' | 'bottom' | 'left' | 'right' | 'center' | 'auto'; // default 'auto'
    offset?: { x: number; y: number };
    customClass?: string;
    customTexts?: { next?: string; previous?: string; skip?: string; finish?: string };
    showSkip?: boolean;
    showPrev?: boolean;
    showNext?: boolean;
    onNext?: () => void | Promise<void>;  // awaited; throw or reject to stay on the step
    onPrev?: () => void | Promise<void>;
    onSkip?: () => void | Promise<void>;
    onShow?: () => void;                   // after the step is rendered

    // See "Flow" below
    waitForTarget?: boolean | number;
    onMissingTarget?: 'center' | 'skip' | 'close';
    interactive?: boolean;
    advanceOn?: string | { event: string; target?: TourTarget; when?: (event: Event) => boolean };
    showIf?: (ctx: { user: UserContext; stepIndex: number }) => boolean;
    nextStep?: string | number | null | ((ctx) => string | number | null | undefined);
    url?: string;
    aiContext?: { personalizable?: boolean; importance?: 'low' | 'medium' | 'high'; /* … */ };
}
```

> `content` is inserted as HTML. Do not pass unsanitized user input. `title` is always escaped.

While an async `onNext` runs, the buttons are disabled and the Next button shows a spinner. Use it to prepare the next step:

```js
{
    target: '#settings-panel',
    content: 'All your preferences live here.',
    onNext: async () => {
        await saveDraft();
    },
}
```

## Flow

A short tour of what steps can do. The [full guide](https://github.com/eckopage/GuideMeFast/blob/main/docs/tours.md) has the details.

### Late elements

```js
new GuideMeFast({
    waitForTarget: true,       // up to 5 seconds, or a number of milliseconds
    onMissingTarget: 'skip',   // then: 'center' (default), 'skip' or 'close'
    steps,
});
```

### Interactive steps

Let the user do the real thing instead of clicking Next:

```js
{ target: '#new-report', content: 'Click here to create a report.', advanceOn: 'click' },
{ target: '#name', content: 'Give it a name.', advanceOn: { event: 'change', when: (e) => e.target.value !== '' } },
{ target: '#editor', content: 'Try it out, then continue.', interactive: true },
```

The highlighted element can be used with mouse, touch and keyboard; the rest of the page stays blocked.

### Branching

```js
const tour = new GuideMeFast({
    steps: [
        { id: 'welcome', content: 'Welcome!', nextStep: ({ user }) => (user.role === 'admin' ? 'billing' : 'search') },
        { id: 'search', target: '#search', content: 'Find anything.', nextStep: null },   // null finishes the tour
        { id: 'billing', target: '#billing', content: 'Manage invoices.', showIf: ({ user }) => user.role === 'admin' },
    ],
});
tour.setUserContext({ role: 'admin' });
```

### Saved progress

```js
const tour = new GuideMeFast({ id: 'intro', steps, persist: { once: true, version: 2 } });

tour.start();     // continues where the user left; does nothing if they have already seen version 2
tour.restart();   // from the beginning, e.g. from a Help menu
```

`persist: true` saves progress without the "once" rule. Pass `storage` to use something else than `localStorage`.

### Several pages

Give the steps a `url`, create the same tour on every page and call `resume()`:

```js
const tour = new GuideMeFast({
    id: 'intro',
    steps: [
        { url: '/dashboard', target: '#kpis', content: 'Your numbers.' },
        { url: '/reports', target: '#filters', content: 'Filter your reports.' },
    ],
    navigate: (url) => router.push(url),   // optional; a normal page load by default
});
tour.resume();
```

### Analytics

```js
import { toPostHog } from 'guidemefast/analytics';

new GuideMeFast({ id: 'intro', steps, onEvent: toPostHog(posthog) });
```

`onEvent` receives `tour_start`, `step_view`, `step_leave` (with the time spent), `target_missing`, `tour_complete` and `tour_dismiss`. See [Analytics](https://github.com/eckopage/GuideMeFast/blob/main/docs/analytics.md).

## Configuration

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `steps` | `TourStep[]` | (required) | Tour steps. |
| `id` | `string` | | Names the tour in saved progress and events. |
| `waitForTarget` | `boolean \| number` | `false` | Wait for elements that are not there yet (`true`: 5000 ms). |
| `onMissingTarget` | `'center' \| 'skip' \| 'close'` | `'center'` | When a step's element cannot be found. |
| `persist` | `boolean \| { key, storage, once, version }` | `false` | See [Saved progress](#saved-progress). |
| `navigate` | `(url, step) => void \| Promise<void>` | page load | Opens a step's `url`. |
| `onEvent` | `(event) => void` | | See [Analytics](#analytics). |
| `theme` | `'light' \| 'dark' \| 'auto' \| 'material'` | `'light'` | `auto` follows `prefers-color-scheme`. |
| `locale` | `string` | `'en'` | See [Languages](#languages). |
| `translations` | `Record<locale, Partial<TourTexts>>` | | Add or override languages. |
| `customTexts` | `{ next, previous, skip, finish, close, loading }` | | Override texts for the whole tour. |
| `dir` | `'ltr' \| 'rtl' \| 'auto'` | `'auto'` | `auto` follows `<html dir>`, then the locale. |
| `showProgress` | `boolean` | `true` | Progress bar. |
| `showStepNumbers` | `boolean` | `true` | “2 of 5” counter. |
| `backdropOpacity` | `number` | `0.65` | Darkness of the backdrop. |
| `highlightPadding` | `number` | `8` | Space around the highlighted element (px). |
| `scrollBehavior` | `'smooth' \| 'auto'` | `'smooth'` | Scrolling to off-screen targets (`auto` with reduced motion). |
| `zIndex` | `number` | `9999` | z-index of the overlay. |
| `closeOnEscape` | `boolean` | `true` | Close with <kbd>Esc</kbd>. |
| `closeOnClickOutside` | `boolean` | `false` | Close when the backdrop is clicked. |
| `keyboard` | `KeyboardConfig` | `{ enabled: true }` | See [Keyboard](#keyboard). |
| `className` | `string` | | Extra class on the overlay root. |
| `cssVariables` | `Record<string, string>` | | CSS variables on the overlay root. |
| `customStyles` | `{ tooltip?, backdrop?, highlight? }` | | Inline styles (React-style objects work). |
| `renderTooltip` | `(ctx) => string \| HTMLElement` | | Replace the tooltip markup. |
| `ai` | `AIConfig` | `{ enabled: false }` | See [AI helpers](#ai-helpers). |
| `onStart` | `() => void` | | Tour started. |
| `onStepChange` | `(index, step) => void` | | A step was shown. |
| `onComplete` | `() => void` | | Finished on the last step. |
| `onSkip` | `() => void` | | Skipped (when the step has no `onSkip`). |
| `onClose` | `(reason) => void` | | Closed for any reason. |

## Instance API

```ts
const tour = new GuideMeFast(config);

await tour.start(stepIndex?);   // open; resolves to false when there is nothing to show
await tour.resume();            // continue after a page load
await tour.restart();           // forget saved progress and start over
tour.reset();                   // forget saved progress
tour.getSavedState();           // { status, stepIndex, stepId } or null
await tour.next();              // completes on the last step
await tour.prev();
await tour.goToStep(indexOrId);
await tour.skip();
tour.complete();
tour.close(reason?);            // reason is passed to onClose
tour.destroy();                 // close and clean up
tour.refresh();                 // re-measure after a layout change

tour.addStep(step, index?);
tour.removeStep(index);
tour.updateConfig(partialConfig); // applies to a running tour

tour.isActive;                  // boolean
tour.currentStep;               // index
tour.getCurrentStep();
tour.getProgress();             // 0–100
tour.isLastStep();
```

## Customizing the look

### Themes and CSS variables

Every color, size and timing is a CSS variable. Override them in CSS:

```css
.guidemefast-overlay {
    --gmf-primary: #e11d48;
    --gmf-radius: 6px;
}
```

or per tour:

```js
new GuideMeFast({ steps, theme: 'dark', cssVariables: { '--gmf-primary': '#e11d48' } });
```

| Variable | Default (light) | |
| --- | --- | --- |
| `--gmf-primary` / `--gmf-primary-hover` / `--gmf-primary-contrast` | `#4f46e5` / `#4338ca` / `#fff` | Brand color |
| `--gmf-surface` / `--gmf-text` / `--gmf-text-muted` | `#fff` / `#0f172a` / `#64748b` | Tooltip |
| `--gmf-border` / `--gmf-shadow` | | Tooltip edge |
| `--gmf-secondary-bg` / `--gmf-secondary-hover` | | “Previous” button |
| `--gmf-backdrop-color` | `15, 23, 42` | RGB triplet |
| `--gmf-highlight-radius` / `--gmf-highlight-ring` | `12px` / white | Spotlight |
| `--gmf-font` / `--gmf-font-size` / `--gmf-title-size` | system font / `14px` / `17px` | Type |
| `--gmf-radius` / `--gmf-button-radius` | `16px` / `10px` | Corners |
| `--gmf-max-width` / `--gmf-padding` / `--gmf-arrow-size` | `360px` / `20px` / `12px` | Size |
| `--gmf-duration` / `--gmf-easing` | `280ms` / ease-out | Motion |

Every element has a stable `guidemefast-*` class (`-tooltip`, `-title`, `-body`, `-btn-primary`, `-progress-bar`, …) for deeper styling. `step.customClass` targets a single step.

### Custom template

`renderTooltip` replaces the tooltip markup. Any element with `data-gmf-action="next|prev|skip|close"` becomes a working control, so keyboard support, focus trap and positioning keep working.

```js
new GuideMeFast({
    steps,
    renderTooltip: (ctx) => `
        <h3 class="guidemefast-title">${ctx.escapeHtml(ctx.title)}</h3>
        <div class="guidemefast-body">${ctx.content}</div>
        <footer class="guidemefast-navigation">
            <small>${ctx.stepNumber} / ${ctx.totalSteps}</small>
            ${ctx.isFirst ? '' : '<button class="guidemefast-btn guidemefast-btn-secondary" data-gmf-action="prev">Back</button>'}
            <button class="guidemefast-btn guidemefast-btn-primary" data-gmf-action="next">
                ${ctx.isLast ? ctx.texts.finish : ctx.texts.next}
            </button>
        </footer>`,
});
```

`ctx` contains `step`, `stepIndex`, `stepNumber`, `totalSteps` (visible steps), `isFirst`, `isLast`, `canGoNext`, `progress`, `title`, `content`, `texts` (translated and formatted) and `escapeHtml`. You can also return an `HTMLElement`.

## Languages

Bundled: English (`en`), Polish (`pl`), German (`de`), French (`fr`), Spanish (`es`), Italian (`it`), Portuguese (`pt`) and Arabic (`ar`, right-to-left). Regional codes fall back to the language (`pt-BR` → `pt`), and anything missing falls back to English.

```js
new GuideMeFast({
    steps,
    locale: 'cs',
    translations: {
        cs: { next: 'Další', previous: 'Zpět', skip: 'Přeskočit', finish: 'Hotovo', stepCounter: '{current} z {total}' },
    },
    customTexts: { skip: 'Maybe later' }, // whole tour
});
```

Step titles and content can be functions of the resolved texts: `title: (t) => t.next`.

## Keyboard

| Key | Action |
| --- | --- |
| <kbd>→</kbd>, <kbd>Enter</kbd>, <kbd>Space</kbd> | Next / finish |
| <kbd>←</kbd> | Previous |
| <kbd>Esc</kbd> | Close (`closeOnEscape`) |
| <kbd>Tab</kbd> / <kbd>Shift</kbd>+<kbd>Tab</kbd> | Move between the tooltip's buttons (focus is trapped) |

Shortcuts are ignored while the user types in a field, and <kbd>Enter</kbd> on a focused button keeps its normal behavior.

```js
keyboard: {
    enabled: true,
    shortcuts: { next: ['ArrowRight', 'n'], previous: ['ArrowLeft', 'p'], skip: ['s'], finish: ['Ctrl+Enter'] },
    preventDefaults: true,
}
```

## Accessibility

- The tooltip is a `role="dialog"` with `aria-modal`, a descriptive label and `aria-describedby`.
- Focus moves into the tour, stays there (also in Safari) and returns to the previously focused element on close.
- Step changes are announced through a polite live region; the progress bar has `role="progressbar"`.
- Respects `prefers-reduced-motion`, `forced-colors` and `prefers-color-scheme` (`theme: 'auto'`).
- Touch targets grow to 44 px on coarse pointers.

## Hints, checklist and builder

```js
import { GuideMeFastHints } from 'guidemefast/hints';
import { GuideMeFastChecklist } from 'guidemefast/checklist';
import 'guidemefast/hints.css';
import 'guidemefast/checklist.css';

new GuideMeFastHints({
    hints: [{ target: '#export', title: 'New', content: 'Export to CSV.', position: 'top-right' }],
}).show();

new GuideMeFastChecklist({
    title: 'Get started',
    items: [
        { id: 'tour', title: 'Take the tour', tour: { steps } },
        { id: 'invite', title: 'Invite a teammate', onClick: openInviteDialog },
    ],
}).mount();
```

From a CDN, load `guidemefast-extras.min.js` after `guidemefast.min.js`. Guides: [hints](https://github.com/eckopage/GuideMeFast/blob/main/docs/hints.md), [checklist](https://github.com/eckopage/GuideMeFast/blob/main/docs/checklist.md).

Prefer clicking to writing selectors? The [visual builder](https://github.com/eckopage/GuideMeFast/blob/main/docs/builder.md) runs on top of your own app and exports JSON, JavaScript, React or HTML.

## Testing tours in CI

A renamed id breaks a tour without breaking a test. Check every step's element against the running app:

```bash
npx guidemefast check --url http://localhost:3000 --tour tours/intro.json
```

or in a Playwright test:

```ts
import { expectTour } from 'guidemefast/testing';

test('the intro tour matches the app', async ({ page }) => {
    await page.goto('/');
    await expectTour(page, introTour);
});
```

See [Testing](https://github.com/eckopage/GuideMeFast/blob/main/docs/testing.md).

## AI helpers

GuideMeFast never talks to an AI provider by itself and never needs a provider key in the browser. You choose how a prompt is answered:

```js
new GuideMeFast({
    steps,
    ai: {
        enabled: true,
        features: { personalizeContent: true, adaptToUser: false, optimizeFlow: false, generateSteps: false },
        // Either: answer the prompt yourself (e.g. call your backend)…
        onAIRequest: async (prompt, context) => {
            const res = await fetch('/api/tour-ai', { method: 'POST', body: JSON.stringify({ prompt }) });
            return res.text();
        },
        // …or let GuideMeFast POST { prompt, context } to your endpoint.
        // customEndpoint: '/api/tour-ai',
    },
});
```

| Feature | What it does |
| --- | --- |
| `personalizeContent` | Shows a “Personalize with AI” button on steps with `aiContext.personalizable`. |
| `adaptToUser` | Personalizes those steps automatically when they open. |
| `optimizeFlow` | Lets the model reorder or drop steps on `start()`, based on `setUserBehavior(...)`. |
| `generateSteps` | `await tour.generateTourFromPage()` drafts steps for the page's interactive elements. |

Use `tour.setUserContext({ role: 'admin', experience: 'expert' })` to describe the user. Model output is shown as plain text, never as HTML, and failed or invalid replies leave the tour unchanged.

## Framework notes

- **Next.js / React Server Components**: the React entry points are marked `'use client'`; import them anywhere. Import the CSS in your root layout.
- **SSR**: importing is safe on the server; `start()` does nothing outside the browser.
- **Other frameworks**: use `guidemefast/vanilla`. Create the tour after mount and call `destroy()` on unmount.

## Browser support

| Chrome, Edge, Opera | Firefox | Safari (macOS, iOS) | Chrome on Android |
| --- | --- | --- | --- |
| 80+ | 78+ | 14+ | 80+ |

Every pull request runs end-to-end tests on Linux, macOS and Windows: Chromium, Firefox, WebKit (Safari's engine), Chrome and Edge, plus emulated iPhone and Pixel devices.

Internet Explorer 11 is not supported by the regular builds. A separate ES5 bundle, `guidemefast.legacy.min.js`, targets it on a best-effort basis: see [Browser support](https://github.com/eckopage/GuideMeFast/blob/main/docs/browser-support.md).

## Bundle size

| File | gzip |
| --- | --- |
| `dist/guidemefast.min.js` (CDN, JS + CSS) | ≈ 14.4 KB |
| `dist/guidemefast-extras.min.js` (hints and checklist) | ≈ 10 KB |
| `dist/guidemefast-builder.min.js` (only while building tours) | ≈ 10.5 KB |
| `dist/styles.min.css` | ≈ 2.5 KB |

Add-ons are never part of the main bundle. `npm run size` checks every CDN file against its budget: 15 KB for the main one.

## Migrating from another library

Guides: [Intro.js](https://github.com/eckopage/GuideMeFast/blob/main/docs/migrating-from-introjs.md), [Shepherd.js](https://github.com/eckopage/GuideMeFast/blob/main/docs/migrating-from-shepherd.md). Still choosing? Read the [comparison](https://github.com/eckopage/GuideMeFast/blob/main/docs/comparison.md).

## Migrating from v4

- Material-UI components moved to their own entry: `import { MaterialUITour } from 'guidemefast/material-ui'`. The main entry no longer requires `@mui/material`.
- The vanilla build is now `guidemefast/vanilla` and is the same engine as everywhere else. `window.GuideMeFast` is only defined by the CDN script.
- Import styles from `guidemefast/styles.css` (`guidemefast/dist/styles.css` still works).
- `onClose` (component prop and config) receives the close reason.
- `handleNext`, `handlePrev`, `handleSkip` and `handleClose` still work; prefer `next`, `prev`, `skip` and `close`.

## Development

```bash
npm install
npm run dev          # build and serve the demo at http://localhost:5173/examples/
npm test             # unit tests (Jest)
npm run test:e2e     # end-to-end tests (Playwright; run `npx playwright install` once)
npm run lint
npm run type-check
npm run build
npm run size         # gzip budget
npm run screenshot   # regenerate public/screenshot.png
npm run site         # build and serve the website at http://localhost:5173/site-dist/
```

Work happens on `feature/*` branches with [Conventional Commits](https://www.conventionalcommits.org/). Merges to `main` are versioned and published to npm automatically.

## License

[MIT](LICENSE) © Erwin Czerniawski
