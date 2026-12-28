# Angular

`injectGuideMeFast()` for Angular 16 and newer: a tour with signals for its state. Works with zone.js and in zoneless apps.

```bash
npm install guidemefast
```

Add the stylesheet to `angular.json`:

```json
"styles": ["src/styles.css", "node_modules/guidemefast/dist/styles.css"]
```

## Usage

```ts
import { Component } from '@angular/core';
import { injectGuideMeFast } from 'guidemefast/angular';

@Component({
    selector: 'app-root',
    standalone: true,
    template: `
        <button id="help" (click)="tour.start()">Show me around</button>
        <p>{{ tour.isOpen() ? 'Step ' + (tour.currentStep() + 1) : '' }}</p>
    `,
})
export class AppComponent {
    readonly tour = injectGuideMeFast({
        steps: [
            { target: '#search', title: 'Search', content: 'Find anything from here.' },
            { target: '#profile', title: 'Your profile', content: 'Settings live here.' },
        ],
    });
}
```

Call it in an [injection context](https://angular.dev/guide/di/dependency-injection-context): a field initializer or the constructor of a component, directive or service. The tour closes when that owner is destroyed.

| Member | Type | Description |
| --- | --- | --- |
| `isOpen` | `Signal<boolean>` | Whether the tour is on screen. |
| `currentStep` | `Signal<number>` | Index of the visible step. |
| `start(stepIndex?)` | `Promise<boolean>` | Start at a step, at the saved one or at the beginning. `false` when there is nothing to show. |
| `resume()` | `Promise<boolean>` | Continue a multi-page tour after a page load. |
| `restart()` | `Promise<boolean>` | Forget the saved progress and start over. |
| `next()`, `prev()` | `Promise<void>` | Move between steps. |
| `goToStep(step)` | `Promise<void>` | Jump to a step by index or `id`. |
| `close()` | `void` | Close the tour. |
| `tour` | `EnhancedGuideMeFast` | The underlying engine. |

## Reactive config

Pass a function or a signal. Changes are applied to a running tour:

```ts
export class DashboardComponent {
    readonly isAdmin = input(false);
    readonly tour = injectGuideMeFast(() => ({
        steps: this.isAdmin() ? [...commonSteps, ...adminSteps] : commonSteps,
    }));
}
```

The function runs in an `effect`, not in the constructor, so it may read inputs.

## Starting automatically

```ts
export class AppComponent implements AfterViewInit {
    readonly tour = injectGuideMeFast({ id: 'welcome', persist: { once: true }, steps });

    ngAfterViewInit(): void {
        void this.tour.start();
    }
}
```

## Multi-page tours with the router

Keep the tour in the root component, or in a service it injects:

```ts
export class AppComponent implements AfterViewInit {
    private readonly router = inject(Router);
    readonly tour = injectGuideMeFast({
        id: 'welcome',
        navigate: async (url) => {
            await this.router.navigateByUrl(url);
        },
        steps: [
            { url: '/', target: '#menu', content: 'Start here.' },
            { url: '/reports', target: '#export', content: 'Export your data.' },
        ],
    });

    ngAfterViewInit(): void {
        void this.tour.resume();
    }
}
```

`resume()` continues the tour if the user reloads the page.

## Change detection

The engine runs outside the Angular zone: scrolling and resizing during a tour do not trigger change detection. The config callbacks and the step callbacks `onNext`, `onPrev`, `onSkip` and `onShow` run inside the zone. `showIf`, `nextStep`, `target` and `advanceOn.when` run outside it: only read state there.

## SSR

Safe with server-side rendering: nothing opens on the server.

## Supported versions

Signals are in developer preview in Angular 16 and stable since 17; `effect`, used for a reactive config, is stable since Angular 20. The library contains no decorators or templates, so it does not depend on the version of your Angular compiler.
