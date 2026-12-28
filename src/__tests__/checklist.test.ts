import { GuideMeFastChecklist } from '../checklist';
import type { ChecklistOptions } from '../checklist';
import { EnhancedGuideMeFast } from '../core';
import { addTarget, button, flush, press, tooltip } from './helpers/dom';

const root = (): HTMLElement | null => document.querySelector('.guidemefast-checklist');
const part = (name: string): HTMLElement => document.querySelector(`[data-gmf-checklist="${name}"]`)!;
const isOpen = (): boolean => root()!.classList.contains('guidemefast-checklist-open');

let checklist: GuideMeFastChecklist;

const create = (options: Partial<ChecklistOptions> = {}): GuideMeFastChecklist => {
    checklist = new GuideMeFastChecklist({
        items: [
            { id: 'a', title: 'First <b>', description: 'Do & see' },
            { id: 'b', title: 'Second', completeOn: 'manual' },
            { id: 'c', title: 'Third', href: '#third' },
        ],
        ...options,
    });
    checklist.mount();
    return checklist;
};

beforeEach(() => {
    localStorage.clear();
});

afterEach(() => {
    checklist?.destroy();
});

describe('launcher and panel', () => {
    test('the launcher opens and closes the panel', () => {
        create();
        expect(part('toggle')).toHaveAttribute('aria-expanded', 'false');
        expect(part('toggle')).toHaveAccessibleName('Getting started 0 of 3');
        part('toggle').click();
        expect(isOpen()).toBe(true);
        expect(part('toggle')).toHaveAttribute('aria-expanded', 'true');
        part('toggle').click();
        expect(isOpen()).toBe(false);
    });

    test('Escape and the close button collapse it and return the focus', () => {
        create({ open: true });
        part('item-0').focus();
        press('Escape');
        expect(isOpen()).toBe(false);
        expect(part('toggle')).toHaveFocus();

        checklist.open();
        part('close').focus();
        part('close').click();
        expect(isOpen()).toBe(false);
        expect(part('toggle')).toHaveFocus();
    });

    test('renders inline in a container', () => {
        document.body.innerHTML = '<div id="box"></div>';
        create({ container: '#box' });
        expect(root()!.parentElement!.id).toBe('box');
        expect(part('toggle')).toBeNull();
        expect(part('close')).toBeNull();
    });

    test('reports a missing container', () => {
        const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        create({ container: '#nope' });
        expect(root()).toBeNull();
        expect(error).toHaveBeenCalled();
        error.mockRestore();
    });

    test('escapes titles and descriptions', () => {
        create({ title: '<i>Hi</i>', description: '<u>there</u>' });
        expect(root()!.querySelector('b, i, u')).toBeNull();
        expect(part('panel')).toHaveTextContent('First <b>');
        expect(part('panel')).toHaveTextContent('<u>there</u>');
    });
});

describe('progress', () => {
    test('items are ticked off by clicking, unless they are manual', () => {
        const onItemClick = jest.fn();
        const onItemComplete = jest.fn();
        create({ onItemClick, onItemComplete });
        part('item-0').click();
        part('item-1').click();
        expect(onItemClick).toHaveBeenCalledTimes(2);
        expect(onItemComplete).toHaveBeenCalledTimes(1);
        expect(onItemComplete).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
        expect(checklist.isComplete('a')).toBe(true);
        expect(checklist.isComplete('b')).toBe(false);
        expect(part('item-0')).toHaveAccessibleName(/^Done: First/);
        expect(checklist.getProgress()).toEqual({ completed: 1, total: 3 });
        expect(part('status')).toHaveTextContent('1 of 3');
        expect(part('track')).toHaveAttribute('aria-valuenow', '1');
        expect(part('track')).toHaveAttribute('aria-valuetext', '1 of 3');
    });

    test('a manual item without anything to do is not a button', () => {
        create();
        expect(part('item-1').tagName).toBe('DIV');
        expect(part('item-2')).toHaveAttribute('href', '#third');
    });

    test('announces completion once and celebrates', () => {
        const onComplete = jest.fn();
        create({ onComplete });
        ['a', 'b', 'c', 'c', 'unknown'].forEach((id) => checklist.complete(id));
        expect(onComplete).toHaveBeenCalledTimes(1);
        expect(part('status')).toHaveTextContent('All done!');
        expect(root()).toHaveClass('guidemefast-checklist-celebrate');
        checklist.uncomplete('b');
        expect(root()).not.toHaveClass('guidemefast-checklist-celebrate');
        expect(part('status')).toHaveTextContent('2 of 3');
    });

    test('is saved by default, without celebrating again', () => {
        create({ id: 'x' });
        ['a', 'b', 'c'].forEach((id) => checklist.complete(id));
        checklist.destroy();
        create({ id: 'x' });
        expect(checklist.getProgress().completed).toBe(3);
        expect(root()).not.toHaveClass('guidemefast-checklist-celebrate');
        checklist.reset();
        expect(checklist.getProgress().completed).toBe(0);
        expect(localStorage).toHaveLength(0);
    });

    test('ignores saved items that no longer exist', () => {
        localStorage.setItem('guidemefast:checklist:default', '{"completed":["a","gone"]}');
        create();
        expect(checklist.getProgress()).toEqual({ completed: 1, total: 3 });
    });

    test('works without storage', () => {
        const blocked = (): never => {
            throw new Error('blocked');
        };
        create({ persist: { storage: { getItem: blocked, setItem: blocked, removeItem: blocked } } });
        checklist.complete('a');
        expect(checklist.isComplete('a')).toBe(true);
        checklist.reset();
        expect(checklist.isComplete('a')).toBe(false);
    });
});

describe('dismissing', () => {
    test('removes the checklist until reset()', () => {
        const onDismiss = jest.fn();
        create({ onDismiss });
        part('dismiss').click();
        expect(onDismiss).toHaveBeenCalledTimes(1);
        expect(root()).toBeNull();
        checklist.destroy();
        create();
        expect(root()).toBeNull();
        checklist.reset();
        expect(root()).not.toBeNull();
    });

    test('can be turned off', () => {
        create({ dismissible: false });
        expect(part('dismiss')).toBeNull();
    });
});

describe('tours', () => {
    const steps = [{ content: 'Hello' }];

    test('an item starts its tour and is ticked off when the tour is finished', async () => {
        const onComplete = jest.fn();
        const onClose = jest.fn();
        create({ open: true, items: [{ id: 't', title: 'Tour', tour: { steps, onComplete, onClose } }] });
        part('item-0').focus();
        part('item-0').click();
        await flush();
        expect(tooltip()).toHaveTextContent('Hello');
        expect(root()).not.toBeVisible();
        expect(checklist.isComplete('t')).toBe(false);

        button('next')!.click();
        await flush();
        expect(checklist.isComplete('t')).toBe(true);
        expect(root()).toBeVisible();
        expect(part('item-0')).toHaveFocus();
        expect(onComplete).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledWith('complete');
    });

    test('closing the tour early does not tick the item off', async () => {
        create({ items: [{ id: 't', title: 'Tour', tour: { steps } }] });
        part('item-0').click();
        await flush();
        press('Escape');
        expect(checklist.isComplete('t')).toBe(false);
        expect(root()).toBeVisible();
    });

    test('follows an existing tour and lets go of it on destroy()', async () => {
        const onComplete = jest.fn();
        const tour = new EnhancedGuideMeFast({ steps, onComplete });
        create({ items: [{ id: 't', title: 'Tour', tour }] });
        await tour.start();
        tour.complete();
        expect(checklist.isComplete('t')).toBe(true);
        expect(onComplete).toHaveBeenCalledTimes(1);
        checklist.destroy();
        expect(tour.config.onComplete).toBe(onComplete);
    });

    test('replays a tour that runs only once', async () => {
        const tour = { id: 'once', steps, persist: { once: true } };
        create({ items: [{ id: 't', title: 'Tour', tour }] });
        for (let i = 0; i < 2; i++) {
            part('item-0').click();
            await flush();
            expect(tooltip()).not.toBeNull();
            button('next')!.click();
            await flush();
        }
    });

    test('continues a multi-page tour after a page load', async () => {
        addTarget('here');
        const tour = { id: 'pages', steps: [{ content: 'One' }, { url: '/', target: '#here', content: 'Two' }] };
        sessionStorage.setItem('guidemefast:pages', '{"status":"active","stepIndex":1}');
        create({ items: [{ id: 't', title: 'Tour', tour }] });
        await flush();
        expect(tooltip()).toHaveTextContent('Two');
        button('next')!.click();
        await flush();
        expect(checklist.isComplete('t')).toBe(true);
        sessionStorage.clear();
    });
});

test('texts follow the locale and can be overridden', () => {
    create({ locale: 'de', texts: { dismiss: 'Weg' } });
    expect(part('status')).toHaveTextContent('0 von 3');
    expect(part('close')).toHaveAccessibleName('Schließen');
    expect(part('dismiss')).toHaveTextContent('Weg');
    expect(part('toggle')).toHaveTextContent('Erste Schritte');
});

test('right-to-left locales set the direction', () => {
    create({ locale: 'ar' });
    expect(root()).toHaveAttribute('dir', 'rtl');
});
