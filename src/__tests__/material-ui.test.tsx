import { act, fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material';
import { MaterialUITour, MaterialUITourStep, themeToCssVariables, useMaterialUITour } from '../material-ui';
import type { TourConfig } from '../core';
import { flush, tooltip } from './helpers/dom';

const settle = () => act(async () => flush());

const config: TourConfig = {
    steps: [
        { title: 'One', content: 'First <strong>step</strong>' },
        { title: 'Two', content: 'Second step' },
    ],
};

describe('MaterialUITour (dialog)', () => {
    it('walks through the steps and completes', async () => {
        const onClose = jest.fn();
        const onComplete = jest.fn();
        render(<MaterialUITour variant="dialog" isOpen config={{ ...config, onComplete }} onClose={onClose} />);
        await settle();

        expect(screen.getByRole('dialog')).toHaveTextContent('One');
        expect(screen.getByText('step').tagName).toBe('STRONG');
        expect(screen.getByText('1 of 2')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
        await settle();
        expect(screen.getByRole('dialog')).toHaveTextContent('Two');

        fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
        await settle();
        fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' });
        await settle();
        expect(screen.getByRole('dialog')).toHaveTextContent('Two');

        fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
        await settle();
        expect(onComplete).toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledWith('complete');
    });

    it('is translated and supports skip and close', async () => {
        const onClose = jest.fn();
        const onSkip = jest.fn();
        render(<MaterialUITour variant="dialog" isOpen config={{ ...config, locale: 'pl', onSkip }} onClose={onClose} />);
        await settle();
        fireEvent.click(screen.getByRole('button', { name: 'Pomiń przewodnik' }));
        await settle();
        expect(onSkip).toHaveBeenCalled();
        expect(onClose).toHaveBeenCalledWith('skip');

        fireEvent.click(screen.getByRole('button', { name: 'Zamknij przewodnik' }));
        expect(onClose).toHaveBeenLastCalledWith('close');
    });

    it('stays on the step when onNext rejects', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => undefined);
        const steps = [{ content: 'a', onNext: () => Promise.reject(new Error('no')) }, { content: 'b' }];
        render(<MaterialUITour variant="dialog" isOpen config={{ steps }} onClose={jest.fn()} />);
        await settle();
        fireEvent.click(screen.getByRole('button', { name: 'Next' }));
        await settle();
        expect(screen.getByRole('dialog')).toHaveTextContent('a');
    });
});

describe('MaterialUITour (overlay)', () => {
    it('uses the engine with colours from the MUI theme', async () => {
        const theme = createTheme({ palette: { primary: { main: '#e91e63' } } });
        render(
            <ThemeProvider theme={theme}>
                <MaterialUITour isOpen config={config} onClose={jest.fn()} />
            </ThemeProvider>,
        );
        await settle();
        const overlay = document.querySelector('.guidemefast-overlay') as HTMLElement;
        expect(overlay).toHaveClass('guidemefast-theme-material');
        expect(overlay.style.getPropertyValue('--gmf-primary')).toBe('#e91e63');
        expect(tooltip()).toHaveTextContent('One');
    });

    it('maps the theme to CSS variables', () => {
        const vars = themeToCssVariables(createTheme({ shape: { borderRadius: 6 } }));
        expect(vars['--gmf-radius']).toBe('12px');
        expect(vars['--gmf-button-radius']).toBe('6px');
    });
});

describe('useMaterialUITour', () => {
    function Demo() {
        const { startTour, TourComponent, isOpen } = useMaterialUITour(config, 'dialog');
        return (
            <>
                <button onClick={startTour}>Start</button>
                <span data-testid="open">{String(isOpen)}</span>
                {TourComponent}
            </>
        );
    }

    it('starts a dialog tour', async () => {
        render(<Demo />);
        fireEvent.click(screen.getByText('Start'));
        await settle();
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(screen.getByTestId('open')).toHaveTextContent('true');
    });
});

describe('MaterialUITourStep', () => {
    it('renders a presentational step card', () => {
        const onNext = jest.fn();
        render(
            <MaterialUITourStep
                step={{ title: 'Card', content: 'Body' }}
                stepNumber={2}
                totalSteps={3}
                onNext={onNext}
                onPrev={jest.fn()}
                onSkip={jest.fn()}
                locale="de"
            />,
        );
        expect(screen.getByText('2 von 3')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
        expect(onNext).toHaveBeenCalled();
    });
});
