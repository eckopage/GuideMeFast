# GuideMeFast documentation

GuideMeFast adds product tours to web apps: it highlights an element, explains it and moves on. The engine has no dependencies and works with or without a framework.

## Start here

```bash
npm install guidemefast
```

```js
import GuideMeFast from 'guidemefast/vanilla';
import 'guidemefast/styles.css';

const tour = new GuideMeFast({
    steps: [
        { title: 'Welcome', content: 'Let us show you around.' },
        { target: '#search', title: 'Search', content: 'Find anything from here.' },
    ],
});

document.querySelector('#help').addEventListener('click', () => tour.start());
```

- The [API reference](../README.md#steps) lists every step option, [configuration option](../README.md#configuration) and [method](../README.md#instance-api).
- [Tours that keep up with a real app](tours.md) covers late elements, interactive steps, branching, saved progress and tours across pages.
- [Customizing the look](../README.md#customizing-the-look) explains themes, CSS variables and your own templates.

## Add-ons

Each one is a separate import, so you only ship what you use.

| Guide | What it is for |
| --- | --- |
| [Hints](hints.md) | Beacons that explain a feature when the user asks. |
| [Checklist](checklist.md) | A list of first tasks, each with its own tour. |
| [Visual builder](builder.md) | Pick elements and write steps on your own page. |
| [Analytics](analytics.md) | Send tour events to the tool you already use. |
| [Testing](testing.md) | Check in your tests that tours still match your app. |

## Frameworks

[React](react.md), [Vue](vue.md), [Svelte](svelte.md) and [Angular](angular.md) have their own bindings. Material-UI components are described in the [API reference](../README.md#material-ui). Everything else can use `guidemefast/vanilla`: create the tour after your component has mounted and call `destroy()` when it goes away.

## Choosing and switching

- [How GuideMeFast compares](comparison.md) with other tour libraries
- [Migrating from Intro.js](migrating-from-introjs.md)
- [Migrating from Shepherd](migrating-from-shepherd.md)
- [Browser support](browser-support.md)
