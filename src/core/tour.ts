import { TourAIService } from './ai';
import {
    applyStyles,
    escapeHtml,
    getFocusable,
    getViewport,
    isBrowser,
    isFocusable,
    isVisible,
    prefersReducedMotion,
    resolveTarget,
} from './dom';
import { KeyboardNavigationService } from './keyboard';
import { isCurrentUrl, isHashChange } from './navigation';
import { createProgressStore } from './persistence';
import { computePosition, isRectInViewport } from './positioning';
import { formatText, isRtlLocale, pickText, resolveTranslations } from './translations';
import type {
    AdvanceOn,
    Rect,
    SavedTourState,
    StepContext,
    TooltipRenderContext,
    TourCloseReason,
    TourConfig,
    TourEventType,
    TourStep,
    TourTexts,
    UserBehavior,
    UserContext,
} from './types';

type Action = 'next' | 'prev' | 'skip' | 'close' | 'personalize';

interface TourElements {
    overlay?: HTMLElement;
    backdrop?: HTMLElement;
    highlight?: HTMLElement;
    tooltip?: HTMLElement;
    live?: HTMLElement;
}

const DEFAULTS: Omit<TourConfig, 'steps'> = {
    locale: 'en',
    dir: 'auto',
    keyboard: { enabled: true },
    ai: { enabled: false },
    theme: 'light',
    showProgress: true,
    showStepNumbers: true,
    backdropOpacity: 0.65,
    highlightPadding: 8,
    scrollBehavior: 'smooth',
    zIndex: 9999,
    closeOnEscape: true,
    closeOnClickOutside: false,
};

const DEFAULT_WAIT = 5000;
const POLL_INTERVAL = 50;

let instanceCounter = 0;

/** `undefined` means "use the default", also when an option is taken away later. */
const withDefaults = (config: TourConfig): TourConfig => {
    const result: TourConfig = { ...config };
    (Object.keys(DEFAULTS) as Array<keyof typeof DEFAULTS>).forEach((key) => {
        if (config[key] === undefined) {
            Object.assign(result, { [key]: DEFAULTS[key] });
        }
    });
    return result;
};

const logError = (message: string, error: unknown): void => {
    // eslint-disable-next-line no-console
    console.error(`[GuideMeFast] ${message}`, error);
};

/**
 * Framework-agnostic tour engine. Used directly in vanilla JS (and via the CDN
 * build), and wrapped by the React and Material-UI bindings.
 */
export class EnhancedGuideMeFast {
    public currentStep = 0;
    public isActive = false;
    public config: TourConfig;

    private elements: TourElements = {};
    private loading = false;
    private rafId: number | null = null;
    private translations: TourTexts;
    private aiService?: TourAIService;
    private keyboardService?: KeyboardNavigationService;
    private userContext: UserContext = {};
    private userBehavior: UserBehavior = {};
    private personalized: Map<TourStep, Partial<TourStep>> = new Map();
    private previouslyFocused: Element | null = null;
    private resizeObserver: ResizeObserver | null = null;
    private observedTarget: Element | null = null;
    private session = 0;
    /** Identifies the latest step change, so that an outdated one can stop itself. */
    private transition = 0;
    /** Indices of the steps the user came through, for Previous. */
    private history: number[] = [];
    private advanceEvent: string | null = null;
    private viewing = false;
    private stepStartedAt = 0;
    private tourStartedAt = 0;
    private animateTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly id: string;

    constructor(config: TourConfig) {
        this.config = withDefaults({ ...config, steps: config.steps || [] });
        this.id = `gmf-${++instanceCounter}`;
        this.translations = resolveTranslations(this.config.locale, this.config.translations);

        if (this.config.ai?.enabled) {
            this.aiService = new TourAIService(this.config.ai);
        }
        if (this.config.keyboard?.enabled) {
            this.keyboardService = new KeyboardNavigationService(this.config.keyboard, this);
        }

        this.handleDocumentKeyDown = this.handleDocumentKeyDown.bind(this);
        this.handleTooltipClick = this.handleTooltipClick.bind(this);
        this.handleBackdropClick = this.handleBackdropClick.bind(this);
        this.updatePositions = this.updatePositions.bind(this);
        this.handleAdvance = this.handleAdvance.bind(this);
        this.handleSkip = this.handleSkip.bind(this);
        this.handleClose = this.handleClose.bind(this);
    }

    // ------------------------------------------------------------------
    // Public API
    // ------------------------------------------------------------------

    /**
     * Start the tour at the given step, at the saved one (see `persist`) or at the
     * beginning. Resolves to `false` when there is nothing to show: no visible
     * steps, or a `persist.once` tour the user has already seen.
     */
    async start(stepIndex?: number): Promise<boolean> {
        if (this.isActive) {
            return true;
        }
        const saved = this.getSavedState();
        if (!isBrowser() || (saved && saved.status !== 'active' && createProgressStore(this.config)?.once)) {
            return false;
        }

        // `onclick={tour.start}` passes an event: only accept numbers.
        const given = typeof stepIndex === 'number' ? stepIndex : undefined;
        const resumed = given === undefined && saved?.status === 'active';
        const wanted = resumed ? this.savedIndex(saved) : given || 0;
        const first = (): number => {
            const from = Math.min(Math.max(0, wanted), this.config.steps.length - 1);
            const forward = this.findVisible(from, 1);
            return forward === -1 ? this.findVisible(from, -1) : forward;
        };
        if (first() === -1) {
            return false;
        }

        const session = ++this.session;
        this.isActive = true;
        this.history = [];
        this.currentStep = first();
        this.previouslyFocused = document.activeElement;

        if (this.aiService && this.config.ai?.features?.optimizeFlow) {
            const optimized = await this.aiService.optimizeTourFlow(this.config.steps, this.userBehavior);
            if (session !== this.session) {
                return true;
            }
            this.config.steps = optimized;
            this.currentStep = Math.max(0, first());
        }

        this.createElements();
        this.toggleEventListeners(true);
        this.tourStartedAt = this.stepStartedAt = Date.now();
        this.config.onStart?.();
        this.emit('tour_start', { resumed });
        await this.goTo(this.currentStep, 1, true);
        return true;
    }

    /**
     * Continue a tour that was interrupted by a page load. Call it on every page
     * of a multi-page tour. Does nothing (and resolves to `false`) without saved
     * progress, or while the user is on another page than the saved step.
     */
    async resume(): Promise<boolean> {
        const saved = this.getSavedState();
        if (this.isActive || saved?.status !== 'active') {
            return false;
        }
        // Never navigate from here: a redirect (e.g. to a login page) would loop.
        const step = this.config.steps[this.savedIndex(saved)];
        return !step || (step.url && !isCurrentUrl(step.url)) ? false : this.start();
    }

    /** Forget the saved progress and start from the beginning, even if the tour has been seen. */
    async restart(): Promise<boolean> {
        this.close('api');
        this.reset();
        return this.start(0);
    }

    /** Forget the saved progress. */
    reset(): void {
        createProgressStore(this.config)?.clear();
    }

    /** Progress saved by `persist`, or `null`. */
    getSavedState(): SavedTourState | null {
        return (isBrowser() && createProgressStore(this.config)?.read()) || null;
    }

    /** Close the tour without calling `onComplete` / `onSkip`. */
    stop(): void {
        this.close('api');
    }

    /** Close the tour. `reason` is forwarded to `onClose`. */
    close(reason: TourCloseReason = 'close'): void {
        if (!this.isActive) {
            return;
        }

        this.leaveStep();
        if (reason === 'complete') {
            this.emit('tour_complete');
        } else {
            this.emit('tour_dismiss', { reason });
        }
        // Not closed by the user (e.g. on unmount): keep the progress.
        if (reason !== 'api' && reason !== 'missing') {
            this.save(reason === 'complete' ? 'completed' : 'dismissed', this.currentStep);
        }

        this.session++;
        this.transition++;
        this.isActive = false;
        this.loading = false;
        this.toggleEventListeners(false);
        this.removeElements();
        this.currentStep = 0;

        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        if (this.animateTimer) {
            clearTimeout(this.animateTimer);
            this.animateTimer = null;
        }

        const toFocus = this.previouslyFocused as HTMLElement | null;
        this.previouslyFocused = null;
        if (toFocus && typeof toFocus.focus === 'function' && document.documentElement.contains(toFocus)) {
            try {
                toFocus.focus({ preventScroll: true });
            } catch {
                toFocus.focus();
            }
        }

        this.config.onClose?.(reason);
    }

    /** Remove the tour and every listener. The instance can be started again. */
    destroy(): void {
        this.close('api');
        this.personalized.clear();
    }

    /** Go to the next step, or complete the tour on the last step. */
    async next(): Promise<void> {
        if (!this.isActive || this.loading) {
            return;
        }
        const step = this.config.steps[this.currentStep];
        const ok = await this.runStepHook(step?.onNext);
        if (!ok || !this.isActive) {
            return;
        }
        const target = this.nextIndex();
        if (target === null) {
            this.complete();
        } else {
            this.history.push(this.currentStep);
            await this.goTo(target, 1);
        }
    }

    async prev(): Promise<void> {
        if (!this.isActive || this.loading || this.previousIndex() === -1) {
            return;
        }
        const step = this.config.steps[this.currentStep];
        const ok = await this.runStepHook(step?.onPrev);
        const target = this.previousIndex();
        if (!ok || !this.isActive || target === -1) {
            return;
        }
        const visited = this.history.lastIndexOf(target);
        this.history.length = visited === -1 ? 0 : visited;
        await this.goTo(target, -1);
    }

    /** Jump to a step by index or `id`. */
    async goToStep(step: number | string): Promise<void> {
        const index = this.indexOfStep(step);
        if (!this.isActive || index === -1) {
            return;
        }
        this.history = [];
        await this.goTo(index, 1);
    }

    /** Finish the tour: calls `onComplete`, then closes. */
    complete(): void {
        if (!this.isActive) {
            return;
        }
        this.config.onComplete?.();
        this.close('complete');
    }

    /** Skip the tour: runs the step's `onSkip` (or the tour's), then closes. */
    async skip(): Promise<void> {
        if (!this.isActive || this.loading) {
            return;
        }
        const step = this.config.steps[this.currentStep];
        if (step?.onSkip) {
            await this.runStepHook(step.onSkip);
        } else {
            try {
                this.config.onSkip?.();
            } catch (error) {
                logError('Error in onSkip:', error);
            }
        }
        this.close('skip');
    }

    /** @deprecated Use `next()`. Kept for backwards compatibility. */
    handleNext(): Promise<void> {
        return this.next();
    }

    /** @deprecated Use `prev()`. Kept for backwards compatibility. */
    handlePrev(): Promise<void> {
        return this.prev();
    }

    /** @deprecated Use `skip()`. Kept for backwards compatibility. */
    handleSkip(): Promise<void> {
        return this.skip();
    }

    /** @deprecated Use `close()`. Kept for backwards compatibility. */
    handleClose(): void {
        this.close('close');
    }

    isLastStep(): boolean {
        return this.nextIndex() === null;
    }

    /** `false` while the step waits for its `advanceOn` event instead of the Next button. */
    canGoNext(): boolean {
        const step = this.config.steps[this.currentStep];
        // Never strand the user on a step whose target is gone.
        return !step?.advanceOn || step.showNext === true || !isVisible(resolveTarget(step.target));
    }

    /** Recalculate the highlight and tooltip position (e.g. after a layout change). */
    refresh(): void {
        this.updatePositions();
    }

    getCurrentStep(): TourStep | undefined {
        const step = this.config.steps[this.currentStep];
        return step ? this.withPersonalization(step) : undefined;
    }

    getProgress(): number {
        const { number, total } = this.count();
        return total ? Math.round((number / total) * 100) : 0;
    }

    addStep(step: TourStep, index: number | null = null): void {
        this.history = [];
        if (index === null || index === undefined || index >= this.config.steps.length) {
            this.config.steps.push(step);
        } else {
            this.config.steps.splice(Math.max(0, index), 0, step);
            if (this.isActive && index <= this.currentStep) {
                this.currentStep++;
            }
        }
        if (this.isActive) {
            this.render();
            this.updatePositions();
        }
    }

    removeStep(index: number): void {
        if (index < 0 || index >= this.config.steps.length) {
            return;
        }
        this.config.steps.splice(index, 1);
        this.history = [];

        if (!this.config.steps.length) {
            this.close('api');
            return;
        }
        if (index < this.currentStep || this.currentStep >= this.config.steps.length) {
            this.currentStep = Math.max(0, this.currentStep - 1);
        }
        if (this.isActive) {
            void this.goTo(this.currentStep, 1);
        }
    }

    updateConfig(newConfig: Partial<TourConfig>): void {
        this.config = withDefaults({ ...this.config, ...newConfig });

        if (newConfig.locale !== undefined || newConfig.translations !== undefined) {
            this.translations = resolveTranslations(this.config.locale, this.config.translations);
        }

        if (newConfig.ai) {
            this.aiService = newConfig.ai.enabled ? new TourAIService(newConfig.ai) : undefined;
            this.personalized.clear();
        }

        if (newConfig.keyboard) {
            this.keyboardService?.detach();
            this.keyboardService = newConfig.keyboard.enabled
                ? new KeyboardNavigationService(newConfig.keyboard, this)
                : undefined;
        }

        if (this.isActive) {
            if (this.config.steps.length === 0) {
                this.close('api');
                return;
            }
            this.currentStep = Math.min(this.currentStep, this.config.steps.length - 1);
            this.applyRootAttributes();
            this.listenForAdvance();
            this.render();
            this.updatePositions();
        }
    }

    setUserContext(context: UserContext): void {
        this.userContext = { ...this.userContext, ...context };
    }

    /** Behaviour metrics used by `ai.features.optimizeFlow` on the next `start()`. */
    setUserBehavior(behavior: UserBehavior): void {
        this.userBehavior = { ...this.userBehavior, ...behavior };
    }

    async personalizeCurrentStep(): Promise<void> {
        if (!this.aiService || !this.isActive) {
            return;
        }
        const step = this.config.steps[this.currentStep];
        if (!step?.aiContext?.personalizable) {
            return;
        }

        const session = this.session;
        this.setLoading(true, pickText('aiSuggestionLoading', this.translations));
        const result = await this.aiService.personalizeStep(step, this.userContext);
        if (session !== this.session) {
            return;
        }
        this.setLoading(false);

        if (result.title || result.content) {
            this.personalized.set(step, result);
            this.render();
        } else {
            this.announce(pickText('aiSuggestionError', this.translations));
        }
    }

    async generateTourFromPage(
        options: {
            includeSelectors?: string[];
            excludeSelectors?: string[];
            context?: Record<string, unknown>;
            autoPersonalize?: boolean;
        } = {},
    ): Promise<TourStep[]> {
        if (!this.aiService) {
            throw new Error('AI service not enabled');
        }

        let selectors = options.includeSelectors;
        if (!selectors) {
            const interactive = document.querySelectorAll(
                'button, a[href], input, select, textarea, [role="button"], [data-tour]',
            );
            selectors = Array.prototype.map.call(interactive, (el: Element, index: number) => {
                if (!el.id) {
                    el.id = `gmf-ai-target-${index}`;
                }
                return `#${el.id}`;
            }) as string[];
        }

        const exclude = options.excludeSelectors || [];
        if (exclude.length) {
            selectors = selectors.filter((selector) => {
                const el = resolveTarget(selector);
                return !exclude.some((ex) => {
                    try {
                        return selector === ex || (el && el.matches(ex)) || (el && el.closest(ex));
                    } catch {
                        return selector.indexOf(ex) !== -1;
                    }
                });
            });
        }

        const context = {
            appType: 'web application',
            userRole: this.userContext.role || 'user',
            purpose: 'onboarding',
            ...options.context,
        };

        const ai = this.aiService;
        const steps = await ai.generateSteps(selectors, context);

        if (!options.autoPersonalize) {
            return steps;
        }

        const personalized = await Promise.all(steps.map((step) => ai.personalizeStep(step, this.userContext)));
        return personalized.map((patch, index) => ({ ...steps[index], ...patch }));
    }

    // ------------------------------------------------------------------
    // Flow
    // ------------------------------------------------------------------

    private stepContext(stepIndex: number): StepContext {
        return { user: this.userContext, stepIndex };
    }

    private isShown(index: number): boolean {
        const { showIf } = this.config.steps[index];
        return !showIf || !!showIf(this.stepContext(index));
    }

    /** First visible step from `index` on, looking in `direction`. `-1` when there is none. */
    private findVisible(index: number, direction: 1 | -1): number {
        let i = index;
        while (i >= 0 && i < this.config.steps.length) {
            if (this.isShown(i)) {
                return i;
            }
            i += direction;
        }
        return -1;
    }

    private indexOfStep(step: number | string): number {
        const { steps } = this.config;
        if (typeof step === 'number') {
            return steps[step] ? step : -1;
        }
        for (let i = 0; i < steps.length; i++) {
            if (steps[i].id === step) {
                return i;
            }
        }
        return -1;
    }

    /** Where Next leads, or `null` when it finishes the tour. */
    private nextIndex(): number | null {
        const { nextStep } = this.config.steps[this.currentStep] || {};
        const wanted = typeof nextStep === 'function' ? nextStep(this.stepContext(this.currentStep)) : nextStep;
        if (wanted === null) {
            return null;
        }
        const jump = wanted === undefined ? -1 : this.indexOfStep(wanted);
        const next = this.findVisible(jump === -1 ? this.currentStep + 1 : jump, 1);
        return next === -1 ? null : next;
    }

    /** Where Previous leads, or `-1` on the first step. */
    private previousIndex(): number {
        for (let i = this.history.length - 1; i >= 0; i--) {
            const index = this.history[i];
            if (this.config.steps[index] && this.isShown(index)) {
                return index;
            }
        }
        return this.findVisible(this.currentStep - 1, -1);
    }

    /** Position of the current step among the visible ones. */
    private count(): { number: number; total: number } {
        let number = 0;
        let total = 0;
        this.config.steps.forEach((_step, index) => {
            if (index === this.currentStep || this.isShown(index)) {
                total++;
                number += index <= this.currentStep ? 1 : 0;
            }
        });
        return { number, total };
    }

    private savedIndex(saved: SavedTourState): number {
        const byId = saved.stepId ? this.indexOfStep(saved.stepId) : -1;
        return byId === -1 ? saved.stepIndex : byId;
    }

    private save(status: SavedTourState['status'], stepIndex: number): void {
        createProgressStore(this.config)?.write({ status, stepIndex, stepId: this.config.steps[stepIndex]?.id });
    }

    private emit(type: TourEventType, extra?: { reason?: TourCloseReason; resumed?: boolean }): void {
        if (!this.config.onEvent) {
            return;
        }
        const { number, total } = this.count();
        const now = Date.now();
        try {
            this.config.onEvent({
                type,
                tourId: this.config.id,
                stepIndex: this.currentStep,
                stepId: this.config.steps[this.currentStep]?.id,
                stepNumber: number,
                totalSteps: total,
                stepDuration: now - this.stepStartedAt,
                tourDuration: now - this.tourStartedAt,
                ...extra,
            });
        } catch (error) {
            // Analytics must never break the tour.
            logError('Error in onEvent:', error);
        }
    }

    private leaveStep(): void {
        if (this.viewing) {
            this.viewing = false;
            this.emit('step_leave');
        }
    }

    /**
     * Make a step ready (open its page, wait for its target), then show it.
     * The current step stays on screen, busy, in the meantime.
     */
    private async goTo(index: number, direction: 1 | -1, initial = false): Promise<void> {
        const transition = ++this.transition;
        const step = this.config.steps[index];
        const { url, target } = step;

        const busy = (): void => {
            if (initial && this.elements.overlay) {
                this.elements.overlay.style.display = 'none';
            }
            this.setLoading(true);
        };

        if (url && !isCurrentUrl(url)) {
            this.leaveStep();
            this.save('active', index);
            busy();
            if (this.config.navigate) {
                try {
                    await this.config.navigate(url, step);
                } catch (error) {
                    logError('Navigation failed:', error);
                }
            } else {
                const samePage = isHashChange(url);
                window.location.assign(url);
                if (!samePage) {
                    return; // The page is unloading; `resume()` takes over on the next one.
                }
            }
        }

        const wait = step.waitForTarget ?? this.config.waitForTarget ?? !!url;
        const deadline = Date.now() + (wait === true ? DEFAULT_WAIT : wait || 0);
        while (target && transition === this.transition && !isVisible(resolveTarget(target)) && Date.now() < deadline) {
            if (!this.loading) {
                busy();
            }
            await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL));
        }
        if (transition !== this.transition) {
            return;
        }
        if (this.loading) {
            this.setLoading(false);
        }

        this.leaveStep();
        this.currentStep = index;

        if (target && !isVisible(resolveTarget(target))) {
            this.emit('target_missing');
            const behavior = step.onMissingTarget || this.config.onMissingTarget;
            if (behavior === 'close') {
                this.close('missing');
                return;
            }
            if (behavior === 'skip') {
                const other = direction === 1 ? this.nextIndex() : this.previousIndex();
                if (other !== null && other !== -1) {
                    await this.goTo(other, direction, initial);
                } else if (direction === 1) {
                    this.complete();
                } else {
                    // Nothing before it: go back to where the user came from.
                    await this.goTo(this.nextIndex() ?? index, 1);
                }
                return;
            }
        }

        if (this.elements.overlay) {
            this.elements.overlay.style.display = '';
        }
        this.save('active', index);
        this.listenForAdvance();
        await this.showStep(initial);
    }

    /** Listen for the current step's `advanceOn` event. */
    private listenForAdvance(): void {
        const advanceOn = this.isActive ? this.config.steps[this.currentStep]?.advanceOn : undefined;
        const event = advanceOn ? (typeof advanceOn === 'string' ? advanceOn : advanceOn.event) : null;
        if (event === this.advanceEvent) {
            return;
        }
        if (this.advanceEvent) {
            document.removeEventListener(this.advanceEvent, this.handleAdvance, true);
        }
        if (event) {
            // Capture on the document: survives re-rendered targets and stopPropagation().
            document.addEventListener(event, this.handleAdvance, true);
        }
        this.advanceEvent = event;
    }

    private handleAdvance(event: Event): void {
        const step = this.config.steps[this.currentStep];
        if (!step?.advanceOn) {
            return;
        }
        const advanceOn: Partial<AdvanceOn> = typeof step.advanceOn === 'string' ? {} : step.advanceOn;
        const element = resolveTarget(advanceOn.target || step.target);
        if (!element || !element.contains(event.target as Node) || (advanceOn.when && !advanceOn.when(event))) {
            return;
        }
        // Let the page handle the event first.
        const { transition } = this;
        setTimeout(() => {
            if (transition === this.transition) {
                void this.next();
            }
        }, 0);
    }

    /** The highlighted element, when the user may interact with it. */
    private interactiveTarget(): Element | null {
        const step = this.config.steps[this.currentStep];
        return step && (step.interactive || step.advanceOn) ? resolveTarget(step.target) : null;
    }

    // ------------------------------------------------------------------
    // Rendering
    // ------------------------------------------------------------------

    private withPersonalization(step: TourStep): TourStep {
        const patch = this.personalized.get(step);
        return patch ? { ...step, ...patch } : step;
    }

    private createElements(): void {
        const overlay = document.createElement('div');
        overlay.className = 'guidemefast-overlay';
        overlay.setAttribute('data-guidemefast', this.id);

        const backdrop = document.createElement('div');
        backdrop.className = 'guidemefast-backdrop';
        backdrop.setAttribute('aria-hidden', 'true');

        const highlight = document.createElement('div');
        highlight.className = 'guidemefast-highlight';
        highlight.setAttribute('aria-hidden', 'true');

        const tooltip = document.createElement('div');
        tooltip.className = 'guidemefast-tooltip';
        tooltip.setAttribute('role', 'dialog');
        tooltip.setAttribute('aria-modal', 'true');
        tooltip.setAttribute('tabindex', '-1');
        tooltip.id = `${this.id}-tooltip`;

        const live = document.createElement('div');
        live.className = 'guidemefast-sr-only';
        live.setAttribute('aria-live', 'polite');
        live.setAttribute('aria-atomic', 'true');

        overlay.appendChild(backdrop);
        overlay.appendChild(highlight);
        overlay.appendChild(tooltip);
        overlay.appendChild(live);

        this.elements = { overlay, backdrop, highlight, tooltip, live };
        this.applyRootAttributes();

        document.body.appendChild(overlay);
    }

    private applyRootAttributes(): void {
        const { overlay, backdrop, highlight, tooltip } = this.elements;
        if (!overlay || !backdrop || !highlight || !tooltip) {
            return;
        }

        const { theme, className, zIndex, backdropOpacity, cssVariables, customStyles } = this.config;
        overlay.className = ['guidemefast-overlay', `guidemefast-theme-${theme}`, className]
            .filter(Boolean)
            .join(' ');
        overlay.setAttribute('dir', this.resolveDir());
        overlay.style.zIndex = String(zIndex);
        overlay.style.setProperty('--gmf-backdrop-opacity', String(backdropOpacity));

        if (cssVariables) {
            Object.keys(cssVariables).forEach((name) => {
                overlay.style.setProperty(name.indexOf('--') === 0 ? name : `--${name}`, cssVariables[name]);
            });
        }

        applyStyles(backdrop, customStyles?.backdrop);
        applyStyles(highlight, customStyles?.highlight);
        applyStyles(tooltip, customStyles?.tooltip);
    }

    private resolveDir(): 'ltr' | 'rtl' {
        const { dir, locale = 'en' } = this.config;
        if (dir === 'ltr' || dir === 'rtl') {
            return dir;
        }
        const docDir = document.documentElement.getAttribute('dir') || document.body.getAttribute('dir');
        if (docDir === 'rtl' || docDir === 'ltr') {
            return docDir;
        }
        return isRtlLocale(locale) ? 'rtl' : 'ltr';
    }

    private buildContext(step: TourStep): TooltipRenderContext {
        const index = this.currentStep;
        const { number, total } = this.count();
        const t = this.translations;
        const tourTexts = this.config.customTexts;
        const stepTexts = step.customTexts;
        const title = typeof step.title === 'function' ? step.title(t) : step.title || '';
        const content = typeof step.content === 'function' ? step.content(t) : step.content || '';
        const values = { current: number, total, title };

        const texts = {} as TourTexts & { stepCounterText: string };
        (Object.keys(t) as Array<keyof TourTexts>).forEach((key) => {
            texts[key] = formatText(pickText(key, t, tourTexts, stepTexts), values);
        });
        texts.stepCounterText = texts.stepCounter;

        return {
            step,
            stepIndex: index,
            stepNumber: number,
            totalSteps: total,
            isFirst: this.previousIndex() === -1,
            isLast: this.isLastStep(),
            progress: Math.round((number / total) * 100),
            title,
            content,
            texts,
            canGoNext: this.canGoNext(),
            canPersonalize: !!(this.aiService && step.aiContext?.personalizable),
            escapeHtml,
        };
    }

    private defaultTemplate(ctx: TooltipRenderContext): string {
        const { step, texts, isFirst, isLast } = ctx;
        const { showProgress, showStepNumbers } = this.config;
        const titleId = `${this.id}-title`;
        const bodyId = `${this.id}-body`;
        const showPrev = !isFirst && step.showPrev !== false;
        const showSkip = !isLast && step.showSkip !== false;
        const showNext = step.showNext !== false && ctx.canGoNext;
        const button = (action: Action, className: string, label: string, icon = ''): string =>
            `<button type="button" class="guidemefast-btn guidemefast-${className}" data-gmf-action="${action}">${icon}${escapeHtml(label)}</button>`;

        return [
            showProgress
                ? `<div class="guidemefast-progress" role="progressbar" aria-valuemin="1" aria-valuemax="${ctx.totalSteps}" aria-valuenow="${ctx.stepNumber}" aria-label="${escapeHtml(texts.progressAriaLabel)}"><div class="guidemefast-progress-bar" style="width:${ctx.progress}%"></div></div>`
                : '',
            '<div class="guidemefast-header">',
            showStepNumbers ? `<span class="guidemefast-step-counter">${escapeHtml(texts.stepCounterText)}</span>` : '',
            `<button type="button" class="guidemefast-close" data-gmf-action="close" aria-label="${escapeHtml(texts.closeAriaLabel)}" title="${escapeHtml(texts.close)}"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>`,
            '</div>',
            '<div class="guidemefast-content">',
            ctx.title ? `<h3 class="guidemefast-title" id="${titleId}">${escapeHtml(ctx.title)}</h3>` : '',
            `<div class="guidemefast-body" id="${bodyId}">${ctx.content}</div>`,
            '</div>',
            ctx.canPersonalize
                ? button('personalize', 'ai-personalize', texts.aiPersonalizeButton, '<span aria-hidden="true">✨</span> ')
                : '',
            '<div class="guidemefast-navigation">',
            showSkip
                ? button('skip', 'btn-ghost guidemefast-skip', texts.skip)
                : '<span class="guidemefast-spacer"></span>',
            showPrev
                ? button('prev', 'btn-secondary guidemefast-prev', texts.previous)
                : '',
            showNext
                ? button('next', 'btn-primary guidemefast-next', isLast ? texts.finish : texts.next)
                : '',
            '</div>',
            '<div class="guidemefast-arrow" aria-hidden="true"></div>',
        ].join('');
    }

    /** Render the current step's tooltip contents. */
    private render(): void {
        const { tooltip } = this.elements;
        const raw = this.config.steps[this.currentStep];
        if (!tooltip || !raw) {
            return;
        }

        const step = this.withPersonalization(raw);
        const ctx = this.buildContext(step);

        // Keep keyboard focus on the same control across re-renders.
        const active = document.activeElement as HTMLElement | null;
        const focusedAction =
            active && tooltip.contains(active) ? active.getAttribute('data-gmf-action') : null;

        let arrow: HTMLElement | null;
        if (this.config.renderTooltip) {
            const custom = this.config.renderTooltip(ctx);
            // Not innerHTML: old browsers would empty a reused element along with the tooltip.
            tooltip.textContent = '';
            if (typeof custom === 'string') {
                tooltip.innerHTML = custom;
            } else if (custom) {
                tooltip.appendChild(custom);
            }
            arrow = tooltip.querySelector('.guidemefast-arrow');
            if (!arrow) {
                arrow = document.createElement('div');
                arrow.className = 'guidemefast-arrow';
                arrow.setAttribute('aria-hidden', 'true');
                tooltip.appendChild(arrow);
            }
        } else {
            tooltip.innerHTML = this.defaultTemplate(ctx);
        }

        tooltip.className = ['guidemefast-tooltip', this.config.renderTooltip ? 'guidemefast-tooltip--custom' : '', step.customClass]
            .filter(Boolean)
            .join(' ');
        tooltip.setAttribute('aria-label', ctx.texts.tooltipAriaLabel);
        const body = tooltip.querySelector('.guidemefast-body');
        if (body && body.id) {
            tooltip.setAttribute('aria-describedby', body.id);
        } else {
            tooltip.removeAttribute('aria-describedby');
        }

        if (focusedAction) {
            const again = tooltip.querySelector<HTMLElement>(`[data-gmf-action="${focusedAction}"]`);
            if (again) {
                again.focus({ preventScroll: true });
            } else {
                tooltip.focus({ preventScroll: true });
            }
        }
    }

    /** Render the current step, scroll its target into view and position everything. */
    private async showStep(initial = false): Promise<void> {
        const session = this.session;
        const raw = this.config.steps[this.currentStep];
        if (!raw || !this.elements.tooltip) {
            return;
        }

        if (
            this.aiService &&
            raw.aiContext?.personalizable &&
            this.config.ai?.features?.adaptToUser &&
            !this.personalized.has(raw)
        ) {
            this.setLoading(true, pickText('aiSuggestionLoading', this.translations));
            const result = await this.aiService.personalizeStep(raw, this.userContext);
            if (session !== this.session) {
                return;
            }
            this.setLoading(false);
            if (result.title || result.content) {
                this.personalized.set(raw, result);
            }
        }

        this.render();

        const target = resolveTarget(raw.target);
        this.observeTarget(target);
        this.scrollToTarget(target);
        if (initial) {
            // Appear in place: only animate between steps, never from the corner.
            this.position();
        } else {
            this.animateTransition();
            this.updatePositions();
        }

        const ctx = this.buildContext(this.withPersonalization(raw));
        this.announce(ctx.title ? `${ctx.texts.stepCounterText}: ${ctx.title}` : ctx.texts.stepCounterText);

        if (initial) {
            this.elements.tooltip.focus({ preventScroll: true });
        } else if (
            !this.elements.tooltip.contains(document.activeElement) &&
            // The app may have focused the field this step is about.
            !this.interactiveTarget()?.contains(document.activeElement)
        ) {
            this.elements.tooltip.focus({ preventScroll: true });
        }

        this.viewing = true;
        this.stepStartedAt = Date.now();
        raw.onShow?.();
        this.emit('step_view');
        this.config.onStepChange?.(this.currentStep, raw);
    }

    private announce(message: string): void {
        if (this.elements.live) {
            this.elements.live.textContent = message;
        }
    }

    /** Enable CSS transitions briefly so step changes glide, but scrolling stays glued. */
    private animateTransition(): void {
        const { overlay } = this.elements;
        if (!overlay) {
            return;
        }
        overlay.classList.add('guidemefast-animating');
        if (this.animateTimer) {
            clearTimeout(this.animateTimer);
        }
        this.animateTimer = setTimeout(() => {
            overlay.classList.remove('guidemefast-animating');
            this.animateTimer = null;
        }, 400);
    }

    private scrollToTarget(target: Element | null): void {
        if (!target || typeof target.scrollIntoView !== 'function') {
            return;
        }
        const rect = target.getBoundingClientRect();
        if (isRectInViewport(rect, getViewport())) {
            return;
        }
        const behavior = prefersReducedMotion() ? 'auto' : this.config.scrollBehavior || 'smooth';
        try {
            target.scrollIntoView({ behavior, block: 'center', inline: 'nearest' });
        } catch {
            target.scrollIntoView();
        }
    }

    private observeTarget(target: Element | null): void {
        if (typeof ResizeObserver === 'undefined') {
            return;
        }
        if (!this.resizeObserver) {
            this.resizeObserver = new ResizeObserver(() => this.updatePositions());
            if (this.elements.tooltip) {
                this.resizeObserver.observe(this.elements.tooltip);
            }
        }
        if (this.observedTarget && this.observedTarget !== target) {
            this.resizeObserver.unobserve(this.observedTarget);
        }
        if (target && this.observedTarget !== target) {
            this.resizeObserver.observe(target);
        }
        this.observedTarget = target;
    }

    private updatePositions(): void {
        if (!this.isActive) {
            return;
        }
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
        }
        this.rafId = requestAnimationFrame(() => {
            this.rafId = null;
            this.position();
        });
    }

    /** Synchronously position the highlight and tooltip. */
    private position(): void {
        const { overlay, backdrop, highlight, tooltip } = this.elements;
        const step = this.config.steps[this.currentStep];
        if (!overlay || !backdrop || !highlight || !tooltip || !step) {
            return;
        }

        const viewport = getViewport();
        const target = resolveTarget(step.target);
        // The spotlight: the target plus some breathing room.
        let spot: Rect | null = null;

        if (target && isVisible(target)) {
            const rect = target.getBoundingClientRect();
            const padding = this.config.highlightPadding ?? 8;
            spot = {
                top: rect.top - padding,
                left: rect.left - padding,
                width: rect.width + padding * 2,
                height: rect.height + padding * 2,
            };
        }

        overlay.classList.toggle('guidemefast-no-target', !spot);
        highlight.style.display = spot ? '' : 'none';
        if (spot) {
            highlight.style.transform = `translate(${spot.left}px, ${spot.top}px)`;
            highlight.style.width = `${spot.width}px`;
            highlight.style.height = `${spot.height}px`;
        }

        this.openBackdrop(backdrop, this.interactiveTarget() ? spot : null);

        const size = { width: tooltip.offsetWidth || 320, height: tooltip.offsetHeight || 180 };
        const result = computePosition({
            target: spot,
            tooltip: size,
            viewport,
            placement: step.placement || 'auto',
            offset: step.offset,
            rtl: this.resolveDir() === 'rtl',
        });

        tooltip.style.top = `${Math.round(result.top)}px`;
        tooltip.style.left = `${Math.round(result.left)}px`;
        tooltip.setAttribute('data-placement', result.placement);

        const arrow = tooltip.querySelector<HTMLElement>('.guidemefast-arrow');
        if (arrow) {
            arrow.className = `guidemefast-arrow guidemefast-arrow-${result.placement}`;
            arrow.style.left = '';
            arrow.style.top = '';
            if (result.arrowOffset === null) {
                arrow.style.display = 'none';
            } else {
                arrow.style.display = '';
                const horizontal = result.placement === 'top' || result.placement === 'bottom';
                arrow.style[horizontal ? 'left' : 'top'] = `${Math.round(result.arrowOffset)}px`;
            }
        }
    }

    /** Cut a hole in the click catcher so that the target can be used. */
    private openBackdrop(backdrop: HTMLElement, hole: Rect | null): void {
        this.elements.tooltip?.setAttribute('aria-modal', String(!hole));
        let clip = '';
        if (hole) {
            const left = `${hole.left}px`;
            const top = `${hole.top}px`;
            const right = `${hole.left + hole.width}px`;
            const bottom = `${hole.top + hole.height}px`;
            clip = `polygon(0 0,0 100%,${left} 100%,${left} ${top},${right} ${top},${right} ${bottom},${left} ${bottom},${left} 100%,100% 100%,100% 0)`;
        }
        backdrop.style.clipPath = clip;
        // Without clip-path support, let every click through rather than none.
        backdrop.style.pointerEvents = clip && !('clipPath' in document.documentElement.style) ? 'none' : '';
    }

    // ------------------------------------------------------------------
    // Events
    // ------------------------------------------------------------------

    private async runStepHook(hook?: () => void | Promise<void>): Promise<boolean> {
        if (!hook) {
            return true;
        }
        const session = this.session;
        this.setLoading(true);
        try {
            await hook();
            return session === this.session;
        } catch (error) {
            logError('Step hook failed:', error);
            return false;
        } finally {
            if (session === this.session) {
                this.setLoading(false);
            }
        }
    }

    private setLoading(loading: boolean, label?: string): void {
        this.loading = loading;
        const { tooltip } = this.elements;
        if (!tooltip) {
            return;
        }
        tooltip.setAttribute('aria-busy', loading ? 'true' : 'false');
        tooltip.classList.toggle('guidemefast-is-loading', loading);

        tooltip.querySelectorAll<HTMLButtonElement>('[data-gmf-action]').forEach((button) => {
            button.disabled = loading && button.getAttribute('data-gmf-action') !== 'close';
        });

        const next = tooltip.querySelector<HTMLElement>('[data-gmf-action="next"]');
        if (next) {
            if (loading) {
                if (next.getAttribute('data-gmf-label') === null) {
                    next.setAttribute('data-gmf-label', next.textContent || '');
                }
                next.textContent = label || pickText('loading', this.translations, this.config.customTexts);
            } else if (next.getAttribute('data-gmf-label') !== null) {
                next.textContent = next.getAttribute('data-gmf-label');
                next.removeAttribute('data-gmf-label');
            }
        }
    }

    private handleTooltipClick(event: Event): void {
        const target = event.target as Element | null;
        const control = target && target.closest ? target.closest('[data-gmf-action]') : null;
        if (!control || !this.elements.tooltip?.contains(control)) {
            return;
        }
        if ((control as HTMLButtonElement).disabled) {
            return;
        }
        const action = control.getAttribute('data-gmf-action') as Action;
        event.preventDefault();

        switch (action) {
            case 'next':
                void this.next();
                break;
            case 'prev':
                void this.prev();
                break;
            case 'skip':
                void this.skip();
                break;
            case 'close':
                this.close('close');
                break;
            case 'personalize':
                void this.personalizeCurrentStep();
                break;
        }
    }

    private handleBackdropClick(): void {
        if (this.config.closeOnClickOutside) {
            this.close('backdrop');
        }
    }

    private handleDocumentKeyDown(event: KeyboardEvent): void {
        if (!this.isActive) {
            return;
        }

        const key = event.key;

        if ((key === 'Escape' || key === 'Esc') && this.config.closeOnEscape) {
            event.preventDefault();
            this.close('escape');
            return;
        }

        if (key === 'Tab') {
            this.trapFocus(event);
            return;
        }

        // Keys pressed inside an interactive target belong to the page.
        if (!this.interactiveTarget()?.contains(event.target as Node)) {
            this.keyboardService?.handleKeyDown(event);
        }
    }

    private trapFocus(event: KeyboardEvent): void {
        const { tooltip } = this.elements;
        if (!tooltip) {
            return;
        }
        const focusable = getFocusable(tooltip);
        const target = this.interactiveTarget();
        if (target) {
            focusable.push(...(isFocusable(target) ? [target] : []), ...getFocusable(target));
        }
        if (!focusable.length) {
            event.preventDefault();
            tooltip.focus();
            return;
        }
        // Move focus ourselves: Safari skips buttons on Tab by default, which
        // would let focus escape the dialog.
        event.preventDefault();
        const index = focusable.indexOf(document.activeElement as HTMLElement);
        const count = focusable.length;
        const nextIndex =
            index === -1 ? (event.shiftKey ? count - 1 : 0) : (index + (event.shiftKey ? -1 : 1) + count) % count;
        focusable[nextIndex].focus();
    }

    private toggleEventListeners(on: boolean): void {
        const { tooltip, backdrop } = this.elements;
        const viewport = window.visualViewport;
        const toggle = (
            target: EventTarget | null | undefined,
            event: string,
            listener: (event: never) => void,
            options?: AddEventListenerOptions | boolean,
        ): void => {
            target?.[on ? 'addEventListener' : 'removeEventListener'](event, listener as EventListener, options);
        };

        toggle(document, 'keydown', this.handleDocumentKeyDown, true);
        toggle(window, 'resize', this.updatePositions, { passive: true });
        // Capture phase catches scrolling inside nested containers too.
        toggle(document, 'scroll', this.updatePositions, { passive: true, capture: true });
        toggle(viewport, 'resize', this.updatePositions);
        toggle(viewport, 'scroll', this.updatePositions);
        toggle(tooltip, 'click', this.handleTooltipClick);
        toggle(backdrop, 'click', this.handleBackdropClick);

        if (!on) {
            this.keyboardService?.detach();
            this.listenForAdvance();
            this.resizeObserver?.disconnect();
            this.resizeObserver = null;
            this.observedTarget = null;
        }
    }

    private removeElements(): void {
        const { overlay } = this.elements;
        if (overlay && overlay.parentNode) {
            overlay.parentNode.removeChild(overlay);
        }
        this.elements = {};
    }
}

/** Preferred, shorter name for the engine. */
export { EnhancedGuideMeFast as GuideMeFastTour };
