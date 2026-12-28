# Analytics

Adapters that send tour events to Google Analytics 4, PostHog, Segment or Plausible. Each one returns a handler for `onEvent`. They contain no SDK, and do nothing while the tool is not on the page (not loaded yet, blocked, no consent).

```js
import GuideMeFast from 'guidemefast/vanilla';
import { toGA4 } from 'guidemefast/analytics';

const tour = new GuideMeFast({
    id: 'welcome', // sent as `tour_id`
    onEvent: toGA4(),
    steps: [{ id: 'search', target: '#search', content: 'Find anything from here.' }],
});
```

It is the same in React, Vue, Svelte and Angular: set `onEvent` in the config.

## Adapters

| Function | Sends to | Default |
| --- | --- | --- |
| `toGA4(gtag?, options?)` | `gtag('event', name, params)` | `window.gtag` |
| `toPostHog(posthog?, options?)` | `posthog.capture(name, properties)` | `window.posthog` |
| `toSegment(analytics?, options?)` | `analytics.track(name, properties)` | `window.analytics` |
| `toPlausible(plausible?, options?)` | `plausible(name, { props, interactive: false })` | `window.plausible` |
| `combine(...handlers)` | Several handlers | |

Leave the first argument out when the tool is installed with a script snippet: the snippet replaces its placeholder on `window` once it has loaded. Pass the client when you import it from npm:

```js
import posthog from 'posthog-js';
import { combine, toGA4, toPostHog } from 'guidemefast/analytics';

const onEvent = combine(toGA4(), toPostHog(posthog), (event) => console.log(event));
```

A handler that throws does not stop the others, or the tour. `combine` skips falsy values: `combine(hasConsent && toGA4())`.

## Events

| Tour event | GA4 | PostHog | Segment, Plausible |
| --- | --- | --- | --- |
| `tour_start` | `tutorial_begin` | `product_tour:tour_start` | Tour Started |
| `tour_start`, continued | `tour_resume` | `product_tour:tour_resume` | Tour Resumed |
| `step_view` | `tour_step_view` | `product_tour:step_view` | Tour Step Viewed |
| `step_leave` | `tour_step_leave` | `product_tour:step_leave` | Tour Step Left |
| `target_missing` | `tour_target_missing` | `product_tour:target_missing` | Tour Target Missing |
| `tour_complete` | `tutorial_complete` | `product_tour:tour_complete` | Tour Completed |
| `tour_dismiss` | `tour_dismiss` | `product_tour:tour_dismiss` | Tour Dismissed |

A tour that continues from saved progress is reported separately. Otherwise a multi-page tour would count as started once per page.

| Parameter | Description |
| --- | --- |
| `tour_id`, `step_id` | The `id` of the tour and of the step, when set. |
| `step_index` | Index in `steps`, from 0. |
| `step_number`, `total_steps` | Position among the visible steps, from 1. |
| `step_duration_ms`, `tour_duration_ms` | Time on the step and in the tour. |
| `close_reason` | Why the tour was dismissed: `skip`, `close`, `escape`, `backdrop`, `missing` or `api`. |

In GA4, register the parameters you want to report on as custom dimensions or metrics. In Plausible, add a goal for each event.

## Options

| Option | Description |
| --- | --- |
| `names` | Rename events, or leave them out with `false`. Keys are the tour events above and `tour_resume`. |
| `params` | Extra parameters: an object, or a function of the event. |

```js
toGA4(undefined, {
    names: { step_view: 'onboarding_step', step_leave: false },
    params: (event) => ({ plan: 'pro', is_last_step: event.stepNumber === event.totalSteps }),
});
```

## Other tools

`onEvent` is a plain function, so any tool works. For Google Tag Manager:

```js
const onEvent = (event) => {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: event.type, tour_id: event.tourId, step_id: event.stepId });
};
```
