/**
 * Svelte bindings: a readable store that owns a tour, and an action.
 * Plain JavaScript on purpose: works with Svelte 3, 4 and 5 without a compiler,
 * and does not import Svelte.
 */
import { createTour } from './controller';
import type { TourCloseReason, TourConfig } from './core';

export { createTour } from './controller';
export type { TourState, TourStore } from './controller';
export type { TourCloseReason, TourConfig, TourEvent, TourStep } from './core';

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
