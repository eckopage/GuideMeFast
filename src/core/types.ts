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
    highlightAriaLabel: string;
    aiSuggestionLoading: string;
    aiSuggestionError: string;
    aiPersonalizeButton: string;
    aiOptimizeButton: string;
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

/** Why a tour was closed. Passed to `onClose`. */
export type TourCloseReason = 'complete' | 'skip' | 'close' | 'escape' | 'backdrop' | 'api';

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

export interface TourStep {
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
    stepIndex: number;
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
    /** Whether the AI personalise button should be offered. */
    canPersonalize: boolean;
    /** Escapes a string for safe use inside HTML. */
    escapeHtml: (value: string) => string;
}

export interface TourConfig {
    steps: TourStep[];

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
