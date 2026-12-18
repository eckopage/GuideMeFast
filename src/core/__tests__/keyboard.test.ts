import { KeyboardNavigationService, getKeyString, normalizeShortcut } from '../keyboard';

const makeTour = (overrides: Partial<Record<string, unknown>> = {}) => ({
    isActive: true,
    next: jest.fn(),
    prev: jest.fn(),
    skip: jest.fn(),
    close: jest.fn(),
    complete: jest.fn(),
    isLastStep: jest.fn(() => false),
    ...overrides,
});

const key = (k: string, init: KeyboardEventInit = {}, target?: EventTarget) => {
    const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
    if (target) {
        Object.defineProperty(event, 'target', { value: target });
    }
    return event;
};

describe('shortcut parsing', () => {
    it('normalises aliases and modifier order', () => {
        expect(normalizeShortcut('Shift+Ctrl+N')).toBe('ctrl+shift+n');
        expect(normalizeShortcut('Esc')).toBe('escape');
        expect(normalizeShortcut('Right')).toBe('arrowright');
        expect(normalizeShortcut('Cmd+Enter')).toBe('meta+enter');
    });

    it('builds a key string from an event, including old browser key names', () => {
        expect(getKeyString(key(' '))).toBe('space');
        expect(getKeyString(key('Spacebar'))).toBe('space');
        expect(getKeyString(key('Right'))).toBe('arrowright');
        expect(getKeyString(key('n', { ctrlKey: true, shiftKey: true }))).toBe('ctrl+shift+n');
    });
});

describe('KeyboardNavigationService', () => {
    it('navigates with the default shortcuts', () => {
        const tour = makeTour();
        const service = new KeyboardNavigationService({ enabled: true }, tour);
        expect(service.handleKeyDown(key('ArrowRight'))).toBe(true);
        expect(service.handleKeyDown(key('ArrowLeft'))).toBe(true);
        expect(service.handleKeyDown(key('Enter'))).toBe(true);
        expect(tour.next).toHaveBeenCalledTimes(2);
        expect(tour.prev).toHaveBeenCalledTimes(1);
    });

    it('supports custom shortcuts and the finish key on the last step', () => {
        const tour = makeTour({ isLastStep: jest.fn(() => true) });
        const service = new KeyboardNavigationService(
            { enabled: true, shortcuts: { skip: ['s'], finish: ['Ctrl+Enter'], close: ['q'] } },
            tour,
        );
        service.handleKeyDown(key('s'));
        service.handleKeyDown(key('Enter', { ctrlKey: true }));
        service.handleKeyDown(key('q'));
        expect(tour.skip).toHaveBeenCalled();
        expect(tour.complete).toHaveBeenCalled();
        expect(tour.close).toHaveBeenCalledWith('close');
    });

    it('ignores keys while typing and native button activation', () => {
        const tour = makeTour();
        const service = new KeyboardNavigationService({ enabled: true }, tour);
        expect(service.handleKeyDown(key('ArrowRight', {}, document.createElement('input')))).toBe(false);
        expect(service.handleKeyDown(key('Enter', {}, document.createElement('button')))).toBe(false);
        expect(service.handleKeyDown(key('ArrowRight', { isComposing: true }))).toBe(false);
        expect(tour.next).not.toHaveBeenCalled();
    });

    it('does nothing when the tour is inactive', () => {
        const tour = makeTour({ isActive: false });
        const service = new KeyboardNavigationService({ enabled: true }, tour);
        expect(service.handleKeyDown(key('ArrowRight'))).toBe(false);
    });

    it('prevents the default action unless told otherwise', () => {
        const service = new KeyboardNavigationService({ enabled: true }, makeTour());
        const event = key('ArrowRight');
        service.handleKeyDown(event);
        expect(event.defaultPrevented).toBe(true);

        const lenient = new KeyboardNavigationService({ enabled: true, preventDefaults: false }, makeTour());
        const other = key('ArrowRight');
        lenient.handleKeyDown(other);
        expect(other.defaultPrevented).toBe(false);
    });

    it('can attach to and detach from the document', () => {
        const tour = makeTour();
        const service = new KeyboardNavigationService({ enabled: true }, tour);
        service.attach();
        document.dispatchEvent(key('ArrowRight'));
        service.detach();
        document.dispatchEvent(key('ArrowRight'));
        expect(tour.next).toHaveBeenCalledTimes(1);
    });
});
