import { EnhancedGuideMeFast } from '../tour';
import type { TourConfig, TourEvent, TourStorage } from '../types';
import { addTarget, button, flush, press, setRect, tooltip } from '../../__tests__/helpers/dom';

let tour: EnhancedGuideMeFast;

const create = (config: TourConfig): EnhancedGuideMeFast => (tour = new EnhancedGuideMeFast(config));
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const click = async (action: string): Promise<void> => {
    button(action)!.click();
    await flush();
};

function memoryStorage(): TourStorage & { data: Record<string, string> } {
    const data: Record<string, string> = {};
    return {
        data,
        getItem: (key) => data[key] ?? null,
        setItem: (key, value) => {
            data[key] = value;
        },
        removeItem: (key) => {
            delete data[key];
        },
    };
}

beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
});

afterEach(() => tour?.destroy());

describe('waitForTarget', () => {
    it('keeps the current step, busy, until the target appears', async () => {
        create({ waitForTarget: 1000, steps: [{ content: 'one' }, { target: '#late', content: 'two' }] });
        await tour.start();
        const moving = tour.next();
        await flush();
        expect(tooltip()).toHaveTextContent('one');
        expect(tooltip()).toHaveAttribute('aria-busy', 'true');
        addTarget('late');
        await moving;
        expect(tooltip()).toHaveTextContent('two');
        expect(tooltip()).toHaveAttribute('aria-busy', 'false');
        expect(tour.currentStep).toBe(1);
    });

    it('waits for an element that is present but hidden', async () => {
        const el = addTarget('panel', { top: 0, left: 0, width: 0, height: 0 });
        create({ steps: [{ target: '#panel', content: 'panel', waitForTarget: true }] });
        const starting = tour.start();
        await flush();
        expect(document.querySelector<HTMLElement>('.guidemefast-overlay')!.style.display).toBe('none');
        setRect(el, { top: 10, left: 10, width: 50, height: 50 });
        await starting;
        expect(document.querySelector<HTMLElement>('.guidemefast-overlay')!.style.display).toBe('');
        expect(tooltip()).toHaveTextContent('panel');
    });

    it('can be closed while waiting', async () => {
        create({ waitForTarget: true, steps: [{ target: '#never', content: 'x' }] });
        const starting = tour.start();
        await flush();
        press('Escape');
        await starting;
        expect(tour.isActive).toBe(false);
        expect(document.querySelector('.guidemefast-overlay')).toBeNull();
    });
});

describe('onMissingTarget', () => {
    const steps = [{ content: 'one' }, { target: '#nope', content: 'two' }, { content: 'three' }];

    it('centres the step by default', async () => {
        create({ steps });
        await tour.start(1);
        expect(tooltip()).toHaveTextContent('two');
    });

    it('skips the step in both directions', async () => {
        create({ steps, onMissingTarget: 'skip' });
        await tour.start();
        await tour.next();
        expect(tour.currentStep).toBe(2);
        await tour.prev();
        expect(tour.currentStep).toBe(0);
    });

    it('completes when the last step is missing', async () => {
        const onComplete = jest.fn();
        create({ steps: steps.slice(0, 2), onMissingTarget: 'skip', onComplete });
        await tour.start();
        await tour.next();
        expect(onComplete).toHaveBeenCalledTimes(1);
        expect(tour.isActive).toBe(false);
    });

    it('goes back to a visible step when the first one is missing', async () => {
        create({ steps: [{ target: '#nope', content: 'a' }, { content: 'b' }], onMissingTarget: 'skip' });
        await tour.start();
        expect(tour.currentStep).toBe(1);
        await tour.prev();
        expect(tour.currentStep).toBe(1);
        expect(tour.isActive).toBe(true);
    });

    it('closes with the reason "missing"', async () => {
        const onClose = jest.fn();
        create({ steps, onMissingTarget: 'close', onClose });
        await tour.start(1);
        expect(onClose).toHaveBeenCalledWith('missing');
    });
});

describe('showIf and nextStep', () => {
    it('leaves hidden steps out of the flow and the counter', async () => {
        create({
            steps: [
                { content: 'one' },
                { content: 'admins', showIf: ({ user }) => user.role === 'admin' },
                { content: 'three' },
            ],
        });
        await tour.start();
        expect(tooltip()).toHaveTextContent('1 of 2');
        await tour.next();
        expect(tour.currentStep).toBe(2);
        expect(tooltip()).toHaveTextContent('2 of 2');
        expect(tour.isLastStep()).toBe(true);
        tour.setUserContext({ role: 'admin' });
        await tour.prev();
        await tour.next();
        expect(tooltip()).toHaveTextContent('admins');
    });

    it('does not start when every step is hidden', async () => {
        create({ steps: [{ content: 'x', showIf: () => false }] });
        expect(await tour.start()).toBe(false);
        expect(tour.isActive).toBe(false);
    });

    it('branches by id and returns the way the user came', async () => {
        create({
            steps: [
                { content: 'start', nextStep: () => 'c' },
                { content: 'b' },
                { id: 'c', content: 'c', nextStep: null },
                { content: 'd' },
            ],
        });
        await tour.start();
        await tour.next();
        expect(tour.currentStep).toBe(2);
        expect(button('next')).toHaveTextContent('Finish');
        await tour.prev();
        expect(tour.currentStep).toBe(0);
        await tour.goToStep('c');
        await tour.next();
        expect(tour.isActive).toBe(false);
    });
});

describe('interactive steps', () => {
    it('advances on the real action and hides Next', async () => {
        const target = addTarget('save');
        const onClick = jest.fn();
        target.addEventListener('click', onClick);
        create({ steps: [{ target: '#save', content: 'Click it', advanceOn: 'click' }, { content: 'Done' }] });
        await tour.start();
        expect(button('next')).toBeNull();
        expect(tooltip()).toHaveAttribute('aria-modal', 'false');
        press('ArrowRight', {}, document.body);
        await flush();
        expect(tour.currentStep).toBe(0);
        target.click();
        await flush();
        expect(onClick).toHaveBeenCalledTimes(1);
        expect(tour.currentStep).toBe(1);
        expect(tooltip()).toHaveAttribute('aria-modal', 'true');
        target.click();
        await flush();
        expect(tour.isActive).toBe(true);
    });

    it('honours `when` and keeps Next on request', async () => {
        const target = addTarget('field');
        create({
            steps: [
                { target: '#field', content: 'x', showNext: true, advanceOn: { event: 'input', when: () => ready } },
                { content: 'Done' },
            ],
        });
        let ready = false;
        await tour.start();
        expect(button('next')).not.toBeNull();
        target.dispatchEvent(new Event('input', { bubbles: true }));
        await flush();
        expect(tour.currentStep).toBe(0);
        ready = true;
        target.dispatchEvent(new Event('input', { bubbles: true }));
        await flush();
        expect(tour.currentStep).toBe(1);
    });

    it('shows Next when the target is missing, so nobody gets stuck', async () => {
        create({ steps: [{ target: '#gone', content: 'x', advanceOn: 'click' }] });
        await tour.start();
        expect(button('next')).not.toBeNull();
    });

    it('does not take the focus from a field the app has just focused', async () => {
        const target = addTarget('field');
        create({ steps: [{ content: 'x' }, { target: '#field', content: 'y', interactive: true }] });
        await tour.start();
        target.focus();
        await tour.next();
        expect(document.activeElement).toBe(target);
    });

    it('includes the target in the Tab order and leaves its keys alone', async () => {
        const target = addTarget('menu');
        create({ steps: [{ target: '#menu', content: 'x', interactive: true }, { content: 'y' }] });
        await tour.start();
        target.focus();
        press('ArrowRight', {}, target);
        await flush();
        expect(tour.currentStep).toBe(0);
        press('Tab', {}, target);
        expect(tooltip().contains(document.activeElement) || document.activeElement === target).toBe(true);
    });
});

describe('persist', () => {
    const steps = [{ content: 'one' }, { id: 'two', content: 'two' }, { content: 'three' }];

    it('resumes where the page was left', async () => {
        const storage = memoryStorage();
        create({ id: 'intro', steps, persist: { storage } });
        await tour.start();
        await tour.next();
        tour.destroy();
        expect(Object.keys(storage.data)).toEqual(['guidemefast:intro']);

        create({ id: 'intro', steps: [{ content: 'new' }, ...steps], persist: { storage } });
        expect(await tour.resume()).toBe(true);
        expect(tooltip()).toHaveTextContent('two');
        await click('close');
        expect(await tour.resume()).toBe(false);
        expect(await tour.start()).toBe(true);
        expect(tour.currentStep).toBe(0);
    });

    it('shows a `once` tour once, until restart() or a new version', async () => {
        const storage = memoryStorage();
        create({ steps, persist: { storage, once: true, version: 1 } });
        await tour.start();
        tour.complete();
        expect(tour.getSavedState()).toMatchObject({ status: 'completed' });
        expect(await tour.start()).toBe(false);
        expect(await tour.restart()).toBe(true);
        await click('close');
        expect(await create({ steps, persist: { storage, once: true, version: 1 } }).start()).toBe(false);
        expect(await create({ steps, persist: { storage, once: true, version: 2 } }).start()).toBe(true);
    });

    it('works without storage access', async () => {
        const broken = (): never => {
            throw new Error('denied');
        };
        create({ steps, persist: { storage: { getItem: broken, setItem: broken, removeItem: broken } } });
        expect(await tour.start()).toBe(true);
        await tour.next();
        expect(tour.currentStep).toBe(1);
    });
});

describe('multi-page tours', () => {
    afterEach(() => window.history.replaceState(null, '', '/'));

    it('navigates with the router and waits for the new page', async () => {
        const navigate = jest.fn((url: string) => {
            window.history.pushState(null, '', url);
            setTimeout(() => addTarget('filter'), 20);
        });
        create({ steps: [{ url: '/', content: 'home' }, { url: '/reports', target: '#filter', content: 'filter' }], navigate });
        await tour.start();
        await tour.next();
        expect(navigate).toHaveBeenCalledWith('/reports', expect.objectContaining({ content: 'filter' }));
        expect(tooltip()).toHaveTextContent('filter');
        await tour.prev();
        expect(window.location.pathname).toBe('/');
    });

    it('resumes only on the page of the saved step', async () => {
        const steps = [{ url: '/', content: 'home' }, { url: '/reports', content: 'reports' }];
        const navigate = jest.fn();
        create({ steps, navigate: () => new Promise<void>(() => undefined) });
        await tour.start();
        void tour.next();
        await flush();
        tour.destroy();

        create({ steps, navigate });
        expect(await tour.resume()).toBe(false);
        expect(navigate).not.toHaveBeenCalled();
        window.history.replaceState(null, '', '/reports/?page=2');
        expect(await tour.resume()).toBe(true);
        expect(tooltip()).toHaveTextContent('reports');
    });
});

describe('onEvent', () => {
    it('reports the whole journey', async () => {
        const events: TourEvent[] = [];
        create({ id: 'intro', steps: [{ id: 'a', content: 'a' }, { content: 'b', target: '#no' }], onEvent: (e) => events.push(e) });
        await tour.start();
        await sleep(15);
        await tour.next();
        await click('close');
        expect(events.map((e) => e.type)).toEqual([
            'tour_start', 'step_view', 'step_leave', 'target_missing', 'step_view', 'step_leave', 'tour_dismiss',
        ]);
        expect(events[2]).toMatchObject({ tourId: 'intro', stepId: 'a', stepNumber: 1, totalSteps: 2 });
        expect(events[2].stepDuration).toBeGreaterThanOrEqual(10);
        expect(events[6].reason).toBe('close');
    });

    it('survives a throwing callback', async () => {
        const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        create({ steps: [{ content: 'a' }], onEvent: () => { throw new Error('boom'); } });
        expect(await tour.start()).toBe(true);
        expect(error).toHaveBeenCalled();
        tour.destroy();
        error.mockRestore();
    });
});
