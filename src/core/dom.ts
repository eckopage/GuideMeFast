import type { TourTarget } from './types';

export const isBrowser = (): boolean => typeof window !== 'undefined' && typeof document !== 'undefined';

const HTML_ESCAPES: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    '\'': '&#39;',
};

export const escapeHtml = (value: string): string =>
    String(value).replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);

/** Resolve a step target to an element that is attached to the document. */
export function resolveTarget(target: TourTarget | undefined): Element | null {
    if (!target || !isBrowser()) {
        return null;
    }

    try {
        let element: Element | null = null;
        if (typeof target === 'string') {
            element = document.querySelector(target);
        } else if (typeof target === 'function') {
            element = target();
        } else {
            element = target;
        }
        return element && element.isConnected !== false && document.documentElement.contains(element)
            ? element
            : null;
    } catch {
        // Invalid selector: treat the step as a centred modal instead of crashing.
        return null;
    }
}

/** Does the element take up space on the page? */
export function isVisible(element: Element | null): boolean {
    const rect = element && element.getBoundingClientRect();
    return !!rect && (rect.width > 0 || rect.height > 0);
}

const FOCUSABLE = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
].join(',');

export function getFocusable(container: Element): HTMLElement[] {
    return Array.prototype.filter.call(
        container.querySelectorAll(FOCUSABLE),
        (el: HTMLElement) => el.offsetParent !== null || el.getClientRects().length > 0,
    ) as HTMLElement[];
}

export const isFocusable = (element: Element): element is HTMLElement => element.matches(FOCUSABLE);

/** True when a key event should be left alone because the user is typing. */
export function isEditableTarget(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null;
    if (!el || !el.tagName) {
        return false;
    }
    const tag = el.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable === true;
}

/** True when Enter/Space on this element already triggers a native action. */
export function isActivatableTarget(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null;
    if (!el || !el.tagName) {
        return false;
    }
    const tag = el.tagName.toLowerCase();
    return tag === 'button' || tag === 'a' || tag === 'summary' || el.getAttribute('role') === 'button';
}

export function prefersReducedMotion(): boolean {
    return (
        isBrowser() &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
}

/** Apply a camelCase style map (React-style objects are accepted). */
export function applyStyles(element: HTMLElement, styles?: object): void {
    if (!styles) {
        return;
    }
    Object.keys(styles).forEach((key) => {
        const value = (styles as Record<string, unknown>)[key];
        if (value === undefined || value === null) {
            return;
        }
        if (key.indexOf('--') === 0) {
            element.style.setProperty(key, String(value));
        } else {
            (element.style as unknown as Record<string, string>)[key] =
                typeof value === 'number' && !/^(opacity|zIndex|fontWeight|lineHeight|flex\w*|order)$/.test(key)
                    ? `${value}px`
                    : String(value);
        }
    });
}

export function getViewport(): { width: number; height: number } {
    const vv = window.visualViewport;
    return {
        width: (vv && vv.width) || window.innerWidth || document.documentElement.clientWidth,
        height: (vv && vv.height) || window.innerHeight || document.documentElement.clientHeight,
    };
}
