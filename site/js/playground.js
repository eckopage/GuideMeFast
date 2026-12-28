/**
 * The playground page. The code itself never runs here: it is sent to the
 * sandboxed preview, and code from a link waits for the Run button.
 */
(function () {
    'use strict';

    const { get, set, bracketProblem } = window.ConfigSource;
    const PRESETS = window.PLAYGROUND_PRESETS;
    const $ = (id) => document.getElementById(id);

    const editor = $('code');
    const frame = $('preview');
    const errorBox = $('code-error');
    const notice = $('link-notice');
    const log = $('log');
    const presetSelect = $('preset');

    let trusted = true;
    let ready = false;
    let available = {};
    let runId = 0;
    let pending = null;
    let timer = null;

    // ------------------------------------------------------------------
    // Preview
    // ------------------------------------------------------------------

    const send = (message) => frame.contentWindow.postMessage(message, '*');

    const showError = (message) => {
        errorBox.hidden = !message;
        errorBox.textContent = message || '';
    };

    const code = () => editor.value.trim().replace(/;$/, '');

    const run = (restart, focus) => {
        clearTimeout(timer);
        const problem = bracketProblem(code());
        showError(problem);
        if (problem) {
            return;
        }
        pending = { type: 'run', code: code(), restart, focus, runId: ++runId };
        if (ready) {
            if (focus) {
                frame.focus();
            }
            send(pending);
            pending = null;
        }
    };

    const changed = () => {
        updateLines();
        syncControls();
        clearTimeout(timer);
        if (trusted) {
            timer = setTimeout(() => run(false), 500);
        }
    };

    const addToLog = (event) => {
        const item = document.createElement('li');
        const type = document.createElement('b');
        type.textContent = event.type;
        item.appendChild(type);
        const details = [event.stepId || `step ${event.stepIndex}`];
        if (event.totalSteps) {
            details.push(`${event.stepNumber} of ${event.totalSteps}`);
        }
        if (event.type === 'step_leave') {
            details.push(`${(event.stepDuration / 1000).toFixed(1)} s`);
        }
        if (event.reason) {
            details.push(event.reason);
        }
        item.appendChild(document.createTextNode(` ${details.join(' · ')}`));
        log.appendChild(item);
        while (log.children.length > 200) {
            log.removeChild(log.firstChild);
        }
        log.scrollTop = log.scrollHeight;
        $('log-empty').hidden = true;
    };

    const onReady = (message) => {
        ready = true;
        available = message.available;
        $('builder').hidden = !available.builder;
        Array.prototype.forEach.call(presetSelect.options, (option) => {
            const preset = PRESETS[option.value];
            option.disabled = !!(preset && preset.addon && !available[preset.addon]);
        });
        if (pending) {
            send(pending);
            pending = null;
        }
    };

    window.addEventListener('message', (event) => {
        const message = event.data;
        if (event.source !== frame.contentWindow || !message) {
            return;
        }
        if (message.type === 'ready') {
            if (!ready) {
                onReady(message);
            }
        } else if (message.runId !== runId) {
            return; // From code that has been replaced meanwhile.
        } else if (message.type === 'error') {
            showError(message.message);
        } else if (message.type === 'event') {
            addToLog(message.event);
        } else if (message.type === 'steps') {
            if (message.code && message.code !== get(editor.value, ['steps'])) {
                write(set(editor.value, ['steps'], message.code));
                updateLines();
            }
            if (message.closed) {
                run(true);
            }
        }
    });

    // ------------------------------------------------------------------
    // Editor
    // ------------------------------------------------------------------

    function updateLines() {
        const count = editor.value.split('\n').length;
        $('lines').textContent = Array.from({ length: count }, (_, index) => index + 1).join('\n');
        $('lines').scrollTop = editor.scrollTop;
    }

    /** Insert text the way typing does, so that undo keeps working. */
    const insert = (text) => {
        if (!document.execCommand('insertText', false, text)) {
            editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, 'end');
            changed();
        }
    };

    function write(source) {
        const { scrollTop } = editor;
        editor.value = source;
        editor.scrollTop = scrollTop;
    }

    const lineStart = () => editor.value.lastIndexOf('\n', editor.selectionStart - 1) + 1;

    const indent = (outdent) => {
        const { selectionStart, selectionEnd, value } = editor;
        if (selectionStart === selectionEnd && !outdent) {
            insert('    ');
            return;
        }
        const from = lineStart();
        const block = value.slice(from, selectionEnd);
        const next = outdent ? block.replace(/^ {1,4}/gm, '') : block.replace(/^/gm, '    ');
        if (next === block) {
            return;
        }
        editor.setSelectionRange(from, selectionEnd);
        insert(next);
        if (selectionStart !== selectionEnd) {
            editor.setSelectionRange(from, from + next.length);
        }
    };

    let tabLeaves = false;
    editor.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            tabLeaves = true;
            return;
        }
        if (event.key === 'Tab' && !tabLeaves) {
            event.preventDefault();
            indent(event.shiftKey);
        } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            trustAndRun(false);
        } else if (event.key === 'Enter' && !event.isComposing) {
            event.preventDefault();
            const before = editor.value.slice(lineStart(), editor.selectionStart);
            insert(`\n${before.match(/^ */)[0]}${/[([{]\s*$/.test(before) ? '    ' : ''}`);
        }
        if (event.key !== 'Shift') {
            tabLeaves = false;
        }
    });
    editor.addEventListener('blur', () => {
        tabLeaves = false;
    });
    editor.addEventListener('input', changed);
    editor.addEventListener('scroll', () => {
        $('lines').scrollTop = editor.scrollTop;
    });

    // ------------------------------------------------------------------
    // Form controls
    // ------------------------------------------------------------------

    const quoted = (value) => (/^\s*\{\s*"/.test(editor.value) ? `"${value}"` : `'${value}'`);
    const unquoted = (text) => (text === undefined ? undefined : text.replace(/^["'`]|["'`]$/g, ''));

    /** Defaults are left out of the code. */
    const CONTROLS = [
        { id: 'opt-theme', path: ['theme'], initial: 'light', format: quoted },
        { id: 'opt-locale', path: ['locale'], initial: 'en', format: quoted },
        { id: 'opt-color', path: ['cssVariables', '--gmf-primary'], initial: '#4f46e5', format: quoted },
        { id: 'opt-radius', path: ['cssVariables', '--gmf-radius'], initial: '16', format: (value) => quoted(`${value}px`) },
        { id: 'opt-backdrop', path: ['backdropOpacity'], initial: '0.65', format: String, tourOnly: true },
        { id: 'opt-progress', path: ['showProgress'], initial: true, format: String, tourOnly: true },
        { id: 'opt-numbers', path: ['showStepNumbers'], initial: true, format: String, tourOnly: true },
        { id: 'opt-outside', path: ['closeOnClickOutside'], initial: false, format: String, tourOnly: true },
    ];

    function syncControls() {
        const isTour = get(editor.value, ['steps']) !== undefined;
        // The builder evaluates the code, so it has to wait for Run as well.
        $('builder').disabled = !isTour || !trusted;
        CONTROLS.forEach(({ id, path, initial, tourOnly }) => {
            const input = $(id);
            const text = unquoted(get(editor.value, path));
            input.disabled = !isTour && !!tourOnly;
            if (input.type === 'checkbox') {
                input.checked = text === undefined ? initial : text === 'true';
            } else {
                const value = text === undefined ? initial : text.replace(/px$/, '');
                // A color input only takes #rrggbb: leave it alone for other notations.
                if (input.type !== 'color' || /^#[\da-f]{6}$/i.test(value)) {
                    input.value = value;
                }
            }
        });
    }

    CONTROLS.forEach(({ id, path, initial, format }) => {
        $(id).addEventListener('input', (event) => {
            const input = event.target;
            const value = input.type === 'checkbox' ? input.checked : input.value;
            write(set(editor.value, path, value === initial ? undefined : format(value)));
            changed();
        });
    });

    // ------------------------------------------------------------------
    // Presets and links
    // ------------------------------------------------------------------

    const setTrusted = (value) => {
        trusted = value;
        notice.hidden = value;
        syncControls();
    };

    function trustAndRun(focus) {
        setTrusted(true);
        run(true, focus);
    }

    const load = (source, isTrusted) => {
        editor.value = source;
        editor.scrollTop = 0;
        showError(null);
        updateLines();
        setTrusted(isTrusted);
        if (isTrusted) {
            run(true);
        } else {
            clearTimeout(timer);
            pending = null;
        }
    };

    const encode = (text) =>
        btoa(unescape(encodeURIComponent(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const decode = (text) => decodeURIComponent(escape(atob(text.replace(/-/g, '+').replace(/_/g, '/'))));

    const loadFromHash = () => {
        const [, key, value] = window.location.hash.match(/^#(code|preset)=(.*)$/) || [];
        if (key === 'code') {
            try {
                presetSelect.value = '';
                load(decode(value), false);
                return;
            } catch {
                load(PRESETS.basic.code, true);
                showError('The link is damaged, so here is the basic example instead.');
                presetSelect.value = 'basic';
                return;
            }
        }
        const name = Object.prototype.hasOwnProperty.call(PRESETS, value) ? value : 'basic';
        presetSelect.value = name;
        load(PRESETS[name].code, true);
    };

    const placeholder = new Option('Custom code', '');
    placeholder.hidden = true;
    presetSelect.appendChild(placeholder);
    Object.keys(PRESETS).forEach((name) => presetSelect.appendChild(new Option(PRESETS[name].label, name)));
    presetSelect.addEventListener('change', () => {
        window.history.replaceState(null, '', `#preset=${presetSelect.value}`);
        load(PRESETS[presetSelect.value].code, true);
    });

    $('share').addEventListener('click', (event) => {
        window.history.replaceState(null, '', `#code=${encode(editor.value)}`);
        void window.GuideMeFastSite.copy(window.location.href, event.currentTarget);
    });

    // ------------------------------------------------------------------
    // Export
    // ------------------------------------------------------------------

    const KINDS = {
        tour: { name: 'GuideMeFast', variable: 'tour', module: 'guidemefast/vanilla', css: [], start: 'start' },
        hints: { name: 'GuideMeFastHints', variable: 'hints', module: 'guidemefast/hints', css: ['hints'], start: 'show' },
        checklist: { name: 'GuideMeFastChecklist', variable: 'checklist', module: 'guidemefast/checklist', css: ['checklist'], start: 'mount' },
    };

    const kind = () => {
        const has = (key) => get(editor.value, [key]) !== undefined;
        return KINDS[!has('steps') && has('hints') ? 'hints' : !has('steps') && has('items') ? 'checklist' : 'tour'];
    };

    const indentBy = (text, spaces) => text.replace(/\n(?=.)/g, `\n${' '.repeat(spaces)}`);
    const styles = ({ css }) => ['styles', ...css].map((name) => `import 'guidemefast/${name}.css';`).join('\n');

    const EXPORTS = {
        vanilla: (k) => {
            const imported = k.name === 'GuideMeFast' ? k.name : `{ ${k.name} }`;
            return `import ${imported} from '${k.module}';\n${styles(k)}\n\nconst ${k.variable} = new ${k.name}(${code()});\n\n${k.variable}.${k.start}();\n`;
        },
        react: (k) =>
            k.name === 'GuideMeFast'
                ? `import { useState } from 'react';
import { GuideMeFast, type TourConfig } from 'guidemefast';
${styles(k)}

const tour: TourConfig = ${code()};

export function Tour() {
    const [open, setOpen] = useState(true);
    return <GuideMeFast isOpen={open} config={tour} onClose={() => setOpen(false)} />;
}
`
                : `import { useEffect } from 'react';
import { ${k.name} } from '${k.module}';
${styles(k)}

export function Onboarding() {
    useEffect(() => {
        const ${k.variable} = new ${k.name}(${indentBy(code(), 8)});
        ${k.variable}.${k.start}();
        return () => ${k.variable}.destroy();
    }, []);
    return null;
}
`,
        html: (k) => {
            const isTour = k.name === 'GuideMeFast';
            const cdn = (file) => `<script src="https://unpkg.com/guidemefast@5/dist/${file}.min.js"></script>`;
            // The HTML parser would end the script at the first closing tag, even inside a string.
            const safe = code().replace(/<\/(script)/gi, '<\\/$1');
            return `<!-- Place this before </body>, after the elements it refers to. -->
${cdn('guidemefast')}
${isTour ? '' : `${cdn('guidemefast-extras')}\n`}<script>
    const ${k.variable} = new ${isTour ? '' : 'GuideMeFastExtras.'}${k.name}(${indentBy(safe, 4)});
    ${k.variable}.${k.start}();
</script>
`;
        },
    };

    Array.prototype.forEach.call(document.querySelectorAll('[data-export]'), (button) => {
        button.addEventListener('click', () => {
            void window.GuideMeFastSite.copy(EXPORTS[button.getAttribute('data-export')](kind()), button);
        });
    });

    // ------------------------------------------------------------------

    $('run').addEventListener('click', () => trustAndRun(true));
    $('clear-log').addEventListener('click', () => {
        log.textContent = '';
        $('log-empty').hidden = false;
    });
    $('builder').addEventListener('click', () => {
        showError(null);
        clearTimeout(timer);
        send({ type: 'build', code: code(), runId: ++runId });
        frame.focus();
    });

    window.addEventListener('hashchange', loadFromHash);
    loadFromHash();
    // The preview may have announced itself before this script was there to listen.
    send({ type: 'hello' });
})();
