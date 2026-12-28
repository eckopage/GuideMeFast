# Vue

Bindings for Vue 3: a composable and a component that renders nothing. The tour itself is drawn by the GuideMeFast engine, on top of the page.

```bash
npm install guidemefast
```

```ts
// main.ts
import 'guidemefast/styles.css';
```

## Composable

```vue
<script setup lang="ts">
import { useGuideMeFast } from 'guidemefast/vue';

const { start, isOpen, currentStep } = useGuideMeFast({
    steps: [
        { target: '#search', title: 'Search', content: 'Find anything from here.' },
        { target: '#profile', title: 'Your profile', content: 'Settings live here.' },
    ],
});
</script>

<template>
    <button @click="start()">Show me around</button>
    <p v-if="isOpen">Step {{ currentStep + 1 }}</p>
</template>
```

The argument is a config object, a ref, a computed or a getter. Changes of a reactive config are applied to a running tour, and callbacks are always the latest ones.

```ts
const { t, locale } = useI18n();

useGuideMeFast(() => ({
    locale: locale.value,
    steps: [{ target: '#search', content: t('tour.search') }],
}));
```

To highlight an element from a template ref, pass a function: `target: () => searchInput.value`.

| Returned | Type | Description |
| --- | --- | --- |
| `isOpen` | `Readonly<Ref<boolean>>` | Whether the tour is on screen. |
| `currentStep` | `Readonly<Ref<number>>` | Index of the visible step. |
| `start(stepIndex?)` | `Promise<boolean>` | Start at a step, at the saved one or at the beginning. `false` when there is nothing to show. |
| `resume()` | `Promise<boolean>` | Continue a multi-page tour after a page load. |
| `restart()` | `Promise<boolean>` | Forget the saved progress and start over. |
| `next()`, `prev()` | `Promise<void>` | Move between steps. |
| `goToStep(step)` | `Promise<void>` | Jump to a step by index or `id`. |
| `close()` | `void` | Close the tour. |
| `tour` | `EnhancedGuideMeFast` | The underlying engine. |

Destructure the result, as above, so that the refs are unwrapped in the template. The tour closes when the component is unmounted or the surrounding effect scope stops.

## Component

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { GuideMeFast } from 'guidemefast/vue';
import type { TourCloseReason, TourConfig } from 'guidemefast/vue';

const open = ref(false);
const config: TourConfig = {
    steps: [{ target: '#search', title: 'Search', content: 'Find anything from here.' }],
};
const onClose = (reason: TourCloseReason) => console.log(reason);
</script>

<template>
    <button @click="open = true">Show me around</button>
    <GuideMeFast v-model:open="open" :config="config" @close="onClose" />
</template>
```

| Prop | Type | Description |
| --- | --- | --- |
| `config` | `TourConfig` | Required. |
| `open` | `boolean` | Whether the tour is shown. Use `v-model:open`. |
| `startAt` | `number` | Step to open at. Default: the saved step, or the first one. |

| Event | Payload | Description |
| --- | --- | --- |
| `update:open` | `boolean` | Keeps `v-model:open` in sync. |
| `close` | `TourCloseReason` | The tour closed itself. Not emitted when you set `open` to `false`. |

## Multi-page tours with Vue Router

Put the tour in a component that stays mounted, such as `App.vue`:

```ts
import { onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useGuideMeFast } from 'guidemefast/vue';

const router = useRouter();
const { resume } = useGuideMeFast({
    id: 'welcome',
    navigate: async (url) => {
        await router.push(url);
    },
    steps: [
        { url: '/', target: '#menu', content: 'Start here.' },
        { url: '/reports', target: '#export', content: 'Export your data.' },
    ],
});
onMounted(() => resume());
```

`resume()` continues the tour if the user reloads the page.

## SSR

Importing and calling the composable is safe on the server; the tour only opens in the browser. Start it in `onMounted` or in an event handler, when its targets exist.
