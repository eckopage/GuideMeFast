/**
 * Angular bindings (16+). No decorators, so that the library does not have to
 * be built with the Angular compiler.
 */
import { DestroyRef, NgZone, PLATFORM_ID, effect, inject, signal, untracked } from '@angular/core';
import type { Signal } from '@angular/core';
import { createTour } from './controller';
import type { TourStore } from './controller';
import type { EnhancedGuideMeFast, TourConfig } from './core';

export type { TourCloseReason, TourConfig, TourEvent, TourStep } from './core';

export interface GuideMeFastRef extends Omit<TourStore, 'subscribe' | 'update' | 'destroy' | 'tour'> {
    isOpen: Signal<boolean>;
    /** Index of the visible step in `config.steps`. */
    currentStep: Signal<number>;
    /** The underlying engine. Its methods run in the caller's zone. */
    readonly tour: EnhancedGuideMeFast;
}

type Callback = (...args: unknown[]) => unknown;

/**
 * One tour for the lifetime of the component, directive or service that calls
 * this. Must run in an injection context (field initializer or constructor).
 *
 * Pass a function or a signal to have changes applied to a running tour. It is
 * first read when the tour starts or after the first change detection, so it
 * may use inputs.
 */
export function injectGuideMeFast(config: TourConfig | (() => TourConfig)): GuideMeFastRef {
    const zone = inject(NgZone);
    const isBrowser = inject(PLATFORM_ID).toString() === 'browser';
    const isOpen = signal(false);
    const currentStep = signal(0);
    let store: TourStore | undefined;
    let destroyed = false;

    /**
     * The engine listens to scroll, resize and key events: keep those out of
     * change detection. `untracked` also permits signal writes inside effects,
     * which Angular 16 to 18 forbid.
     */
    const outside = <T>(action: () => T): T => untracked(() => zone.runOutsideAngular(action));

    // Cached: a new function would look like a changed step.
    const wrappers = new WeakMap<Callback, Callback>();
    const inZone = <T extends object>(source: T): T => {
        const copy = { ...source } as Record<string, unknown>;
        Object.keys(copy).forEach((key) => {
            const callback = copy[key];
            // `target` may be a function too, but it is looked up on every scroll.
            if (typeof callback !== 'function' || !/^(on[A-Z]|navigate$|renderTooltip$)/.test(key)) {
                return;
            }
            let wrapper = wrappers.get(callback as Callback);
            if (!wrapper) {
                wrapper = function (this: unknown, ...args) {
                    return zone.run(callback as Callback, this, args);
                };
                wrappers.set(callback as Callback, wrapper);
            }
            copy[key] = wrapper;
        });
        return copy as T;
    };

    const read = (): TourConfig => {
        const value = typeof config === 'function' ? config() : config;
        return { ...inZone(value), steps: (value.steps || []).map(inZone) };
    };

    const getStore = (): TourStore => {
        if (!store) {
            store = outside(() => createTour(read()));
            store.subscribe((state) => {
                if (state.isOpen !== untracked(isOpen) || state.currentStep !== untracked(currentStep)) {
                    zone.run(() => {
                        isOpen.set(state.isOpen);
                        currentStep.set(state.currentStep);
                    });
                }
            });
        }
        return store;
    };

    // Before the effect: Angular 16.0 skips the callback registered right after one.
    inject(DestroyRef).onDestroy(() => {
        destroyed = true;
        outside(() => store?.destroy());
    });

    if (typeof config === 'function') {
        effect(() => {
            const next = read();
            outside(() => getStore().update(next));
        });
    }

    const launch = async (action: (store: TourStore) => Promise<boolean>): Promise<boolean> =>
        isBrowser && !destroyed && outside(() => action(getStore()));

    return {
        isOpen: isOpen.asReadonly(),
        currentStep: currentStep.asReadonly(),
        get tour() {
            return getStore().tour;
        },
        start: (stepIndex) => launch(({ start }) => start(stepIndex)),
        resume: () => launch(({ resume }) => resume()),
        restart: () => launch(({ restart }) => restart()),
        close: () => outside(() => store?.close()),
        next: async () => outside(() => store?.next()),
        prev: async () => outside(() => store?.prev()),
        goToStep: async (step) => outside(() => store?.goToStep(step)),
    };
}
