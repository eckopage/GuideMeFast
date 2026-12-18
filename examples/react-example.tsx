/**
 * React and Material-UI usage examples.
 * Copy what you need; every snippet works on its own.
 */
import { useState } from 'react';
import { Button, Card, CardContent, Typography } from '@mui/material';
import { GuideMeFast, useEnhancedGuideMeFast, useGuideMeFast } from 'guidemefast';
import type { TourCloseReason, TourConfig } from 'guidemefast';
import { MaterialUITour } from 'guidemefast/material-ui';
import 'guidemefast/styles.css';

const steps: TourConfig['steps'] = [
    { title: 'Welcome! 👋', content: 'A quick look around. Use the arrow keys or the buttons below.' },
    { target: '#welcome-card', title: 'Your dashboard', content: 'Key numbers at a glance.', placement: 'bottom' },
    { target: '#feature-button', title: 'Create', content: 'Start something new here.', placement: 'top' },
];

/** 1. Declarative component controlled by state. */
export function ComponentExample() {
    const [open, setOpen] = useState(false);
    const [lastReason, setLastReason] = useState<TourCloseReason | null>(null);

    return (
        <section>
            <Card id="welcome-card">
                <CardContent>
                    <Typography variant="h6">Dashboard</Typography>
                    {lastReason && <Typography variant="body2">Tour ended: {lastReason}</Typography>}
                </CardContent>
            </Card>
            <Button id="feature-button" variant="contained" onClick={() => setOpen(true)}>
                Start tour
            </Button>
            <GuideMeFast
                isOpen={open}
                config={{ steps, theme: 'auto', locale: 'en' }}
                onClose={(reason) => {
                    setLastReason(reason);
                    setOpen(false);
                }}
            />
        </section>
    );
}

/** 2. Hook returning a ready-to-render element. */
export function HookExample() {
    const { startTour, TourComponent } = useGuideMeFast({ steps, showProgress: true });
    return (
        <>
            <button onClick={startTour}>Show me around</button>
            {TourComponent}
        </>
    );
}

/** 3. Imperative control, e.g. for a custom progress widget. */
export function ImperativeExample() {
    const { startTour, next, prev, isOpen, currentStep } = useEnhancedGuideMeFast({
        steps,
        cssVariables: { '--gmf-primary': '#e11d48' },
        onStepChange: (index) => {
            document.title = `Step ${index + 1} · Dashboard`;
        },
    });

    return (
        <div>
            <button onClick={() => startTour()}>Start</button>
            {isOpen && (
                <span>
                    Step {currentStep + 1} of {steps.length}
                    <button onClick={prev}>Back</button>
                    <button onClick={next}>Forward</button>
                </span>
            )}
        </div>
    );
}

/** 4. Material-UI: spotlight styled from the theme, or a native Dialog. */
export function MaterialExample({ variant = 'overlay' }: { variant?: 'overlay' | 'dialog' }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <Button onClick={() => setOpen(true)}>Material tour</Button>
            <MaterialUITour isOpen={open} variant={variant} config={{ steps, locale: 'pl' }} onClose={() => setOpen(false)} />
        </>
    );
}
