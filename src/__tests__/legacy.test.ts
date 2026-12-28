import { EnhancedGuideMeFast } from '../core';
import { adaptEngine, themeRules } from '../legacy/engine';
import { installPolyfills } from '../legacy/polyfills';
import { MapPonyfill, PromisePonyfill, UrlPonyfill } from '../legacy/ponyfills';
import { addTarget, flush, setRect } from './helpers/dom';

const wait = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));

describe('PromisePonyfill', () => {
    it('settles once and chains values, promises and thenables', async () => {
        const log: unknown[] = [];
        new PromisePonyfill((resolve, reject) => {
            resolve(1);
            resolve(2);
            reject(new Error('late'));
        })
            .then((value: number) => value + 1)
            .then((value: number) => new PromisePonyfill((resolve) => setTimeout(() => resolve(value * 10), 0)))
            .then((value: number) => ({ then: (done: (result: number) => void) => done(value + 1) }))
            .then((value: number) => log.push(value));
        expect(log).toEqual([]);
        await wait();
        expect(log).toEqual([21]);
    });

    it('works with await and native promises', async () => {
        await expect(PromisePonyfill.resolve(Promise.resolve('native'))).resolves.toBe('native');
        await expect(PromisePonyfill.reject(new Error('no'))).rejects.toThrow('no');
    });

    it('turns exceptions into rejections and recovers from them', async () => {
        const result = await PromisePonyfill.resolve()
            .then(() => {
                throw new Error('boom');
            })
            .then(() => 'skipped')
            .catch((error: Error) => error.message);
        expect(result).toBe('boom');
        const executor = new PromisePonyfill(() => {
            throw new Error('executor');
        });
        await expect(executor).rejects.toThrow('executor');
    });

    it('runs finally on both paths and keeps the outcome', async () => {
        const callback = jest.fn();
        await expect(PromisePonyfill.resolve(1).finally(callback)).resolves.toBe(1);
        await expect(PromisePonyfill.reject(new Error('x')).finally(callback)).rejects.toThrow('x');
        expect(callback).toHaveBeenCalledTimes(2);
    });

    it('waits for all values in order, or for the first failure', async () => {
        const slow = new PromisePonyfill((resolve) => setTimeout(() => resolve('slow'), 2));
        await expect(PromisePonyfill.all([slow, 'plain'])).resolves.toEqual(['slow', 'plain']);
        await expect(PromisePonyfill.all([])).resolves.toEqual([]);
        await expect(PromisePonyfill.all([slow, PromisePonyfill.reject(new Error('x'))])).rejects.toThrow('x');
    });

    it('reports rejections nobody handles', async () => {
        const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        PromisePonyfill.reject('handled').catch(() => undefined);
        await wait();
        expect(error).not.toHaveBeenCalled();
        PromisePonyfill.reject('lost');
        await wait();
        expect(error).toHaveBeenCalledWith(expect.stringContaining('Unhandled'), 'lost');
        error.mockRestore();
    });
});

describe('MapPonyfill', () => {
    it('stores values by object identity', () => {
        const map = new MapPonyfill<object, number>();
        const key = {};
        map.set(key, 1).set({}, 2).set(key, 3);
        expect(map.get(key)).toBe(3);
        expect(map.has({})).toBe(false);
        expect(map.get({})).toBeUndefined();
        map.clear();
        expect(map.has(key)).toBe(false);
    });
});

describe('UrlPonyfill', () => {
    const base = 'https://example.com/app/reports/list?page=2#top';

    it.each([
        '',
        '#details',
        '?page=3',
        'edit',
        './edit?x=1#y',
        '../users/',
        '../../../up',
        '..',
        '/settings',
        '/a/./b/../c',
        '//cdn.example.com/x',
        'HTTPS://Example.com:443/a',
        'http://localhost:8080',
        'http://example.com:80/?q=a/../b',
        '/gr\u00fc\u00dfe zusammen',
    ])('resolves %p like the native URL', (url) => {
        const expected = new URL(url, base);
        const actual = new UrlPonyfill(url, base);
        (['origin', 'pathname', 'search', 'hash', 'href'] as const).forEach((name) => {
            expect([name, actual[name]]).toEqual([name, expected[name]]);
        });
    });

    it('parses absolute URLs without a base', () => {
        expect(new UrlPonyfill(base).href).toBe(base);
    });
});

describe('polyfills', () => {
    /** Take members away, install the polyfills, and put everything back afterwards. */
    const restore: Array<() => void> = [];
    const replace = (owner: object, name: string, value?: unknown): void => {
        const original = Object.getOwnPropertyDescriptor(owner, name);
        delete (owner as Record<string, unknown>)[name];
        if (value !== undefined) {
            Object.defineProperty(owner, name, { value, configurable: true, writable: true });
        }
        restore.push(() => {
            delete (owner as Record<string, unknown>)[name];
            if (original) {
                Object.defineProperty(owner, name, original);
            }
        });
    };

    afterEach(() => {
        while (restore.length) {
            restore.pop()?.();
        }
        document.body.innerHTML = '';
    });

    it('leaves browsers that have the methods alone', () => {
        const { assign } = Object;
        const { closest } = Element.prototype;
        const { toggle } = DOMTokenList.prototype;
        installPolyfills();
        expect(Object.assign).toBe(assign);
        expect(Element.prototype.closest).toBe(closest);
        expect(DOMTokenList.prototype.toggle).toBe(toggle);
    });

    it('adds missing language features', () => {
        replace(Object, 'assign');
        replace(Number, 'isInteger');
        installPolyfills();
        expect(Object.assign({ a: 1 }, null, { b: 2 }, undefined, { a: 3 })).toEqual({ a: 3, b: 2 });
        expect([1, 1.5, '1', NaN, Infinity].map((value) => Number.isInteger(value))).toEqual([
            true, false, false, false, false,
        ]);
    });

    it('adds closest(), matches(), contains() and forEach(), for SVG as well', () => {
        const { matches } = Element.prototype;
        replace(Element.prototype, 'matches');
        replace(Element.prototype, 'msMatchesSelector', matches);
        replace(Element.prototype, 'closest');
        replace(Node.prototype, 'contains');
        replace(NodeList.prototype, 'forEach');
        installPolyfills();
        document.body.innerHTML = '<button class="outer"><svg><path/></svg></button><i></i>';
        const path = document.querySelector('path') as Element;
        const outer = document.querySelector('.outer');

        expect(path.closest('.outer')).toBe(outer);
        expect(path.closest('.missing')).toBeNull();
        expect(path.matches('svg path')).toBe(true);
        expect(document.contains(path)).toBe(true);
        expect((path.parentNode as Element).contains(path)).toBe(true);
        expect(path.contains(outer)).toBe(false);
        expect(path.contains(null)).toBe(false);
        const seen: Element[] = [];
        document.querySelectorAll('button, i').forEach((element) => seen.push(element));
        expect(seen).toHaveLength(2);
    });

    it('repairs classList.toggle() with a second argument', () => {
        const { toggle } = DOMTokenList.prototype;
        replace(DOMTokenList.prototype, 'toggle', function (this: DOMTokenList, token: string) {
            return toggle.call(this, token);
        });
        installPolyfills();
        const { classList } = document.createElement('i');
        expect(classList.toggle('a', false)).toBe(false);
        expect(classList.contains('a')).toBe(false);
        classList.toggle('a', true);
        expect(classList.toggle('a', true)).toBe(true);
        expect(classList.contains('a')).toBe(true);
        expect(classList.toggle('a')).toBe(false);
    });

    it('keeps the scroll position when focus() ignores preventScroll', () => {
        const scroller = document.createElement('div');
        const button = document.createElement('button');
        scroller.appendChild(button);
        document.body.appendChild(scroller);
        const native = jest.fn(() => {
            scroller.scrollTop = 80;
        });
        replace(HTMLElement.prototype, 'focus', native);
        installPolyfills();
        scroller.scrollTop = 0;

        button.focus({ preventScroll: true });
        expect(scroller.scrollTop).toBe(0);
        button.focus();
        expect(scroller.scrollTop).toBe(80);
    });

    it('centers targets when scrollIntoView() has no options, SVG included', () => {
        const native = jest.fn();
        replace(Element.prototype, 'scrollIntoView');
        replace(HTMLElement.prototype, 'scrollIntoView', native);
        const scrollBy = jest.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
        installPolyfills();

        const target = addTarget('far', { top: 1000, left: 0, width: 100, height: 68 });
        target.scrollIntoView({ block: 'center' });
        expect(native).toHaveBeenCalledWith(true);
        expect(scrollBy).toHaveBeenLastCalledWith(0, 1000 - (window.innerHeight - 68) / 2);
        target.scrollIntoView(false);
        expect(native).toHaveBeenLastCalledWith(false);

        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        setRect(svg, { top: 2000, left: 0, width: 10, height: 5000 });
        svg.scrollIntoView({ block: 'center' });
        expect(scrollBy).toHaveBeenLastCalledWith(0, 2000);
        scrollBy.mockRestore();
    });
});

describe('themeRules', () => {
    const steps = [{ content: 'x' }];

    it('has nothing to add without runtime theming', () => {
        expect(themeRules({ steps, backdropOpacity: 0.65 }, '.s')).toBe('');
    });

    it('translates common variables, with or without dashes', () => {
        const css = themeRules({ steps, cssVariables: { 'gmf-primary': 'red', '--gmf-radius': '2px' } }, '.s');
        expect(css).toContain('.s .guidemefast-btn-primary');
        expect(css).toContain('{background:red}');
        expect(css).toContain('.s .guidemefast-tooltip{border-radius:2px}');
    });

    it('lets a separate hover color win', () => {
        const css = themeRules({ steps, cssVariables: { '--gmf-primary-hover': 'blue', '--gmf-primary': 'red' } }, '.s');
        expect(css.indexOf('background:red')).toBeLessThan(css.indexOf('background:blue'));
    });

    it('applies the backdrop opacity on top of the theme', () => {
        expect(themeRules({ steps, theme: 'dark', backdropOpacity: 0.2 }, '.s')).toContain('rgba(2,6,23,0.2)');
    });

    it('ignores values that would escape the declaration', () => {
        expect(themeRules({ steps, cssVariables: { '--gmf-primary': 'red}body{display:none' } }, '.s')).toBe('');
    });
});

describe('adaptEngine', () => {
    it('opens the page for interactive steps and marks the overlay', async () => {
        // jsdom has no `CSS.supports`. Without its `clipPath` property, assigning one creates
        // a plain value that reads back unchanged, exactly what IE does.
        let owner = Object.getPrototypeOf(document.documentElement.style);
        while (owner && !Object.prototype.hasOwnProperty.call(owner, 'clipPath')) {
            owner = Object.getPrototypeOf(owner);
        }
        if (owner) {
            delete owner.clipPath;
        }
        expect('clipPath' in document.documentElement.style).toBe(false);
        adaptEngine();
        addTarget('go');
        const tour = new EnhancedGuideMeFast({
            cssVariables: { '--gmf-primary': 'red' },
            steps: [{ target: '#go', content: 'Use it', interactive: true }, { content: 'Done' }],
        });
        await tour.start();
        await flush();
        const overlay = document.querySelector('.guidemefast-overlay') as HTMLElement;
        const backdrop = overlay.querySelector('.guidemefast-backdrop') as HTMLElement;
        expect(overlay).toHaveClass('guidemefast-legacy');
        expect(overlay.querySelectorAll('style')).toHaveLength(1);
        expect(overlay.querySelector('style')?.textContent).toContain('background:red');
        expect(backdrop.style.clipPath).toContain('polygon');
        expect(backdrop.style.pointerEvents).toBe('none');

        await tour.next();
        await flush();
        expect(backdrop.style.pointerEvents).toBe('');
        tour.updateConfig({ cssVariables: {} });
        expect(overlay.querySelectorAll('style')).toHaveLength(1);
        expect(overlay.querySelector('style')?.textContent).toBe('');
        tour.destroy();
    });
});
