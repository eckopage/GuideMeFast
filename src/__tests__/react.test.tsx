import { StrictMode, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { GuideMeFast, useEnhancedGuideMeFast, useGuideMeFast } from '../react';
import type { TourConfig } from '../core';
import { button, flush, tooltip } from './helpers/dom';

const config: TourConfig = {
    steps: [
        { title: 'Welcome', content: 'First step' },
        { title: 'Done', content: 'Last step' },
    ],
};

const settle = () => act(async () => flush());

describe('<GuideMeFast />', () => {
    function Controlled({ onClose, cfg = config }: { onClose?: jest.Mock; cfg?: TourConfig }) {
        const [open, setOpen] = useState(false);
        return (
            <>
                <button onClick={() => setOpen(true)}>Open</button>
                <button onClick={() => setOpen(false)}>Hide</button>
                <span data-testid="state">{open ? 'open' : 'closed'}</span>
                <GuideMeFast
                    isOpen={open}
                    config={cfg}
                    onClose={(reason) => {
                        onClose?.(reason);
                        setOpen(false);
                    }}
                />
            </>
        );
    }

    it('opens and closes with isOpen and reports how the tour ended', async () => {
        const onClose = jest.fn();
        render(<Controlled onClose={onClose} />);
        expect(document.querySelector('.guidemefast-overlay')).toBeNull();

        fireEvent.click(screen.getByText('Open'));
        await settle();
        expect(tooltip()).toHaveTextContent('Welcome');

        fireEvent.click(button('next') as HTMLElement);
        await settle();
        fireEvent.click(button('next') as HTMLElement);
        await settle();
        expect(onClose).toHaveBeenCalledWith('complete');
        expect(screen.getByTestId('state')).toHaveTextContent('closed');
        expect(document.querySelector('.guidemefast-overlay')).toBeNull();
    });

    it('does not call onClose when the parent closes the tour', async () => {
        const onClose = jest.fn();
        render(<Controlled onClose={onClose} />);
        fireEvent.click(screen.getByText('Open'));
        await settle();
        fireEvent.click(screen.getByText('Hide'));
        await settle();
        expect(document.querySelector('.guidemefast-overlay')).toBeNull();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('works in StrictMode (effects run twice) and cleans up on unmount', async () => {
        const { unmount } = render(
            <StrictMode>
                <GuideMeFast isOpen config={config} />
            </StrictMode>,
        );
        await settle();
        expect(document.querySelectorAll('.guidemefast-overlay')).toHaveLength(1);
        unmount();
        expect(document.querySelector('.guidemefast-overlay')).toBeNull();
    });

    it('applies config changes and always uses the latest callbacks', async () => {
        const first = jest.fn();
        const second = jest.fn();
        const { rerender } = render(<GuideMeFast isOpen config={{ ...config, locale: 'en', onComplete: first }} />);
        await settle();
        rerender(<GuideMeFast isOpen config={{ ...config, locale: 'pl', onComplete: second }} />);
        await settle();
        expect(button('next')).toHaveTextContent('Dalej');

        fireEvent.click(button('next') as HTMLElement);
        await settle();
        fireEvent.click(button('next') as HTMLElement);
        await settle();
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalled();
    });

    it('opens at startAt', async () => {
        render(<GuideMeFast isOpen startAt={1} config={config} />);
        await settle();
        expect(tooltip()).toHaveTextContent('Done');
    });
});

describe('useGuideMeFast', () => {
    function Demo() {
        const { startTour, isOpen, TourComponent } = useGuideMeFast(config);
        return (
            <>
                <button onClick={startTour}>Start</button>
                <span data-testid="open">{String(isOpen)}</span>
                {TourComponent}
            </>
        );
    }

    it('starts the tour and resets isOpen when it is skipped', async () => {
        render(<Demo />);
        fireEvent.click(screen.getByText('Start'));
        await settle();
        expect(screen.getByTestId('open')).toHaveTextContent('true');
        fireEvent.click(button('skip') as HTMLElement);
        await settle();
        expect(screen.getByTestId('open')).toHaveTextContent('false');
    });
});

describe('useEnhancedGuideMeFast', () => {
    let api: ReturnType<typeof useEnhancedGuideMeFast>;
    function Demo({ cfg }: { cfg: TourConfig }) {
        api = useEnhancedGuideMeFast(cfg);
        return <span data-testid="step">{`${api.isOpen}:${api.currentStep}`}</span>;
    }

    it('exposes imperative controls with React state', async () => {
        const onStepChange = jest.fn();
        render(<Demo cfg={{ ...config, onStepChange }} />);
        await settle();
        expect(api.tourInstance).not.toBeNull();

        await act(() => api.startTour());
        expect(screen.getByTestId('step')).toHaveTextContent('true:0');

        await act(() => api.next());
        expect(screen.getByTestId('step')).toHaveTextContent('true:1');
        expect(onStepChange).toHaveBeenLastCalledWith(1, expect.objectContaining({ title: 'Done' }));

        await act(() => api.prev());
        await act(() => api.goToStep(1));
        expect(screen.getByTestId('step')).toHaveTextContent('true:1');

        act(() => api.endTour());
        expect(screen.getByTestId('step')).toHaveTextContent('false:0');
    });

    it('forwards user context and AI helpers', async () => {
        const onAIRequest = jest.fn(async (_prompt: string) => '[{"target":"#x","content":"X"}]');
        document.body.innerHTML = '<button id="x">x</button>';
        render(
            <Demo
                cfg={{ ...config, ai: { enabled: true, features: { generateSteps: true }, onAIRequest } }}
            />,
        );
        await settle();
        api.setUserContext({ role: 'admin' });
        const steps = await api.generateTourFromPage({ includeSelectors: ['#x'] });
        expect(steps).toEqual([{ target: '#x', content: 'X' }]);
        expect(onAIRequest.mock.calls[0][0]).toContain('admin');
        await act(() => api.personalizeCurrentStep());
    });
});
