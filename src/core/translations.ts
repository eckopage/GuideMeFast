import type { CustomTexts, TourTexts, TourTranslations } from './types';

export const defaultTranslations: TourTranslations = {
    en: {
        next: 'Next',
        previous: 'Previous',
        skip: 'Skip tour',
        finish: 'Finish',
        close: 'Close',
        loading: 'Loading…',
        stepCounter: '{current} of {total}',
        progressAriaLabel: 'Tour progress: step {current} of {total}',
        closeAriaLabel: 'Close tour',
        tooltipAriaLabel: 'Tour step {current}: {title}',
        highlightAriaLabel: 'Highlighted element for tour step {current}',
        aiSuggestionLoading: 'AI is personalizing content…',
        aiSuggestionError: 'Unable to personalize content',
        aiPersonalizeButton: 'Personalize with AI',
        aiOptimizeButton: 'Optimize tour',
    },
    pl: {
        next: 'Dalej',
        previous: 'Wstecz',
        skip: 'Pomiń przewodnik',
        finish: 'Zakończ',
        close: 'Zamknij',
        loading: 'Ładowanie…',
        stepCounter: '{current} z {total}',
        progressAriaLabel: 'Postęp przewodnika: krok {current} z {total}',
        closeAriaLabel: 'Zamknij przewodnik',
        tooltipAriaLabel: 'Krok przewodnika {current}: {title}',
        highlightAriaLabel: 'Podświetlony element dla kroku {current}',
        aiSuggestionLoading: 'AI personalizuje treść…',
        aiSuggestionError: 'Nie można spersonalizować treści',
        aiPersonalizeButton: 'Personalizuj z AI',
        aiOptimizeButton: 'Optymalizuj przewodnik',
    },
    es: {
        next: 'Siguiente',
        previous: 'Anterior',
        skip: 'Saltar tour',
        finish: 'Finalizar',
        close: 'Cerrar',
        loading: 'Cargando…',
        stepCounter: '{current} de {total}',
        progressAriaLabel: 'Progreso del tour: paso {current} de {total}',
        closeAriaLabel: 'Cerrar tour',
        tooltipAriaLabel: 'Paso del tour {current}: {title}',
        highlightAriaLabel: 'Elemento resaltado para el paso {current}',
        aiSuggestionLoading: 'La IA está personalizando el contenido…',
        aiSuggestionError: 'No se puede personalizar el contenido',
        aiPersonalizeButton: 'Personalizar con IA',
        aiOptimizeButton: 'Optimizar tour',
    },
    fr: {
        next: 'Suivant',
        previous: 'Précédent',
        skip: 'Passer la visite',
        finish: 'Terminer',
        close: 'Fermer',
        loading: 'Chargement…',
        stepCounter: '{current} sur {total}',
        progressAriaLabel: 'Progression de la visite : étape {current} sur {total}',
        closeAriaLabel: 'Fermer la visite',
        tooltipAriaLabel: 'Étape {current} de la visite : {title}',
        highlightAriaLabel: 'Élément mis en évidence pour l\'étape {current}',
        aiSuggestionLoading: 'L\'IA personnalise le contenu…',
        aiSuggestionError: 'Impossible de personnaliser le contenu',
        aiPersonalizeButton: 'Personnaliser avec l\'IA',
        aiOptimizeButton: 'Optimiser la visite',
    },
    de: {
        next: 'Weiter',
        previous: 'Zurück',
        skip: 'Tour überspringen',
        finish: 'Fertig',
        close: 'Schließen',
        loading: 'Lädt…',
        stepCounter: '{current} von {total}',
        progressAriaLabel: 'Tour-Fortschritt: Schritt {current} von {total}',
        closeAriaLabel: 'Tour schließen',
        tooltipAriaLabel: 'Tour-Schritt {current}: {title}',
        highlightAriaLabel: 'Hervorgehobenes Element für Schritt {current}',
        aiSuggestionLoading: 'KI personalisiert Inhalte…',
        aiSuggestionError: 'Inhalte können nicht personalisiert werden',
        aiPersonalizeButton: 'Mit KI personalisieren',
        aiOptimizeButton: 'Tour optimieren',
    },
    it: {
        next: 'Avanti',
        previous: 'Indietro',
        skip: 'Salta il tour',
        finish: 'Fine',
        close: 'Chiudi',
        loading: 'Caricamento…',
        stepCounter: '{current} di {total}',
        progressAriaLabel: 'Avanzamento del tour: passo {current} di {total}',
        closeAriaLabel: 'Chiudi il tour',
        tooltipAriaLabel: 'Passo {current} del tour: {title}',
        highlightAriaLabel: 'Elemento evidenziato per il passo {current}',
        aiSuggestionLoading: 'L’IA sta personalizzando il contenuto…',
        aiSuggestionError: 'Impossibile personalizzare il contenuto',
        aiPersonalizeButton: 'Personalizza con l’IA',
        aiOptimizeButton: 'Ottimizza il tour',
    },
    pt: {
        next: 'Próximo',
        previous: 'Anterior',
        skip: 'Pular tour',
        finish: 'Concluir',
        close: 'Fechar',
        loading: 'Carregando…',
        stepCounter: '{current} de {total}',
        progressAriaLabel: 'Progresso do tour: passo {current} de {total}',
        closeAriaLabel: 'Fechar tour',
        tooltipAriaLabel: 'Passo {current} do tour: {title}',
        highlightAriaLabel: 'Elemento destacado para o passo {current}',
        aiSuggestionLoading: 'A IA está personalizando o conteúdo…',
        aiSuggestionError: 'Não foi possível personalizar o conteúdo',
        aiPersonalizeButton: 'Personalizar com IA',
        aiOptimizeButton: 'Otimizar tour',
    },
    ar: {
        next: 'التالي',
        previous: 'السابق',
        skip: 'تخطي الجولة',
        finish: 'إنهاء',
        close: 'إغلاق',
        loading: 'جارٍ التحميل…',
        stepCounter: '{current} من {total}',
        progressAriaLabel: 'تقدم الجولة: الخطوة {current} من {total}',
        closeAriaLabel: 'إغلاق الجولة',
        tooltipAriaLabel: 'الخطوة {current} من الجولة: {title}',
        highlightAriaLabel: 'العنصر المميز للخطوة {current}',
        aiSuggestionLoading: 'يقوم الذكاء الاصطناعي بتخصيص المحتوى…',
        aiSuggestionError: 'تعذر تخصيص المحتوى',
        aiPersonalizeButton: 'تخصيص بالذكاء الاصطناعي',
        aiOptimizeButton: 'تحسين الجولة',
    },
};

/** Locales that are written right-to-left. Used when `dir` is `auto`. */
const RTL_LOCALES = ['ar', 'fa', 'he', 'ur', 'ps', 'yi'];

export const isRtlLocale = (locale: string): boolean =>
    RTL_LOCALES.indexOf(locale.toLowerCase().split(/[-_]/)[0]) !== -1;

/**
 * Resolve the texts for a locale. Falls back from `pt-BR` to `pt`, then to English,
 * so a partial custom translation never leaves a button without a label.
 */
export function resolveTranslations(
    locale = 'en',
    custom?: Partial<Record<string, Partial<TourTexts>>>,
): TourTexts {
    const base = locale.split(/[-_]/)[0];
    return {
        ...defaultTranslations.en,
        ...(defaultTranslations[base] || {}),
        ...(defaultTranslations[locale] || {}),
        ...(custom?.[base] || {}),
        ...(custom?.[locale] || {}),
    };
}

/** Replace `{key}` placeholders. Unknown placeholders are kept as-is. */
export function formatText(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (match, key: string) =>
        values[key] !== undefined ? String(values[key]) : match,
    );
}

/** Pick a text with step overrides first, then tour-wide overrides, then translations. */
export function pickText(
    key: keyof TourTexts,
    translations: TourTexts,
    tourTexts?: CustomTexts,
    stepTexts?: CustomTexts,
): string {
    const k = key as keyof CustomTexts;
    return stepTexts?.[k] || tourTexts?.[k] || translations[key] || key;
}
