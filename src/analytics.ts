/**
 * Adapters that turn `TourConfig.onEvent` into events for common analytics
 * tools. They import no SDK, and do nothing while the SDK is not on the page.
 */
import type { TourEvent, TourEventType } from './core';

export type TourEventHandler = (event: TourEvent) => void;

/**
 * A `tour_start` that continues saved progress is reported as `tour_resume`:
 * a multi-page tour would otherwise count as started once per page.
 */
export type AnalyticsEventName = TourEventType | 'tour_resume';

export interface AnalyticsOptions {
    /** Rename events, or leave them out with `false`. */
    names?: Partial<Record<AnalyticsEventName, string | false>>;
    /** Extra parameters for every event. */
    params?: Record<string, unknown> | ((event: TourEvent) => Record<string, unknown>);
}

/** Google's `gtag()` function. */
export type Gtag = (command: 'event', name: string, params: Record<string, unknown>) => void;

export interface PostHogLike {
    capture: (event: string, properties: Record<string, unknown>) => unknown;
}

export interface SegmentLike {
    track: (event: string, properties: Record<string, unknown>) => unknown;
}

export type PlausibleLike = (
    event: string,
    options: { props: Record<string, string | number | boolean>; interactive: boolean },
) => void;

type Names = Record<AnalyticsEventName, string>;
type Send = (name: string, params: Record<string, unknown>) => void;

const GA4_NAMES: Names = {
    // Recommended events: GA4 has funnels for them.
    tour_start: 'tutorial_begin',
    tour_complete: 'tutorial_complete',
    tour_resume: 'tour_resume',
    step_view: 'tour_step_view',
    step_leave: 'tour_step_leave',
    target_missing: 'tour_target_missing',
    tour_dismiss: 'tour_dismiss',
};

const POSTHOG_NAMES: Names = {
    tour_start: 'product_tour:tour_start',
    tour_complete: 'product_tour:tour_complete',
    tour_resume: 'product_tour:tour_resume',
    step_view: 'product_tour:step_view',
    step_leave: 'product_tour:step_leave',
    target_missing: 'product_tour:target_missing',
    tour_dismiss: 'product_tour:tour_dismiss',
};

/** Segment and Plausible: "Object Action" in title case. */
const TITLE_NAMES: Names = {
    tour_start: 'Tour Started',
    tour_complete: 'Tour Completed',
    tour_resume: 'Tour Resumed',
    step_view: 'Tour Step Viewed',
    step_leave: 'Tour Step Left',
    target_missing: 'Tour Target Missing',
    tour_dismiss: 'Tour Dismissed',
};

/**
 * Looked up for every event, not once: the snippets of these tools replace
 * their placeholder on `window` when the real script has loaded.
 */
const fromWindow = <T>(name: string): T | undefined =>
    typeof window === 'undefined' ? undefined : (window as unknown as Record<string, T | undefined>)[name];

function toParams(event: TourEvent): Record<string, unknown> {
    const params: Record<string, unknown> = {
        tour_id: event.tourId,
        step_id: event.stepId,
        step_index: event.stepIndex,
        step_number: event.stepNumber,
        total_steps: event.totalSteps,
        step_duration_ms: event.stepDuration,
        tour_duration_ms: event.tourDuration,
        close_reason: event.reason,
    };
    Object.keys(params).forEach((key) => {
        if (params[key] === undefined) {
            delete params[key];
        }
    });
    return params;
}

const createHandler =
    (defaults: Names, { names, params }: AnalyticsOptions = {}, send: Send): TourEventHandler =>
    (event) => {
        const type = event.type === 'tour_start' && event.resumed ? 'tour_resume' : event.type;
        const name = names?.[type] ?? defaults[type];
        if (name) {
            send(name, { ...toParams(event), ...(typeof params === 'function' ? params(event) : params) });
        }
    };

/** Google Analytics 4. Default: `window.gtag`. */
export function toGA4(gtag?: Gtag, options?: AnalyticsOptions): TourEventHandler {
    return createHandler(GA4_NAMES, options, (name, params) => {
        const send = gtag || fromWindow<Gtag>('gtag');
        if (typeof send === 'function') {
            send('event', name, params);
        }
    });
}

/** PostHog. Default: `window.posthog`. */
export function toPostHog(posthog?: PostHogLike, options?: AnalyticsOptions): TourEventHandler {
    return createHandler(POSTHOG_NAMES, options, (name, params) => {
        (posthog || fromWindow<Partial<PostHogLike>>('posthog'))?.capture?.(name, params);
    });
}

/** Segment (Analytics.js). Default: `window.analytics`. */
export function toSegment(analytics?: SegmentLike, options?: AnalyticsOptions): TourEventHandler {
    return createHandler(TITLE_NAMES, options, (name, params) => {
        (analytics || fromWindow<Partial<SegmentLike>>('analytics'))?.track?.(name, params);
    });
}

/** Plausible custom events. Default: `window.plausible`. */
export function toPlausible(plausible?: PlausibleLike, options?: AnalyticsOptions): TourEventHandler {
    return createHandler(TITLE_NAMES, options, (name, params) => {
        const send = plausible || fromWindow<PlausibleLike>('plausible');
        if (typeof send !== 'function') {
            return;
        }
        const props: Record<string, string | number | boolean> = {};
        Object.keys(params).forEach((key) => {
            const value = params[key];
            if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
                props[key] = value;
            }
        });
        // Most tours open by themselves: do not let them lower the bounce rate.
        send(name, { props, interactive: false });
    });
}

/**
 * Send every event to several handlers. One that throws does not stop the
 * others. Falsy handlers are skipped: `combine(isProduction && toGA4(), log)`.
 */
export function combine(...handlers: Array<TourEventHandler | false | null | undefined>): TourEventHandler {
    return (event) => {
        handlers.forEach((handler) => {
            if (!handler) {
                return;
            }
            try {
                handler(event);
            } catch (error) {
                // eslint-disable-next-line no-console
                console.error('[GuideMeFast] Error in an analytics handler:', error);
            }
        });
    };
}
