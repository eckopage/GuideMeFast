/**
 * Runs against the real @angular/core. It only ships as ES modules, which Jest
 * cannot `require`, so its files are converted while the test loads them.
 */
import type * as Fs from 'node:fs';
import type * as Path from 'node:path';
import type * as TypeScript from 'typescript';
import {
    ErrorHandler,
    NgZone,
    PLATFORM_ID,
    computed,
    createEnvironmentInjector,
    destroyPlatform,
    provideZonelessChangeDetection,
    runInInjectionContext,
    signal,
} from '@angular/core';
import type { ApplicationRef, EnvironmentInjector, EnvironmentProviders, InjectionToken, Provider } from '@angular/core';
import * as angular from '@angular/core';
import { injectGuideMeFast } from '../angular';
import type { GuideMeFastRef } from '../angular';
import type { TourConfig } from '../core';
import { flush, press, tooltip } from './helpers/dom';

jest.mock('@angular/core', () => {
    const { readFileSync } = jest.requireActual<typeof Fs>('node:fs');
    const { dirname, join } = jest.requireActual<typeof Path>('node:path');
    const ts = jest.requireActual<typeof TypeScript>('typescript');

    // Angular's build tools compile this away. The one module using it is not needed here.
    const facade = new Proxy({}, { get: () => () => ({}) });
    (globalThis as unknown as { ng: unknown }).ng = { ɵcompilerFacade: facade };

    const root = join(process.cwd(), 'node_modules/@angular/core/fesm2022');
    const cache: Record<string, { exports: unknown }> = {};
    const load = (file: string): unknown => {
        if (!cache[file]) {
            const module = (cache[file] = { exports: {} });
            const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
                compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
            });
            const resolve = (id: string): unknown => {
                if (id.startsWith('.')) {
                    return load(join(dirname(file), id));
                }
                return id.startsWith('@angular/core/')
                    ? load(join(root, `${id.slice('@angular/core/'.length)}.mjs`))
                    : jest.requireActual(id);
            };
            // eslint-disable-next-line no-new-func -- a minimal module loader
            new Function('module', 'exports', 'require', outputText)(module, module.exports, resolve);
        }
        return cache[file].exports;
    };
    return load(join(root, 'core.mjs'));
});

type InternalCreate = (options: { appProviders: Array<Provider | EnvironmentProviders> }) => Promise<ApplicationRef>;

const config: TourConfig = {
    steps: [
        { id: 'one', title: 'One', content: 'First' },
        { id: 'two', title: 'Two', content: 'Second' },
    ],
};

const overlay = () => document.querySelector('.guidemefast-overlay');

describe('injectGuideMeFast', () => {
    let app: ApplicationRef;
    let injector: EnvironmentInjector;

    async function createApp(providers: Provider[] = []): Promise<void> {
        // What `bootstrapApplication` of @angular/platform-browser does, without a component.
        const { ɵinternalCreateApplication: create, ɵINJECTOR_SCOPE: scope } = angular as unknown as {
            ɵinternalCreateApplication: InternalCreate;
            ɵINJECTOR_SCOPE: InjectionToken<string>;
        };
        app = await create({
            appProviders: [{ provide: scope, useValue: 'root' }, ErrorHandler, provideZonelessChangeDetection()],
        });
        injector = createEnvironmentInjector(
            [{ provide: PLATFORM_ID, useValue: 'browser' }, ...providers],
            app.injector as EnvironmentInjector,
        );
    }

    const create = (source: Parameters<typeof injectGuideMeFast>[0]): GuideMeFastRef =>
        runInInjectionContext(injector, () => injectGuideMeFast(source));

    afterEach(() => {
        app.destroy();
        destroyPlatform();
    });

    it('exposes signals and methods, without zone.js', async () => {
        await createApp();
        const guide = create(config);
        const label = computed(() => (guide.isOpen() ? `step ${guide.currentStep()}` : 'closed'));
        expect(label()).toBe('closed');

        await expect(guide.start()).resolves.toBe(true);
        expect(tooltip()).toHaveTextContent('One');
        expect(label()).toBe('step 0');
        await guide.next();
        expect(label()).toBe('step 1');
        await guide.prev();
        await guide.goToStep('two');
        expect(label()).toBe('step 1');
        await guide.restart();
        expect(label()).toBe('step 0');
        press('Escape');
        expect(label()).toBe('closed');
        expect('set' in guide.isOpen).toBe(false);
    });

    it('applies changes of a reactive config to the running tour', async () => {
        await createApp();
        const title = signal('One');
        const guide = create(() => ({ steps: [{ title: title(), content: '' }] }));
        app.tick();
        await guide.start();
        expect(tooltip()).toHaveTextContent('One');
        title.set('Changed');
        app.tick();
        expect(tooltip()).toHaveTextContent('Changed');
    });

    it('accepts a signal and reads it late', async () => {
        await createApp();
        const source = signal<TourConfig | null>(null);
        const required = computed(() => {
            const value = source();
            if (!value) {
                throw new Error('Input is required but no value is available yet');
            }
            return value;
        });
        const guide = create(required);
        source.set(config);
        await guide.start();
        expect(tooltip()).toHaveTextContent('One');
    });

    it('does not update the engine for unchanged steps with callbacks', async () => {
        await createApp();
        const onShow = jest.fn();
        const other = signal(0);
        const guide = create(() => {
            other();
            return { steps: [{ content: 'First', onShow }] };
        });
        app.tick();
        const updateConfig = jest.spyOn(guide.tour, 'updateConfig');
        other.set(1);
        app.tick();
        expect(updateConfig).not.toHaveBeenCalled();
    });

    it('closes the tour when its owner is destroyed', async () => {
        await createApp();
        const onClose = jest.fn();
        const guide = create({ ...config, onClose });
        await guide.start();
        injector.destroy();
        expect(overlay()).toBeNull();
        expect(onClose).toHaveBeenCalledWith('api');
        await expect(guide.start()).resolves.toBe(false);
        expect(overlay()).toBeNull();
    });

    it('does nothing on the server', async () => {
        await createApp([{ provide: PLATFORM_ID, useValue: 'server' }]);
        const guide = create(() => config);
        app.tick();
        await expect(guide.start()).resolves.toBe(false);
        await expect(guide.resume()).resolves.toBe(false);
        guide.close();
        expect(overlay()).toBeNull();
    });

    it('runs the engine outside the Angular zone and callbacks inside it', async () => {
        let inside = true;
        const runs = jest.fn();
        const within = <T>(value: boolean, action: () => T): T => {
            const before = inside;
            inside = value;
            try {
                return action();
            } finally {
                inside = before;
            }
        };
        const zone = {
            run: <T>(action: (...args: unknown[]) => T, self?: unknown, args: unknown[] = []): T => {
                runs();
                return within(true, () => action.apply(self, args));
            },
            runOutsideAngular: <T>(action: () => T): T => within(false, action),
        };
        await createApp([{ provide: NgZone, useValue: zone }]);

        const seen: Record<string, boolean> = {};
        const record = (name: string) => () => {
            seen[name] = inside;
        };
        const guide = create({
            onStart: record('onStart'),
            onStepChange: record('onStepChange'),
            onEvent: record('onEvent'),
            onClose: record('onClose'),
            steps: [{ content: 'First', onShow: record('onShow') }],
        });
        const added: Array<[string, boolean]> = [];
        const original = window.addEventListener;
        window.addEventListener = function (this: Window, type: string, ...rest: unknown[]) {
            added.push([type, inside]);
            (original as (...args: unknown[]) => void).call(window, type, ...rest);
        } as typeof window.addEventListener;
        await guide.start();
        window.addEventListener = original;

        expect(added.length).toBeGreaterThan(0);
        expect(added.every(([, wasInside]) => !wasInside)).toBe(true);

        runs.mockClear();
        window.dispatchEvent(new Event('resize'));
        window.dispatchEvent(new Event('scroll'));
        await flush();
        expect(runs).not.toHaveBeenCalled();

        guide.close();
        expect(seen).toEqual({ onStart: true, onStepChange: true, onEvent: true, onShow: true, onClose: true });
    });

    it('needs an injection context', async () => {
        await createApp();
        expect(() => injectGuideMeFast(config)).toThrow(/injection context/);
    });
});
