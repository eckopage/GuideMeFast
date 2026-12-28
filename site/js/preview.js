/**
 * Runs playground code. This page is only ever used inside
 * `<iframe sandbox="allow-scripts">`, where it has an origin of its own.
 */
(function () {
    'use strict';

    // Anyone can frame or open this page. Without the sandbox, code would run as the site itself.
    if (window.parent === window || window.origin !== 'null') {
        return;
    }

    const app = window.DemoApp;
    const addons = window.SiteAddons;
    const dark = window.matchMedia('(prefers-color-scheme: dark)');
    let runId = 0;
    let tour = null;
    let cleanUp = null;
    let builderOpen = false;

    const post = (message) => window.parent.postMessage({ ...message, runId }, '*');
    const fail = (error) => post({ type: 'error', message: String((error && error.message) || error) });

    // Starting a tour must not pull the focus out of the editor, only out of this page.
    let quiet = true;
    const { focus } = HTMLElement.prototype;
    HTMLElement.prototype.focus = function (options) {
        if (!quiet) {
            focus.call(this, options);
        }
    };
    ['pointerdown', 'mousedown', 'keydown'].forEach((type) => {
        window.addEventListener(type, () => {
            quiet = false;
        }, true);
    });

    window.addEventListener('error', (event) => fail(event.error || event.message));
    window.addEventListener('unhandledrejection', (event) => fail(event.reason));
    // The library reports failing callbacks on the console instead of throwing.
    const { error: logError } = console;
    console.error = (...args) => {
        logError.apply(console, args);
        const [message, cause] = args;
        fail(cause && cause.message ? `${message} ${cause.message}` : message);
    };

    const evaluate = (code) => {
        const config = new Function(`return (${code}\n);`)();
        if (!config || typeof config !== 'object' || Array.isArray(config)) {
            throw new Error('The code has to be one object, for example { steps: [ … ] }.');
        }
        return config;
    };

    const kindOf = (config) => {
        const kind = [['steps', 'tour'], ['hints', 'hints'], ['items', 'checklist']].filter(([key]) => Array.isArray(config[key]))[0];
        if (!kind) {
            throw new Error('Add a list of steps (a tour), hints or items (a checklist).');
        }
        return kind[1];
    };

    const stop = () => {
        if (tour) {
            tour.destroy();
        }
        if (cleanUp) {
            cleanUp();
        }
        tour = null;
        cleanUp = null;
    };

    const run = (message) => {
        const config = evaluate(message.code);
        const kind = kindOf(config);
        const step = !message.restart && tour && tour.isActive ? tour.currentStep : 0;

        stop();
        runId = message.runId;
        quiet = !message.focus;
        if (message.restart) {
            app.reset();
        }
        app.setLocale(config.locale || 'en');
        app.setMode(config.theme === 'dark' || (config.theme === 'auto' && dark.matches) ? 'dark' : 'light');

        if (kind !== 'tour') {
            if (!addons.available[kind]) {
                throw new Error(`This build of the site does not include ${kind}.`);
            }
            cleanUp = addons[kind](config, (type, id) => post({ type: 'event', event: { type, stepId: id } }));
            post({ type: 'done' });
            return;
        }

        const { onEvent } = config;
        tour = new window.GuideMeFast({
            ...config,
            onEvent: (event) => {
                post({ type: 'event', event });
                if (onEvent) {
                    onEvent(event);
                }
            },
        });
        post({ type: 'done' });
        tour.start(step).catch(fail);
    };

    const openBuilder = (message) => {
        const config = evaluate(message.code);
        stop();
        runId = message.runId;
        quiet = false;
        builderOpen = true;
        const send = (steps, closed) => {
            builderOpen = !closed;
            post({ type: 'steps', code: steps && window.ConfigSource.stringify(steps, '    '), closed });
        };
        addons.openBuilder({
            steps: Array.isArray(config.steps) ? config.steps : [],
            persist: false,
            onChange: (steps) => send(steps, false),
            onClose: (steps) => send(steps, true),
        });
    };

    const ready = () => post({ type: 'ready', available: addons.available });

    window.addEventListener('message', (event) => {
        if (event.source !== window.parent || !event.data) {
            return;
        }
        try {
            if (event.data.type === 'hello') {
                ready();
            } else if (event.data.type === 'run' && !builderOpen) {
                run(event.data);
            } else if (event.data.type === 'build') {
                openBuilder(event.data);
            }
        } catch (error) {
            runId = event.data.runId;
            fail(error);
        }
    });

    ready();
})();
