# Tour builder

A panel that opens on top of your running app. Click elements to add steps, write the texts, preview the tour and export it as JSON, JavaScript, React or HTML.

It is a tool for the people who make tours, not for visitors: load it on demand.

## Open it

### npm

```js
import 'guidemefast/styles.css'; // for the preview

if (location.search.includes('tour-builder')) {
    import('guidemefast/builder').then(({ openBuilder }) => openBuilder());
}
```

The panel brings its own styles. They live in a shadow root, so your page and the panel do not affect each other.

### CDN

```html
<script src="https://unpkg.com/guidemefast@5/dist/guidemefast.min.js"></script>
<script src="https://unpkg.com/guidemefast@5/dist/guidemefast-builder.min.js"></script>
<script>
    GuideMeFastBuilder.openBuilder();
</script>
```

The builder script is about 11 KB gzipped. It does not contain the tour engine: the preview uses `guidemefast.min.js`, so load both.

### Bookmarklet

Create a bookmark with this address to open the builder on any page:

```text
javascript:(function(){function load(n,g,f){if(window[g]){return f()}var s=document.createElement('script');s.src='https://unpkg.com/guidemefast@5/dist/'+n+'.min.js';s.onload=f;s.onerror=function(){alert('The tour builder could not be loaded')};document.head.appendChild(s)}load('guidemefast','GuideMeFast',function(){load('guidemefast-builder','GuideMeFastBuilder',function(){GuideMeFastBuilder.openBuilder()})})})()
```

A site with a strict Content Security Policy can block scripts from unpkg.com. In that case use the npm or CDN setup in a development build.

## Use it

- **Pick element** highlights what is under the pointer and shows its selector. Click to add a step; the page does not receive the click. Arrow Up selects the parent, Arrow Down goes back, Enter confirms, Escape cancels.
- **Blank** adds a step without an element. Type a CSS selector to give it one: the number of matches is updated while you type. This is also the way to work without a mouse.
- Open a step to edit its element, title, text, placement, and whether the tour continues when the user clicks the element. The arrow buttons change the order.
- A warning appears when a selector matches nothing, or more than one element.
- **Preview** plays the whole tour, **Preview from here** starts at the open step. Hooks of a step (such as `onNext`) run; the callbacks of the tour (such as `onEvent`), saved progress and navigation to a step's `url` are turned off.
- **Export** shows the code with a copy button. **Import** reads exported JSON or a plain list of steps.

The draft is kept in `sessionStorage`, also when you reload the page or close the panel. It is dropped when the `steps` you pass in change.

## API

```ts
import { openBuilder, getSelector } from 'guidemefast/builder';

const builder = openBuilder({
    steps: [{ target: '#search', title: 'Search', content: 'Find anything from here.' }],
    config: { theme: 'auto' },
    onClose: (steps) => console.log(steps),
});
```

| Option | Default | Description |
| --- | --- | --- |
| `steps` | `[]` | Steps to start from. Element targets are turned into selectors. |
| `config` | `{}` | Tour configuration for the preview. The part that can be written as JSON is exported too. |
| `persist` | `true` | Keep a draft in `sessionStorage`. |
| `container` | `document.body` | Where the panel is added. Pass an open `<dialog>` to work inside it. |
| `onChange(steps)` | | Called after every edit in the panel. |
| `onClose(steps)` | | Called when the panel closes. |

| Method | Description |
| --- | --- |
| `getSteps()` | A copy of the current steps. |
| `setSteps(steps)` | Replace the steps. Does not call `onChange`. |
| `pick()` | Start picking an element for a new step. |
| `preview()` | Play the tour. The promise resolves when the preview is closed. |
| `exportAs(format)` | The tour as `'json'`, `'js'`, `'react'` or `'html'`. |
| `close()` | Remove the panel and keep the draft. |

One builder can be open at a time: opening another closes the first. `openBuilder()` needs a browser, but the module is safe to import during server-side rendering.

Functions, such as `showIf` or a `title` that depends on the language, stay in `getSteps()` and work in the preview. They cannot be exported or kept in a draft; the Export tab tells you when something was left out.

> Step texts are HTML. Preview and import only tours from people you trust.

## Selectors

`getSelector(element)` returns a short selector that matches only that element. It tries, in this order:

1. `data-tour`, `data-testid`, `data-test` or `data-cy`
2. the `id`
3. `name` or `aria-label` of form controls and buttons
4. classes that describe the element, not its state or style
5. a path from the nearest ancestor that has one of these, such as `#orders > li:nth-of-type(2)`

Ids and classes that look generated (`:r1:`, `css-1ab2c3`, hashes) are skipped because they change between builds. For selectors that survive a redesign, add `data-tour` attributes to the elements your tours use:

```html
<button data-tour="new-report">New report</button>
```

Selectors cannot reach into a shadow tree or an iframe. The builder picks the component or the frame as a whole.
