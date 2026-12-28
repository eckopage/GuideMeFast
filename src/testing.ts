/**
 * Test helpers: `import { expectTour } from 'guidemefast/testing'`.
 * Runs in Node next to Playwright and finds steps whose target no longer exists.
 */
import { isCurrentUrl } from './core/navigation';
import type { MissingTargetBehavior, TourConfig, TourStep, UserContext } from './core/types';

export type { MissingTargetBehavior, TourConfig, TourStep, UserContext } from './core/types';

/** What the page knows about a selector. `matches` is `-1` when the selector is invalid. */
export interface TargetProbe {
    matches: number;
    /** Whether the first match, the one the tour highlights, takes up space. */
    visible: boolean;
}

/** The part of Playwright's `Page` that is used here. */
export interface TourPage {
    url(): string;
    goto(url: string, options?: { waitUntil?: 'domcontentloaded' }): Promise<{ status(): number } | null>;
    evaluate(probe: (selector: string) => TargetProbe, selector: string): Promise<TargetProbe>;
    setViewportSize(size: { width: number; height: number }): Promise<void>;
}

export type StepStatus =
    | 'ok'
    | 'missing'
    | 'hidden'
    | 'ambiguous'
    | 'invalid-selector'
    | 'centered'
    | 'skipped';

export interface StepReport {
    /** Position in `steps`, starting at 0. */
    index: number;
    id?: string;
    title?: string;
    /** The selector. */
    target?: string;
    /** Page the step was checked on. */
    url?: string;
    status: StepStatus;
    /** An `error` breaks the tour, a `warning` deserves a look. */
    level: 'ok' | 'warning' | 'error';
    /** Number of elements that match the selector. */
    matches?: number;
    message?: string;
}

export interface TourReport {
    /** `false` when at least one step has the level `error`. */
    ok: boolean;
    steps: StepReport[];
}

export interface CheckTourOptions<P extends TourPage = TourPage> {
    /** Opened first when the page is still blank. Step urls are resolved against its origin. */
    baseURL?: string;
    /**
     * Milliseconds to wait for each target. Default: `5000`, or the step's
     * `waitForTarget` when that is longer.
     */
    timeout?: number;
    /** Resize the page before checking. */
    viewport?: { width: number; height: number };
    /** Ids or indices of steps to leave out. */
    ignore?: (string | number)[];
    /** Treat a selector that matches several elements as an error. */
    strict?: boolean;
    /** Handed to `showIf` functions, like `setUserContext()` in the app. */
    user?: UserContext;
    /** Runs before each step is checked, e.g. to log in or to open a menu. */
    prepare?: (page: P, step: TourStep, index: number) => void | Promise<void>;
}

const DEFAULT_TIMEOUT = 5000;
const POLL_INTERVAL = 100;

const firstLine = (error: unknown): string =>
    (error instanceof Error ? error.message : String(error)).split('\n')[0];

const isHttp = (url: string): boolean => /^https?:/.test(url);

/**
 * Sent to the browser as source code, so it must not refer to anything outside.
 * Same rules as the engine: `querySelector` semantics, first match, any size.
 */
function probeTarget(selector: string): TargetProbe {
    let found: NodeListOf<Element>;
    try {
        found = document.querySelectorAll(selector);
    } catch {
        return { matches: -1, visible: false };
    }
    const rect = found.length ? found[0].getBoundingClientRect() : null;
    return { matches: found.length, visible: !!rect && (rect.width > 0 || rect.height > 0) };
}

/** Poll until the first match is visible, the selector turns out to be invalid or time is up. */
async function waitForProbe(page: TourPage, selector: string, timeout: number): Promise<TargetProbe> {
    const deadline = Date.now() + timeout;
    for (;;) {
        try {
            const probe = await page.evaluate(probeTarget, selector);
            if (probe.visible || probe.matches === -1 || Date.now() >= deadline) {
                return probe;
            }
        } catch (error) {
            // The page redirected in the meantime: look again on the new one.
            if (!/context was destroyed|navigat/i.test(firstLine(error)) || Date.now() >= deadline) {
                throw error;
            }
        }
        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL));
    }
}

/** Resolve a step's url like the browser would, falling back to `baseURL` outside of the app. */
function resolveUrl(url: string, current: string, baseURL?: string): string {
    const inApp = isHttp(current) && (!baseURL || new URL(current).origin === new URL(baseURL).origin);
    return new URL(url, inApp ? current : baseURL).href;
}

function isShown(step: TourStep, index: number, user: UserContext): boolean {
    try {
        return !step.showIf || !!step.showIf({ user, stepIndex: index });
    } catch {
        // It probably needs the browser. Checking too much beats checking too little.
        return true;
    }
}

/**
 * Open every step of a tour and look for its target, the way the tour itself would.
 * Broken steps end up in the report; only an unusable page or tour throws.
 */
export async function checkTour<P extends TourPage>(
    page: P,
    stepsOrConfig: TourStep[] | TourConfig,
    options: CheckTourOptions<P> = {},
): Promise<TourReport> {
    const config: TourConfig = Array.isArray(stepsOrConfig) ? { steps: stepsOrConfig } : stepsOrConfig;
    if (!config || !Array.isArray(config.steps) || !config.steps.length) {
        throw new Error('[GuideMeFast] Expected a non-empty array of steps or a tour config with `steps`.');
    }

    const { baseURL, ignore = [], user = {} } = options;
    if (options.viewport) {
        await page.setViewportSize(options.viewport);
    }
    if (page.url() === 'about:blank') {
        if (baseURL) {
            await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
        } else if (!config.steps[0].url || !isHttp(config.steps[0].url)) {
            throw new Error('[GuideMeFast] The page is blank. Open your app with page.goto() first, or pass `baseURL`.');
        }
    }

    // Where the tour should be by now. Steps without a url stay on the page of the step
    // before, even if that one was ignored or its page could not be opened.
    let pageUrl: string | undefined;

    const checkStep = async (step: TourStep, index: number): Promise<StepReport> => {
        const { target } = step;
        const behavior: MissingTargetBehavior | undefined = step.onMissingTarget || config.onMissingTarget;
        const report = (status: StepStatus, level: StepReport['level'], message?: string, matches?: number) => ({
            ...describe(step, index),
            url: page.url(),
            status,
            level,
            ...(matches === undefined ? {} : { matches }),
            ...(message === undefined ? {} : { message }),
        });

        // Why a target may be missing although the selector is fine.
        let hint = '';
        const wantedUrl = pageUrl;
        let expectedUrl: string | undefined;
        if (pageUrl !== undefined) {
            try {
                expectedUrl = resolveUrl(pageUrl, page.url(), baseURL);
                if (!isCurrentUrl(expectedUrl, page.url())) {
                    const response = await page.goto(expectedUrl, { waitUntil: 'domcontentloaded' });
                    if (response && response.status() >= 400) {
                        hint = ` The page answered with HTTP ${response.status()}.`;
                    }
                }
                pageUrl = undefined;
            } catch (error) {
                return report('missing', 'error', `Could not open ${pageUrl}: ${firstLine(error)}`);
            }
        }

        try {
            await options.prepare?.(page, step, index);
        } catch (error) {
            return report('missing', 'error', `prepare() failed: ${firstLine(error)}`);
        }

        const pageHint = (): string =>
            // prepare() may well have moved on to another page on purpose.
            hint || (expectedUrl && !options.prepare && !isCurrentUrl(expectedUrl, page.url())
                ? ` ${wantedUrl} redirected to ${page.url()}.`
                : '');

        if (!target) {
            const problem = pageHint().trim();
            return problem ? report('centered', 'warning', problem) : report('centered', 'ok');
        }
        if (typeof target !== 'string') {
            return report(
                'skipped',
                'warning',
                'Not checked: only CSS selectors can be checked, this target is a function or an element.',
            );
        }

        const wait = step.waitForTarget ?? config.waitForTarget;
        const timeout = options.timeout ?? Math.max(DEFAULT_TIMEOUT, typeof wait === 'number' ? wait : 0);
        const { matches, visible } = await waitForProbe(page, target, timeout);

        if (matches === -1) {
            return report('invalid-selector', 'error', 'Not a valid CSS selector.');
        }
        if (visible && matches === 1) {
            return report('ok', 'ok', undefined, matches);
        }
        if (visible) {
            const message = `Matches ${matches} elements, the tour highlights the first one.`;
            return report('ambiguous', options.strict ? 'error' : 'warning', message, matches);
        }

        const level = behavior === 'skip' ? 'warning' : 'error';
        const note = `${pageHint()}${behavior === 'skip' ? ' The tour skips this step.' : ''}`;
        if (!matches) {
            return report('missing', level, `No element matches after ${timeout} ms.${note}`, matches);
        }
        const which = matches === 1 ? 'The element' : `The first of ${matches} matching elements`;
        return report('hidden', level, `${which} is still hidden (it has no size) after ${timeout} ms.${note}`, matches);
    };

    const steps: StepReport[] = [];
    for (let index = 0; index < config.steps.length; index++) {
        const step = config.steps[index];
        const skip = (message: string): void => {
            steps.push({ ...describe(step, index), status: 'skipped', level: 'ok', message });
        };

        if (!isShown(step, index, user)) {
            skip('Not checked: showIf returned false.');
            continue;
        }
        pageUrl = step.url ?? pageUrl;
        if (ignore.indexOf(index) !== -1 || (step.id !== undefined && ignore.indexOf(step.id) !== -1)) {
            skip('Not checked: ignored.');
            continue;
        }
        steps.push(await checkStep(step, index));
    }

    return { ok: steps.every((step) => step.level !== 'error'), steps };
}

function describe({ id, title, target }: TourStep, index: number): Pick<StepReport, 'index' | 'id' | 'title' | 'target'> {
    return {
        index,
        ...(id === undefined ? {} : { id }),
        ...(typeof title === 'string' ? { title } : {}),
        ...(typeof target === 'string' && target ? { target } : {}),
    };
}

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

function formatStep(step: StepReport): string {
    const label = step.level === 'error' ? 'FAIL' : step.level === 'warning' ? 'warn' : step.status === 'skipped' ? 'skip' : 'ok';
    const name = [
        `steps[${step.index}]`,
        step.title ? JSON.stringify(step.title) : '',
        step.id === undefined ? '' : `(id: ${step.id})`,
    ];
    const lines = [`  ${label.padEnd(4)}  ${name.filter(Boolean).join(' ')}: ${step.status}`];
    if (step.level !== 'ok') {
        lines.push(...(step.target ? [`selector: ${step.target}`] : []), ...(step.url ? [`page: ${step.url}`] : []));
    }
    if (step.message) {
        lines.push(step.message);
    }
    return lines.join('\n        ');
}

function summarize({ steps }: TourReport): string {
    const count = (level: StepReport['level']): number => steps.filter((step) => step.level === level).length;
    const errors = count('error');
    const warnings = count('warning');
    const skipped = steps.filter((step) => step.status === 'skipped').length;
    return [
        errors ? `Tour is broken: ${plural(errors, 'problem')}` : 'Tour is fine',
        warnings ? plural(warnings, 'warning') : '',
        skipped ? `${skipped} not checked` : '',
        plural(steps.length, 'step'),
    ]
        .filter(Boolean)
        .join(', ');
}

/** The report as plain text, one entry per step. */
export function formatReport(report: TourReport): string {
    return [summarize(report), ...report.steps.map(formatStep)].join('\n');
}

/** Like `checkTour()`, but throws one error that lists every problem. */
export async function expectTour<P extends TourPage>(
    page: P,
    stepsOrConfig: TourStep[] | TourConfig,
    options?: CheckTourOptions<P>,
): Promise<void> {
    const report = await checkTour(page, stepsOrConfig, options);
    if (!report.ok) {
        const notable = report.steps.filter((step) => step.level !== 'ok');
        throw new Error([summarize(report), ...notable.map(formatStep)].join('\n'));
    }
}
