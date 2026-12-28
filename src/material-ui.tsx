/**
 * Material-UI bindings: `import { MaterialUITour } from 'guidemefast/material-ui'`.
 * Requires `@mui/material` (v5+) and its Emotion peers.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactElement, ReactNode } from 'react';
import {
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    Fade,
    IconButton,
    LinearProgress,
    Paper,
    SvgIcon,
    Typography,
    alpha,
    useTheme,
} from '@mui/material';
import type { Theme } from '@mui/material';
import { formatText, isEditableTarget, pickText, resolveTarget, resolveTranslations } from './core/internal';
import type { TourCloseReason, TourConfig, TourStep, TourTexts } from './core';
import { GuideMeFast } from './react';

const icon = (d: string): ReactElement => (
    <SvgIcon fontSize="small" aria-hidden>
        <path d={d} />
    </SvgIcon>
);
const ICONS = {
    close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    next: 'M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z',
    prev: 'M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z',
    skip: 'M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z',
    check: 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
};

/** Map the MUI theme onto the overlay's CSS custom properties. */
export function themeToCssVariables(theme: Theme): Record<string, string> {
    const radius = theme.shape.borderRadius;
    return {
        '--gmf-primary': theme.palette.primary.main,
        '--gmf-primary-hover': theme.palette.primary.dark,
        '--gmf-primary-contrast': theme.palette.primary.contrastText,
        '--gmf-surface': theme.palette.background.paper,
        '--gmf-text': theme.palette.text.primary,
        '--gmf-text-muted': theme.palette.text.secondary,
        '--gmf-border': theme.palette.divider,
        '--gmf-font': String(theme.typography.fontFamily),
        '--gmf-radius': typeof radius === 'number' ? `${radius * 2}px` : String(radius),
        '--gmf-button-radius': typeof radius === 'number' ? `${radius}px` : String(radius),
    };
}

export interface MaterialUITourProps {
    isOpen: boolean;
    config: TourConfig;
    /** Called when the tour closes itself. Set your `isOpen` state to `false` here. */
    onClose: (reason?: TourCloseReason) => void;
    /**
     * `overlay` (default): spotlight on the target with a tooltip styled from
     * your MUI theme. `dialog`: a centred MUI `Dialog` that scrolls each target
     * into view.
     */
    variant?: 'dialog' | 'overlay';
}

const resolveText = (value: TourStep['title'] | TourStep['content'], texts: TourTexts): string =>
    typeof value === 'function' ? value(texts) : value || '';

function DialogTour({ isOpen, config, onClose }: Omit<MaterialUITourProps, 'variant'>): ReactElement {
    const theme = useTheme();
    const [index, setIndex] = useState(0);
    const [loading, setLoading] = useState(false);
    const { locale, translations, customTexts, showProgress = true, showStepNumbers = true } = config;
    const steps = config.steps.filter(
        (item, stepIndex) => !item.showIf || item.showIf({ user: {}, stepIndex }),
    );

    const latest = useRef({ config, onClose });
    latest.current = { config, onClose };
    const openRef = useRef(isOpen);
    openRef.current = isOpen;

    const t = useMemo(() => resolveTranslations(locale, translations), [locale, translations]);
    const step = steps[Math.min(index, steps.length - 1)];
    const total = steps.length;
    const isFirst = index === 0;
    const isLast = index === total - 1;

    const text = (key: keyof TourTexts): string =>
        formatText(pickText(key, t, customTexts, step?.customTexts), {
            current: index + 1,
            total,
            title: step ? resolveText(step.title, t) : '',
        });

    useEffect(() => {
        if (isOpen) {
            setIndex(0);
            latest.current.config.onStart?.();
        }
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen || !step) {
            return;
        }
        latest.current.config.onStepChange?.(index, step);
        step.onShow?.();
        const timer = setTimeout(() => {
            const target = resolveTarget(step.target);
            if (target && typeof target.scrollIntoView === 'function') {
                target.scrollIntoView({ behavior: config.scrollBehavior || 'smooth', block: 'center', inline: 'nearest' });
            }
        }, 200);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, index]);

    const finish = useCallback((reason: TourCloseReason) => {
        latest.current.config.onClose?.(reason);
        latest.current.onClose(reason);
    }, []);

    /** Run a step hook; a rejected hook keeps the user on the current step. */
    const runHook = useCallback(async (hook?: () => void | Promise<void>): Promise<boolean> => {
        if (!hook) {
            return true;
        }
        setLoading(true);
        try {
            await hook();
            return openRef.current;
        } catch (error) {
            // eslint-disable-next-line no-console
            console.error('[GuideMeFast] Step hook failed:', error);
            return false;
        } finally {
            setLoading(false);
        }
    }, []);

    const handleNext = async (): Promise<void> => {
        if (loading || !step || !(await runHook(step.onNext))) {
            return;
        }
        if (isLast) {
            latest.current.config.onComplete?.();
            finish('complete');
        } else {
            setIndex((i) => i + 1);
        }
    };

    const handlePrev = async (): Promise<void> => {
        if (loading || isFirst || !step || !(await runHook(step.onPrev))) {
            return;
        }
        setIndex((i) => i - 1);
    };

    const handleSkip = async (): Promise<void> => {
        if (loading) {
            return;
        }
        if (step?.onSkip) {
            await runHook(step.onSkip);
        } else {
            latest.current.config.onSkip?.();
        }
        finish('skip');
    };

    const handleDialogClose = (_event: unknown, reason: 'backdropClick' | 'escapeKeyDown'): void => {
        if (reason === 'backdropClick' && !config.closeOnClickOutside) {
            return;
        }
        if (reason === 'escapeKeyDown' && config.closeOnEscape === false) {
            return;
        }
        finish(reason === 'backdropClick' ? 'backdrop' : 'escape');
    };

    const handleKeyDown = (event: ReactKeyboardEvent): void => {
        if (config.keyboard?.enabled === false || isEditableTarget(event.target)) {
            return;
        }
        if (event.key === 'ArrowRight') {
            event.preventDefault();
            void handleNext();
        } else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            void handlePrev();
        }
    };

    const titleId = 'guidemefast-mui-title';
    const title = step ? resolveText(step.title, t) : '';

    return (
        <Dialog
            open={isOpen && !!step}
            onClose={handleDialogClose}
            onKeyDown={handleKeyDown}
            maxWidth="sm"
            fullWidth
            aria-labelledby={title ? titleId : undefined}
            TransitionComponent={Fade}
            transitionDuration={300}
            sx={{ zIndex: config.zIndex ?? theme.zIndex.modal + 1 }}
            PaperProps={{
                className: step?.customClass,
                sx: {
                    borderRadius: 2,
                    backgroundColor:
                        theme.palette.mode === 'dark'
                            ? alpha(theme.palette.background.paper, 0.95)
                            : theme.palette.background.paper,
                    backdropFilter: 'blur(20px)',
                },
            }}
        >
            <Box sx={{ p: 2, pb: 0 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {showStepNumbers && (
                        <Chip label={text('stepCounter')} size="small" color="primary" variant="outlined" />
                    )}
                    <IconButton
                        onClick={() => finish('close')}
                        size="small"
                        aria-label={text('closeAriaLabel')}
                        title={text('close')}
                        sx={{ ml: 'auto' }}
                    >
                        {icon(ICONS.close)}
                    </IconButton>
                </Box>
                {showProgress && (
                    <LinearProgress
                        variant="determinate"
                        value={((index + 1) / Math.max(total, 1)) * 100}
                        aria-label={text('progressAriaLabel')}
                        sx={{ mt: 2, height: 4, borderRadius: 2, backgroundColor: alpha(theme.palette.primary.main, 0.12) }}
                    />
                )}
            </Box>

            <DialogContent sx={{ pt: 2 }}>
                <Fade in key={index} timeout={300}>
                    <Box>
                        {title && (
                            <Typography id={titleId} variant="h6" component="h2" gutterBottom sx={{ fontWeight: 600 }}>
                                {title}
                            </Typography>
                        )}
                        <Typography
                            component="div"
                            variant="body1"
                            color="text.secondary"
                            sx={{ lineHeight: 1.6 }}
                            dangerouslySetInnerHTML={{ __html: step ? resolveText(step.content, t) : '' }}
                        />
                    </Box>
                </Fade>
            </DialogContent>

            <DialogActions sx={{ p: 2, pt: 0, gap: 1 }}>
                {step?.showSkip !== false && !isLast && (
                    <Button onClick={handleSkip} disabled={loading} startIcon={icon(ICONS.skip)} sx={{ mr: 'auto' }}>
                        {text('skip')}
                    </Button>
                )}
                <Box sx={{ display: 'flex', gap: 1, ml: 'auto' }}>
                    {!isFirst && step?.showPrev !== false && (
                        <Button onClick={handlePrev} disabled={loading} startIcon={icon(ICONS.prev)} variant="outlined">
                            {text('previous')}
                        </Button>
                    )}
                    {step?.showNext !== false && (
                        <Button
                            onClick={handleNext}
                            disabled={loading}
                            variant="contained"
                            endIcon={icon(isLast ? ICONS.check : ICONS.next)}
                        >
                            {loading ? text('loading') : text(isLast ? 'finish' : 'next')}
                        </Button>
                    )}
                </Box>
            </DialogActions>
        </Dialog>
    );
}

/** Product tour that follows your Material-UI theme. */
export function MaterialUITour({ isOpen, config, onClose, variant = 'overlay' }: MaterialUITourProps): ReactElement {
    const theme = useTheme();

    const overlayConfig = useMemo<TourConfig>(
        () => ({
            theme: 'material',
            ...config,
            cssVariables: { ...themeToCssVariables(theme), ...config.cssVariables },
        }),
        [config, theme],
    );

    if (variant === 'dialog') {
        return <DialogTour isOpen={isOpen} config={config} onClose={onClose} />;
    }
    return <GuideMeFast isOpen={isOpen} config={overlayConfig} onClose={onClose} />;
}

export interface UseMaterialUITourResult {
    startTour: () => void;
    endTour: () => void;
    isOpen: boolean;
    TourComponent: ReactElement;
}

export function useMaterialUITour(
    config: TourConfig,
    variant: 'dialog' | 'overlay' = 'overlay',
): UseMaterialUITourResult {
    const [isOpen, setIsOpen] = useState(false);
    const startTour = useCallback(() => setIsOpen(true), []);
    const endTour = useCallback(() => setIsOpen(false), []);

    const TourComponent = useMemo(
        () => <MaterialUITour isOpen={isOpen} config={config} onClose={endTour} variant={variant} />,
        [isOpen, config, endTour, variant],
    );

    return { startTour, endTour, isOpen, TourComponent };
}

export interface MaterialUITourStepProps {
    step: TourStep;
    onNext?: () => void;
    onPrev?: () => void;
    onSkip?: () => void;
    isFirst?: boolean;
    isLast?: boolean;
    /** 1-based step number. */
    stepNumber?: number;
    totalSteps?: number;
    /** Locale for the button labels. Default: `en`. */
    locale?: string;
    texts?: Partial<TourTexts>;
    children?: ReactNode;
}

/** Presentational card for building your own MUI tour layout. */
export function MaterialUITourStep({
    step,
    onNext,
    onPrev,
    onSkip,
    isFirst,
    isLast,
    stepNumber,
    totalSteps,
    locale = 'en',
    texts,
    children,
}: MaterialUITourStepProps): ReactElement {
    const theme = useTheme();
    const t = useMemo(() => ({ ...resolveTranslations(locale), ...texts }), [locale, texts]);
    const label = (key: keyof TourTexts): string =>
        formatText(pickText(key, t, undefined, step.customTexts), {
            current: stepNumber ?? '',
            total: totalSteps ?? '',
        });
    const title = resolveText(step.title, t);

    return (
        <Paper
            elevation={8}
            className={step.customClass}
            sx={{
                p: 3,
                maxWidth: 400,
                borderRadius: 2,
                backgroundColor:
                    theme.palette.mode === 'dark'
                        ? alpha(theme.palette.background.paper, 0.95)
                        : theme.palette.background.paper,
                backdropFilter: 'blur(20px)',
            }}
        >
            {stepNumber !== undefined && totalSteps !== undefined && (
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                    <Chip label={label('stepCounter')} size="small" color="primary" variant="outlined" />
                    <LinearProgress
                        variant="determinate"
                        value={(stepNumber / Math.max(totalSteps, 1)) * 100}
                        aria-label={label('progressAriaLabel')}
                        sx={{ flex: 1, ml: 2, height: 4, borderRadius: 2 }}
                    />
                </Box>
            )}

            {title && (
                <Typography variant="h6" component="h3" gutterBottom sx={{ fontWeight: 600 }}>
                    {title}
                </Typography>
            )}
            <Typography
                component="div"
                variant="body1"
                color="text.secondary"
                sx={{ mb: 3, lineHeight: 1.6 }}
                dangerouslySetInnerHTML={{ __html: resolveText(step.content, t) }}
            />
            {children}

            <Box sx={{ display: 'flex', alignItems: 'center' }}>
                {step.showSkip !== false && !isLast && onSkip && (
                    <Button onClick={onSkip} size="small">
                        {label('skip')}
                    </Button>
                )}
                <Box sx={{ display: 'flex', gap: 1, ml: 'auto' }}>
                    {!isFirst && step.showPrev !== false && onPrev && (
                        <Button onClick={onPrev} variant="outlined" size="small" startIcon={icon(ICONS.prev)}>
                            {label('previous')}
                        </Button>
                    )}
                    {step.showNext !== false && onNext && (
                        <Button
                            onClick={onNext}
                            variant="contained"
                            size="small"
                            endIcon={icon(isLast ? ICONS.check : ICONS.next)}
                        >
                            {label(isLast ? 'finish' : 'next')}
                        </Button>
                    )}
                </Box>
            </Box>
        </Paper>
    );
}

export default MaterialUITour;
