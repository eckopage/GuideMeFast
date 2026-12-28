# React

The main entry point contains the bindings for React 16.8 and newer. For Material-UI components, see `guidemefast/material-ui` in the [README](../README.md).

```bash
npm install guidemefast
```

## Component

```tsx
import { useState } from 'react';
import { GuideMeFast } from 'guidemefast';
import type { TourConfig } from 'guidemefast';
import 'guidemefast/styles.css';

const config: TourConfig = {
    steps: [
        { target: '#search', title: 'Search', content: 'Find anything from here.' },
        { target: '#profile', title: 'Your profile', content: 'Settings live here.' },
    ],
};

export function App() {
    const [isOpen, setIsOpen] = useState(false);
    return (
        <>
            <button onClick={() => setIsOpen(true)}>Show me around</button>
            <GuideMeFast isOpen={isOpen} config={config} onClose={() => setIsOpen(false)} />
        </>
    );
}
```

| Prop | Type | Description |
| --- | --- | --- |
| `isOpen` | `boolean` | Whether the tour is shown. |
| `config` | `TourConfig` | Changes are applied to a running tour. |
| `onClose` | `(reason) => void` | The tour closed itself: set `isOpen` to `false`. |
| `startAt` | `number` | Step to open at. Default: the saved step, or the first one. |

Keep `steps` outside the component or in `useMemo`: a new array of new steps on every render makes the running tour render again too. Callbacks may be inline; the latest one is always used.

## Hooks

`useGuideMeFast(config)` keeps the `isOpen` state for you:

```tsx
const { startTour, endTour, isOpen, TourComponent } = useGuideMeFast(config);

return (
    <>
        <button onClick={startTour}>Show me around</button>
        {TourComponent}
    </>
);
```

`useEnhancedGuideMeFast(config)` gives access to the engine and renders nothing:

```tsx
const { startTour, isOpen, currentStep, next, goToStep } = useEnhancedGuideMeFast(config);

return <button onClick={() => startTour()}>{isOpen ? `Step ${currentStep + 1}` : 'Show me around'}</button>;
```

| Returned | Description |
| --- | --- |
| `startTour(stepIndex?)`, `endTour()` | Open and close the tour. |
| `resumeTour()` | Continue a multi-page tour after a page load. Resolves to `true` when it did. |
| `next()`, `prev()`, `goToStep(step)` | Move between steps. `goToStep` takes an index or a step `id`. |
| `isOpen`, `currentStep` | State of the tour. |
| `setUserContext(context)` | Data for `showIf`, `nextStep` and the AI helpers. |
| `personalizeCurrentStep()`, `generateTourFromPage(options?)` | AI helpers. |
| `tourInstance` | The underlying engine; `null` before mount and on the server. |

## Multi-page tours

Give steps a `url`. The tour saves its progress in `sessionStorage`, opens the page and waits for the target. After a full page load, `resumeTour()` continues it. It does nothing when there is no tour to continue, so call it on every page:

```tsx
const { startTour, resumeTour } = useEnhancedGuideMeFast({
    id: 'welcome',
    steps: [
        { url: '/', target: '#menu', content: 'Start here.' },
        { url: '/reports', target: '#export', content: 'Export your data.' },
    ],
});

useEffect(() => {
    void resumeTour();
}, [resumeTour]);
```

With a client-side router, pass `navigate` and keep the component mounted across pages. The tour then stays open while the route changes.

### Next.js App Router

```tsx
// app/product-tour.tsx
'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useEnhancedGuideMeFast } from 'guidemefast';
import type { TourStep } from 'guidemefast';

const steps: TourStep[] = [
    { url: '/', target: '#menu', content: 'Start here.' },
    { url: '/reports', target: '#export', content: 'Export your data.' },
];

export function ProductTour() {
    const router = useRouter();
    const { startTour, resumeTour } = useEnhancedGuideMeFast({
        id: 'welcome',
        steps,
        navigate: (url) => router.push(url),
    });

    useEffect(() => {
        void resumeTour();
    }, [resumeTour]);

    return <button onClick={() => startTour()}>Show me around</button>;
}
```

```tsx
// app/layout.tsx
import type { ReactNode } from 'react';
import 'guidemefast/styles.css';
import { ProductTour } from './product-tour';

export default function RootLayout({ children }: { children: ReactNode }) {
    return (
        <html lang="en">
            <body>
                <ProductTour />
                {children}
            </body>
        </html>
    );
}
```

The layout stays mounted during navigation, and so does the tour. Steps with a `url` wait up to 5 seconds for their target; change this with `waitForTarget`.

## SSR

The React entry points are marked `'use client'` and are safe to import on the server. The tour only opens in the browser.
