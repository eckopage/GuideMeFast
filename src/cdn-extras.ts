/**
 * CDN add-on (`dist/guidemefast-extras.min.js`): exposes `window.GuideMeFastExtras`
 * with the hints and the checklist, and injects their stylesheets. The tour engine
 * and its translations come from `guidemefast.min.js`, which has to be on the page too.
 */
import checklistCss from './checklist.css';
import hintsCss from './hints.css';
import { ChecklistBase } from './checklist';
import type { ChecklistOptions, ChecklistTour } from './checklist';
import type { TourConfig, TourTranslations } from './core/types';

export { GuideMeFastHints } from './hints';

const STYLE_ID = 'guidemefast-extras-styles';

interface TourGlobal {
    new (config: TourConfig): ChecklistTour;
    translations: TourTranslations;
}

const tourGlobal = (): TourGlobal => {
    const { GuideMeFast } = window as unknown as { GuideMeFast?: TourGlobal };
    if (!GuideMeFast) {
        throw new Error('[GuideMeFast] Load guidemefast.min.js as well: the checklist needs it.');
    }
    return GuideMeFast;
};

export class GuideMeFastChecklist extends ChecklistBase {
    constructor(options: ChecklistOptions) {
        super(options, {
            createTour: (config) => new (tourGlobal())(config),
            texts: (locale) => {
                const { translations } = tourGlobal();
                return translations[locale.split(/[-_]/)[0]] || translations.en;
            },
        });
    }
}

if (typeof document !== 'undefined' && !document.getElementById(STYLE_ID)) {
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = hintsCss + checklistCss;
    // Prepend so that page styles win over the defaults.
    document.head.insertBefore(style, document.head.firstChild);
}
