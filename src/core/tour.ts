import { TourAIService } from './ai';
import {
    applyStyles,
    escapeHtml,
    getFocusable,
    getViewport,
    isBrowser,
    prefersReducedMotion,
    resolveTarget,
} from './dom';
import { KeyboardNavigationService } from './keyboard';
import { computePosition, isRectInViewport } from './positioning';
import { formatText, isRtlLocale, pickText, resolveTranslations } from './translations';
import type {
    Rect,
    TooltipRenderContext,
    TourCloseReason,
    TourConfig,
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

let instanceCounter = 0;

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
    private animateTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly id: string;

    constructor(config: TourConfig) {
        this.config = { ...DEFAULTS, ...config, steps: config.steps || [] };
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
        this.handleSkip = this.handleSkip.bind(this);
        this.handleClose = this.handleClose.bind(this);
    }

    // ------------------------------------------------------------------
    // Public API
    // ------------------------------------------------------------------

    /** Start the tour, optionally at a given step. */
    async start(stepIndex = 0): Promise<void> {
        if (this.isActive || !isBrowser() || !this.config.steps.length) {
            return;
        }

        const session = ++this.session;
        this.isActive = true;
        this.currentStep = Math.min(Math.max(0, stepIndex), this.config.steps.length - 1);
        this.previouslyFocused = document.activeElement;

        if (this.aiService && this.config.ai?.features?.optimizeFlow) {
            const optimized = await this.aiService.optimizeTourFlow(this.config.steps, this.userBehavior);
            if (session !== this.session) {
                return;
            }
            this.config.steps = optimized;
        }

        this.createElements();
        this.attachEventListeners();
        this.config.onStart?.();
        await this.showStep(true);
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

        this.session++;
        this.isActive = false;
        this.loading = false;
        this.removeEventListeners();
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
        if (this.isLastStep()) {
            this.complete();
        } else {
            this.currentStep++;
            await this.showStep();
        }
    }

    async prev(): Promise<void> {
        if (!this.isActive || this.loading || this.currentStep === 0) {
            return;
        }
        const step = this.config.steps[this.currentStep];
        const ok = await this.runStepHook(step?.onPrev);
        if (!ok || !this.isActive) {
            return;
        }
        this.currentStep--;
        await this.showStep();
    }

    async goToStep(stepIndex: number): Promise<void> {
        if (!this.isActive || stepIndex < 0 || stepIndex >= this.config.steps.length) {
            return;
        }
        this.currentStep = stepIndex;
        await this.showStep();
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
                // eslint-disable-next-line no-console
                console.error('[GuideMeFast] Error in onSkip:', error);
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
        return this.currentStep === this.config.steps.length - 1;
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
        if (!this.config.steps.length) {
            return 0;
        }
        return Math.round(((this.currentStep + 1) / this.config.steps.length) * 100);
    }

    addStep(step: TourStep, index: number | null = null): void {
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

        if (!this.config.steps.length) {
            this.close('api');
            return;
        }
        if (index < this.currentStep || this.currentStep >= this.config.steps.length) {
            this.currentStep = Math.max(0, this.currentStep - 1);
        }
        if (this.isActive) {
            void this.showStep();
        }
    }

    updateConfig(newConfig: Partial<TourConfig>): void {
        this.config = { ...this.config, ...newConfig };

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
        const total = this.config.steps.length;
        const t = this.translations;
        const tourTexts = this.config.customTexts;
        const stepTexts = step.customTexts;
        const title = typeof step.title === 'function' ? step.title(t) : step.title || '';
        const content = typeof step.content === 'function' ? step.content(t) : step.content || '';
        const values = { current: index + 1, total, title };

        const texts = {} as TourTexts & { stepCounterText: string };
        (Object.keys(t) as Array<keyof TourTexts>).forEach((key) => {
            texts[key] = formatText(pickText(key, t, tourTexts, stepTexts), values);
        });
        texts.stepCounterText = texts.stepCounter;

        return {
            step,
            stepIndex: index,
            totalSteps: total,
            isFirst: index === 0,
            isLast: index === total - 1,
            progress: Math.round(((index + 1) / total) * 100),
            title,
            content,
            texts,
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
        const showNext = step.showNext !== false;

        return [
            showProgress
                ? `<div class="guidemefast-progress" role="progressbar" aria-valuemin="1" aria-valuemax="${ctx.totalSteps}" aria-valuenow="${ctx.stepIndex + 1}" aria-label="${escapeHtml(texts.progressAriaLabel)}"><div class="guidemefast-progress-bar" style="width:${ctx.progress}%"></div></div>`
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
                ? `<button type="button" class="guidemefast-btn guidemefast-ai-personalize" data-gmf-action="personalize"><span aria-hidden="true">✨</span> ${escapeHtml(texts.aiPersonalizeButton)}</button>`
                : '',
            '<div class="guidemefast-navigation">',
            showSkip
                ? `<button type="button" class="guidemefast-btn guidemefast-btn-ghost guidemefast-skip" data-gmf-action="skip">${escapeHtml(texts.skip)}</button>`
                : '<span class="guidemefast-spacer"></span>',
            showPrev
                ? `<button type="button" class="guidemefast-btn guidemefast-btn-secondary guidemefast-prev" data-gmf-action="prev">${escapeHtml(texts.previous)}</button>`
                : '',
            showNext
                ? `<button type="button" class="guidemefast-btn guidemefast-btn-primary guidemefast-next" data-gmf-action="next">${escapeHtml(isLast ? texts.finish : texts.next)}</button>`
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
            tooltip.innerHTML = '';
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
        } else if (!this.elements.tooltip.contains(document.activeElement)) {
            this.elements.tooltip.focus({ preventScroll: true });
        }

        raw.onShow?.();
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
        const { overlay, highlight, tooltip } = this.elements;
        const step = this.config.steps[this.currentStep];
        if (!overlay || !highlight || !tooltip || !step) {
            return;
        }

        const viewport = getViewport();
        const target = resolveTarget(step.target);
        let targetRect: Rect | null = null;

        if (target) {
            const rect = target.getBoundingClientRect();
            const visible = rect.width > 0 || rect.height > 0;
            if (visible) {
                targetRect = { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
            }
        }

        overlay.classList.toggle('guidemefast-no-target', !targetRect);

        if (targetRect) {
            const padding = this.config.highlightPadding ?? 8;
            highlight.style.display = '';
            highlight.style.transform = `translate(${targetRect.left - padding}px, ${targetRect.top - padding}px)`;
            highlight.style.width = `${targetRect.width + padding * 2}px`;
            highlight.style.height = `${targetRect.height + padding * 2}px`;
        } else {
            highlight.style.display = 'none';
        }

        const size = { width: tooltip.offsetWidth || 320, height: tooltip.offsetHeight || 180 };
        const padding = this.config.highlightPadding ?? 8;
        const result = computePosition({
            target: targetRect
                ? {
                    top: targetRect.top - padding,
                    left: targetRect.left - padding,
                    width: targetRect.width + padding * 2,
                    height: targetRect.height + padding * 2,
                }
                : null,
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
            // eslint-disable-next-line no-console
            console.error('[GuideMeFast] Step hook failed:', error);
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

        const buttons = tooltip.querySelectorAll<HTMLButtonElement>('[data-gmf-action]');
        Array.prototype.forEach.call(buttons, (button: HTMLButtonElement) => {
            if (button.getAttribute('data-gmf-action') === 'close') {
                return;
            }
            button.disabled = loading;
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

        this.keyboardService?.handleKeyDown(event);
    }

    private trapFocus(event: KeyboardEvent): void {
        const { tooltip } = this.elements;
        if (!tooltip) {
            return;
        }
        const focusable = getFocusable(tooltip);
        if (!focusable.length) {
            event.preventDefault();
            tooltip.focus();
            return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;

        if (!tooltip.contains(active)) {
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && (active === first || active === tooltip)) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && active === last) {
            event.preventDefault();
            first.focus();
        }
    }

    private attachEventListeners(): void {
        document.addEventListener('keydown', this.handleDocumentKeyDown, true);
        window.addEventListener('resize', this.updatePositions, { passive: true });
        // Capture phase catches scrolling inside nested containers too.
        document.addEventListener('scroll', this.updatePositions, { passive: true, capture: true });
        if (window.visualViewport) {
            window.visualViewport.addEventListener('resize', this.updatePositions);
            window.visualViewport.addEventListener('scroll', this.updatePositions);
        }
        this.elements.tooltip?.addEventListener('click', this.handleTooltipClick);
        this.elements.backdrop?.addEventListener('click', this.handleBackdropClick);
    }

    private removeEventListeners(): void {
        document.removeEventListener('keydown', this.handleDocumentKeyDown, true);
        window.removeEventListener('resize', this.updatePositions);
        document.removeEventListener('scroll', this.updatePositions, { capture: true } as EventListenerOptions);
        if (window.visualViewport) {
            window.visualViewport.removeEventListener('resize', this.updatePositions);
            window.visualViewport.removeEventListener('scroll', this.updatePositions);
        }
        this.elements.tooltip?.removeEventListener('click', this.handleTooltipClick);
        this.elements.backdrop?.removeEventListener('click', this.handleBackdropClick);
        this.keyboardService?.detach();

        if (this.resizeObserver) {
            this.resizeObserver.disconnect();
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
