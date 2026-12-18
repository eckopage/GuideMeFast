import { defaultTranslations, formatText, isRtlLocale, pickText, resolveTranslations } from '../translations';

describe('translations', () => {
    it('ships complete texts for every bundled locale', () => {
        const keys = Object.keys(defaultTranslations.en).sort();
        Object.keys(defaultTranslations).forEach((locale) => {
            expect(Object.keys(defaultTranslations[locale]).sort()).toEqual(keys);
        });
    });

    it('resolves a locale and falls back to English', () => {
        expect(resolveTranslations('pl').next).toBe('Dalej');
        expect(resolveTranslations('xx').next).toBe('Next');
    });

    it('falls back from a regional locale to its language', () => {
        expect(resolveTranslations('pl-PL').next).toBe('Dalej');
    });

    it('merges partial custom translations', () => {
        const texts = resolveTranslations('pl', { pl: { next: 'Naprzód' }, xx: { next: 'X' } });
        expect(texts.next).toBe('Naprzód');
        expect(texts.previous).toBe('Wstecz');
        expect(resolveTranslations('xx', { xx: { next: 'X' } }).finish).toBe('Finish');
    });

    it('formats placeholders and keeps unknown ones', () => {
        expect(formatText('{current} of {total}', { current: 2, total: 5 })).toBe('2 of 5');
        expect(formatText('{current} {missing}', { current: 1 })).toBe('1 {missing}');
    });

    it('prefers step texts over tour texts over translations', () => {
        const t = resolveTranslations('en');
        expect(pickText('next', t)).toBe('Next');
        expect(pickText('next', t, { next: 'Tour' })).toBe('Tour');
        expect(pickText('next', t, { next: 'Tour' }, { next: 'Step' })).toBe('Step');
    });

    it('bundles English, Polish, Spanish, French, German, Italian, Portuguese and Arabic', () => {
        expect(Object.keys(defaultTranslations).sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'it', 'pl', 'pt']);
        expect(resolveTranslations('pt-BR').next).toBe('Próximo');
    });

    it('knows right-to-left locales', () => {
        expect(isRtlLocale('ar')).toBe(true);
        expect(isRtlLocale('he-IL')).toBe(true);
        expect(isRtlLocale('en')).toBe(false);
    });
});
