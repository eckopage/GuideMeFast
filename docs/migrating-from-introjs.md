# Migrating from Intro.js

For projects that use Intro.js tours, hints or `data-intro` attributes and want to move to GuideMeFast. The mapping was checked against Intro.js 8.8.0 ([options](https://introjs.com/docs/tour/options), [attributes](https://introjs.com/docs/tour/attributes), [hints](https://introjs.com/docs/hints/options) and its published types) on 2026-12-28. The names are mostly the same in version 7, where a tour is created with `introJs()` instead of `introJs.tour()`.

Not sure yet? See the [comparison](comparison.md). Some things have [no equivalent](#no-equivalent).

## Install

```bash
npm uninstall intro.js
npm install guidemefast
```

| Intro.js | GuideMeFast |
| --- | --- |
| `import introJs from 'intro.js'` | `import GuideMeFast from 'guidemefast/vanilla'` |
| `import 'intro.js/introjs.css'` | `import 'guidemefast/styles.css'` |
| `import 'intro.js/introjs-rtl.css'` | Not needed: right-to-left is built in |

With a script tag, `https://unpkg.com/guidemefast@5/dist/guidemefast.min.js` replaces both the script and the stylesheet. It defines `window.GuideMeFast`.

## Before and after

Before:

```js
import introJs from 'intro.js';
import 'intro.js/introjs.css';

introJs
    .tour()
    .setOptions({
        steps: [
            { title: 'Welcome', intro: 'A quick look around.' },
            { element: '#search', title: 'Search', intro: 'Find anything from here.', position: 'bottom' },
            { element: '#new-report', title: 'Reports', intro: 'Start a new report.', position: 'left' },
        ],
        doneLabel: 'Got it',
        showProgress: true,
    })
    .onComplete(() => console.log('completed'))
    .onExit(() => console.log('closed'))
    .start();
```

After:

<!-- sample: basic -->
```js
import GuideMeFast from 'guidemefast/vanilla';
import 'guidemefast/styles.css';

const tour = new GuideMeFast({
    steps: [
        { title: 'Welcome', content: 'A quick look around.' },
        { target: '#search', title: 'Search', content: 'Find anything from here.', placement: 'bottom', interactive: true },
        { target: '#new-report', title: 'Reports', content: 'Start a new report.', placement: 'left', interactive: true },
    ],
    customTexts: { finish: 'Got it' },
    closeOnClickOutside: true,
    onComplete: () => console.log('completed'),
    onClose: (reason) => console.log('closed', reason),
});

tour.start();
```

`interactive` and `closeOnClickOutside` keep two Intro.js defaults: the highlighted element can be used, and a click on the overlay closes the tour. Leave them out if you prefer the GuideMeFast defaults.

## Differences to know about

- **The highlighted element is not clickable by default.** Set `interactive: true` on the steps where it should be. Intro.js works the other way around, with `disableInteraction`.
- **Clicking the overlay does nothing by default.** Set `closeOnClickOutside: true`.
- **`title` is plain text.** Markup in a title is shown as text. Move it to `content`, which is HTML.
- **Skip and close are separate.** The default tooltip has both a Skip button and a close button (×). In Intro.js the × is the skip button. Hide Skip with `showSkip: false` on a step.
- **The step counter and the progress bar are on by default.** Turn them off with `showStepNumbers: false` and `showProgress: false`. There are no bullets.
- **The language is `en` unless you set it.** Intro.js picks the browser's language. Pass `locale: navigator.language` to do the same.
- **Steps are numbered from 0.** Intro.js's `goToStep(2)` is `goToStep(1)` here. You can also give a step an `id` and use that.
- **Targets are looked up when a step is shown**, not when the tour starts, so elements that appear during the tour are found.

## Tour options

| Intro.js | GuideMeFast |
| --- | --- |
| `steps` | `steps` |
| `tourId` | `id` |
| `nextLabel`, `prevLabel`, `doneLabel` | `customTexts: { next, previous, finish }` |
| `skipLabel` | `customTexts: { close }` for the × (its tooltip), `customTexts: { skip }` for the Skip button |
| `language` | `locale` |
| `showStepNumbers` | `showStepNumbers` (default `true`) |
| `stepNumbersOfLabel` | `translations: { en: { stepCounter: '{current} of {total}' } }` |
| `showProgress` | `showProgress` (default `true`) |
| `showButtons: false` | `showNext: false`, `showPrev: false` and `showSkip: false` on each step |
| `hidePrev` | Always hidden on the first step |
| `hideNext`, `nextToDone` | The last step shows the `finish` text. Use `showNext: false` to hide the button |
| `exitOnEsc` | `closeOnEscape` |
| `exitOnOverlayClick` | `closeOnClickOutside` (default `false`) |
| `keyboardNavigation: false` | `keyboard: { enabled: false }`. Esc is controlled by `closeOnEscape` |
| `overlayOpacity` | `backdropOpacity` (default `0.65`) |
| `helperElementPadding` | `highlightPadding` (default `8`) |
| `tooltipPosition` | `placement` on each step (default `auto`) |
| `autoPosition` | Always on: a tooltip that does not fit moves to another side |
| `scrollToElement` | Always on. `scrollBehavior: 'auto'` scrolls without animation |
| `disableInteraction` | `interactive` on each step (the opposite) |
| `dontShowAgain` | `persist: { once: true }`, see [Show a tour once](#show-a-tour-once) |
| `tooltipClass`, `highlightClass`, `buttonClass` | `className` on the tour, then CSS (see [CSS](#css)) |
| `theme` | `theme`: `light`, `dark`, `auto` or `material`, plus CSS variables |
| `group` | Create one tour per group |

## Step options

| Intro.js | GuideMeFast |
| --- | --- |
| `element` | `target` (selector, element or function) |
| `intro` | `content` (HTML) |
| `title` | `title` (plain text) |
| `position` | `placement`: `top`, `bottom`, `left`, `right`, `center` or `auto` |
| `position: 'floating'` | `placement: 'center'`, or leave out `target` |
| `position: 'bottom-left-aligned'` and similar | `placement: 'bottom'`, fine-tuned with `offset: { x, y }` |
| `tooltipClass` | `customClass` |
| `step` (order) | Order of the `steps` array |
| `disableInteraction: false` | `interactive: true` |

## Methods

| Intro.js | GuideMeFast |
| --- | --- |
| `start()` | `start(index?)` |
| `nextStep()`, `previousStep()` | `next()`, `prev()` |
| `goToStep(n)` | `goToStep(n - 1)` or `goToStep('step-id')`, while the tour is running |
| `exit()` | `close()` |
| `refresh()` | `refresh()`. Scrolling, resizing and size changes of the target are followed automatically |
| `addStep(step)`, `addSteps(steps)` | `addStep(step, index?)`, once per step |
| `setOption()`, `setOptions()`, `setSteps()` | `updateConfig({ … })`, also while the tour is running |
| `getCurrentStep()` | `currentStep` (index). `getCurrentStep()` returns the step object |
| `isActive()` | `isActive` (a property): whether the tour is on screen |
| `isLastStep()` | `isLastStep()` |

## Callbacks and events

GuideMeFast takes callbacks in the configuration instead of through `on…` methods.

| Intro.js | GuideMeFast |
| --- | --- |
| `onStart` | `onStart` |
| `onChange`, `onAfterChange` | `onStepChange(index, step)`, or `onShow` on a step |
| `onBeforeChange` | `onNext` / `onPrev` on the step being left. They can be async. Throw or reject to stay on the step; the error is logged to the console |
| `onComplete` | `onComplete` |
| `onSkip` | `onSkip` (Skip button only) |
| `onExit` | `onClose(reason)`: `complete`, `skip`, `close`, `escape`, `backdrop`, `missing` or `api` |
| `onEvent` | `onEvent`: one listener, set in the configuration |

| Intro.js event | GuideMeFast event |
| --- | --- |
| `start` | `tour_start` |
| `step` | `step_view`, and `step_leave` with the time spent on the step |
| `complete` | `tour_complete` |
| `skip`, or `exit` without `complete` | `tour_dismiss` with a `reason` |

`step` becomes `stepIndex`. Both start at 0.

## `data-intro` attributes

GuideMeFast does not read `data-intro`. You can keep the attributes and convert them when the tour starts:

<!-- sample: attributes -->
```js
import GuideMeFast from 'guidemefast/vanilla';
import 'guidemefast/styles.css';

function stepsFromDataIntro(root = document) {
    const steps = [];
    const unnumbered = [];

    root.querySelectorAll('[data-intro]').forEach((element) => {
        const disabled = element.getAttribute('data-disable-interaction') || 'false';
        const step = {
            target: element,
            title: element.getAttribute('data-title') || '',
            content: element.getAttribute('data-intro') || '',
            // "bottom-left-aligned" becomes "bottom".
            placement: (element.getAttribute('data-position') || 'bottom').split('-')[0].replace('floating', 'center'),
            customClass: element.getAttribute('data-tooltip-class') || undefined,
            interactive: disabled === 'false' || disabled === '0',
        };
        const position = parseInt(element.getAttribute('data-step') || '0', 10);
        if (position > 0) {
            steps[position - 1] = step;
        } else {
            unnumbered.push(step);
        }
    });

    // Like Intro.js: steps without data-step fill the gaps, in document order.
    for (let i = 0; unnumbered.length; i++) {
        if (!steps[i]) {
            steps[i] = unnumbered.shift();
        }
    }
    return steps.filter(Boolean);
}

const tour = new GuideMeFast({ steps: stepsFromDataIntro(), onMissingTarget: 'skip' });
tour.start();
```

In TypeScript, declare the arrays as `TourStep[]` and cast `placement` to `TourPlacement`.

With the CDN script, a tour can also live in the HTML without any code of your own:

<!-- sample: declarative -->
```html
<button id="help">Help</button>
<div
    data-guidemefast-auto
    data-guidemefast-trigger="#help"
    data-guidemefast-config='{"steps": [{"target": "#search", "title": "Search", "content": "Find anything from here."}]}'
></div>
```

## Hints

Hints are a separate module, `guidemefast/hints`. See [Hints](hints.md) for all options.

Before:

```js
introJs
    .hint()
    .setOptions({
        hints: [{ element: '#export', hint: 'You can now export to CSV.', hintPosition: 'top-right' }],
        hintButtonLabel: 'OK',
    })
    .render();
```

After:

<!-- sample: hints -->
```js
import { GuideMeFastHints } from 'guidemefast/hints';
import 'guidemefast/hints.css';

const hints = new GuideMeFastHints({
    hints: [{ target: '#export', content: 'You can now export to CSV.', position: 'top-right' }],
    texts: { gotIt: 'OK' },
});

hints.show();
```

| Intro.js | GuideMeFast |
| --- | --- |
| `element`, `hint` | `target`, `content` |
| `hintPosition` | `position`. `top-middle` is `top`, `middle-left` is `left`, `middle-middle` is `center`, and so on. The default is `top-right` instead of `top-middle` |
| `hintButtonLabel` | `texts: { gotIt }` |
| `render()`, `addHints()`, `showHints()` | `show()` |
| `hideHints()` | `hide()` |
| `showHintDialog(index)` | `open(index)` or `open('hint-id')` |
| `hideHintDialog()` | `close()` |
| `hideHint(index)` | `dismiss(index)` |
| `showHint(index)` | `reset()` brings back all dismissed hints |
| `destroy()`, `removeHints()` | `destroy()` |
| `onHintClick`, `onHintClose` | `onOpen`, `onDismiss` |

`data-hint` attributes are not read. Convert them the way the snippet above converts `data-intro`.

## Show a tour once

Intro.js offers a "Don't show this again" checkbox that sets a cookie. GuideMeFast has no checkbox: with `persist: { once: true }`, a tour that was finished, skipped or closed by the user does not start again. The state is kept in `localStorage`.

To respect the choice of users who already ticked the Intro.js checkbox, check its cookie:

<!-- sample: once -->
```js
import GuideMeFast from 'guidemefast/vanilla';
import 'guidemefast/styles.css';

const tour = new GuideMeFast({
    id: 'welcome',
    persist: { once: true },
    steps: [{ target: '#search', title: 'Search', content: 'Find anything from here.' }],
});

const optedOut = /(^|;\s*)introjs-dontShowAgain=true/.test(document.cookie);
if (!optedOut) {
    tour.start();
}
```

If you set `dontShowAgainCookie`, use that name instead. `tour.restart()` shows the tour again, for example from a help menu.

## CSS

| Intro.js | GuideMeFast |
| --- | --- |
| `.introjs-overlay` | `--gmf-backdrop-color` and `backdropOpacity` |
| `.introjs-helperLayer` | `.guidemefast-highlight` |
| `.introjs-tooltip` | `.guidemefast-tooltip` |
| `.introjs-tooltip-title` | `.guidemefast-title` |
| `.introjs-tooltiptext` | `.guidemefast-body` |
| `.introjs-tooltipbuttons` | `.guidemefast-navigation` |
| `.introjs-button` | `.guidemefast-btn` |
| `.introjs-nextbutton`, `.introjs-donebutton` | `.guidemefast-next` |
| `.introjs-prevbutton` | `.guidemefast-prev` |
| `.introjs-skipbutton` | `.guidemefast-close` (×), `.guidemefast-skip` (Skip) |
| `.introjs-helperNumberLayer` | `.guidemefast-step-counter` |
| `.introjs-progress`, `.introjs-progressbar` | `.guidemefast-progress`, `.guidemefast-progress-bar` |
| `.introjs-arrow` | `.guidemefast-arrow` |

Often a few variables are enough:

```css
.guidemefast-overlay {
    --gmf-primary: #e11d48;
    --gmf-radius: 6px;
}
```

## Security

Both libraries insert step content as HTML by default, so neither is safe for unsanitized user input. Intro.js can switch to plain text with `tooltipRenderAsHtml: false`. GuideMeFast has no such switch: escape the text yourself.

<!-- sample: escape -->
```js
import GuideMeFast, { escapeHtml } from 'guidemefast/vanilla';

const projectName = new URLSearchParams(location.search).get('project') || 'your project';

const tour = new GuideMeFast({
    steps: [{ title: projectName, content: `Welcome to ${escapeHtml(projectName)}.` }],
});
```

Titles are always escaped. The content of hints is HTML too.

## No equivalent

- `onBeforeExit`: closing cannot be canceled. `closeOnEscape: false` and `closeOnClickOutside: false` prevent accidental exits.
- Step bullets, and the "Don't show this again" checkbox. Both can be built with `renderTooltip`.
- Tooltips aligned to one edge of the target (`-left-aligned`, `-right-aligned`). Use `offset`.
- `highlightClass` and `scrollTo` per step, `scrollPadding` and `positionPrecedence`.
- Several `onEvent` listeners. Call them all from one function.
- Built-in Persian, Russian, Chinese, Japanese, Turkish and Korean texts. Add them with `translations`.
- The `modern`, `flattener`, `nassim`, `nazanin` and `royal` themes.

## Checklist

- [ ] Replace the package, the imports and the stylesheet.
- [ ] Rename `element` to `target`, `intro` to `content` and `position` to `placement`.
- [ ] Add `interactive: true` where users should use the highlighted element.
- [ ] Decide on `closeOnClickOutside`, the counter and the progress bar.
- [ ] Move callbacks into the configuration, and subtract 1 from `goToStep()` numbers.
- [ ] Convert `data-intro` and `data-hint` attributes.
- [ ] Set `locale`, and check texts you had customized.
- [ ] Move HTML out of titles, and escape user input in `content`.
- [ ] Update CSS selectors, end-to-end tests and analytics event names.
- [ ] Try the tour with the keyboard and on a phone.
