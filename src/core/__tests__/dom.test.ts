import { applyStyles, escapeHtml, getFocusable, isActivatableTarget, isEditableTarget, resolveTarget } from '../dom';

describe('dom helpers', () => {
    it('escapes HTML', () => {
        expect(escapeHtml('<img src=x onerror="a()">&\'')).toBe('&lt;img src=x onerror=&quot;a()&quot;&gt;&amp;&#39;');
    });

    it('resolves selectors, elements and functions', () => {
        document.body.innerHTML = '<div id="a"></div>';
        const a = document.getElementById('a');
        expect(resolveTarget('#a')).toBe(a);
        expect(resolveTarget(a as Element)).toBe(a);
        expect(resolveTarget(() => a)).toBe(a);
    });

    it('returns null for missing, detached or invalid targets', () => {
        expect(resolveTarget(undefined)).toBeNull();
        expect(resolveTarget('#missing')).toBeNull();
        expect(resolveTarget(document.createElement('div'))).toBeNull();
        expect(resolveTarget('##invalid[')).toBeNull();
        expect(
            resolveTarget(() => {
                throw new Error('boom');
            }),
        ).toBeNull();
    });

    it('recognises editable and activatable elements', () => {
        const input = document.createElement('input');
        const button = document.createElement('button');
        const div = document.createElement('div');
        expect(isEditableTarget(input)).toBe(true);
        expect(isEditableTarget(div)).toBe(false);
        expect(isEditableTarget(null)).toBe(false);
        expect(isActivatableTarget(button)).toBe(true);
        div.setAttribute('role', 'button');
        expect(isActivatableTarget(div)).toBe(true);
    });

    it('applies camelCase styles, numbers as px and custom properties', () => {
        const el = document.createElement('div');
        applyStyles(el, { maxWidth: 400, opacity: 0.5, '--gmf-primary': 'red', color: undefined });
        expect(el.style.maxWidth).toBe('400px');
        expect(el.style.opacity).toBe('0.5');
        expect(el.style.getPropertyValue('--gmf-primary')).toBe('red');
    });

    it('lists focusable elements', () => {
        document.body.innerHTML = '<div id="c"><button>a</button><button disabled>b</button><a href="#">c</a><span tabindex="-1">d</span></div>';
        const container = document.getElementById('c') as HTMLElement;
        // jsdom has no layout: give every element a client rect.
        Array.prototype.forEach.call(container.querySelectorAll('*'), (el: HTMLElement) => {
            el.getClientRects = () => [{}] as unknown as DOMRectList;
        });
        expect(getFocusable(container).map((el) => el.textContent)).toEqual(['a', 'c']);
    });
});
