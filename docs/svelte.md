# Svelte

A store and an action for Svelte 3, 4 and 5. The module is plain JavaScript and does not import Svelte.

```bash
npm install guidemefast
```

## Store

`createTour(config)` returns a readable store with the state of the tour, plus the methods to control it.

```svelte
<script>
    import { onDestroy } from 'svelte';
    import { createTour } from 'guidemefast/svelte';
    import 'guidemefast/styles.css';

    const tour = createTour({
        steps: [
            { target: '#search', title: 'Search', content: 'Find anything from here.' },
            { target: '#profile', title: 'Your profile', content: 'Settings live here.' },
        ],
    });
    onDestroy(tour.destroy);
</script>

<button on:click={() => tour.start()}>Show me around</button>
{#if $tour.isOpen}
    <p>Step {$tour.currentStep + 1}</p>
{/if}
```

In Svelte 5, write `onclick` instead of `on:click`.

| Member | Type | Description |
| --- | --- | --- |
| `$tour.isOpen` | `boolean` | Whether the tour is on screen. |
| `$tour.currentStep` | `number` | Index of the visible step. |
| `start(stepIndex?)` | `Promise<boolean>` | Start at a step, at the saved one or at the beginning. `false` when there is nothing to show. |
| `resume()` | `Promise<boolean>` | Continue a multi-page tour after a page load. |
| `restart()` | `Promise<boolean>` | Forget the saved progress and start over. |
| `next()`, `prev()` | `Promise<void>` | Move between steps. |
| `goToStep(step)` | `Promise<void>` | Jump to a step by index or `id`. |
| `close()` | `void` | Close the tour. |
| `update(config)` | `void` | Replace the config. Changes are applied to a running tour. |
| `destroy()` | `void` | Close the tour for good. Call it when the component goes away. |
| `tour` | `EnhancedGuideMeFast` | The underlying engine. |

Call `update()` when the config depends on reactive values:

```svelte
<script>
    // Svelte 3 and 4
    $: tour.update({ locale: $locale, steps });
</script>
```

```svelte
<script>
    // Svelte 5
    $effect(() => tour.update({ locale, steps }));
</script>
```

## Action

`use:tour` ties a tour to an element: it follows `open` and `config`, and cleans up by itself. The element is not highlighted; steps choose their own targets.

```svelte
<script>
    import { tour } from 'guidemefast/svelte';

    let open = false; // Svelte 5: let open = $state(false);
    const config = {
        steps: [{ target: '#search', title: 'Search', content: 'Find anything from here.' }],
    };
</script>

<main use:tour={{ open, config, onClose: () => (open = false) }}>
    <button on:click={() => (open = true)}>Show me around</button>
</main>
```

| Parameter | Type | Description |
| --- | --- | --- |
| `config` | `TourConfig` | Required. |
| `open` | `boolean` | Whether the tour is shown. |
| `startAt` | `number` | Step to open at. Default: the saved step, or the first one. |
| `onClose` | `(reason) => void` | The tour closed itself: set `open` to `false`. Not called when you did so. |

## Multi-page tours with SvelteKit

Put the tour in the root `+layout.svelte`, which stays mounted:

```svelte
<script>
    import { onDestroy, onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { createTour } from 'guidemefast/svelte';

    const tour = createTour({
        id: 'welcome',
        navigate: (url) => goto(url),
        steps: [
            { url: '/', target: '#menu', content: 'Start here.' },
            { url: '/reports', target: '#export', content: 'Export your data.' },
        ],
    });
    onMount(() => {
        tour.resume();
    });
    onDestroy(tour.destroy);
</script>
```

`resume()` continues the tour if the user reloads the page.

## SSR

Importing the module and calling `createTour()` is safe on the server; the tour only opens in the browser. Start it in `onMount` or in an event handler, when its targets exist.
