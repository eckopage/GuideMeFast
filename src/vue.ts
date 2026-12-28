/** Vue 3 bindings: a composable and a component that renders nothing. */
import * as Vue from 'vue';
import type { PropType, Ref } from 'vue';
import { createTour } from './controller';
import type { TourStore } from './controller';
import type { EnhancedGuideMeFast, TourCloseReason, TourConfig } from './core';

export type { TourCloseReason, TourConfig, TourEvent, TourStep } from './core';

/** Same as Vue's own type, which only exists since 3.3. */
export type MaybeRefOrGetter<T> = T | Ref<T> | (() => T);

export interface UseGuideMeFastResult extends Omit<TourStore, 'subscribe' | 'update' | 'destroy' | 'tour'> {
    isOpen: Readonly<Ref<boolean>>;
    /** Index of the visible step in `config.steps`. */
    currentStep: Readonly<Ref<number>>;
    /** The underlying engine. */
    tour: EnhancedGuideMeFast;
}

/** Effect scopes only exist since Vue 3.2: before that, follow the component. */
function onDispose(callback: () => void): void {
    if (Vue.getCurrentScope) {
        if (Vue.getCurrentScope()) {
            Vue.onScopeDispose(callback);
        }
    } else if (Vue.getCurrentInstance()) {
        Vue.onBeforeUnmount(callback);
    }
}

/**
 * One tour for the lifetime of the component (or effect scope). Changes to a
 * reactive config are applied to a running tour.
 */
export function useGuideMeFast(config: MaybeRefOrGetter<TourConfig>): UseGuideMeFastResult {
    const read = (): TourConfig => (typeof config === 'function' ? config() : Vue.unref(config));
    const { subscribe, update, destroy, tour, ...methods } = createTour(read());

    const isOpen = Vue.ref(false);
    const currentStep = Vue.ref(0);
    subscribe((state) => {
        isOpen.value = state.isOpen;
        currentStep.value = state.currentStep;
    });

    // `post`: targets of new steps have to be on the page.
    Vue.watch(read, update, { deep: true, flush: 'post' });
    onDispose(destroy);

    return { ...methods, tour, isOpen: Vue.readonly(isOpen), currentStep: Vue.readonly(currentStep) };
}

export interface GuideMeFastProps {
    config: TourConfig;
    /** Controls whether the tour is shown. Use with `v-model:open`. */
    open?: boolean;
    /** Step to open at. Default: the saved step (see `persist`), or the first one. */
    startAt?: number;
    'onUpdate:open'?: (open: boolean) => void;
    /** The tour closed itself (finish, skip, close button, Escape…). */
    onClose?: (reason: TourCloseReason) => void;
}

/**
 * Declarative tour. Renders nothing in place: the overlay is appended to
 * `document.body` while `open` is `true`.
 *
 * Typed by hand: the inferred type names helpers that only recent versions of Vue export.
 */
export const GuideMeFast = Vue.defineComponent({
    name: 'GuideMeFast',
    props: {
        config: { type: Object as PropType<TourConfig>, required: true },
        open: { type: Boolean, default: false },
        startAt: { type: Number, default: undefined },
    },
    emits: {
        'update:open': (_open: boolean) => true,
        close: (_reason: TourCloseReason) => true,
    },
    setup(props, { emit }) {
        let closing = false;
        const report = (reason: TourCloseReason): void => {
            emit('update:open', false);
            emit('close', reason);
        };
        // eslint-disable-next-line react-hooks/rules-of-hooks -- a Vue composable, not a React hook
        const { start, close, tour } = useGuideMeFast(() => ({
            ...props.config,
            onClose: (reason) => {
                props.config.onClose?.(reason);
                if (!closing) {
                    report(reason);
                }
            },
        }));

        const sync = (): void => {
            if (props.open && !tour.isActive) {
                void start(props.startAt).then((shown) => {
                    // Nothing to show, e.g. the user has already seen a `persist.once` tour.
                    if (!shown && props.open) {
                        report('api');
                    }
                });
            } else if (!props.open && tour.isActive) {
                closing = true;
                close();
                closing = false;
            }
        };
        Vue.onMounted(sync);
        Vue.watch(() => props.open, sync, { flush: 'post' });

        return () => null;
    },
}) as unknown as new () => Vue.ComponentPublicInstance<GuideMeFastProps>;

export default GuideMeFast;
