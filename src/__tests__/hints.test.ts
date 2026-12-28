import { GuideMeFastHints } from '../hints';
import type { HintsOptions } from '../hints';
import { addTarget, flush, press, setRect } from './helpers/dom';

const beacons = (): HTMLButtonElement[] => Array.from(document.querySelectorAll('.guidemefast-hint'));
const visible = (): HTMLButtonElement[] => beacons().filter((beacon) => beacon.style.display !== 'none');
const popover = (): HTMLElement | null => document.querySelector('.guidemefast-hint-popover');
const control = (name: string): HTMLButtonElement => document.querySelector(`[data-gmf-hint="${name}"]`)!;

let hints: GuideMeFastHints;

const create = (options: Partial<HintsOptions> = {}): GuideMeFastHints => {
    hints = new GuideMeFastHints({
        hints: [
            { id: 'one', target: '#one', title: 'First <b>', content: '<em>Hello</em>' },
            { id: 'two', target: '#two', content: 'World' },
        ],
        ...options,
    });
    return hints;
};

beforeEach(() => {
    localStorage.clear();
    addTarget('one');
    addTarget('two', { top: 100, left: 100, width: 50, height: 20 });
});

afterEach(() => {
    hints?.destroy();
});

describe('beacons', () => {
    test('are named buttons, placed on the requested corner', () => {
        create({
            hints: [
                { target: '#one', title: 'First', content: '' },
                { target: '#two', content: '', position: 'bottom-left' },
            ],
        }).show();
        const [first, second] = beacons();
        expect(first).toHaveAccessibleName('Hint: First');
        expect(first).toHaveAttribute('aria-expanded', 'false');
        expect([first.style.left, first.style.top]).toEqual(['508px', '288px']);
        expect([second.style.left, second.style.top]).toEqual(['88px', '108px']);
    });

    test('mirror their position in right-to-left layouts', () => {
        create({ locale: 'ar' }).show();
        expect(document.querySelector('.guidemefast-hints')).toHaveAttribute('dir', 'rtl');
        expect(beacons()[0].style.left).toBe('388px');
    });

    test('are hidden while the target is missing, invisible or excluded by showIf', () => {
        let allowed = false;
        addTarget('ghost').style.visibility = 'hidden';
        create({
            hints: [
                { target: '#nope', content: '' },
                { target: '#ghost', content: '' },
                { target: '#one', content: '', showIf: () => allowed },
            ],
        }).show();
        expect(visible()).toHaveLength(0);
        allowed = true;
        hints.refresh();
        expect(visible()).toEqual([beacons()[2]]);
    });

    test('appear and disappear together with their target', async () => {
        create({ hints: [{ target: '#late', content: '' }] }).show();
        expect(visible()).toHaveLength(0);
        const late = addTarget('late');
        await flush();
        await flush();
        expect(visible()).toHaveLength(1);
        late.remove();
        await flush();
        await flush();
        expect(visible()).toHaveLength(0);
    });

    test('fade out when the target is scrolled out of its container', () => {
        const box = document.createElement('div');
        box.style.overflow = 'auto';
        document.body.appendChild(box);
        box.appendChild(document.getElementById('one')!);
        setRect(box, { top: 0, left: 0, width: 800, height: 100 });
        create().show();
        expect(beacons()[0]).toHaveClass('guidemefast-hint-off');

        const scrolled = jest.spyOn(document.getElementById('one')!, 'scrollIntoView');
        beacons()[0].focus();
        expect(scrolled).toHaveBeenCalled();
    });
});

describe('popover', () => {
    test('opens on click, takes the focus and escapes the title', () => {
        const onOpen = jest.fn();
        create({ onOpen }).show();
        beacons()[0].click();
        expect(popover()).toHaveFocus();
        expect(popover()).toHaveAccessibleName('First <b>');
        expect(popover()!.querySelector('em')).toHaveTextContent('Hello');
        expect(beacons()[0]).toHaveAttribute('aria-expanded', 'true');
        expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'one' }), 0);

        beacons()[0].click();
        expect(popover()).toBeNull();
        expect(beacons()[0]).toHaveFocus();
    });

    test('closes with Escape and returns the focus', () => {
        create().show();
        beacons()[1].click();
        press('Escape');
        expect(popover()).toBeNull();
        expect(beacons()[1]).toHaveFocus();
        expect(beacons()[1]).toHaveAttribute('aria-expanded', 'false');
    });

    test('closes when the user clicks elsewhere, but not inside', () => {
        create().open('one');
        popover()!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        expect(popover()).not.toBeNull();
        document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        expect(popover()).toBeNull();
    });

    test('closes when the focus moves to the page', () => {
        create().show();
        beacons()[0].click();
        document.getElementById('two')!.focus();
        expect(popover()).toBeNull();
        expect(document.getElementById('two')).toHaveFocus();
    });

    test('open() shows one popover at a time and leaves the focus alone', () => {
        create().open(0);
        hints.open('two');
        expect(document.querySelectorAll('.guidemefast-hint-popover')).toHaveLength(1);
        expect(popover()).toHaveTextContent('World');
        expect(popover()).not.toHaveFocus();
        hints.close();
        expect(popover()).toBeNull();
    });

    test('runs the action without dismissing the hint', () => {
        const onClick = jest.fn();
        create({ hints: [{ target: '#one', content: '', action: { label: 'Try <it>', onClick } }] }).open(0);
        expect(control('action')).toHaveTextContent('Try <it>');
        control('action').click();
        expect(onClick).toHaveBeenCalledTimes(1);
        expect(popover()).toBeNull();
        expect(visible()).toHaveLength(1);
    });
});

describe('dismissing', () => {
    test('removes the beacon, tells the app and moves the focus to the target', () => {
        const onDismiss = jest.fn();
        create({ onDismiss }).show();
        beacons()[0].click();
        control('dismiss').focus();
        control('dismiss').click();
        expect(visible()).toEqual([beacons()[1]]);
        expect(onDismiss).toHaveBeenCalledTimes(1);
        expect(onDismiss).toHaveBeenCalledWith(expect.objectContaining({ id: 'one' }), 0);
        expect(document.getElementById('one')).toHaveFocus();
        hints.dismiss('one');
        hints.dismiss('unknown');
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    test('is remembered with persist, until reset()', () => {
        create({ id: 'news', persist: true }).show();
        hints.dismiss('one');
        hints.destroy();
        expect(localStorage.getItem('guidemefast:hints:news')).toContain('one');

        create({ id: 'news', persist: true }).show();
        expect(visible()).toHaveLength(1);
        hints.reset();
        expect(visible()).toHaveLength(2);
        expect(localStorage).toHaveLength(0);
    });

    test('is not stored by default', () => {
        create().show();
        hints.dismiss(0);
        expect(localStorage).toHaveLength(0);
    });

    test('works when storage is blocked', () => {
        const blocked = (): never => {
            throw new Error('blocked');
        };
        const storage = { getItem: blocked, setItem: blocked, removeItem: blocked };
        create({ persist: { storage } }).show();
        hints.dismiss(0);
        expect(visible()).toHaveLength(1);
        hints.reset();
        expect(visible()).toHaveLength(2);
    });
});

test('texts follow the locale and can be overridden', () => {
    create({ locale: 'pl-PL', texts: { label: 'Nowość' } }).open(0);
    expect(control('dismiss')).toHaveTextContent('Rozumiem');
    expect(beacons()[0]).toHaveAccessibleName('Nowość: First <b>');
});

test('applies theme, class, variables and z-index', () => {
    create({ theme: 'dark', className: 'mine', cssVariables: { '--gmf-primary': 'red' }, zIndex: 5 }).show();
    const root = document.querySelector<HTMLElement>('.guidemefast-hints')!;
    expect(root).toHaveClass('guidemefast-theme-dark', 'mine');
    expect(root.style.zIndex).toBe('5');
    expect(root.style.getPropertyValue('--gmf-primary')).toBe('red');
});

test('destroy() removes everything and the hints can be shown again', () => {
    create().open(0);
    hints.destroy();
    expect(document.querySelector('.guidemefast-hints')).toBeNull();
    press('Escape');
    hints.show();
    hints.show();
    expect(document.querySelectorAll('.guidemefast-hints')).toHaveLength(1);
});
