# Browser support

| Browser | Versions | Systems | Build |
| --- | --- | --- | --- |
| Chrome, Edge | 80+ | Windows, macOS, Linux, Android | all |
| Opera | 67+ | Windows, macOS, Linux | all |
| Firefox | 78+ | Windows, macOS, Linux | all |
| Safari | 14+ | macOS, iOS, iPadOS | all |
| Internet Explorer | 11, best effort | Windows | `guidemefast.legacy.min.js` only |

On iOS and iPadOS, other browsers normally use Safari's engine, so the Safari row applies to them.

## What is tested

Every pull request runs the end-to-end tests with Playwright:

| System | Browsers |
| --- | --- |
| Linux | Chromium, Firefox, an emulated Pixel (Chromium) |
| macOS | WebKit, the engine of Safari, an emulated iPhone (WebKit), Firefox |
| Windows | Microsoft Edge, Google Chrome |

Emulated phones have the right viewport, touch events and user agent, but they are not physical devices. The tests use the current engines, not the oldest versions in the table: those minimums follow from the syntax and APIs the bundles use.

## Newer features that degrade gracefully

| Feature | Without it |
| --- | --- |
| `ResizeObserver` | The spotlight follows scrolling and window resizing, but not a target that changes size by itself. Call `tour.refresh()`. |
| `visualViewport` | The tooltip is placed in the layout viewport, so pinch zoom or an on-screen keyboard may cover it. |
| `clip-path` | During `interactive` and `advanceOn` steps, the whole page accepts clicks, not only the target. |
| `backdrop-filter` | The backdrop is dimmed but not blurred. |
| `prefers-reduced-motion`, `forced-colors`, `prefers-color-scheme` | The default motion, colors and light theme are used. |
| `localStorage` blocked or full | The tour works, but does not remember its progress. |

## Internet Explorer 11

Microsoft ended support for the Internet Explorer 11 desktop application on most versions of Windows 10 in June 2022. Edge's IE mode uses the same engine, so what applies to IE 11 applies there too.

**This support is best effort.** The legacy bundle is tested by emulation, not in the real browser:

- a script checks that the bundle is valid ES5, does not call built-in methods IE lacks, and has a fallback for every CSS declaration IE ignores,
- the end-to-end tests run full tours in Chromium after removing the JavaScript APIs and the CSS that IE 11 does not have.

Neither can reveal IE's own layout and rendering bugs. Try your tours in IE 11 or IE mode before you rely on them, and please [report](https://github.com/eckopage/GuideMeFast/issues) what you find.

### Use

```html
<script src="https://unpkg.com/guidemefast/dist/guidemefast.legacy.min.js"></script>
<script>
    var tour = new GuideMeFast({
        steps: [
            { target: '#export', title: 'Export', content: 'Download the report.' }
        ]
    });
    tour.start();
</script>
```

The bundle has the same API as `guidemefast.min.js` and also works in current browsers. It is about 5 KB larger (gzipped), so load it only where you need it. Your own code must be ES5 as well: no arrow functions, `const` or template literals. See [`examples/legacy.html`](../examples/legacy.html) for a complete page.

- Load the legacy bundle instead of the regular one, not next to it.
- Do not link `styles.css`. The bundle injects its own stylesheet, but not when the page already links a stylesheet whose URL contains `guidemefast`.
- Put `<!doctype html>` first and avoid compatibility view, which switches to the engine of an older version. `<meta http-equiv="X-UA-Compatible" content="IE=edge">` helps.

### What it adds to the page

Missing standard methods are added to the built-in objects: `Object.assign`, `Number.isInteger`, `Element.matches`, `Element.closest`, `Node.contains`, `NodeList.forEach` and, for SVG elements, `scrollIntoView`. Three existing methods are extended with the standard arguments that IE ignores: `classList.toggle(name, force)`, `focus({ preventScroll })` and `scrollIntoView({ block: 'center' })`. Browsers that support them keep their own versions.

`Promise`, `Map` and `URL` stay inside the bundle. Methods such as `tour.start()` return a promise with `then`, `catch` and `finally`, but the page does not get a global `Promise`.

### Limits in Internet Explorer 11

- **Theming.** IE has no CSS custom properties. `theme` and `backdropOpacity` work, and so do these `cssVariables`: `--gmf-primary`, `--gmf-primary-hover`, `--gmf-primary-contrast`, `--gmf-surface`, `--gmf-text`, `--gmf-text-muted`, `--gmf-radius`, `--gmf-button-radius`, `--gmf-backdrop-color` and `--gmf-highlight-ring`. Others are ignored, as are variables set in your own stylesheet. Use `customStyles` or regular CSS rules instead. `theme: 'auto'` is always light.
- **Interactive steps.** The whole page accepts clicks while such a step is open, and `closeOnClickOutside` has no effect on it.
- **Scrolling** to a target jumps instead of gliding.
- **Custom templates.** Return a string or a new element from `renderTooltip` every time. IE empties an element that is removed through `innerHTML`, so a reused one would come back blank.
- **AI helpers** need `onAIRequest`. `customEndpoint` uses `fetch`, which IE does not have.
- **Only the core tour** is available. The React, Material-UI, Vue, Svelte and Angular bindings, hints, checklists, analytics and the builder are not.
