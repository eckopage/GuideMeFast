/**
 * The only place that knows the hints, checklist and builder globals. Every
 * add-on is optional: the site works with whichever bundles the build found.
 */
(function () {
    'use strict';

    const extras = window.GuideMeFastExtras || {};
    const builder = window.GuideMeFastBuilder || {};

    /** Call `report(name, id)` before the callback the config may have. */
    const observe = (config, key, name, report) => ({
        ...config,
        [key]: (item, ...rest) => {
            report(name, item.id);
            if (config[key]) {
                config[key](item, ...rest);
            }
        },
    });

    window.SiteAddons = {
        available: {
            hints: typeof extras.GuideMeFastHints === 'function',
            checklist: typeof extras.GuideMeFastChecklist === 'function',
            builder: typeof builder.openBuilder === 'function',
        },

        /** Each returns a function that removes the add-on again. */
        hints(config, report) {
            const observed = observe(observe(config, 'onOpen', 'onOpen', report), 'onDismiss', 'onDismiss', report);
            const hints = new extras.GuideMeFastHints(observed);
            void hints.show();
            return () => hints.destroy();
        },

        checklist(config, report) {
            const observed = observe(observe(config, 'onItemClick', 'onItemClick', report), 'onItemComplete', 'onItemComplete', report);
            const checklist = new extras.GuideMeFastChecklist(observed);
            void checklist.mount();
            void checklist.open();
            return () => checklist.destroy();
        },

        openBuilder: (options) => builder.openBuilder(options),
    };
})();
