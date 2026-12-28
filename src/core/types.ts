/**
 * Public type definitions shared by every GuideMeFast entry point
 * (core engine, React bindings, Material-UI bindings and the CDN build).
 */

/** Every user-facing string the tour renders. Values may contain `{placeholders}`. */
export interface TourTexts {
    next: string;
    previous: string;
    skip: string;
    finish: string;
    close: string;
    loading: string;
    stepCounter: string;
    progressAriaLabel: string;
    closeAriaLabel: string;
    tooltipAriaLabel: string;
    /** @deprecated Never displayed. */
    highlightAriaLabel?: string;
    aiSuggestionLoading: string;
    aiSuggestionError: string;
    aiPersonalizeButton: string;
    /** @deprecated Never displayed. */
    aiOptimizeButton?: string;
}

/** Map of locale code (e.g. `en`, `pl`) to a complete or partial set of texts. */
export interface TourTranslations {
    [locale: string]: TourTexts;
}

/** Texts that can be overridden for the whole tour or for a single step. */
export interface CustomTexts {
    next?: string;
    previous?: string;
    skip?: string;
    finish?: string;
    close?: string;
    loading?: string;
}

export type TourPlacement = 'top' | 'bottom' | 'left' | 'right' | 'center' | 'auto';

export type TourTheme = 'light' | 'dark' | 'material' | 'auto';

/** Anything that can identify the highlighted element of a step. */
export type TourTarget = string | Element | (() => Element | null);

/**
 * Why a tour was closed. Passed to `onClose`. `missing`: the target was not
 * found and `onMissingTarget` is `close`. `api`: closed by code.
 */
export type TourCloseReason = 'complete' | 'skip' | 'close' | 'escape' | 'backdrop' | 'missing' | 'api';

export interface AIConfig {
    enabled: boolean;
    /**
     * Sent as a Bearer token to `customEndpoint`. Never ship a provider secret
     * to the browser: point `customEndpoint` at your own backend instead.
     */
    apiKey?: string;
    provider?: 'openai' | 'anthropic' | 'custom';
    features?: {
        personalizeContent?: boolean;
        optimizeFlow?: boolean;
        adaptToUser?: boolean;
        generateSteps?: boolean;
    };
    customEndpoint?: string;
    onAIRequest?: (prompt: string, context: AIRequestContext) => Promise<string>;
}

export interface AIRequestContext {
    [key: string]: unknown;
}

export interface UserContext {
    role?: string;
    experience?: string;
    preferences?: Record<string, unknown>;
    [key: string]: unknown;
}

export interface UserBehavior {
    completionRate?: number;
    avgTimePerStep?: number;
    skipPatterns?: number[];
    dropOffPoints?: number[];
    [key: string]: unknown;
}

export interface KeyboardShortcuts {
    next: string[];
    previous: string[];
    skip: string[];
    close: string[];
    finish: string[];
}

export interface KeyboardConfig {
    enabled: boolean;
    /** Partial maps are merged with the defaults. */
    shortcuts?: Partial<KeyboardShortcuts>;
    /** Call `preventDefault()` on handled keys. Default: `true`. */
    preventDefaults?: boolean;
}

/** Passed to `showIf` and to `nextStep` functions. */
export interface StepContext {
    /** Whatever was set with `setUserContext()`. */
    user: UserContext;
    /** Index of the step being evaluated. */
    stepIndex: number;
}

/** Advance the tour when the user does the real thing instead of clicking Next. */
export interface AdvanceOn {
    /** DOM event to wait for, e.g. `click`, `input` or `change`. */
    event: string;
    /** Element to listen on. Default: the step's target. */
    target?: TourTarget;
    /** Advance only when this returns `true`. */
    when?: (event: Event) => boolean;
}

/** What to do when a step's target does not exist (after waiting for it). */
export type MissingTargetBehavior = 'center' | 'skip' | 'close';

export interface TourStep {
    /** Stable name of the step, used by `nextStep`, `goToStep()`, saved progress and events. */
    id?: string;
    /**
     * Page this step lives on. The tour navigates there first (see
     * `TourConfig.navigate`) and continues after the page has loaded.
     */
    url?: string;
    /** Leave the step out when this returns `false`. Keep it fast: it runs on every render. */
    showIf?: (context: StepContext) => boolean;
    /**
     * Where Next leads: a step id or index, or a function returning one.
     * `null` finishes the tour; `undefined` continues with the following step.
     */
    nextStep?: string | number | null | ((context: StepContext) => string | number | null | undefined);
    /** Overrides `TourConfig.waitForTarget` for this step. */
    waitForTarget?: boolean | number;
    /** Overrides `TourConfig.onMissingTarget` for this step. */
    onMissingTarget?: MissingTargetBehavior;
    /** Let the user click and type in the highlighted element. */
    interactive?: boolean;
    /**
     * Continue when this event happens on the target. Implies `interactive` and
     * hides the Next button unless `showNext` is `true`.
     */
    advanceOn?: string | AdvanceOn;
    /**
     * Element to highlight: a CSS selector, an element or a function returning one.
     * When omitted (or not found) the step is shown as a centred modal.
     */
    target?: TourTarget;
    /** Rendered as plain text. */
    title?: string | ((texts: TourTexts) => string);
    /** Rendered as HTML: never pass unsanitised user input here. */
    content: string | ((texts: TourTexts) => string);
    placement?: TourPlacement;
    customTexts?: Omit<CustomTexts, 'close' | 'loading'>;
    aiContext?: {
        userRole?: string;
        difficulty?: 'beginner' | 'intermediate' | 'advanced';
        importance?: 'low' | 'medium' | 'high';
        personalizable?: boolean;
    };
    showSkip?: boolean;
    showPrev?: boolean;
    showNext?: boolean;
    onNext?: () => void | Promise<void>;
    onPrev?: () => void | Promise<void>;
    onSkip?: () => void | Promise<void>;
    /** Called after the step has been rendered. */
    onShow?: () => void;
    customClass?: string;
    offset?: { x: number; y: number };
}

/** Data handed to a custom `renderTooltip` template. */
export interface TooltipRenderContext {
    step: TourStep;
    /** Index in `config.steps`. */
    stepIndex: number;
    /** 1-based position among the visible steps (see `showIf`). */
    stepNumber: number;
    /** Number of visible steps. */
    totalSteps: number;
    isFirst: boolean;
    isLast: boolean;
    /** Progress in percent (0–100). */
    progress: number;
    /** Resolved, plain-text title. */
    title: string;
    /** Resolved content (HTML). */
    content: string;
    /** Resolved texts for this step, placeholders already filled in. */
    texts: TourTexts & { stepCounterText: string };
    /** Whether Next should be offered (`false` while waiting for `advanceOn`). */
    canGoNext: boolean;
    /** Whether the AI personalise button should be offered. */
    canPersonalize: boolean;
    /** Escapes a string for safe use inside HTML. */
    escapeHtml: (value: string) => string;
}

/** Subset of the Web Storage API. `localStorage` and `sessionStorage` fit. */
export interface TourStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

export interface PersistConfig {
    /** Storage key. Default: `guidemefast:<tour id>`. */
    key?: string;
    /** Default: `localStorage`. */
    storage?: TourStorage;
    /** Do not start again once the user has finished or dismissed the tour. */
    once?: boolean;
    /** Raise it after changing the tour: progress saved for another version is ignored. */
    version?: string | number;
}

export interface SavedTourState {
    /** `active` tours can be resumed; `completed` and `dismissed` ones are over. */
    status: 'active' | 'completed' | 'dismissed';
    stepIndex: number;
    stepId?: string;
    version?: string | number;
}

export type TourEventType =
    | 'tour_start'
    | 'step_view'
    | 'step_leave'
    | 'target_missing'
    | 'tour_complete'
    | 'tour_dismiss';

/** Everything an analytics tool needs to know. Passed to `onEvent`. */
export interface TourEvent {
    type: TourEventType;
    /** `TourConfig.id`. */
    tourId?: string;
    stepIndex: number;
    stepId?: string;
    /** 1-based position among the visible steps. */
    stepNumber: number;
    totalSteps: number;
    /** Milliseconds spent on the current step. */
    stepDuration: number;
    /** Milliseconds since the tour was started on this page. */
    tourDuration: number;
    /** Why the tour closed (`tour_dismiss` only). */
    reason?: TourCloseReason;
    /** The tour continued from saved progress (`tour_start` only). */
    resumed?: boolean;
}

export interface TourConfig {
    steps: TourStep[];
    /** Name of the tour, used for saved progress and events. */
    id?: string;

    /**
     * Wait for targets that are not on the page yet: `true` (5 seconds) or a
     * number of milliseconds. Default: `false`.
     */
    waitForTarget?: boolean | number;
    /** Default: `center` (show the step without a spotlight). */
    onMissingTarget?: MissingTargetBehavior;
    /**
     * Remember progress across page loads. On by default, in `sessionStorage`,
     * for tours whose steps have a `url`.
     */
    persist?: boolean | PersistConfig;
    /** Open a step's `url` with your router. Default: `location.assign(url)`. */
    navigate?: (url: string, step: TourStep) => void | Promise<void>;
    /** One callback for analytics: views, time on step, completion and drop-off. */
    onEvent?: (event: TourEvent) => void;

    onStart?: () => void;
    onStepChange?: (stepIndex: number, step: TourStep) => void;
    onComplete?: () => void;
    onSkip?: () => void;
    /** Called whenever the tour closes, whatever the reason. */
    onClose?: (reason: TourCloseReason) => void;

    locale?: string;
    translations?: Partial<Record<string, Partial<TourTexts>>>;
    customTexts?: CustomTexts;
    /** Text direction. `auto` follows `<html dir>`. Default: `auto`. */
    dir?: 'ltr' | 'rtl' | 'auto';

    ai?: AIConfig;
    keyboard?: KeyboardConfig;

    theme?: TourTheme;
    /** Extra class names added to the overlay root. */
    className?: string;
    /** CSS custom properties applied to the overlay root, e.g. `{ '--gmf-primary': '#e11d48' }`. */
    cssVariables?: Record<string, string>;
    /** Replace the built-in tooltip markup. Elements with `data-gmf-action` become buttons. */
    renderTooltip?: (context: TooltipRenderContext) => string | HTMLElement;

    showProgress?: boolean;
    showStepNumbers?: boolean;
    backdropOpacity?: number;
    highlightPadding?: number;
    scrollBehavior?: 'smooth' | 'auto';
    zIndex?: number;
    closeOnEscape?: boolean;
    closeOnClickOutside?: boolean;
    customStyles?: {
        tooltip?: StyleObject;
        backdrop?: StyleObject;
        highlight?: StyleObject;
    };
}

/**
 * Inline style map (camelCase keys), compatible with `React.CSSProperties`
 * and `Partial<CSSStyleDeclaration>`.
 */
export type StyleObject = object;

export interface Rect {
    top: number;
    left: number;
    width: number;
    height: number;
}
