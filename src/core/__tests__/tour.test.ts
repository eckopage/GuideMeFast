import { EnhancedGuideMeFast } from '../tour';
import type { TourConfig, TourStep } from '../types';
import { addTarget, button, flush, press, setRect, tooltip } from '../../__tests__/helpers/dom';

const steps = (): TourStep[] => [
    { target: '#one', title: 'First', content: 'Step <b>one</b>' },
    { target: '#two', title: 'Second', content: 'Step two', placement: 'top' },
    { title: 'Last', content: 'Centred step' },
];

let tour: EnhancedGuideMeFast | null = null;

async function startTour(config: Partial<TourConfig> = {}): Promise<EnhancedGuideMeFast> {
    addTarget('one');
    addTarget('two', { top: 500, left: 200, width: 100, height: 30 });
    tour = new EnhancedGuideMeFast({ steps: steps(), ...config });
    await tour.start();
    await flush();
    return tour;
}

afterEach(() => {
    tour?.destroy();
    tour = null;
});

describe('lifecycle', () => {
    it('renders the overlay, the first step and calls onStart / onStepChange', async () => {
        const onStart = jest.fn();
        const onStepChange = jest.fn();
        await startTour({ onStart, onStepChange });

        expect(document.querySelector('.guidemefast-overlay')).toBeInTheDocument();
        expect(tooltip()).toHaveTextContent('First');
        expect(tooltip().querySelector('.guidemefast-body')?.innerHTML).toBe('Step <b>one</b>');
        expect(onStart).toHaveBeenCalledTimes(1);
        expect(onStepChange).toHaveBeenCalledWith(0, expect.objectContaining({ title: 'First' }));
    });

    it('does nothing without steps or when already active', async () => {
        const empty = new EnhancedGuideMeFast({ steps: [] });
        await empty.start();
        expect(empty.isActive).toBe(false);

        const onStart = jest.fn();
        const t = await startTour({ onStart });
        await t.start();
        expect(onStart).toHaveBeenCalledTimes(1);
        expect(document.querySelectorAll('.guidemefast-overlay')).toHaveLength(1);
    });

    it('can start at a given step (clamped)', async () => {
        addTarget('one');
        tour = new EnhancedGuideMeFast({ steps: steps() });
        await tour.start(99);
        expect(tour.currentStep).toBe(2);
    });

    it('navigates with next / prev / goToStep and reports progress', async () => {
        const t = await startTour();
        await t.next();
        expect(t.currentStep).toBe(1);
        expect(tooltip()).toHaveTextContent('Second');
        expect(t.getProgress()).toBe(67);

        await t.prev();
        expect(t.currentStep).toBe(0);
        await t.prev();
        expect(t.currentStep).toBe(0);

        await t.goToStep(2);
        expect(t.isLastStep()).toBe(true);
        await t.goToStep(10);
        expect(t.currentStep).toBe(2);
    });

    it('completes on the last step', async () => {
        const onComplete = jest.fn();
        const onClose = jest.fn();
        const t = await startTour({ onComplete, onClose });
        await t.goToStep(2);
        await t.next();
        expect(onComplete).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledWith('complete');
        expect(t.isActive).toBe(false);
        expect(document.querySelector('.guidemefast-overlay')).toBeNull();
    });

    it('skips with the step handler first, then the tour handler', async () => {
        const tourSkip = jest.fn();
        const stepSkip = jest.fn();
        const onClose = jest.fn();
        addTarget('one');
        tour = new EnhancedGuideMeFast({
            steps: [{ target: '#one', content: 'a', onSkip: stepSkip }, { content: 'b' }, { content: 'c' }],
            onSkip: tourSkip,
            onClose,
        });
        await tour.start();
        await tour.skip();
        expect(stepSkip).toHaveBeenCalled();
        expect(tourSkip).not.toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledWith('skip');

        await tour.start(1);
        await tour.skip();
        expect(tourSkip).toHaveBeenCalledTimes(1);
    });

    it('restores focus to the previously focused element on close', async () => {
        const opener = document.createElement('button');
        document.body.appendChild(opener);
        opener.focus();
        const t = await startTour();
        expect(document.activeElement).toBe(tooltip());
        t.close();
        expect(document.activeElement).toBe(opener);
    });

    it('can be restarted after closing', async () => {
        const t = await startTour();
        t.stop();
        await t.start();
        expect(t.isActive).toBe(true);
        expect(t.currentStep).toBe(0);
    });
});

describe('step hooks', () => {
    it('awaits async onNext and blocks double clicks while loading', async () => {
        let resolve!: () => void;
        const onNext = jest.fn(() => new Promise<void>((r) => (resolve = r)));
        addTarget('one');
        tour = new EnhancedGuideMeFast({ steps: [{ target: '#one', content: 'a', onNext }, { content: 'b' }] });
        await tour.start();

        const pending = tour.next();
        expect(button('next')).toBeDisabled();
        expect(button('next')).toHaveTextContent('Loading…');
        void tour.next();
        expect(onNext).toHaveBeenCalledTimes(1);

        resolve();
        await pending;
        expect(tour.currentStep).toBe(1);
        expect(button('next')).not.toBeDisabled();
    });

    it('stays on the step when a hook throws', async () => {
        const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        addTarget('one');
        tour = new EnhancedGuideMeFast({
            steps: [{ target: '#one', content: 'a', onNext: () => Promise.reject(new Error('nope')) }, { content: 'b' }],
        });
        await tour.start();
        await tour.next();
        expect(tour.currentStep).toBe(0);
        expect(button('next')).toHaveTextContent('Next');
        expect(error).toHaveBeenCalled();
    });

    it('does not advance when the tour was closed during a hook', async () => {
        addTarget('one');
        const t: EnhancedGuideMeFast = new EnhancedGuideMeFast({
            steps: [{ target: '#one', content: 'a', onNext: async () => t.close() }, { content: 'b' }],
        });
        tour = t;
        await t.start();
        await t.next();
        expect(t.isActive).toBe(false);
        expect(document.querySelector('.guidemefast-overlay')).toBeNull();
    });

    it('calls onShow after rendering each step', async () => {
        const onShow = jest.fn(() => expect(tooltip()).toHaveTextContent('a'));
        addTarget('one');
        tour = new EnhancedGuideMeFast({ steps: [{ target: '#one', content: 'a', onShow }] });
        await tour.start();
        expect(onShow).toHaveBeenCalledTimes(1);
    });
});

describe('user interaction', () => {
    it('handles the tooltip buttons', async () => {
        const onClose = jest.fn();
        const t = await startTour({ onClose });
        button('next')?.click();
        await flush();
        expect(t.currentStep).toBe(1);
        button('prev')?.click();
        await flush();
        expect(t.currentStep).toBe(0);
        button('close')?.click();
        expect(onClose).toHaveBeenCalledWith('close');
    });

    it('hides prev on the first step, skip on the last and labels finish', async () => {
        const t = await startTour();
        expect(button('prev')).toBeNull();
        expect(button('skip')).toBeInTheDocument();
        await t.goToStep(2);
        expect(button('skip')).toBeNull();
        expect(button('next')).toHaveTextContent('Finish');
    });

    it('respects showSkip / showPrev / showNext', async () => {
        addTarget('one');
        tour = new EnhancedGuideMeFast({
            steps: [{ content: 'a' }, { content: 'b', showSkip: false, showPrev: false, showNext: false }],
        });
        await tour.start(1);
        expect(button('skip')).toBeNull();
        expect(button('prev')).toBeNull();
        expect(button('next')).toBeNull();
    });

    it('closes on Escape unless disabled', async () => {
        const onClose = jest.fn();
        await startTour({ onClose });
        press('Escape');
        expect(onClose).toHaveBeenCalledWith('escape');

        tour?.destroy();
        const stays = await startTour({ closeOnEscape: false });
        press('Escape');
        expect(stays.isActive).toBe(true);
    });

    it('navigates with the arrow keys', async () => {
        const t = await startTour();
        press('ArrowRight');
        await flush();
        expect(t.currentStep).toBe(1);
        press('ArrowLeft');
        await flush();
        expect(t.currentStep).toBe(0);
    });

    it('ignores keyboard shortcuts when keyboard support is disabled', async () => {
        const t = await startTour({ keyboard: { enabled: false } });
        press('ArrowRight');
        await flush();
        expect(t.currentStep).toBe(0);
    });

    it('closes on backdrop click only when enabled', async () => {
        const t = await startTour();
        (document.querySelector('.guidemefast-backdrop') as HTMLElement).click();
        expect(t.isActive).toBe(true);

        t.updateConfig({ closeOnClickOutside: true });
        const onClose = jest.fn();
        t.config.onClose = onClose;
        (document.querySelector('.guidemefast-backdrop') as HTMLElement).click();
        expect(onClose).toHaveBeenCalledWith('backdrop');
    });

    it('traps focus inside the tooltip', async () => {
        await startTour();
        const controls = Array.prototype.slice.call(tooltip().querySelectorAll('button')) as HTMLElement[];
        controls.forEach((el) => {
            el.getClientRects = () => [{}] as unknown as DOMRectList;
        });
        const first = controls[0];
        const last = controls[controls.length - 1];

        last.focus();
        expect(press('Tab').defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(first);

        first.focus();
        press('Tab', { shiftKey: true });
        expect(document.activeElement).toBe(last);
    });
});

describe('rendering', () => {
    it('exposes dialog semantics, progress and a live region', async () => {
        await startTour();
        const dialog = tooltip();
        expect(dialog).toHaveAttribute('role', 'dialog');
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(dialog).toHaveAttribute('aria-label', 'Tour step 1: First');
        expect(document.querySelector('[role="progressbar"]')).toHaveAttribute('aria-valuenow', '1');
        expect(document.querySelector('.guidemefast-step-counter')).toHaveTextContent('1 of 3');
        expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('1 of 3: First');
    });

    it('escapes titles but renders content as HTML', async () => {
        addTarget('one');
        tour = new EnhancedGuideMeFast({ steps: [{ title: '<img src=x onerror=alert(1)>', content: '<em>ok</em>' }] });
        await tour.start();
        expect(tooltip().querySelector('img')).toBeNull();
        expect(tooltip().querySelector('em')).toBeInTheDocument();
    });

    it('supports function titles and content with the resolved texts', async () => {
        tour = new EnhancedGuideMeFast({
            locale: 'pl',
            steps: [{ title: (t) => `${t.next}!`, content: (t) => t.finish }],
        });
        await tour.start();
        expect(tooltip()).toHaveTextContent('Dalej!');
        expect(tooltip()).toHaveTextContent('Zakończ');
    });

    it('translates the UI and applies custom texts per tour and per step', async () => {
        addTarget('one');
        tour = new EnhancedGuideMeFast({
            locale: 'pl',
            customTexts: { skip: 'Nie teraz' },
            steps: [{ target: '#one', content: 'a', customTexts: { next: 'Pokaż więcej' } }, { content: 'b' }],
        });
        await tour.start();
        expect(button('next')).toHaveTextContent('Pokaż więcej');
        expect(button('skip')).toHaveTextContent('Nie teraz');
        expect(document.querySelector('.guidemefast-step-counter')).toHaveTextContent('1 z 2');
    });

    it('can hide the progress bar and step numbers', async () => {
        await startTour({ showProgress: false, showStepNumbers: false });
        expect(document.querySelector('.guidemefast-progress')).toBeNull();
        expect(document.querySelector('.guidemefast-step-counter')).toBeNull();
    });

    it('applies theme, class names, CSS variables, z-index and custom styles', async () => {
        await startTour({
            theme: 'dark',
            className: 'brand-tour',
            zIndex: 42,
            backdropOpacity: 0.4,
            cssVariables: { '--gmf-primary': '#e11d48', 'gmf-radius': '4px' },
            customStyles: { tooltip: { maxWidth: 500 } },
        });
        const overlay = document.querySelector('.guidemefast-overlay') as HTMLElement;
        expect(overlay).toHaveClass('guidemefast-theme-dark', 'brand-tour');
        expect(overlay.style.zIndex).toBe('42');
        expect(overlay.style.getPropertyValue('--gmf-backdrop-opacity')).toBe('0.4');
        expect(overlay.style.getPropertyValue('--gmf-primary')).toBe('#e11d48');
        expect(overlay.style.getPropertyValue('--gmf-radius')).toBe('4px');
        expect(tooltip().style.maxWidth).toBe('500px');
    });

    it('adds the step custom class', async () => {
        tour = new EnhancedGuideMeFast({ steps: [{ content: 'a', customClass: 'wide' }] });
        await tour.start();
        expect(tooltip()).toHaveClass('guidemefast-tooltip', 'wide');
    });

    it('renders a custom template and wires data-gmf-action buttons', async () => {
        const renderTooltip = jest.fn(
            (ctx) => `<p class="mine">${ctx.escapeHtml(ctx.title)} ${ctx.stepIndex + 1}/${ctx.totalSteps}</p><button data-gmf-action="next">Go</button>`,
        );
        const t = await startTour({ renderTooltip });
        expect(tooltip()).toHaveClass('guidemefast-tooltip--custom');
        expect(tooltip().querySelector('.mine')).toHaveTextContent('First 1/3');
        expect(tooltip().querySelector('.guidemefast-arrow')).toBeInTheDocument();
        (tooltip().querySelector('button') as HTMLElement).click();
        await flush();
        expect(t.currentStep).toBe(1);
        expect(renderTooltip).toHaveBeenLastCalledWith(expect.objectContaining({ isFirst: false, progress: 67 }));
    });

    it('accepts an element from a custom template', async () => {
        tour = new EnhancedGuideMeFast({
            steps: [{ content: 'a' }],
            renderTooltip: () => {
                const el = document.createElement('section');
                el.textContent = 'element template';
                return el;
            },
        });
        await tour.start();
        expect(tooltip().querySelector('section')).toHaveTextContent('element template');
    });

    it('follows <html dir> and RTL locales', async () => {
        document.documentElement.setAttribute('dir', 'rtl');
        await startTour();
        expect(document.querySelector('.guidemefast-overlay')).toHaveAttribute('dir', 'rtl');
        tour?.destroy();
        document.documentElement.removeAttribute('dir');

        tour = new EnhancedGuideMeFast({ locale: 'ar', steps: [{ content: 'a' }] });
        await tour.start();
        expect(document.querySelector('.guidemefast-overlay')).toHaveAttribute('dir', 'rtl');
    });
});

describe('positioning', () => {
    it('highlights the target and places the tooltip next to it', async () => {
        await startTour({ highlightPadding: 10 });
        const highlight = document.querySelector('.guidemefast-highlight') as HTMLElement;
        expect(highlight.style.transform).toBe('translate(390px, 290px)');
        expect(highlight.style.width).toBe('140px');
        expect(tooltip().getAttribute('data-placement')).not.toBe('center');
        expect(document.querySelector('.guidemefast-overlay')).not.toHaveClass('guidemefast-no-target');
    });

    it('shows a centred modal when the target is missing', async () => {
        tour = new EnhancedGuideMeFast({ steps: [{ target: '#nope', content: 'a' }] });
        await tour.start();
        await flush();
        expect(document.querySelector('.guidemefast-overlay')).toHaveClass('guidemefast-no-target');
        expect(tooltip().getAttribute('data-placement')).toBe('center');
        expect((document.querySelector('.guidemefast-highlight') as HTMLElement).style.display).toBe('none');
    });

    it('repositions on scroll and resize', async () => {
        await startTour();
        const target = document.getElementById('one') as HTMLElement;
        setRect(target, { top: 100, left: 100, width: 120, height: 40 });
        window.dispatchEvent(new Event('resize'));
        await flush();
        expect((document.querySelector('.guidemefast-highlight') as HTMLElement).style.transform).toBe(
            'translate(92px, 92px)',
        );

        setRect(target, { top: 50, left: 100, width: 120, height: 40 });
        document.dispatchEvent(new Event('scroll'));
        await flush();
        expect((document.querySelector('.guidemefast-highlight') as HTMLElement).style.transform).toBe(
            'translate(92px, 42px)',
        );
    });

    it('scrolls off-screen targets into view', async () => {
        addTarget('far', { top: 2000, left: 10, width: 10, height: 10 });
        const far = document.getElementById('far') as HTMLElement;
        far.scrollIntoView = jest.fn();
        tour = new EnhancedGuideMeFast({ steps: [{ target: far, content: 'a' }] });
        await tour.start();
        expect(far.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }));
    });

    it('removes every listener on close', async () => {
        const t = await startTour();
        const remove = jest.spyOn(document, 'removeEventListener');
        t.close();
        expect(remove).toHaveBeenCalledWith('keydown', expect.any(Function), true);
        const before = t.currentStep;
        press('ArrowRight');
        expect(t.currentStep).toBe(before);
    });
});

describe('dynamic changes', () => {
    it('adds and removes steps while running', async () => {
        const t = await startTour();
        t.addStep({ content: 'inserted' }, 0);
        expect(t.config.steps).toHaveLength(4);
        expect(t.currentStep).toBe(1);

        t.addStep({ content: 'appended' });
        expect(t.config.steps[4].content).toBe('appended');

        t.removeStep(0);
        await flush();
        expect(t.currentStep).toBe(0);
        expect(tooltip()).toHaveTextContent('First');
    });

    it('closes when the last remaining step is removed', async () => {
        tour = new EnhancedGuideMeFast({ steps: [{ content: 'only' }] });
        await tour.start();
        tour.removeStep(0);
        expect(tour.isActive).toBe(false);
    });

    it('updates locale, theme and keyboard config on the fly', async () => {
        const t = await startTour();
        t.updateConfig({ locale: 'de', theme: 'dark' });
        expect(button('next')).toHaveTextContent('Weiter');
        expect(document.querySelector('.guidemefast-overlay')).toHaveClass('guidemefast-theme-dark');

        t.updateConfig({ keyboard: { enabled: false } });
        press('ArrowRight');
        await flush();
        expect(t.currentStep).toBe(0);
    });

    it('exposes the current step and backwards-compatible aliases', async () => {
        const t = await startTour();
        expect(t.getCurrentStep()?.title).toBe('First');
        await t.handleNext();
        expect(t.currentStep).toBe(1);
        await t.handlePrev();
        expect(t.currentStep).toBe(0);
        t.handleClose();
        expect(t.isActive).toBe(false);
    });
});

describe('AI', () => {
    const aiConfig = (reply: string) => ({
        enabled: true,
        features: { personalizeContent: true, adaptToUser: false, optimizeFlow: true, generateSteps: true },
        onAIRequest: jest.fn(async (_prompt: string) => reply),
    });

    it('offers a personalise button and applies the result', async () => {
        const ai = aiConfig('{"title":"For devs","content":"Use the API"}');
        tour = new EnhancedGuideMeFast({
            ai,
            steps: [{ title: 'Generic', content: 'Generic', aiContext: { personalizable: true } }],
        });
        tour.setUserContext({ role: 'developer' });
        await tour.start();
        // optimizeFlow with a single step does not call the model.
        expect(ai.onAIRequest).not.toHaveBeenCalled();

        button('personalize')?.click();
        await flush();
        expect(tooltip()).toHaveTextContent('For devs');
        expect(ai.onAIRequest.mock.calls[0][0]).toContain('Role: developer');
    });

    it('reorders steps with optimizeFlow before starting', async () => {
        tour = new EnhancedGuideMeFast({
            ai: aiConfig('{"order":[1,0]}'),
            steps: [{ title: 'A', content: 'a' }, { title: 'B', content: 'b' }],
        });
        await tour.start();
        expect(tooltip()).toHaveTextContent('B');
    });

    it('generates steps from the page', async () => {
        document.body.innerHTML = '<button id="save">Save</button><a href="#">Help</a>';
        tour = new EnhancedGuideMeFast({
            ai: aiConfig('[{"target":"#save","content":"Saves"}]'),
            steps: [],
        });
        const generated = await tour.generateTourFromPage({ excludeSelectors: ['a'] });
        expect(generated).toEqual([{ target: '#save', content: 'Saves' }]);
    });

    it('throws when generating without AI', async () => {
        tour = new EnhancedGuideMeFast({ steps: [] });
        await expect(tour.generateTourFromPage()).rejects.toThrow('AI service not enabled');
    });
});

describe('config defaults', () => {
    it('treats undefined as "use the default", also when an option is taken away', async () => {
        const t = await startTour({ zIndex: undefined, showProgress: false });
        expect(t.config.zIndex).toBe(9999);
        t.updateConfig({ showProgress: undefined });
        expect(t.config.showProgress).toBe(true);
        expect(tooltip().querySelector('.guidemefast-progress')).not.toBeNull();
    });

    it('ignores an event passed by onclick={tour.start}', async () => {
        tour = new EnhancedGuideMeFast({ steps: steps() });
        await tour.start(new Event('click') as unknown as number);
        expect(tour.currentStep).toBe(0);
    });
});
