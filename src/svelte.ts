/**
 * Svelte bindings: a readable store that owns a tour, and an action.
 * Plain JavaScript on purpose: works with Svelte 3, 4 and 5 without a compiler,
 * and does not import Svelte.
 */
import { EnhancedGuideMeFast } from './core';
import type { TourCloseReason, TourConfig, TourStep } from './core';

export type { TourCloseReason, TourConfig, TourEvent, TourStep } from './core';

/** Always called through the latest config, never compared. */
const CALLBACKS = ['onStart', 'onStepChange', 'onComplete', 'onSkip', 'onClose', 'onEvent', 'navigate', 'renderTooltip'];

export interface TourState {
    isOpen: boolean;
    /** Index of the visible step in `config.steps`. */
    currentStep: number;
}

export interface TourStore {
    /** Svelte store contract: calls `run` right away and on every change. */
    subscribe: (run: (state: TourState) => void) => () => void;
    /**
     * Start at a step, at the saved one (see `persist`) or at the beginning.
     * Resolves to `false` when there is nothing to show.
     */
    start: (stepIndex?: number) => Promise<boolean>;
    /** Continue a multi-page tour after a page load. Safe to call on every page. */
    resume: () => Promise<boolean>;
    /** Forget the saved progress and start from the beginning. */
    restart: () => Promise<boolean>;
    close: () => void;
    next: () => Promise<void>;
    prev: () => Promise<void>;
    /** Jump to a step by index or `id`. */
    goToStep: (step: number | string) => Promise<void>;
    /** Replace the config. Changes are applied to a running tour. */
    update: (config: TourConfig) => void;
    /** Close the tour for good: it cannot be started again. */
    destroy: () => void;
    /** The underlying engine. */
    tour: EnhancedGuideMeFast;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;

/**
 * Copy arrays and plain objects, so that later changes made in place can be
 * detected and reactive proxies do not reach the engine.
 */
function clone<T>(value: T): T {
    if (Array.isArray(value)) {
        return value.map(clone) as unknown as T;
    }
    // A custom `persist.storage` may keep its data on itself.
    if (!isPlainObject(value) || typeof value.getItem === 'function') {
        return value;
    }
    const copy: Record<string, unknown> = {};
    Object.keys(value).forEach((key) => {
        copy[key] = clone(value[key]);
    });
    return copy as T;
}

function isEqual(a: unknown, b: unknown): boolean {
    if (a === b) {
        return true;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((item, index) => isEqual(item, b[index]));
    }
    return (
        isPlainObject(a) &&
        isPlainObject(b) &&
        Object.keys({ ...a, ...b }).every((key) => isEqual(a[key], b[key]))
    );
}

/**
 * A tour as a readable store: `$tour.isOpen`, `$tour.currentStep`.
 * Call `destroy()` when the component goes away.
 */
export function createTour(config: TourConfig): TourStore {
    let latest = config;
    let applied = clone(config);
    let state: TourState = { isOpen: false, currentStep: 0 };
    let destroyed = false;
    // Wrapped, because the same function may subscribe twice.
    let subscribers: Array<{ run: (state: TourState) => void }> = [];

    const setState = (isOpen: boolean, currentStep: number): void => {
        if (isOpen !== state.isOpen || currentStep !== state.currentStep) {
            state = { isOpen, currentStep };
            subscribers.slice().forEach(({ run }) => run(state));
        }
    };

    /** The engine behaves differently with and without these two. */
    const optionalCallbacks = (): Partial<TourConfig> => ({
        navigate: latest.navigate && ((url, step) => latest.navigate?.(url, step)),
        renderTooltip: latest.renderTooltip && ((context) => latest.renderTooltip?.(context) ?? ''),
    });

    const tour = new EnhancedGuideMeFast({
        ...applied,
        // The engine edits its list in place (`addStep`): keep ours for comparing.
        steps: (applied.steps || []).slice(),
        ...optionalCallbacks(),
        onStart: () => {
            setState(true, tour.currentStep);
            latest.onStart?.();
        },
        onStepChange: (index: number, step: TourStep) => {
            setState(true, index);
            latest.onStepChange?.(index, step);
        },
        onComplete: () => latest.onComplete?.(),
        onSkip: () => latest.onSkip?.(),
        onEvent: (event) => latest.onEvent?.(event),
        onClose: (reason: TourCloseReason) => {
            setState(false, 0);
            latest.onClose?.(reason);
        },
    });

    return {
        tour,
        subscribe(run) {
            const subscriber = { run };
            subscribers.push(subscriber);
            run(state);
            return () => {
                subscribers = subscribers.filter((other) => other !== subscriber);
            };
        },
        // `on:click={tour.start}` passes an event: only accept numbers.
        start: async (stepIndex) =>
            !destroyed && tour.start(typeof stepIndex === 'number' ? stepIndex : undefined),
        resume: async () => !destroyed && tour.resume(),
        restart: async () => !destroyed && tour.restart(),
        close: () => tour.close('api'),
        next: () => tour.next(),
        prev: () => tour.prev(),
        goToStep: (step) => tour.goToStep(step),
        update(next) {
            const previous = latest;
            const copy = clone(next);
            const changes: Record<string, unknown> = {};
            (Object.keys({ ...applied, ...copy }) as Array<keyof TourConfig>).forEach((key) => {
                if (CALLBACKS.indexOf(key) === -1 && !isEqual(applied[key], copy[key])) {
                    changes[key] = key === 'steps' ? (copy.steps || []).slice() : copy[key];
                }
            });
            latest = next;
            if (!previous.navigate !== !next.navigate || !previous.renderTooltip !== !next.renderTooltip) {
                Object.assign(changes, optionalCallbacks());
            }
            applied = copy;
            if (Object.keys(changes).length) {
                tour.updateConfig(changes);
            }
        },
        destroy() {
            destroyed = true;
            tour.destroy();
        },
    };
}

export interface TourActionParams {
    config: TourConfig;
    /** Controls whether the tour is shown. */
    open: boolean;
    /** Step to open at. Default: the saved step (see `persist`), or the first one. */
    startAt?: number;
    /** Called when the tour closes itself. Set `open` to `false` here. */
    onClose?: (reason: TourCloseReason) => void;
}

export interface TourActionReturn {
    update: (params: TourActionParams) => void;
    destroy: () => void;
}

/**
 * Declarative tour that lives as long as the element:
 * `<main use:tour={{ open, config, onClose: () => (open = false) }}>`.
 */
export function tour(_node: Element, params: TourActionParams): TourActionReturn {
    let current = params;
    let closing = false;
    let scheduled = false;

    const withClose = ({ config }: TourActionParams): TourConfig => ({
        ...config,
        onClose: (reason) => {
            current.config.onClose?.(reason);
            if (!closing) {
                current.onClose?.(reason);
            }
        },
    });

    const store = createTour(withClose(params));

    const sync = (): void => {
        scheduled = false;
        store.update(withClose(current));
        if (current.open && !store.tour.isActive) {
            void store.start(current.startAt).then((shown) => {
                // Nothing to show, e.g. the user has already seen a `persist.once` tour.
                if (!shown && current.open) {
                    current.onClose?.('api');
                }
            });
        } else if (!current.open && store.tour.isActive) {
            closing = true;
            store.close();
            closing = false;
        }
    };

    /** Wait until Svelte has finished updating the page: the targets may be new. */
    const schedule = (): void => {
        if (!scheduled) {
            scheduled = true;
            void Promise.resolve().then(sync);
        }
    };

    schedule();
    return {
        update(next) {
            current = next;
            schedule();
        },
        destroy: store.destroy,
    };
}
