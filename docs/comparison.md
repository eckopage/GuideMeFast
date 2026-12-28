# Comparison with other tour libraries

How GuideMeFast compares with Driver.js, Shepherd.js, Intro.js and React Joyride. All four are established projects, and for some needs they are the better choice: see [When to choose something else](#when-to-choose-something-else).

**Checked on 2026-12-28** against each project's own documentation, repository and published npm package: Driver.js 1.14.0, Shepherd.js 16.0.0, Intro.js 8.8.0, React Joyride 3.2.0 and GuideMeFast 5.1. We maintain GuideMeFast, so read this page with that in mind and follow the links. "Not documented" means that we did not find it in the project's documentation, not that it is impossible.

Something wrong or out of date? Please [open an issue](https://github.com/eckopage/GuideMeFast/issues) and we will correct it.

## Project

| | GuideMeFast | Driver.js | Shepherd.js | Intro.js | React Joyride |
| --- | --- | --- | --- | --- | --- |
| License | [MIT](https://github.com/eckopage/GuideMeFast/blob/main/LICENSE) | [MIT](https://github.com/nilbuild/driver.js/blob/master/license) | [AGPL-3.0 or commercial](https://docs.shepherdjs.dev/guides/license/) | [AGPL-3.0 or commercial](https://introjs.com/docs/getting-started/license) | [MIT](https://github.com/gilbarbara/react-joyride/blob/main/LICENSE) |
| Closed-source commercial use | Free | Free | [Paid license, one-time, from $50](https://www.shepherdjs.dev/pricing) | [Paid license, one-time, from $9.99](https://introjs.com/pricing) | Free |
| Last release | 5.1 | 1.14.0, 2026-11-13 | 16.0.0, 2026-11-11 | 8.8.0, 2026-12-22 | 3.2.0, 2026-07-09 |
| GitHub stars | Few: a young project | [27,400](https://github.com/nilbuild/driver.js) | [13,900](https://github.com/shipshapecode/shepherd) | [23,500](https://github.com/usablica/intro.js) | [7,900](https://github.com/gilbarbara/react-joyride) |
| npm downloads per week | Few | [4.1 million](https://www.npmjs.com/package/driver.js) | [630,000](https://www.npmjs.com/package/shepherd.js) | [190,000](https://www.npmjs.com/package/intro.js) | [1.9 million](https://www.npmjs.com/package/react-joyride) |
| Runtime dependencies | None | None | None | None | [10, plus React](https://github.com/gilbarbara/react-joyride/blob/main/package.json) |
| JS + CSS, gzipped | 14.8 KB | 16.7 KB | 11.6 KB | 29.3 KB | 25.2 KB without React |

The license rows repeat what the projects say about themselves and are not legal advice. Read the license, and ask the project or a lawyer if you are unsure. Both dual-licensed projects are free for open-source and non-commercial projects.

Stars are rounded. Downloads are for 2026-12-21 to 2026-12-27 and include automated installs.

### How we measured size

`gzip -9` of the files published on npm, with 1 KB = 1024 bytes. The number is the core tour with its default stylesheet; optional modules are not included.

| Library | Files | JS | CSS |
| --- | --- | --- | --- |
| GuideMeFast 5.1 | `dist/guidemefast.min.js` (styles included) | 14.8 KB | |
| Driver.js 1.14.0 | `dist/driver.js.iife.js`, `dist/driver.css` | 14.8 KB | 1.9 KB |
| Shepherd.js 16.0.0 | `dist/js/shepherd.mjs`, `dist/css/shepherd.css` | 10.6 KB | 1.0 KB |
| Intro.js 8.8.0 | `minified/intro.min.js`, `minified/introjs.min.css` | 27.2 KB | 2.1 KB |
| React Joyride 3.2.0 | `dist/index.mjs`, bundled with its dependencies and minified with Rollup and Terser, without `react` and `react-dom` | 25.2 KB | |

A bundler can produce slightly different numbers. If your app already uses one of React Joyride's dependencies, such as Floating UI, it adds less. The [headless build of Driver.js](https://driverjs.com/docs/headless-tours) is 5.8 KB.

## Features

| | GuideMeFast | Driver.js | Shepherd.js | Intro.js | React Joyride |
| --- | --- | --- | --- | --- | --- |
| Frameworks | Any. Bindings for React, Material-UI, Vue 3, Svelte and Angular 16+ | Any. [Recipes for React, Vue and Next.js](https://driverjs.com/docs/react-and-vue) | Any. [Wrappers for React, Vue, Angular and Ember](https://docs.shepherdjs.dev/guides/install/) | Any. [Wrappers for React, Ember, Rails, WordPress and more](https://introjs.com/docs/wrappers/react) | React 16.8 to 19 only |
| TypeScript types | Yes | Yes | Yes | Yes | Yes |
| Keyboard | Arrows, Enter, Space, Esc; configurable | [Arrows, Esc](https://driverjs.com/docs/configuration) | [Arrows, Esc](https://docs.shepherdjs.dev/guides/usage/) | [Arrows, Enter, Esc](https://introjs.com/docs/tour/options) | [Tab, Esc](https://react-joyride.com/docs/accessibility) |
| Focus | Kept in the tour, then restored | [Moved to the popover, the element or nowhere](https://driverjs.com/docs/configuration), then restored | [Kept in the step and its target](https://github.com/shipshapecode/shepherd/blob/main/shepherd.js/src/components/shepherd-element.ts), then restored | Moved to the Next button. A focus trap is not documented | [Kept in the tooltip, then restored](https://react-joyride.com/docs/accessibility); can be turned off |
| Screen readers | Modal dialog, live announcements | Dialog, [live announcements](https://github.com/nilbuild/driver.js/blob/master/packages/driver/src/popover/live-region.ts) | [Labeled dialog](https://docs.shepherdjs.dev/guides/usage/) | Labeled dialog | [Modal alert dialog](https://react-joyride.com/docs/accessibility) |
| Right-to-left | Yes, automatic | Not documented | [Placement follows the page direction](https://docs.shepherdjs.dev/api/step/interfaces/stepoptionsposition/) | [Yes, with an extra stylesheet](https://introjs.com/docs/tour/examples/rtl) | Not documented |
| Bundled languages | 8 | None; you set the texts | None; you set the texts | [13, detected from the browser](https://github.com/usablica/intro.js#readme) | None; you set the texts |
| Waiting for late elements | Yes | [Yes](https://driverjs.com/docs/interactive-tours) | [Yes](https://docs.shepherdjs.dev/guides/usage/) | [Async callbacks](https://introjs.com/docs/tour/examples/async-await) | [Yes, 1 second by default](https://react-joyride.com/docs/recipes) |
| Tours across pages | Built in: a `url` per step, saved progress | [Recipe](https://driverjs.com/docs/multi-page-tours); you save the progress | Not documented | Not documented | [Recipe for client-side routes](https://react-joyride.com/docs/recipes) |
| Resume or show once | Built in | [Recipe](https://driverjs.com/docs/resume-a-tour) | Not documented | [Show once: a checkbox and a cookie](https://introjs.com/docs/tour/examples/dont-show-again) | [Recipe](https://react-joyride.com/docs/recipes) |
| Using the highlighted element | Opt-in per step | Yes, by default | [Yes, by default](https://docs.shepherdjs.dev/guides/usage/) | [Yes, by default](https://introjs.com/docs/tour/options) | [Yes, by default](https://react-joyride.com/docs/accessibility) |
| Continue on a user action | Yes | [Yes, with feedback on wrong actions](https://driverjs.com/docs/action-driven-tours) | [Yes](https://docs.shepherdjs.dev/guides/usage/) | Through the API | Through the API |
| Conditional steps | `showIf` | [Skip steps without an element](https://driverjs.com/docs/interactive-tours) | [`showOn`, skip steps without an element](https://docs.shepherdjs.dev/guides/usage/) | Through the API | Through the API |
| Branching | `nextStep`, API | [API](https://driverjs.com/docs/api) | [Button actions, API](https://docs.shepherdjs.dev/guides/usage/) | API | [API](https://react-joyride.com/docs/hook) |
| Hints (beacons) | Add-on module | [Add-on module](https://driverjs.com/docs/hints) | Not documented | [Yes](https://introjs.com/docs/hints) | [Beacons that open a tour step](https://react-joyride.com/docs/how-it-works) |
| Onboarding checklist | Add-on module | [Add-on module](https://driverjs.com/docs/checklists) | Not documented | Not documented | Not documented |
| Analytics | One event callback with time per step; add-on module for common tools | [Hooks with the reason a tour ended](https://driverjs.com/docs/track-tour-analytics) | [Events](https://docs.shepherdjs.dev/guides/analytics/) | [Event listener, guides for three tools](https://github.com/usablica/intro.js/blob/master/docs/analytics.md) | [Event callback](https://react-joyride.com/docs/events) |
| Custom rendering | Your own tooltip template; the overlay stays | [Fully headless build](https://driverjs.com/docs/headless-tours), or change the popover in a hook | HTML content, custom buttons, [your own CSS](https://docs.shepherdjs.dev/guides/styling/) | HTML content, [themes](https://github.com/usablica/intro.js/blob/master/docs/theme-usage.md) | [Your own React components](https://react-joyride.com/docs/custom-components) |
| Visual builder | Yes, for development | Not documented | Not documented | Not documented | Not documented |
| Checking selectors in CI | [Test helper](testing.md) and `guidemefast check` | Not documented | Not documented; a [JSON Schema](https://github.com/shipshapecode/shepherd/tree/main/shepherd.js) validates tours written as data | Not documented | Not documented |
| Internet Explorer 11 | Separate ES5 bundle. Best effort: tested by emulation, not in a real IE 11 | Not documented | [Last 2 versions of current browsers](https://github.com/shipshapecode/shepherd#readme) | Not documented | Not documented |

"Through the API" means that the library has no option for it, but you can build it with its methods and callbacks.

## When to choose something else

**[Driver.js](https://driverjs.com)** has a far larger community and covers much of the same ground under the same license, hints and checklists included. Choose it if you want a fully headless engine, tours that leave the rest of the page usable, or more control over what users may click during a step.

**[Shepherd.js](https://docs.shepherdjs.dev)** is the smallest full library in this comparison and gives fine control over each step: any set of buttons, several highlighted elements at once, a confirmation before a tour is canceled, and tours without an overlay. Choose it if you need these and its license suits you, or if you want paid support.

**[Intro.js](https://introjs.com)** has been around since 2013, bundles more languages than we do, and lets you write a whole tour as `data-intro` attributes. Choose it if you like that style, want its ready-made themes, or want paid support.

**[React Joyride](https://react-joyride.com)** is made for React. Steps can contain React components, and you can replace each part of the interface with your own component. In GuideMeFast, step content is an HTML string. Choose React Joyride if your tours are made of components.

If you want to build tours without code, or need user segments and dashboards, look at a hosted onboarding product instead of a library.

### What GuideMeFast lacks

- A large community. It is a young project: there are fewer answers to find online and fewer people have tried it in unusual setups.
- Tours that do not block the page. The rest of the page is always covered while a tour runs.
- More than one highlighted element per step.
- React, Vue or Svelte components as step content.
- A way to ask for confirmation before a tour closes.
- Paid support.

## When GuideMeFast fits well

- You want an MIT license, no runtime dependencies, and one library for several frameworks.
- Your tours cross pages, have to resume after a reload, or differ per user.
- You need several languages or right-to-left layouts without extra work.
- You want your CI to tell you when a tour's selector no longer matches.

## Moving over

- [Migrating from Intro.js](migrating-from-introjs.md)
- [Migrating from Shepherd.js](migrating-from-shepherd.md)

## Also worth a look

- [Reactour](https://github.com/elrumordelaluz/reactour) (MIT, React). Latest release of `@reactour/tour`: 3.8.0, May 2025.
- [NextStep](https://github.com/enszrlu/NextStep) (MIT, Next.js and React, uses Motion for animation). Latest release: 2.3.0, July 2026.

We have not compared these two in detail.

Product names belong to their owners. None of these projects is affiliated with GuideMeFast or has endorsed this page.
