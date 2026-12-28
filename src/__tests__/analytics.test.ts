import { combine, toGA4, toPlausible, toPostHog, toSegment } from '../analytics';
import { EnhancedGuideMeFast } from '../core';
import type { TourEvent } from '../core';

const event = (overrides: Partial<TourEvent> = {}): TourEvent => ({
    type: 'step_view',
    tourId: 'welcome',
    stepIndex: 2,
    stepId: 'reports',
    stepNumber: 2,
    totalSteps: 4,
    stepDuration: 0,
    tourDuration: 1500,
    ...overrides,
});

const params = {
    tour_id: 'welcome',
    step_id: 'reports',
    step_index: 2,
    step_number: 2,
    total_steps: 4,
    step_duration_ms: 0,
    tour_duration_ms: 1500,
};

const globals = window as unknown as Record<string, unknown>;

afterEach(() => {
    ['gtag', 'posthog', 'analytics', 'plausible'].forEach((name) => delete globals[name]);
});

describe('toGA4', () => {
    it('uses the recommended tutorial events', () => {
        const gtag = jest.fn();
        const send = toGA4(gtag);
        send(event({ type: 'tour_start', resumed: false }));
        send(event({ type: 'tour_start', resumed: true }));
        send(event());
        send(event({ type: 'tour_complete' }));
        expect(gtag.mock.calls.map(([, name]) => name)).toEqual([
            'tutorial_begin',
            'tour_resume',
            'tour_step_view',
            'tutorial_complete',
        ]);
        expect(gtag).toHaveBeenCalledWith('event', 'tour_step_view', params);
    });

    it('only sends names and parameters GA4 accepts', () => {
        const gtag = jest.fn();
        const send = toGA4(gtag);
        (['tour_start', 'step_view', 'step_leave', 'target_missing', 'tour_complete', 'tour_dismiss'] as const).forEach(
            (type) => send(event({ type, reason: 'escape' })),
        );
        expect(gtag).toHaveBeenCalledTimes(6);
        gtag.mock.calls.forEach(([, name, sent]) => {
            [name, ...Object.keys(sent)].forEach((key) => expect(key).toMatch(/^[a-z][a-z0-9_]{0,39}$/));
        });
    });
});

it('names events the way PostHog, Segment and Plausible recommend', () => {
    const posthog = { capture: jest.fn() };
    const segment = { track: jest.fn() };
    const plausible = jest.fn();
    const dismiss = event({ type: 'tour_dismiss', reason: 'escape' });
    combine(toPostHog(posthog), toSegment(segment), toPlausible(plausible))(dismiss);

    const expected = { ...params, close_reason: 'escape' };
    expect(posthog.capture).toHaveBeenCalledWith('product_tour:tour_dismiss', expected);
    expect(segment.track).toHaveBeenCalledWith('Tour Dismissed', expected);
    expect(plausible).toHaveBeenCalledWith('Tour Dismissed', { props: expected, interactive: false });
});

it('calls SDK methods on their object', () => {
    const posthog = {
        names: [] as string[],
        capture(name: string) {
            this.names.push(name);
        },
    };
    toPostHog(posthog)(event());
    expect(posthog.names).toEqual(['product_tour:step_view']);
});

it('does nothing without the SDK and picks it up once it has loaded', () => {
    const send = combine(toGA4(), toPostHog(), toSegment(), toPlausible());
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    send(event());
    globals.posthog = [];
    send(event());
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();

    globals.gtag = jest.fn();
    globals.posthog = { capture: jest.fn() };
    globals.analytics = { track: jest.fn() };
    globals.plausible = jest.fn();
    send(event());
    expect(globals.gtag).toHaveBeenCalledTimes(1);
    expect((globals.posthog as { capture: jest.Mock }).capture).toHaveBeenCalledTimes(1);
    expect((globals.analytics as { track: jest.Mock }).track).toHaveBeenCalledTimes(1);
    expect(globals.plausible).toHaveBeenCalledTimes(1);
});

it('renames and drops events and adds parameters', () => {
    const gtag = jest.fn();
    const send = toGA4(gtag, {
        names: { step_view: 'onboarding_step', step_leave: false },
        params: ({ stepNumber }) => ({ plan: 'pro', is_first: stepNumber === 1 }),
    });
    send(event());
    send(event({ type: 'step_leave' }));
    expect(gtag.mock.calls).toEqual([
        ['event', 'onboarding_step', { ...params, plan: 'pro', is_first: false }],
    ]);
});

it('sends only simple values to Plausible', () => {
    const plausible = jest.fn();
    toPlausible(plausible, { params: { plan: 'pro', account: { id: 1 } } })(event());
    expect(plausible.mock.calls[0][1].props).toEqual({ ...params, plan: 'pro' });
});

it('isolates handlers that throw and skips falsy ones', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const last = jest.fn();
    combine(
        false,
        undefined,
        () => {
            throw new Error('blocked');
        },
        last,
    )(event());
    expect(last).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
});

it('reports a whole tour', async () => {
    const gtag = jest.fn();
    const tour = new EnhancedGuideMeFast({
        id: 'welcome',
        steps: [{ id: 'only', content: 'Hi' }],
        onEvent: toGA4(gtag),
    });
    await tour.start();
    await tour.next();
    expect(gtag.mock.calls.map(([, name]) => name)).toEqual([
        'tutorial_begin',
        'tour_step_view',
        'tour_step_leave',
        'tutorial_complete',
    ]);
});
