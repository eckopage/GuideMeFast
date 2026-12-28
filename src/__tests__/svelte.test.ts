import type { Action } from 'svelte/action';
import type { Readable } from 'svelte/store';
import { createTour, tour } from '../svelte';
import type { TourActionParams, TourState } from '../svelte';
import type { TourConfig } from '../core';
import { addTarget, button, flush, press, tooltip } from './helpers/dom';

const config: TourConfig = {
    steps: [
        { id: 'one', title: 'One', content: 'First' },
        { id: 'two', title: 'Two', content: 'Second' },
        { id: 'three', title: 'Three', content: 'Third' },
    ],
};

const overlay = () => document.querySelector('.guidemefast-overlay');

describe('createTour', () => {
    it('is a readable store that follows the tour', async () => {
        const store = createTour(config);
        // Accepted by `$store` and `svelte/store` helpers.
        const readable: Readable<TourState> = store;
        const states: TourState[] = [];
        const unsubscribe = readable.subscribe((state) => states.push(state));
        expect(states).toEqual([{ isOpen: false, currentStep: 0 }]);

        await expect(store.start()).resolves.toBe(true);
        await store.next();
        await store.goToStep('three');
        await store.prev();
        store.close();
        expect(states.slice(1)).toEqual([
            { isOpen: true, currentStep: 0 },
            { isOpen: true, currentStep: 1 },
            { isOpen: true, currentStep: 2 },
            { isOpen: true, currentStep: 1 },
            { isOpen: false, currentStep: 0 },
        ]);

        unsubscribe();
        await store.start();
        expect(states).toHaveLength(6);
        store.destroy();
    });

    it('works as an event handler', async () => {
        const store = createTour(config);
        const trigger = addTarget('trigger');
        trigger.addEventListener('click', store.start as unknown as EventListener);
        trigger.click();
        await flush();
        expect(tooltip()).toHaveTextContent('One');
        store.destroy();
    });

    it('applies changes, also those made in place, to the running tour', async () => {
        const mutable: TourConfig = { theme: 'light', steps: [{ title: 'One', content: 'First' }] };
        const store = createTour(mutable);
        await store.start();

        mutable.theme = 'dark';
        store.update(mutable);
        expect(overlay()).toHaveClass('guidemefast-theme-dark');

        mutable.steps[0].title = 'Changed';
        store.update(mutable);
        expect(tooltip()).toHaveTextContent('Changed');

        mutable.steps.push({ title: 'New', content: 'Added' });
        store.update(mutable);
        await store.next();
        expect(tooltip()).toHaveTextContent('New');
        store.destroy();
    });

    it('does not touch the engine when nothing but callbacks changed', () => {
        const onClose = () => undefined;
        const store = createTour({ ...config, onClose });
        const updateConfig = jest.spyOn(store.tour, 'updateConfig');
        store.update({
            ...config,
            steps: config.steps.map((step) => ({ ...step })),
            onClose: () => undefined,
        });
        expect(updateConfig).not.toHaveBeenCalled();
    });

    it('keeps steps added through the engine and leaves the config alone', async () => {
        const store = createTour(config);
        store.tour.addStep({ title: 'Extra', content: 'Added' });
        store.update({ ...config, theme: 'dark' });
        expect(store.tour.config.steps).toHaveLength(4);
        expect(config.steps).toHaveLength(3);
    });

    it('calls the latest callbacks, including ones added later', async () => {
        const first = jest.fn();
        const second = jest.fn();
        const store = createTour({ ...config, onStepChange: first });
        store.update({
            ...config,
            onStepChange: second,
            renderTooltip: ({ title }) => `<b>Custom ${title}</b>`,
        });
        await store.start();
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledWith(0, expect.objectContaining({ id: 'one' }));
        expect(tooltip()).toHaveTextContent('Custom One');

        store.update(config);
        expect(tooltip()).not.toHaveTextContent('Custom');
        store.destroy();
    });

    it('keeps a custom storage object by reference', async () => {
        const storage = {
            data: {} as Record<string, string>,
            getItem(key: string) {
                return this.data[key] ?? null;
            },
            setItem(key: string, value: string) {
                this.data[key] = value;
            },
            removeItem(key: string) {
                delete this.data[key];
            },
        };
        const store = createTour({ ...config, id: 'saved', persist: { storage } });
        await store.start();
        await store.next();
        store.close();
        expect(storage.data['guidemefast:saved']).toContain('two');
        await store.resume();
        expect(tooltip()).toHaveTextContent('Two');
        await store.restart();
        expect(tooltip()).toHaveTextContent('One');
        store.destroy();
    });

    it('cleans up on destroy and stays closed', async () => {
        const onClose = jest.fn();
        const store = createTour({ ...config, onClose });
        await store.start();
        store.destroy();
        expect(onClose).toHaveBeenCalledWith('api');
        expect(overlay()).toBeNull();
        await expect(store.start()).resolves.toBe(false);
        await expect(store.restart()).resolves.toBe(false);
        expect(overlay()).toBeNull();
    });
});

describe('use:tour', () => {
    // Type check: usable as a Svelte action.
    const action: Action<Element, TourActionParams> = tour;

    it('opens, closes and is destroyed with the element', async () => {
        const onClose = jest.fn();
        const params: TourActionParams = { config, open: false, onClose };
        const handle = tour(document.body, params);
        expect(action).toBe(tour);
        await flush();
        expect(overlay()).toBeNull();

        handle.update({ ...params, open: true, startAt: 1 });
        await flush();
        expect(tooltip()).toHaveTextContent('Two');

        handle.update({ ...params, open: false });
        await flush();
        expect(overlay()).toBeNull();
        expect(onClose).not.toHaveBeenCalled();

        handle.update({ ...params, open: true });
        await flush();
        press('Escape');
        expect(onClose).toHaveBeenCalledWith('escape');

        handle.update({ ...params, open: false });
        await flush();
        handle.update({ ...params, open: true });
        await flush();
        expect(tooltip()).toBeTruthy();
        handle.destroy();
        expect(overlay()).toBeNull();
    });

    it('reports a tour that has nothing to show', async () => {
        const onClose = jest.fn();
        const handle = tour(document.body, { config: { steps: [] }, open: true, onClose });
        await flush();
        expect(onClose).toHaveBeenCalledWith('api');
        handle.destroy();
    });

    it('does not open when destroyed right away', async () => {
        tour(document.body, { config, open: true }).destroy();
        await flush();
        expect(overlay()).toBeNull();
        expect(button('next')).toBeNull();
    });
});
