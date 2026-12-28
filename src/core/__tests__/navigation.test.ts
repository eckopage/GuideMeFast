import { isCurrentUrl, isHashChange } from '../navigation';

const here = 'https://app.test/reports?page=2#top';

describe('isCurrentUrl', () => {
    it.each([
        ['/reports', true],
        ['/reports/', true],
        ['/reports?page=2', true],
        ['/reports?page=3', false],
        ['/reports#top', true],
        ['/reports#other', false],
        ['/', false],
        ['https://other.test/reports', false],
    ])('%s → %s', (url, expected) => {
        expect(isCurrentUrl(url, here)).toBe(expected);
    });
});

describe('isHashChange', () => {
    it('is true only when the page stays loaded', () => {
        expect(isHashChange('#next', here)).toBe(true);
        expect(isHashChange('/reports#next', here)).toBe(false);
        expect(isHashChange('/reports?page=2', here)).toBe(false);
    });
});
