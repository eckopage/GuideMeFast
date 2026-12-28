import type { TourPage, TourReport } from '../testing';
import { checkTour, expectTour, formatReport } from '../testing';
import { addTarget, setRect } from './helpers/dom';

/** A page whose document is jsdom's; `goto` only changes the address. */
class FakePage implements TourPage {
    visited: string[] = [];
    viewport?: { width: number; height: number };
    status = 200;
    onGoto?: (url: string) => void;

    constructor(private current = 'http://app.test/') {}

    url(): string {
        return this.current;
    }

    async goto(url: string): Promise<{ status(): number }> {
        this.current = url;
        this.visited.push(url);
        this.onGoto?.(url);
        return { status: () => this.status };
    }

    async evaluate<R>(probe: (selector: string) => R, selector: string): Promise<R> {
        return probe(selector);
    }

    async setViewportSize(size: { width: number; height: number }): Promise<void> {
        this.viewport = size;
    }
}

const fast = { timeout: 0 };
const content = 'Text';

beforeEach(() => {
    document.body.innerHTML = '';
});

describe('checkTour', () => {
    it('accepts steps and configs, and describes each step', async () => {
        addTarget('search');
        const steps = [
            { content },
            { id: 'find', title: 'Find anything', target: '#search', content },
        ];
        const report = await checkTour(new FakePage(), steps, fast);
        expect(report).toEqual({
            ok: true,
            steps: [
                { index: 0, url: 'http://app.test/', status: 'centered', level: 'ok' },
                {
                    index: 1,
                    id: 'find',
                    title: 'Find anything',
                    target: '#search',
                    url: 'http://app.test/',
                    status: 'ok',
                    level: 'ok',
                    matches: 1,
                },
            ],
        });
        expect(await checkTour(new FakePage(), { steps }, fast)).toEqual(report);
    });

    it('reports missing, hidden and invalid targets as errors', async () => {
        setRect(addTarget('collapsed'), { top: 0, left: 0, width: 0, height: 0 });
        const { ok, steps } = await checkTour(
            new FakePage(),
            [
                { target: '#gone', content },
                { target: '#collapsed', content },
                { target: '##oops', content },
            ],
            fast,
        );
        expect(ok).toBe(false);
        expect(steps.map((step) => step.status)).toEqual(['missing', 'hidden', 'invalid-selector']);
        expect(steps.every((step) => step.level === 'error')).toBe(true);
    });

    it('looks at the first match only, like the tour', async () => {
        ['one', 'two'].forEach((id) => addTarget(id).classList.add('card'));
        const tour = [{ target: '.card', content }];

        const report = await checkTour(new FakePage(), tour, fast);
        expect(report.ok).toBe(true);
        expect(report.steps[0]).toMatchObject({ status: 'ambiguous', level: 'warning', matches: 2 });
        expect((await checkTour(new FakePage(), tour, { ...fast, strict: true })).ok).toBe(false);

        setRect(document.getElementById('one')!, { top: 0, left: 0, width: 0, height: 0 });
        expect((await checkTour(new FakePage(), tour, fast)).steps[0].status).toBe('hidden');
    });

    it('waits for targets that are rendered late', async () => {
        setTimeout(() => addTarget('late'), 50);
        const report = await checkTour(new FakePage(), [{ target: '#late', content }], { timeout: 2000 });
        expect(report.steps[0].status).toBe('ok');
    });

    it('only warns when the tour skips missing targets', async () => {
        const steps = [{ target: '#gone', content }];
        const report = await checkTour(new FakePage(), { steps, onMissingTarget: 'skip' }, fast);
        expect(report.ok).toBe(true);
        expect(report.steps[0]).toMatchObject({ status: 'missing', level: 'warning' });

        // The step's own setting wins.
        const strict = [{ target: '#gone', content, onMissingTarget: 'close' as const }];
        expect((await checkTour(new FakePage(), { steps: strict, onMissingTarget: 'skip' }, fast)).ok).toBe(false);
    });

    it('honours showIf, and checks the step when it needs the browser', async () => {
        const isAdmin = ({ user }: { user: { role?: string } }) => user.role === 'admin';
        const tour = [
            { target: '#gone', content, showIf: isAdmin },
            {
                target: '#gone',
                content,
                showIf: () => {
                    throw new Error('window is not defined');
                },
            },
        ];
        const statuses = async (user?: { role: string }) =>
            (await checkTour(new FakePage(), tour, { ...fast, user })).steps.map((step) => step.status);
        expect(await statuses()).toEqual(['skipped', 'missing']);
        expect(await statuses({ role: 'admin' })).toEqual(['missing', 'missing']);
    });

    it('leaves out ignored steps and targets it cannot check', async () => {
        const report = await checkTour(
            new FakePage(),
            [
                { target: '#gone', content },
                { id: 'gone', target: '#gone', content },
                { target: () => null, content },
            ],
            { ...fast, ignore: [0, 'gone'] },
        );
        expect(report.ok).toBe(true);
        expect(report.steps.map((step) => [step.status, step.level])).toEqual([
            ['skipped', 'ok'],
            ['skipped', 'ok'],
            ['skipped', 'warning'],
        ]);
    });

    it('navigates only when needed, relative to the app', async () => {
        const page = new FakePage('about:blank');
        await checkTour(
            page,
            [
                { content },
                { url: '/', content },
                { url: '/reports/list', content },
                { url: 'details', content },
                { content },
            ],
            { ...fast, baseURL: 'http://app.test' },
        );
        expect(page.visited).toEqual([
            'http://app.test',
            'http://app.test/reports/list',
            'http://app.test/reports/details',
        ]);
    });

    it('opens the page of an ignored step for the steps that follow it', async () => {
        const page = new FakePage();
        const tour = [{ id: 'a', url: '/a', content }, { content }];
        await checkTour(page, tour, { ...fast, ignore: ['a'] });
        expect(page.visited).toEqual(['http://app.test/a']);
    });

    it('explains targets that are missing because of the page', async () => {
        const page = new FakePage();
        page.status = 404;
        const notFound = await checkTour(page, [{ url: '/a', target: '#gone', content }, { url: '/b', content }], fast);
        expect(notFound.steps[0].message).toContain('HTTP 404');
        expect(notFound.steps[1]).toMatchObject({ status: 'centered', level: 'warning' });

        const guarded = new FakePage();
        guarded.goto = async () => {
            guarded.url = () => 'http://app.test/login';
            return { status: () => 200 };
        };
        const redirected = await checkTour(guarded, [{ url: '/a', target: '#gone', content }], fast);
        expect(redirected.steps[0].message).toContain('/a redirected to http://app.test/login');
    });

    it('keeps going when a page cannot be opened', async () => {
        const page = new FakePage();
        page.goto = async () => {
            throw new Error('net::ERR_CONNECTION_REFUSED\nCall log');
        };
        const report = await checkTour(page, [{ url: '/a', content }, { content }], fast);
        expect(report.steps.map((step) => step.message)).toEqual([
            'Could not open /a: net::ERR_CONNECTION_REFUSED',
            'Could not open /a: net::ERR_CONNECTION_REFUSED',
        ]);
    });

    it('runs prepare before each step and reports its failures', async () => {
        const page = new FakePage();
        const prepare = jest.fn(async (_page: FakePage, _step: unknown, index: number) => {
            if (index === 1) {
                throw new Error('no menu');
            }
            addTarget('menu');
        });
        const tour = [{ target: '#menu', content }, { target: '#menu', content }];
        const report = await checkTour(page, tour, { ...fast, prepare });
        expect(prepare).toHaveBeenCalledWith(page, tour[0], 0);
        expect(report.steps[0].status).toBe('ok');
        expect(report.steps[1]).toMatchObject({ level: 'error', message: 'prepare() failed: no menu' });
    });

    it('survives a redirect while looking, but not a closed page', async () => {
        addTarget('search');
        const page = new FakePage();
        const evaluate = page.evaluate.bind(page);
        page.evaluate = async () => {
            page.evaluate = evaluate;
            throw new Error('page.evaluate: Execution context was destroyed, most likely because of a navigation');
        };
        const tour = [{ target: '#search', content }];
        expect((await checkTour(page, tour, { timeout: 1000 })).ok).toBe(true);

        page.evaluate = async () => {
            throw new Error('Target page, context or browser has been closed');
        };
        await expect(checkTour(page, tour, { timeout: 1000 })).rejects.toThrow('has been closed');
    });

    it('rejects blank pages and empty tours instead of passing them', async () => {
        await expect(checkTour(new FakePage('about:blank'), [{ content }])).rejects.toThrow('page is blank');
        await expect(checkTour(new FakePage(), [])).rejects.toThrow('non-empty');
        await expect(checkTour(new FakePage(), undefined as never)).rejects.toThrow('non-empty');
    });

    it('sets the viewport', async () => {
        const page = new FakePage();
        await checkTour(page, [{ content }], { viewport: { width: 390, height: 844 } });
        expect(page.viewport).toEqual({ width: 390, height: 844 });
    });
});

describe('formatReport', () => {
    it('is readable', () => {
        const report: TourReport = {
            ok: false,
            steps: [
                { index: 0, title: 'Welcome', status: 'centered', level: 'ok' },
                {
                    index: 1,
                    id: 'find',
                    title: 'Find',
                    target: '#search',
                    url: 'http://app.test/',
                    status: 'missing',
                    level: 'error',
                    message: 'No element matches after 5000 ms.',
                },
                { index: 2, status: 'skipped', level: 'ok', message: 'Not checked: ignored.' },
            ],
        };
        expect(formatReport(report)).toBe(
            [
                'Tour is broken: 1 problem, 1 not checked, 3 steps',
                '  ok    steps[0] "Welcome": centered',
                '  FAIL  steps[1] "Find" (id: find): missing',
                '        selector: #search',
                '        page: http://app.test/',
                '        No element matches after 5000 ms.',
                '  skip  steps[2]: skipped',
                '        Not checked: ignored.',
            ].join('\n'),
        );
    });
});

describe('expectTour', () => {
    it('resolves for a working tour', async () => {
        await expect(expectTour(new FakePage(), [{ content }])).resolves.toBeUndefined();
    });

    it('throws one error with every problem and no noise', async () => {
        const tour = [{ content }, { target: '#a', content }, { target: '#b', content }];
        const error: Error = await expectTour(new FakePage(), tour, fast).then(
            () => new Error('did not throw'),
            (reason) => reason,
        );
        expect(error.message).toContain('Tour is broken: 2 problems');
        expect(error.message).toContain('selector: #a');
        expect(error.message).toContain('selector: #b');
        expect(error.message).not.toContain('steps[0]');
    });
});
