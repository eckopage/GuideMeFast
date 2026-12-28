import { readFileSync } from 'fs';
import { join } from 'path';
import * as ts from 'typescript';
import type { EnhancedGuideMeFast } from '../core';
import { addTarget, button, flush, tooltip } from './helpers/dom';

/**
 * Runs the "after" samples of the migration guides, so that they cannot drift
 * from the real API. A sample is a code block marked with `<!-- sample: name -->`.
 */
function sample(file: string, name: string): string {
    const text = readFileSync(join(__dirname, '../../docs', file), 'utf8');
    const match = new RegExp(`<!-- sample: ${name} -->\\n\`\`\`\\w+\\n([\\s\\S]*?)\\n\`\`\``).exec(text);
    if (!match) {
        throw new Error(`No sample "${name}" in ${file}`);
    }
    return match[1];
}

let tour: EnhancedGuideMeFast | undefined;

/** `globals` stands for the reader's own code. */
function run(file: string, name: string, globals: Record<string, unknown> = {}): EnhancedGuideMeFast {
    const code = ts.transpile(sample(file, name), {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2019,
        esModuleInterop: true,
    });
    const load = (id: string): unknown =>
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        id === 'guidemefast/vanilla' ? require('../vanilla') : {};
    const names = Object.keys(globals);
    // eslint-disable-next-line no-new-func -- runs our own documentation
    const result = new Function('require', 'exports', ...names, `${code}\nreturn tour;`)(
        load,
        {},
        ...names.map((key) => globals[key]),
    ) as EnhancedGuideMeFast;
    tour = result;
    return result;
}

const INTRO = 'migrating-from-introjs.md';
const SHEPHERD = 'migrating-from-shepherd.md';

describe('migration guides', () => {
    let log: jest.SpyInstance;

    beforeEach(() => {
        document.body.innerHTML = '';
        localStorage.clear();
        log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    });

    afterEach(() => {
        tour?.destroy();
        tour = undefined;
        log.mockRestore();
    });

    describe('from Intro.js', () => {
        it('runs the converted tour', async () => {
            addTarget('search');
            addTarget('new-report');
            const converted = run(INTRO, 'basic');
            await flush();
            expect(tooltip()).toHaveTextContent('A quick look around.');
            await converted.next();
            await converted.next();
            expect(button('next')).toHaveTextContent('Got it');
            await converted.next();
            expect(log.mock.calls).toEqual([['completed'], ['closed', 'complete']]);
        });

        it('converts data-intro attributes in the order Intro.js uses', async () => {
            const last = addTarget('last');
            last.setAttribute('data-intro', 'Unnumbered');
            last.setAttribute('data-disable-interaction', 'true');
            const second = addTarget('second');
            second.setAttribute('data-intro', 'Second');
            second.setAttribute('data-step', '2');
            second.setAttribute('data-position', 'bottom-left-aligned');
            second.setAttribute('data-tooltip-class', 'wide');
            const first = addTarget('first');
            first.setAttribute('data-intro', 'First');
            first.setAttribute('data-title', 'Hello');
            first.setAttribute('data-step', '1');
            first.setAttribute('data-position', 'floating');

            const { steps } = run(INTRO, 'attributes').config;
            await flush();

            expect(steps.map((step) => step.content)).toEqual(['First', 'Second', 'Unnumbered']);
            expect(steps[0]).toMatchObject({ title: 'Hello', placement: 'center', interactive: true });
            expect(steps[0].target).toBe(first);
            expect(steps[1]).toMatchObject({ placement: 'bottom', customClass: 'wide' });
            expect(steps[2]).toMatchObject({ placement: 'bottom', interactive: false });
            expect(tooltip()).toHaveTextContent('First');
        });

        it('has a valid declarative configuration', () => {
            document.body.innerHTML = sample(INTRO, 'declarative');
            const config = document.querySelector('[data-guidemefast-auto]')?.getAttribute('data-guidemefast-config');
            expect(JSON.parse(config || '').steps[0]).toMatchObject({ target: '#search' });
        });

        it('shows a tour once, and not to users who opted out in Intro.js', async () => {
            const first = run(INTRO, 'once');
            await flush();
            expect(first.isActive).toBe(true);
            first.close();
            const again = run(INTRO, 'once');
            await flush();
            expect(again.isActive).toBe(false);

            localStorage.clear();
            document.cookie = 'introjs-dontShowAgain=true';
            const optedOut = run(INTRO, 'once');
            await flush();
            document.cookie = 'introjs-dontShowAgain=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
            expect(optedOut.isActive).toBe(false);
        });
    });

    describe('from Shepherd.js', () => {
        it('runs the converted tour', async () => {
            addTarget('search');
            const menu = addTarget('menu');
            addTarget('export');
            const converted = run(SHEPHERD, 'basic', { currentUser: { canExport: true } });
            await flush();
            await converted.next();
            expect(button('next')).toBeNull();
            menu.click();
            await flush();
            expect(converted.getCurrentStep()?.id).toBe('export');
            expect(button('prev')).toHaveTextContent('Back');
            expect(button('next')).toHaveTextContent('Done');
            converted.close();
            expect(log).toHaveBeenCalledWith('canceled', 'close');
        });

        it('leaves out steps whose showIf is false', async () => {
            const converted = run(SHEPHERD, 'basic', { currentUser: { canExport: false } });
            await flush();
            await converted.next();
            expect(converted.isLastStep()).toBe(true);
        });

        it('renders custom buttons', async () => {
            addTarget('pricing');
            const converted = run(SHEPHERD, 'buttons');
            await flush();
            document.querySelector<HTMLElement>('#to-pricing')?.click();
            await flush();
            expect(converted.getCurrentStep()?.id).toBe('pricing');
            expect(document.querySelector('#to-pricing')).toBeNull();
            button('next')?.click();
            await flush();
            expect(converted.isActive).toBe(false);
        });

        it('continues when the user has typed enough', async () => {
            const input = document.createElement('input');
            input.id = 'project-name';
            document.body.appendChild(input);
            input.getBoundingClientRect = addTarget('save').getBoundingClientRect;
            const converted = run(SHEPHERD, 'advance');
            await flush();
            input.value = 'ab';
            input.dispatchEvent(new Event('input', { bubbles: true }));
            await flush();
            expect(converted.currentStep).toBe(0);
            input.value = 'abc';
            input.dispatchEvent(new Event('input', { bubbles: true }));
            await flush();
            expect(converted.currentStep).toBe(1);
        });

        it('prepares the next step in onNext', async () => {
            addTarget('menu');
            const openSettingsPanel = jest.fn(async () => {
                addTarget('theme');
            });
            const converted = run(SHEPHERD, 'prepare', { openSettingsPanel });
            await flush();
            await converted.next();
            expect(openSettingsPanel).toHaveBeenCalledTimes(1);
            expect(tooltip()).toHaveTextContent('Pick a color.');
        });
    });

    it.each([INTRO, SHEPHERD])('escapes user input in %s', async (file) => {
        history.replaceState(null, '', '/?project=%3Cimg%20src%3Dx%3E');
        const escaped = run(file, 'escape');
        history.replaceState(null, '', '/');
        await escaped.start();
        expect(tooltip()).toHaveTextContent('Welcome to <img src=x>.');
        expect(tooltip().querySelector('img')).toBeNull();
    });
});
