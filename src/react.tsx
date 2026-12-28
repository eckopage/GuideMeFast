import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { EnhancedGuideMeFast } from './core';
import type { TourCloseReason, TourConfig, TourStep, UserContext } from './core';

type GenerateOptions = Parameters<EnhancedGuideMeFast['generateTourFromPage']>[0];

/** Keys holding callbacks: always read from the latest props, never diffed. */
const CALLBACK_KEYS = [
    'onStart',
    'onStepChange',
    'onComplete',
    'onSkip',
    'onClose',
    'onEvent',
    'navigate',
    'renderTooltip',
] as const;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;

/**
 * Inline objects (`keyboard={{ enabled: true }}`) get a new identity on every
 * render. Compare their serialisable content so that the tour is only updated
 * when something really changed.
 */
function sameValue(a: unknown, b: unknown): boolean {
    if (a === b) {
        return true;
    }
    if (isPlainObject(a) && isPlainObject(b)) {
        try {
            return JSON.stringify(a) === JSON.stringify(b);
        } catch {
            return false;
        }
    }
    return false;
}

/** Shallow diff of two configs, ignoring callbacks. */
function diffConfig(prev: TourConfig, next: TourConfig): Partial<TourConfig> | null {
    const changes: Partial<TourConfig> = {};
    let changed = false;
    const keys = Object.keys({ ...prev, ...next }) as Array<keyof TourConfig>;

    keys.forEach((key) => {
        if ((CALLBACK_KEYS as readonly string[]).indexOf(key) !== -1) {
            return;
        }
        const before = prev[key];
        const after = next[key];
        const equal =
            key === 'steps'
                ? before === after ||
                  (Array.isArray(before) &&
                      Array.isArray(after) &&
                      before.length === after.length &&
                      before.every((step, i) => step === after[i]))
                : sameValue(before, after);
        if (!equal) {
            (changes as Record<string, unknown>)[key] = after;
            changed = true;
        }
    });

    return changed ? changes : null;
}

interface TourController {
    tour: EnhancedGuideMeFast | null;
    isOpen: boolean;
    currentStep: number;
    start: (stepIndex?: number) => Promise<void>;
    close: () => void;
}

/**
 * Owns one engine instance for the lifetime of the component. Callbacks always
 * see the latest props; other config changes are applied with `updateConfig`.
 */
function useTourController(config: TourConfig, onClose?: (reason: TourCloseReason) => void): TourController {
    const [isOpen, setIsOpen] = useState(false);
    const [currentStep, setCurrentStep] = useState(0);
    const [tour, setTour] = useState<EnhancedGuideMeFast | null>(null);

    const latest = useRef({ config, onClose });
    latest.current = { config, onClose };
    const applied = useRef<TourConfig>(config);

    useEffect(() => {
        const instance = new EnhancedGuideMeFast({
            ...latest.current.config,
            onStart: () => {
                setIsOpen(true);
                latest.current.config.onStart?.();
            },
            onStepChange: (index: number, step: TourStep) => {
                setCurrentStep(index);
                latest.current.config.onStepChange?.(index, step);
            },
            onComplete: () => latest.current.config.onComplete?.(),
            onSkip: () => latest.current.config.onSkip?.(),
            onEvent: (event) => latest.current.config.onEvent?.(event),
            navigate: latest.current.config.navigate
                ? (url, step) => latest.current.config.navigate?.(url, step)
                : undefined,
            onClose: (reason: TourCloseReason) => {
                setIsOpen(false);
                setCurrentStep(0);
                latest.current.config.onClose?.(reason);
                latest.current.onClose?.(reason);
            },
            renderTooltip: latest.current.config.renderTooltip
                ? (ctx) => latest.current.config.renderTooltip!(ctx)
                : undefined,
        });
        applied.current = latest.current.config;
        setTour(instance);
        return () => {
            instance.destroy();
            setTour(null);
        };
    }, []);

    useEffect(() => {
        if (!tour) {
            return;
        }
        const changes = diffConfig(applied.current, config);
        applied.current = config;
        if (changes) {
            tour.updateConfig(changes);
        }
    }, [tour, config]);

    const start = useCallback(
        async (stepIndex?: number) => {
            if (tour) {
                await tour.start(stepIndex);
            }
        },
        [tour],
    );

    const close = useCallback(() => {
        tour?.close('api');
    }, [tour]);

    return { tour, isOpen, currentStep, start, close };
}

export interface GuideMeFastProps {
    /** Controls whether the tour is shown. */
    isOpen: boolean;
    config: TourConfig;
    /**
     * Called when the tour closes itself (finish, skip, close button, Escape…).
     * Set your `isOpen` state to `false` here.
     */
    onClose?: (reason: TourCloseReason) => void;
    /** Step to open at. Default: the saved step (see `persist`), or the first one. */
    startAt?: number;
}

/**
 * Declarative tour. Renders nothing into your React tree: the overlay is
 * appended to `document.body` while `isOpen` is `true`.
 */
export function GuideMeFast({ isOpen, config, onClose, startAt }: GuideMeFastProps): null {
    const closingFromProps = useRef(false);
    const handleClose = useCallback(
        (reason: TourCloseReason) => {
            if (!closingFromProps.current) {
                onClose?.(reason);
            }
        },
        [onClose],
    );
    const latestClose = useRef(handleClose);
    latestClose.current = handleClose;
    const { tour } = useTourController(config, handleClose);

    useEffect(() => {
        if (!tour) {
            return;
        }
        if (isOpen && !tour.isActive) {
            void tour.start(startAt).then((shown) => {
                // Nothing to show, e.g. the user has already seen a `persist.once` tour.
                if (!shown) {
                    latestClose.current('api');
                }
            });
        } else if (!isOpen && tour.isActive) {
            closingFromProps.current = true;
            tour.close('api');
            closingFromProps.current = false;
        }
        // `startAt` only matters when opening.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tour, isOpen]);

    return null;
}

export interface UseGuideMeFastResult {
    startTour: () => void;
    endTour: () => void;
    isOpen: boolean;
    /** Render this element anywhere in your component. */
    TourComponent: ReactElement;
}

/** Tour state plus a ready-to-render `<GuideMeFast />` element. */
export function useGuideMeFast(config: TourConfig): UseGuideMeFastResult {
    const [isOpen, setIsOpen] = useState(false);
    const startTour = useCallback(() => setIsOpen(true), []);
    const endTour = useCallback(() => setIsOpen(false), []);

    const TourComponent = useMemo(
        () => <GuideMeFast isOpen={isOpen} config={config} onClose={endTour} />,
        [isOpen, config, endTour],
    );

    return { startTour, endTour, isOpen, TourComponent };
}

export interface UseEnhancedGuideMeFastResult {
    startTour: (stepIndex?: number) => Promise<void>;
    /** Continue a multi-page tour after a page load. Safe to call on every page. */
    resumeTour: () => Promise<boolean>;
    endTour: () => void;
    isOpen: boolean;
    /** Index of the visible step. */
    currentStep: number;
    /** The underlying engine (`null` before mount and during SSR). */
    tourInstance: EnhancedGuideMeFast | null;
    next: () => Promise<void>;
    prev: () => Promise<void>;
    goToStep: (step: number | string) => Promise<void>;
    personalizeCurrentStep: () => Promise<void>;
    setUserContext: (context: UserContext) => void;
    generateTourFromPage: (options?: GenerateOptions) => Promise<TourStep[]>;
}

/** Imperative access to the engine, with React state for `isOpen` and `currentStep`. */
export function useEnhancedGuideMeFast(config: TourConfig): UseEnhancedGuideMeFastResult {
    const { tour, isOpen, currentStep, start, close } = useTourController(config);

    const resumeTour = useCallback(async () => (tour ? tour.resume() : false), [tour]);
    const next = useCallback(async () => {
        await tour?.next();
    }, [tour]);
    const prev = useCallback(async () => {
        await tour?.prev();
    }, [tour]);
    const goToStep = useCallback(
        async (step: number | string) => {
            await tour?.goToStep(step);
        },
        [tour],
    );
    const personalizeCurrentStep = useCallback(async () => {
        await tour?.personalizeCurrentStep();
    }, [tour]);
    const setUserContext = useCallback(
        (context: UserContext) => {
            tour?.setUserContext(context);
        },
        [tour],
    );
    const generateTourFromPage = useCallback(
        async (options?: GenerateOptions) => (tour ? tour.generateTourFromPage(options) : []),
        [tour],
    );

    return {
        startTour: start,
        resumeTour,
        endTour: close,
        isOpen,
        currentStep,
        tourInstance: tour,
        next,
        prev,
        goToStep,
        personalizeCurrentStep,
        setUserContext,
        generateTourFromPage,
    };
}

export default GuideMeFast;
