import { computed, createApp, defineComponent, effectScope, h, nextTick, reactive, ref, shallowRef } from 'vue';
import type { App, Component } from 'vue';
import { GuideMeFast, useGuideMeFast } from '../vue';
import type { UseGuideMeFastResult } from '../vue';
import type { TourCloseReason, TourConfig } from '../core';
import { addTarget, button, flush, press, tooltip } from './helpers/dom';

const config: TourConfig = {
    steps: [
        { id: 'one', title: 'One', content: 'First' },
        { id: 'two', title: 'Two', content: 'Second' },
    ],
};

const overlay = () => document.querySelector('.guidemefast-overlay');

let app: App | undefined;

function mount(component: Component): HTMLElement {
    const host = document.body.appendChild(document.createElement('div'));
    app = createApp(component);
    app.mount(host);
    return host;
}

afterEach(() => {
    app?.unmount();
    app = undefined;
});

describe('useGuideMeFast', () => {
    function setup(source: Parameters<typeof useGuideMeFast>[0]): UseGuideMeFastResult {
        let guide: UseGuideMeFastResult | undefined;
        mount(
            defineComponent({
                setup() {
                    // eslint-disable-next-line react-hooks/rules-of-hooks -- a Vue composable, not a React hook
                    guide = useGuideMeFast(source);
                    return guide;
                },
                template: `
                    <button id="start" @click="start">Start</button>
                    <output>{{ isOpen ? 'step ' + currentStep : 'closed' }}</output>
                `,
            }),
        );
        return guide as UseGuideMeFastResult;
    }
    const output = () => document.querySelector('output');

    it('exposes the state and the methods to a template', async () => {
        const guide = setup(config);
        expect(output()).toHaveTextContent('closed');

        document.getElementById('start')?.click();
        await flush();
        expect(tooltip()).toHaveTextContent('One');
        expect(output()).toHaveTextContent('step 0');

        await guide.next();
        await nextTick();
        expect(output()).toHaveTextContent('step 1');
        await guide.goToStep('one');
        expect(guide.currentStep.value).toBe(0);

        guide.close();
        await nextTick();
        expect(output()).toHaveTextContent('closed');
    });

    it.each<[string, () => { source: Parameters<typeof useGuideMeFast>[0]; change: () => void }]>([
        [
            'a deep ref changed in place',
            () => {
                const source = ref<TourConfig>({ steps: [{ title: 'One', content: 'First' }] });
                return { source, change: () => (source.value.steps[0].title = 'Changed') };
            },
        ],
        [
            'a reactive object',
            () => {
                const source = reactive<TourConfig>({ steps: [{ title: 'One', content: 'First' }] });
                return { source, change: () => source.steps.splice(0, 1, { title: 'Changed', content: '' }) };
            },
        ],
        [
            'a shallow ref',
            () => {
                const source = shallowRef(config);
                return { source, change: () => (source.value = { steps: [{ title: 'Changed', content: '' }] }) };
            },
        ],
        [
            'a computed config',
            () => {
                const title = ref('One');
                const source = computed<TourConfig>(() => ({ steps: [{ title: title.value, content: '' }] }));
                return { source, change: () => (title.value = 'Changed') };
            },
        ],
        [
            'a getter',
            () => {
                const title = ref('One');
                const source = (): TourConfig => ({ steps: [{ title: title.value, content: '' }] });
                return { source, change: () => (title.value = 'Changed') };
            },
        ],
    ])('applies changes of %s to the running tour', async (_name, create) => {
        const { source, change } = create();
        const guide = setup(source);
        await guide.start();
        expect(tooltip()).toHaveTextContent('One');
        change();
        await nextTick();
        expect(tooltip()).toHaveTextContent('Changed');
    });

    it('highlights an element kept in a reactive config', async () => {
        const target = addTarget('target');
        const guide = setup(reactive<TourConfig>({ steps: [{ target, content: 'Here' }] }));
        await guide.start();
        expect(document.querySelector<HTMLElement>('.guidemefast-highlight')?.style.width).toBe('136px');
    });

    it('uses the latest callbacks', async () => {
        const first = jest.fn();
        const second = jest.fn();
        const source = shallowRef<TourConfig>({ ...config, onClose: first });
        const guide = setup(source);
        await guide.start();
        source.value = { ...config, onClose: second };
        await nextTick();
        guide.close();
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledWith('api');
    });

    it('closes the tour on unmount and when an effect scope stops', async () => {
        await setup(config).start();
        app?.unmount();
        app = undefined;
        expect(overlay()).toBeNull();

        const scope = effectScope();
        const guide = scope.run(() => useGuideMeFast(config)) as UseGuideMeFastResult;
        await guide.start();
        expect(overlay()).not.toBeNull();
        scope.stop();
        expect(overlay()).toBeNull();
        await expect(guide.start()).resolves.toBe(false);
    });
});

describe('<GuideMeFast>', () => {
    function mountControlled(initial: { open?: boolean; startAt?: number; config?: TourConfig } = {}) {
        const open = ref(initial.open ?? false);
        const current = shallowRef(initial.config ?? config);
        const onClose = jest.fn<void, [TourCloseReason]>();
        mount(
            defineComponent({
                components: { GuideMeFast },
                setup: () => ({ open, current, onClose, startAt: initial.startAt }),
                template: '<GuideMeFast v-model:open="open" :config="current" :start-at="startAt" @close="onClose" />',
            }),
        );
        return { open, current, onClose };
    }

    it('opens and closes with v-model:open', async () => {
        const { open, onClose } = mountControlled();
        open.value = true;
        await flush();
        expect(tooltip()).toHaveTextContent('One');

        open.value = false;
        await flush();
        expect(overlay()).toBeNull();
        expect(onClose).not.toHaveBeenCalled();

        open.value = true;
        await flush();
        press('Escape');
        expect(open.value).toBe(false);
        expect(onClose).toHaveBeenCalledWith('escape');
    });

    it('opens on mount at the given step and reports completion', async () => {
        const { open, onClose } = mountControlled({ open: true, startAt: 1 });
        await flush();
        expect(tooltip()).toHaveTextContent('Two');
        button('next')?.click();
        await flush();
        expect(onClose).toHaveBeenCalledWith('complete');
        expect(open.value).toBe(false);
    });

    it('applies config changes', async () => {
        const { current } = mountControlled({ open: true });
        await flush();
        current.value = { ...config, theme: 'dark' };
        await flush();
        expect(overlay()).toHaveClass('guidemefast-theme-dark');
    });

    it('closes again when there is nothing to show', async () => {
        const { open } = mountControlled({ open: true, config: { steps: [] } });
        await flush();
        expect(open.value).toBe(false);
    });

    it('is typed for render functions', () => {
        const vnode = h(GuideMeFast, {
            config,
            open: true,
            startAt: 1,
            'onUpdate:open': (open: boolean) => open,
            onClose: (reason: TourCloseReason) => reason,
        });
        expect(vnode.type).toBe(GuideMeFast);
        // @ts-expect-error -- `config` is required
        h(GuideMeFast, { open: true });
    });
});
