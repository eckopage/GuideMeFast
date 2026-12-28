# Hints

Pulsing beacons that sit on your interface and explain one thing each when clicked. Unlike a [tour](../README.md), hints do not block the page: users open them when they are curious.

- [Usage](#usage)
- [Hint](#hint)
- [Options](#options)
- [Methods](#methods)
- [Styling](#styling)
- [Accessibility](#accessibility)

## Usage

```js
import { GuideMeFastHints } from 'guidemefast/hints';
import 'guidemefast/hints.css';

const hints = new GuideMeFastHints({
    id: 'spring-release',
    persist: true,
    hints: [
        {
            id: 'export',
            target: '#export',
            title: 'New: PDF export',
            content: 'Reports can now be exported as <strong>PDF</strong>.',
            action: { label: 'Try it', onClick: () => openExportDialog() },
        },
        { id: 'filters', target: '#filters', content: 'Combine filters here.', position: 'right' },
    ],
});

hints.show();
```

`hints.css` works on its own: `styles.css` is only needed for tours.

With a script tag, load the add-on after the main bundle. It injects its styles itself and also contains the [checklist](checklist.md):

```html
<script src="https://unpkg.com/guidemefast@5/dist/guidemefast.min.js"></script>
<script src="https://unpkg.com/guidemefast@5/dist/guidemefast-extras.min.js"></script>
<script>
    const hints = new GuideMeFastExtras.GuideMeFastHints({
        hints: [{ target: '#export', content: 'Reports can now be exported as PDF.' }],
    });
    hints.show();
</script>
```

Beacons follow scrolling, resizing and layout changes. A beacon is hidden while its target is missing or invisible and appears as soon as the target does, so hints can be created before the page is complete.

## Hint

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `target` | `string \| Element \| () => Element \| null` | required | Element to attach the beacon to |
| `content` | `string` | required | HTML. Never pass unsanitized user input |
| `id` | `string` | the index | Used by the methods and by saved state. Set it when you use `persist` |
| `title` | `string` | | Plain text |
| `position` | `'top-left' \| 'top' \| 'top-right' \| 'right' \| 'bottom-right' \| 'bottom' \| 'bottom-left' \| 'left' \| 'center'` | `'top-right'` | Where the beacon sits on the target. Mirrored in right-to-left layouts |
| `placement` | `'top' \| 'bottom' \| 'left' \| 'right' \| 'center' \| 'auto'` | away from the target | Preferred side of the popover. Another side is used when there is no room |
| `showIf` | `() => boolean` | | Leave the hint out when it returns `false`. Runs on every layout change, so keep it fast |
| `action` | `{ label: string; onClick: () => void }` | | Extra button. It closes the popover; call `dismiss()` yourself if the hint is no longer needed |

## Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `hints` | `Hint[]` | required | |
| `id` | `string` | `'default'` | Name of this set of hints, used for saved state |
| `persist` | `boolean \| { key?, storage? }` | `false` | Remember dismissed hints. The default storage is `localStorage`, the default key `guidemefast:hints:<id>` |
| `theme` | `'light' \| 'dark' \| 'auto' \| 'material'` | `'light'` | |
| `locale` | `string` | `'en'` | `en`, `pl`, `de`, `fr`, `es`, `it`, `pt` or `ar` |
| `texts` | `{ gotIt?, label? }` | | `gotIt` dismisses the hint; `label` is the beacon's accessible name, followed by the title |
| `dir` | `'ltr' \| 'rtl' \| 'auto'` | `'auto'` | `auto` follows `<html dir>`, then the locale |
| `zIndex` | `number` | `9000` | Below a running tour. Lower it to keep beacons under your own dialogs |
| `className` | `string` | | Added to the root element |
| `cssVariables` | `Record<string, string>` | | For example `{ '--gmf-primary': '#e11d48' }` |
| `onOpen` | `(hint, index) => void` | | |
| `onDismiss` | `(hint, index) => void` | | |

## Methods

| Method | Description |
| --- | --- |
| `show()` | Show a beacon for every hint that has not been dismissed |
| `hide()` | Remove all beacons |
| `open(indexOrId)` | Open a hint, scrolling to it if needed. The focus stays where it is |
| `close()` | Close the open popover |
| `dismiss(indexOrId)` | Remove a hint until `reset()` |
| `reset()` | Bring dismissed hints back and clear the saved state |
| `refresh()` | Recalculate positions, visibility and page direction now |
| `destroy()` | Remove everything, including listeners. `show()` works again afterwards |

## Styling

Override the CSS variables on `.guidemefast-hints` or pass `cssVariables`. The names are the same as for tours: `--gmf-primary`, `--gmf-surface`, `--gmf-text`, `--gmf-radius`, `--gmf-font` and so on.

## Accessibility

- Beacons are real buttons with an accessible name and `aria-expanded`. On touch screens they are 44px large.
- Opening a hint moves the focus into a non-modal dialog. Escape closes it and returns the focus to the beacon; clicking or tabbing elsewhere closes it too.
- Beacons that are scrolled out of view stay in the tab order and scroll into view when focused.
- The pulse stops with `prefers-reduced-motion`.

The module can be imported during server-side rendering. Call `show()` in the browser.
