/**
 * CDN build (`dist/guidemefast.min.js`): exposes `window.GuideMeFast`,
 * injects the default stylesheet and supports declarative tours via
 * `data-guidemefast-*` attributes.
 */
import css from './styles.css';
import {
    DEFAULT_SHORTCUTS,
    EnhancedGuideMeFast,
    KeyboardNavigationService,
    TourAIService,
    computePosition,
    defaultTranslations,
    escapeHtml,
    formatText,
} from './core';
import type { TourConfig } from './core';

const STYLE_ID = 'guidemefast-styles';

/** Add the default stylesheet once, unless the page already links `styles.css`. */
function injectStyles(doc: Document = document): void {
    if (doc.getElementById(STYLE_ID) || doc.querySelector('link[href*="guidemefast"][href$=".css"]')) {
        return;
    }
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = css;
    // Prepend so that page styles win over the defaults.
    doc.head.insertBefore(style, doc.head.firstChild);
}

/**
 * `<div data-guidemefast-auto data-guidemefast-trigger="#help" data-guidemefast-config='{"steps": [...]}'>`
 * starts the tour when the trigger is clicked (or right away without a trigger).
 */
function autoInit(root: ParentNode = document): EnhancedGuideMeFast[] {
    const tours: EnhancedGuideMeFast[] = [];
    const nodes = root.querySelectorAll<HTMLElement>('[data-guidemefast-auto]');

    Array.prototype.forEach.call(nodes, (element: HTMLElement) => {
        if (element.getAttribute('data-guidemefast-ready') !== null) {
            return;
        }
        let config: TourConfig;
        try {
            config = JSON.parse(element.getAttribute('data-guidemefast-config') || '{}');
        } catch (error) {
            // eslint-disable-next-line no-console
            console.error('[GuideMeFast] Invalid JSON in data-guidemefast-config:', error);
            return;
        }

        const tour = new EnhancedGuideMeFast(config);
        const triggerSelector = element.getAttribute('data-guidemefast-trigger');
        element.setAttribute('data-guidemefast-ready', '');
        tours.push(tour);

        if (!triggerSelector) {
            void tour.start();
            return;
        }
        const trigger = document.querySelector(triggerSelector);
        if (trigger) {
            trigger.addEventListener('click', () => {
                void tour.start();
            });
        }
    });

    return tours;
}

const GuideMeFast = EnhancedGuideMeFast as typeof EnhancedGuideMeFast & {
    GuideMeFast: typeof EnhancedGuideMeFast;
    EnhancedGuideMeFast: typeof EnhancedGuideMeFast;
    TourAIService: typeof TourAIService;
    KeyboardNavigationService: typeof KeyboardNavigationService;
    translations: typeof defaultTranslations;
    shortcuts: typeof DEFAULT_SHORTCUTS;
    computePosition: typeof computePosition;
    escapeHtml: typeof escapeHtml;
    formatText: typeof formatText;
    injectStyles: typeof injectStyles;
    autoInit: typeof autoInit;
    version: string;
};

Object.assign(GuideMeFast, {
    GuideMeFast: EnhancedGuideMeFast,
    EnhancedGuideMeFast,
    TourAIService,
    KeyboardNavigationService,
    translations: defaultTranslations,
    shortcuts: DEFAULT_SHORTCUTS,
    computePosition,
    escapeHtml,
    formatText,
    injectStyles,
    autoInit,
    version: typeof __VERSION__ === 'string' ? __VERSION__ : 'dev',
});

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    injectStyles();
    // Kept for code written against v3/v4 globals.
    const w = window as unknown as Record<string, unknown>;
    w.EnhancedGuideMeFast = EnhancedGuideMeFast;
    w.GuideMeFastTranslations = defaultTranslations;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => autoInit());
    } else {
        autoInit();
    }
}

export default GuideMeFast;
