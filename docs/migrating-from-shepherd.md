# Migrating from Shepherd.js

For projects that use Shepherd.js tours and want to move to GuideMeFast. The mapping was checked against Shepherd.js 16.0.0 ([usage guide](https://docs.shepherdjs.dev/guides/usage/) and its published types) on 2026-12-28. Where version 15 differs, it is noted.

Not sure yet? See the [comparison](comparison.md). Some things have [no equivalent](#no-equivalent); the most important one is that GuideMeFast always dims the page.

## Install

```bash
npm uninstall shepherd.js
npm install guidemefast
```

| Shepherd.js | GuideMeFast |
| --- | --- |
| `import Shepherd from 'shepherd.js'` | `import GuideMeFast from 'guidemefast/vanilla'` |
| `import 'shepherd.js/dist/css/shepherd.css'` | `import 'guidemefast/styles.css'` |
| `react-shepherd` | `import { GuideMeFast } from 'guidemefast'` |
| `vue-shepherd`, `angular-shepherd` | `guidemefast/vue`, `guidemefast/angular` |

With a script tag, use `https://unpkg.com/guidemefast@5/dist/guidemefast.min.js`. It includes the styles and defines `window.GuideMeFast`.

## Before and after

Before:

```js
import Shepherd from 'shepherd.js';
import 'shepherd.js/dist/css/shepherd.css';

const tour = new Shepherd.Tour({
    useModalOverlay: true,
    defaultStepOptions: { cancelIcon: { enabled: true }, scrollTo: true },
});

tour.addStep({
    id: 'search',
    title: 'Search',
    text: 'Find anything from here.',
    attachTo: { element: '#search', on: 'bottom' },
    buttons: [{ text: 'Next', action: 'next' }],
});

tour.addStep({
    id: 'open-menu',
    title: 'Your turn',
    text: 'Open the menu to continue.',
    attachTo: { element: '#menu', on: 'right' },
    advanceOn: { selector: '#menu', event: 'click' },
});

tour.addStep({
    id: 'export',
    title: 'Export',
    text: 'Download your data.',
    attachTo: { element: '#export', on: 'left' },
    waitForElement: 2000,
    showOn: () => currentUser.canExport,
    buttons: [
        { text: 'Back', action: 'back', secondary: true },
        { text: 'Done', action: 'complete' },
    ],
});

tour.on('complete', () => console.log('completed'));
tour.on('cancel', () => console.log('canceled'));
tour.start();
```

After:

<!-- sample: basic -->
```js
import GuideMeFast from 'guidemefast/vanilla';
import 'guidemefast/styles.css';

const tour = new GuideMeFast({
    steps: [
        {
            id: 'search',
            target: '#search',
            title: 'Search',
            content: 'Find anything from here.',
            placement: 'bottom',
            interactive: true,
        },
        {
            id: 'open-menu',
            target: '#menu',
            title: 'Your turn',
            content: 'Open the menu to continue.',
            placement: 'right',
            advanceOn: 'click',
        },
        {
            id: 'export',
            target: '#export',
            title: 'Export',
            content: 'Download your data.',
            placement: 'left',
            interactive: true,
            waitForTarget: 2000,
            showIf: () => currentUser.canExport,
        },
    ],
    customTexts: { previous: 'Back', finish: 'Done' },
    onComplete: () => console.log('completed'),
    onClose: (reason) => {
        if (reason !== 'complete') {
            console.log('canceled', reason);
        }
    },
});

tour.start();
```

The buttons are gone because GuideMeFast adds them: Previous, Next or Finish, Skip, and a close button (×).

## Differences to know about

- **The page is always dimmed and blocked during a tour**, as with `useModalOverlay: true`. There is no mode that leaves the whole page usable.
- **The highlighted element is not clickable by default.** Set `interactive: true` on the steps where it should be. Shepherd works the other way around, with `canClickTarget: false`.
- **Buttons are built in.** You configure or hide them instead of listing them.
- **`title` is plain text.** In Shepherd it is HTML. Move markup to `content`, which is HTML.
- **Off-screen targets are always scrolled into view.** In Shepherd, `scrollTo` is off by default.
- **A progress bar and a step counter are on by default.** Turn them off with `showProgress: false` and `showStepNumbers: false`.
- **Enter and Space also go to the next step**, unless the focus is on a button or in a field. Change this with `keyboard.shortcuts`.
- **`showIf` runs on every render**, not only when the step is reached, because the counter only counts visible steps. Keep it fast and free of side effects.

## Tour options

| Shepherd.js | GuideMeFast |
| --- | --- |
| `steps` | `steps` |
| `id`, `tourName` | `id` |
| `useModalOverlay: true` | Always on. Set the darkness with `backdropOpacity` |
| `defaultStepOptions` | Tour options where one exists (`waitForTarget`, `onMissingTarget`, `customTexts`, `className`). Otherwise spread your defaults into each step |
| `exitOnEsc` | `closeOnEscape` |
| `keyboardNavigation: false` | `keyboard: { enabled: false }` |

## Step options

| Shepherd.js | GuideMeFast |
| --- | --- |
| `id` | `id` |
| `title` | `title` (plain text) |
| `text` (string) | `content` (HTML) |
| `text` (array of strings) | Join the strings into one `content` string |
| `text` (function) | `content: () => '…'` |
| `text` (element) | Not supported as `content`. Return an element from `renderTooltip` |
| `attachTo.element` | `target` (selector, element or function returning an element) |
| `attachTo.on` | `placement`: `top`, `bottom`, `left`, `right` or `auto` |
| `attachTo.on: 'bottom-start'` and similar | `placement: 'bottom'`, fine-tuned with `offset` |
| `attachTo` without `on` | `placement: 'center'` |
| `buttons` | Built in, see [Buttons](#buttons) |
| `cancelIcon` | Always shown. Its label is `translations: { en: { closeAriaLabel: '…' } }` |
| `classes` | `customClass` |
| `canClickTarget: false` | The default. Set `interactive: true` for the opposite |
| `advanceOn: { selector, event }` | `advanceOn: 'click'` for the step's own target, or `advanceOn: { event, target }` |
| `waitForElement: 2000` | `waitForTarget: 2000` |
| `skipMissingElement: true` | `onMissingTarget: 'skip'` |
| `showOn` | `showIf` |
| `beforeShowPromise` | `waitForTarget`, or `onNext` on the step before. See [Preparing a step](#preparing-a-step) |
| `when: { show }` | `onShow` |
| `when: { hide }` | `onEvent` with the type `step_leave` |
| `scrollTo: { behavior }` | `scrollBehavior` on the tour. Targets are centered |
| `modalOverlayOpeningPadding` | `highlightPadding` on the tour |
| `modalOverlayOpeningRadius` | `cssVariables: { '--gmf-highlight-radius': '8px' }` on the tour |
| `arrow: false` | CSS: `.guidemefast-arrow { visibility: hidden; }` |

### Positioning

| `positionOptions` (Shepherd 16) | `floatingUIOptions` (Shepherd 15) | GuideMeFast |
| --- | --- | --- |
| `offset` | `offset()` middleware | `offset: { x, y }`. It moves the tooltip in pixels on the screen, whatever side it is on |
| `flip` | `flip()` middleware | Always on: the opposite side first, then any side with room, then the center of the screen |
| `padding` | `shift({ padding })` | Always on, with a fixed margin of 8 px |
| `strategy: 'fixed'` | `strategy: 'fixed'` | Not needed |
| None | Custom middleware | None |

### Buttons

| Shepherd.js button | GuideMeFast |
| --- | --- |
| `action: 'next'` | The Next button. Rename it with `customTexts: { next }`, hide it with `showNext: false` |
| `action: 'back'` | The Previous button: `customTexts: { previous }`, `showPrev: false` |
| `action: 'cancel'` | The Skip button: `customTexts: { skip }`, `showSkip: false` |
| `action: 'complete'` | The Next button on the last step: `customTexts: { finish }`. On an earlier step, set `nextStep: null` to end the tour there |
| `action() { return this.show('pricing'); }` | `nextStep: 'pricing'`, or a custom button as below |
| `disabled`, `attrs`, `classes` | `renderTooltip` |

`customTexts` works for the tour and for a single step. For other buttons, return your own markup from `renderTooltip`. Elements with `data-gmf-action="next"`, `prev`, `skip` or `close` work without any code; add listeners to the rest:

<!-- sample: buttons -->
```js
import GuideMeFast from 'guidemefast/vanilla';
import 'guidemefast/styles.css';

const tour = new GuideMeFast({
    steps: [
        { id: 'intro', title: 'Welcome', content: 'Take the full tour, or go straight to pricing.' },
        { id: 'search', target: '#search', title: 'Search', content: 'Find anything from here.' },
        { id: 'pricing', target: '#pricing', title: 'Pricing', content: 'Compare the plans.' },
    ],
    renderTooltip: (ctx) => {
        const root = document.createElement('div');
        root.innerHTML = `
            <h3 class="guidemefast-title">${ctx.escapeHtml(ctx.title)}</h3>
            <div class="guidemefast-body">${ctx.content}</div>
            <div class="guidemefast-navigation">
                <button type="button" class="guidemefast-btn guidemefast-btn-ghost" id="to-pricing">Skip to pricing</button>
                <button type="button" class="guidemefast-btn guidemefast-btn-primary" data-gmf-action="next">
                    ${ctx.escapeHtml(ctx.isLast ? ctx.texts.finish : ctx.texts.next)}
                </button>
            </div>`;

        const toPricing = root.querySelector('#to-pricing');
        if (ctx.step.id === 'intro') {
            toPricing?.addEventListener('click', () => tour.goToStep('pricing'));
        } else {
            toPricing?.remove();
        }
        return root;
    },
});

tour.start();
```

### Waiting for a user action

`advanceOn` makes the target clickable and hides the Next button until the user does what the step asks for. Set `showNext: true` to offer both. `when` can check the event first:

<!-- sample: advance -->
```js
import GuideMeFast from 'guidemefast/vanilla';
import 'guidemefast/styles.css';

const tour = new GuideMeFast({
    steps: [
        {
            target: '#project-name',
            title: 'Name your project',
            content: 'Type at least three characters.',
            advanceOn: { event: 'input', when: () => document.querySelector('#project-name').value.length > 2 },
        },
        { target: '#save', title: 'Save', content: 'All set.' },
    ],
});

tour.start();
```

`advanceOn.target` can be another element, but the user can only reach it with the mouse if it lies within the highlighted area. Shepherd's `advanceOn` works for any element on the page.

### Preparing a step

If the target appears by itself, `waitForTarget` is all you need. If your code has to do something first, use `onNext` of the step before. The tour waits for the promise:

<!-- sample: prepare -->
```js
import GuideMeFast from 'guidemefast/vanilla';
import 'guidemefast/styles.css';

const tour = new GuideMeFast({
    steps: [
        {
            target: '#menu',
            title: 'Settings',
            content: 'Next, we open the settings for you.',
            // Shepherd: beforeShowPromise on the next step.
            onNext: () => openSettingsPanel(),
        },
        { target: '#theme', title: 'Theme', content: 'Pick a color.', waitForTarget: true },
    ],
});

tour.start();
```

`onNext` only runs when the user moves forward from that step. If a later step can be left with Previous and the panel has to be open again, do the same in its `onPrev`. For the first step, `await` your preparation before `tour.start()`.

## Methods

| Shepherd.js | GuideMeFast |
| --- | --- |
| `start()` | `start(index?)` |
| `next()`, `back()` | `next()`, `prev()` |
| `show('id')`, `show(index)` | `goToStep('id')`, `goToStep(index)`, while the tour is running |
| `cancel()` | `close()` |
| `complete()` | `complete()` |
| `isActive()` | `isActive` (a property) |
| `getCurrentStep()` | `getCurrentStep()`. Returns the step's configuration, not an instance |
| `addStep(options, index?)`, `addSteps()` | `addStep(step, index?)`, once per step |
| `removeStep('id')` | `removeStep(index)` |
| `getById('id')`, `steps` | Search `tour.config.steps` |
| `step.updateStepOptions()` | `updateConfig({ steps })` |
| `hide()` | None |

## Events

GuideMeFast takes callbacks in the configuration instead of `tour.on()`.

| Shepherd.js | GuideMeFast callback | `onEvent` type |
| --- | --- | --- |
| `start`, `active` | `onStart` | `tour_start` |
| `show` | `onStepChange(index, step)` | `step_view` |
| Step `hide` | None | `step_leave` |
| `complete` | `onComplete` | `tour_complete` |
| `cancel` | `onClose(reason)` with any reason but `complete` | `tour_dismiss` |
| `inactive` | `onClose(reason)` | None |

`onEvent` also reports the step's `id`, its position and the time spent on it. There is no global object like `Shepherd` that receives the events of all tours: pass the same function to each tour.

## CSS

| Shepherd.js | GuideMeFast |
| --- | --- |
| `.shepherd-element` | `.guidemefast-tooltip` |
| `.shepherd-header` | `.guidemefast-header` |
| `.shepherd-title` | `.guidemefast-title` |
| `.shepherd-text` | `.guidemefast-body` |
| `.shepherd-footer` | `.guidemefast-navigation` |
| `.shepherd-button` | `.guidemefast-btn`, `.guidemefast-btn-primary` |
| `.shepherd-button-secondary` | `.guidemefast-btn-secondary` |
| `.shepherd-cancel-icon` | `.guidemefast-close` |
| `.shepherd-arrow` | `.guidemefast-arrow` |
| `.shepherd-modal-overlay-container` | `--gmf-backdrop-color` and `backdropOpacity` |

Often a few variables are enough:

```css
.guidemefast-overlay {
    --gmf-primary: #e11d48;
    --gmf-radius: 6px;
}
```

Unlike `shepherd.css`, the GuideMeFast stylesheet is a complete theme, so expect to override more if you wrote your own design on top of Shepherd.

## Security

Both libraries insert step content as HTML, so never pass unsanitized user input. In GuideMeFast, `title` and the button texts are always escaped, and `content` never is. Escape text yourself:

<!-- sample: escape -->
```js
import GuideMeFast, { escapeHtml } from 'guidemefast/vanilla';

const projectName = new URLSearchParams(location.search).get('project') || 'your project';

const tour = new GuideMeFast({
    steps: [{ title: projectName, content: `Welcome to ${escapeHtml(projectName)}.` }],
});
```

In `renderTooltip`, you write the markup: use `ctx.escapeHtml()` for everything except `ctx.content`.

## No equivalent

- Tours without an overlay, where the whole page stays usable. For single tips that do not block the page, see [Hints](hints.md).
- `extraHighlights`: one element is highlighted per step. Point `target` at a common parent instead.
- `confirmCancel`: closing cannot be canceled. `closeOnEscape: false` prevents accidental exits.
- `-start` and `-end` placements, a different overlay opening per step, and custom scrolling with `scrollToHandler`.
- `highlightClass`: no class is added to the target. Use `onShow` and `onClose` if you need one.
- `stepsContainer` and `modalContainer`: the tour is always added to `document.body`.
- `classPrefix`. Use `className` to tell two tours apart.
- `data` on a step. Keep extra data in an object of your own, by step `id`.
- A JSON Schema for tours (`tour.schema.json`).

## Checklist

- [ ] Replace the package, the imports and the stylesheet.
- [ ] Turn `addStep()` calls into the `steps` array.
- [ ] Rename `text` to `content` and `attachTo` to `target` and `placement`.
- [ ] Remove standard `buttons`; move their texts to `customTexts`.
- [ ] Add `interactive: true` where users should use the highlighted element.
- [ ] Replace `showOn`, `waitForElement`, `skipMissingElement` and `beforeShowPromise`.
- [ ] Move `tour.on()` and `when` handlers into the configuration.
- [ ] Move HTML out of titles, and escape user input in `content`.
- [ ] Update CSS selectors, end-to-end tests and analytics event names.
- [ ] Try the tour with the keyboard and on a phone.
