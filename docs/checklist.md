# Checklist

An onboarding checklist with saved progress. Items can start a [tour](../README.md), open a link or run your code.

- [Usage](#usage)
- [Items](#items)
- [Options](#options)
- [Methods](#methods)
- [Styling](#styling)
- [Accessibility](#accessibility)

## Usage

```js
import { GuideMeFastChecklist } from 'guidemefast/checklist';
import 'guidemefast/checklist.css';
import 'guidemefast/styles.css'; // only if items have tours

const checklist = new GuideMeFastChecklist({
    title: 'Getting started',
    description: 'Set up your workspace in a few minutes.',
    items: [
        {
            id: 'tour',
            title: 'Take the tour',
            tour: { steps: [{ target: '#search', title: 'Search', content: 'Find anything from here.' }] },
        },
        { id: 'invite', title: 'Invite your team', onClick: () => openInviteDialog(), completeOn: 'manual' },
        { id: 'docs', title: 'Read the guide', href: '/docs' },
    ],
    onComplete: () => console.log('Ready to go'),
});

checklist.mount();

// When the invitation has really been sent:
checklist.complete('invite');
```

By default the checklist floats in a corner: a launcher button with the progress, and a panel. To put it in your page instead, set `container`:

```js
new GuideMeFastChecklist({ container: '#onboarding', items }).mount();
```

With a script tag, load the add-on after the main bundle, which it needs for the tours. It injects its styles itself and also contains the [hints](hints.md):

```html
<script src="https://unpkg.com/guidemefast@5/dist/guidemefast.min.js"></script>
<script src="https://unpkg.com/guidemefast@5/dist/guidemefast-extras.min.js"></script>
<script>
    const checklist = new GuideMeFastExtras.GuideMeFastChecklist({
        items: [{ id: 'docs', title: 'Read the guide', href: '/docs' }],
    });
    checklist.mount();
</script>
```

## Items

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `string` | required | Used by the methods and by saved progress |
| `title` | `string` | required | Plain text |
| `description` | `string` | | Plain text |
| `tour` | `TourConfig` or a tour instance | | Tour to start when the item is clicked |
| `href` | `string` | | Render the item as a link. Ignored when the item has a `tour` |
| `onClick` | `() => void` | | |
| `completeOn` | `'click' \| 'tour' \| 'manual'` | `'tour'` with a tour, else `'click'` | What ticks the item off. `manual` leaves it to `complete()` |

The checklist hides while one of its tours is running. The item is ticked off when the tour is finished, not when it is skipped or closed. Your own `onStart`, `onComplete` and `onClose` callbacks still run. If you pass a tour instance, the item is also ticked off when you start that tour from somewhere else.

Tours given as a config that span several pages (steps with a `url`) are continued by `mount()`, so mount the checklist on every page of the tour. For a tour instance, call its `resume()` yourself.

## Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `items` | `ChecklistItem[]` | required | |
| `id` | `string` | `'default'` | Name of the checklist, used for saved progress |
| `title` | `string` | "Getting started" | Plain text |
| `description` | `string` | | Plain text |
| `container` | `string \| Element` | | Render inline in this element |
| `position` | `'bottom-right' \| 'bottom-left'` | `'bottom-right'` | Corner of the floating checklist. Mirrored in right-to-left layouts |
| `open` | `boolean` | `false` | Start with the floating panel open |
| `dismissible` | `boolean` | `true` | Offer a button that removes the checklist until `reset()` |
| `persist` | `boolean \| { key?, storage? }` | `true` | Remember progress. The default storage is `localStorage`, the default key `guidemefast:checklist:<id>` |
| `theme` | `'light' \| 'dark' \| 'auto' \| 'material'` | `'light'` | |
| `locale` | `string` | `'en'` | `en`, `pl`, `de`, `fr`, `es`, `it`, `pt` or `ar` |
| `texts` | `{ title?, progress?, allDone?, done?, close?, dismiss? }` | | `progress` may contain `{current}` and `{total}` |
| `dir` | `'ltr' \| 'rtl' \| 'auto'` | `'auto'` | `auto` follows `<html dir>`, then the locale |
| `zIndex` | `number` | `9001` | Floating checklist only |
| `className` | `string` | | Added to the root element |
| `cssVariables` | `Record<string, string>` | | For example `{ '--gmf-primary': '#e11d48' }` |
| `onItemClick` | `(item) => void` | | |
| `onItemComplete` | `(item) => void` | | |
| `onComplete` | `() => void` | | The last open item was completed |
| `onDismiss` | `() => void` | | |

## Methods

| Method | Description |
| --- | --- |
| `mount()` | Add the checklist to the page, unless the user has dismissed it |
| `open()`, `close()` | Open or collapse the floating panel |
| `complete(id)`, `uncomplete(id)` | Tick an item off, or undo it |
| `isComplete(id)` | |
| `getProgress()` | `{ completed, total }` |
| `reset()` | Clear all progress and bring a dismissed checklist back |
| `destroy()` | Remove the checklist and detach it from its tours. Progress is kept |

## Styling

Override the CSS variables on `.guidemefast-checklist` or pass `cssVariables`. The names are the same as for tours: `--gmf-primary`, `--gmf-surface`, `--gmf-text`, `--gmf-radius`, `--gmf-font` and so on.

## Accessibility

- The launcher is a button with `aria-expanded`; Escape collapses the panel and returns the focus to it.
- Progress is exposed as a progress bar and announced when it changes. Completed items are read as "Done".
- After a tour, the focus returns to the item that started it.
- Animations, including the one for the last item, are turned off with `prefers-reduced-motion`.

The module can be imported during server-side rendering. Call `mount()` in the browser.
