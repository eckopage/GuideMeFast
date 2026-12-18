import '@testing-library/jest-dom';
import { cleanup } from '@testing-library/react';

// jsdom has no layout engine: provide the browser APIs the tour relies on.
if (typeof window.ResizeObserver === 'undefined') {
    window.ResizeObserver = class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
    };
}

if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = function scrollIntoView(): void {};
}

if (typeof window.matchMedia !== 'function') {
    window.matchMedia = (query: string): MediaQueryList =>
        ({
            matches: false,
            media: query,
            onchange: null,
            addListener: () => undefined,
            removeListener: () => undefined,
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
            dispatchEvent: () => false,
        }) as MediaQueryList;
}

afterEach(() => {
    // Unmount React trees (and their portals) before wiping the DOM.
    cleanup();
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('dir');
});
