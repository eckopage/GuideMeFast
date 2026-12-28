# Tours that keep up with a real app

Panels open late, users click around, and not everybody sees the same buttons. This guide covers the options that keep a tour in step with your app. For the basics, see the [API reference](../README.md#steps).

All options below work with the vanilla engine, the framework bindings and the CDN build.

## Wait for elements

By default a step looks for its target once. Set `waitForTarget` when the element may arrive later, for example after a request or an animation:

```js
new GuideMeFast({
    waitForTarget: true, // every step: up to 5 seconds
    steps: [
        { target: '#results', content: 'Your results appear here.', waitForTarget: 10000 }, // this step: 10 seconds
        { target: '#export', content: 'Export them.', waitForTarget: false },
    ],
});
```

The previous step stays on screen until the target is there. Of its buttons, only Close works in the meantime. An element counts as present when it takes up space on the page, so a panel with `display: none` is waited for as well.

Steps with a [`url`](#tours-across-pages) wait for 5 seconds unless you say otherwise.

### When the element never appears

`onMissingTarget` decides what happens. Set it for the whole tour or for a single step.

| Value | Result |
| --- | --- |
| `'center'` (default) | The step is shown in the center, without a spotlight. |
| `'skip'` | The tour continues with the next step, or with the previous one when the user is going back. |
| `'close'` | The tour closes. `onClose` receives `'missing'`, and saved progress is kept. |

Every missing target is also reported to [`onEvent`](#events) as `target_missing`, which is a good way to find out that a tour no longer matches your app.

## Interactive steps

The page behind a tour cannot be clicked. `interactive: true` makes an exception for the highlighted element:

```js
{ target: '#filters', content: 'Try a few filters, then continue.', interactive: true }
```

Next still works as usual. Keys pressed inside the element belong to the page, so arrow keys do not move the tour while someone is typing, and <kbd>Tab</kbd> moves between the step and the element.

### Continue when the user has done it

With `advanceOn` the tour waits for the real action. The step becomes interactive and its Next button is hidden:

```js
{ target: '#new-report', content: 'Click the button to continue.', advanceOn: 'click' }
```

Use the object form for a condition, or to listen on another element than the highlighted one:

```js
{
    target: '#invite-form',
    content: 'Invite a teammate.',
    advanceOn: {
        event: 'submit',
        when: (event) => event.target.checkValidity(),
    },
}
```

| Option | Type | Description |
| --- | --- | --- |
| `event` | `string` | DOM event to wait for, such as `click`, `change` or `submit`. |
| `target` | selector, element or function | Element to listen on. Default: the target of the step. |
| `when` | `(event) => boolean` | Continue only when this returns `true`. |

- Your own event handlers run first. If they open a panel, the next step can point at it; add `waitForTarget` if it opens with a delay.
- Set `showNext: true` to offer the Next button as well.
- If the target is missing, Next is shown so that nobody gets stuck.
- `input` fires on every key press. `change` and `submit` are usually better for text fields.

## Different paths

### Leave steps out

`showIf` removes a step for some users. Counter and progress bar only include the steps that are left.

```js
const tour = new GuideMeFast({
    steps: [
        { target: '#reports', content: 'All reports are here.' },
        { target: '#billing', content: 'Invoices are here.', showIf: ({ user }) => user.role === 'admin' },
    ],
});
tour.setUserContext({ role: 'admin' });
```

The function receives `{ user, stepIndex }`, where `user` is whatever you passed to `setUserContext()`. It runs on every render, so keep it fast.

### Jump to another step

`nextStep` says where Next leads. Give the steps you jump to an `id`:

```js
steps: [
    {
        target: '#plan',
        content: 'Choose a plan.',
        interactive: true,
        nextStep: () => (document.querySelector('#plan').value === 'team' ? 'invite' : 'finish'),
    },
    { id: 'invite', target: '#invite', content: 'Invite your team.' },
    { id: 'finish', content: 'You are all set.' },
]
```

`nextStep` is a step `id`, an index, or a function returning one. `null` finishes the tour and `undefined` continues with the following step. Previous always leads back along the path the user took.

The step counter counts all steps that `showIf` leaves in, including those a jump passes over. Set `showStepNumbers: false` if that would confuse people.

## Saved progress

With `persist` the tour remembers where the user was. `start()` then continues at the saved step.

```js
const tour = new GuideMeFast({
    id: 'onboarding',
    persist: { once: true, version: 2 },
    steps,
});
await tour.start();
```

`persist: true` uses the defaults:

| Option | Default | Description |
| --- | --- | --- |
| `key` | `guidemefast:<tour id>` | Storage key. Give each tour its own `id`. |
| `storage` | `localStorage` | Anything with `getItem`, `setItem` and `removeItem`. |
| `once` | `false` | `start()` does nothing after the user has finished or dismissed the tour. |
| `version` | | Raise it after changing the tour. Progress of other versions is ignored. |

`start()` resolves to `false` when there was nothing to show, for instance because a `once` tour has already been seen. Closing the tour from code with `stop()` or `destroy()` keeps the progress, so a component that unmounts does not end the tour for good.

```js
tour.getSavedState(); // { status: 'active' | 'completed' | 'dismissed', stepIndex, stepId, version } or null
await tour.restart(); // forget the progress and start over, for a "Show the tour again" button
tour.reset();         // only forget the progress
```

If storage is blocked or full, the tour still works. It just does not remember anything.

## Tours across pages

Give a step the `url` it lives on. The tour goes there by itself. Create the same tour on every page involved and call `resume()`:

```js
const tour = new GuideMeFast({
    id: 'setup',
    steps: [
        { url: '/projects', target: '#new-project', content: 'Projects live here.' },
        { url: '/settings', target: '#billing', content: 'Billing is under Settings.' },
    ],
});

tour.resume(); // continues a tour that is under way, otherwise does nothing
document.querySelector('#help').addEventListener('click', () => tour.start());
```

- `resume()` never navigates. If the user has gone to a page that does not match the saved step, it resolves to `false` and leaves them alone.
- Progress is saved in `sessionStorage` when any step has a `url`, so it ends with the browser tab. Set `persist` to change that.
- `/reports` also matches `/reports?page=2`. The query string and the hash are only compared when the step's `url` contains them.

### Single-page apps

Pass your router as `navigate`. The tour then keeps running, and `resume()` is only needed for full page loads:

```js
new GuideMeFast({
    id: 'setup',
    navigate: (url) => router.push(url), // may return a promise
    steps,
});
```

## Events

`onEvent` receives everything an analytics tool needs, in one callback:

```js
new GuideMeFast({
    id: 'onboarding',
    onEvent: (event) => console.log(event.type, event.stepId, event.stepDuration),
    steps,
});
```

| Type | When |
| --- | --- |
| `tour_start` | The tour opened. `resumed` is `true` when it continued from saved progress. |
| `step_view` | A step is on screen. |
| `step_leave` | The user left a step. `stepDuration` says how long they looked at it. |
| `target_missing` | The target was not found, after waiting for it. |
| `tour_complete` | The user reached the end. |
| `tour_dismiss` | The tour closed before that. `reason` says why. |

Every event has `type`, `tourId`, `stepIndex`, `stepId`, `stepNumber`, `totalSteps`, `stepDuration` and `tourDuration` (milliseconds). Give your steps an `id`, or your reports will shift when you insert one.

On a tour across pages, each page load reports its own `tour_start`, and `tourDuration` counts from there.

An error in `onEvent` is logged and does not stop the tour. For ready-made integrations, see [Analytics](analytics.md).
