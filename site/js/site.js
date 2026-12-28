/** Shared behavior: copy buttons and tabs. The pages stay readable without it. */
(function () {
    'use strict';

    const all = (selector, root) => Array.prototype.slice.call((root || document).querySelectorAll(selector));

    const copyWithSelection = (text) => {
        const field = document.createElement('textarea');
        const focused = document.activeElement;
        field.value = text;
        field.setAttribute('readonly', '');
        field.style.cssText = 'position:fixed;top:0;opacity:0';
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (focused) {
            focused.focus({ preventScroll: true });
        }
        return copied ? Promise.resolve() : Promise.reject(new Error('Copying is not allowed here'));
    };

    /** Copy text and confirm on the button itself. */
    const copy = (text, button) => {
        const label = button.getAttribute('data-label') || button.textContent;
        button.setAttribute('data-label', label);
        const attempt = navigator.clipboard
            ? navigator.clipboard.writeText(text).catch(() => copyWithSelection(text))
            : copyWithSelection(text);
        return attempt
            .then(() => 'Copied', () => 'Copy failed')
            .then((message) => {
                button.textContent = message;
                setTimeout(() => {
                    button.textContent = label;
                }, 1600);
            });
    };
    window.GuideMeFastSite = { copy };

    all('[data-copy]').forEach((button) => {
        button.setAttribute('aria-live', 'polite');
        button.addEventListener('click', () => {
            void copy(document.querySelector(button.getAttribute('data-copy')).textContent, button);
        });
    });

    all('.code').forEach((block) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'code-copy';
        button.textContent = 'Copy';
        button.setAttribute('aria-live', 'polite');
        button.addEventListener('click', () => {
            void copy(block.querySelector('code').textContent, button);
        });
        block.appendChild(button);
    });

    all('[data-tabs]').forEach((root) => {
        const panels = all('[data-tab]', root);
        const list = document.createElement('div');
        list.className = 'tab-list';
        list.setAttribute('role', 'tablist');
        list.setAttribute('aria-label', 'Framework');

        const tabs = panels.map((panel) => {
            const tab = document.createElement('button');
            tab.type = 'button';
            tab.id = `${panel.id}-tab`;
            tab.textContent = panel.getAttribute('data-tab');
            tab.setAttribute('role', 'tab');
            tab.setAttribute('aria-controls', panel.id);
            panel.setAttribute('role', 'tabpanel');
            panel.setAttribute('aria-labelledby', tab.id);
            panel.querySelector('h3').hidden = true;
            list.appendChild(tab);
            return tab;
        });

        const select = (index, focus) => {
            tabs.forEach((tab, i) => {
                tab.setAttribute('aria-selected', String(i === index));
                tab.tabIndex = i === index ? 0 : -1;
                panels[i].hidden = i !== index;
            });
            if (focus) {
                tabs[index].focus();
            }
        };

        tabs.forEach((tab, index) => {
            tab.addEventListener('click', () => select(index));
            tab.addEventListener('keydown', (event) => {
                const targets = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
                if (event.key in targets) {
                    event.preventDefault();
                    select((targets[event.key] + tabs.length) % tabs.length, true);
                }
            });
        });

        root.insertBefore(list, root.firstChild);
        select(0);
    });
})();
