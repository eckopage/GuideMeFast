import css from '../builder.css';
import { isCurrentUrl } from '../core/navigation';
import type { EnhancedGuideMeFast } from '../core/tour';
import type { TourConfig, TourPlacement, TourStep } from '../core/types';
import { exportTour, parseTour, toPlain } from './export';
import type { ExportFormat } from './export';
import { createOutline, startPicker } from './picker';
import { countMatches, getSelector } from './selector';
import { button, copyField, h, icon, iconButton, tabs } from './ui';

export interface BuilderOptions {
    /** Steps to start from. A draft of the same steps, if there is one, wins. */
    steps?: TourStep[];
    /** Look and texts for the preview; its serializable part is exported too. */
    config?: Partial<TourConfig>;
    /** Keep a draft in `sessionStorage`, so that a reload loses nothing. Default: `true`. */
    persist?: boolean;
    /** Where the panel is added. Default: `document.body`. */
    container?: Element;
    /** Called after every edit made in the panel. */
    onChange?(steps: TourStep[]): void;
    onClose?(steps: TourStep[]): void;
}

export interface TourBuilder {
    getSteps(): TourStep[];
    /** Replace the steps. Does not call `onChange`. */
    setSteps(steps: TourStep[]): void;
    /** Let the user click an element on the page to add a step. */
    pick(): void;
    /** Play the tour. Resolves when the preview has been closed. */
    preview(): Promise<void>;
    exportAs(format: ExportFormat): string;
    /** Remove the panel. The draft is kept. */
    close(): void;
}

type View = 'steps' | 'export' | 'import';

const DRAFT_KEY = 'guidemefast:builder';
const PLACEMENTS: TourPlacement[] = ['auto', 'top', 'bottom', 'left', 'right', 'center'];
/** Events that must not reach the page: its shortcuts and "click outside" handlers would react. */
const PRIVATE_EVENTS =
    'keydown keyup keypress input change click mousedown mouseup pointerdown pointerup touchstart touchend focusin focusout';

const FORMATS: Array<[ExportFormat, string]> = [
    ['json', 'JSON'],
    ['js', 'JavaScript'],
    ['react', 'React'],
    ['html', 'HTML'],
];

let openInstance: TourBuilder | null = null;

const normalize = (steps: TourStep[]): TourStep[] =>
    steps.map((step) => (step.target instanceof Element ? { ...step, target: getSelector(step.target) } : { ...step }));

const isOnThisPage = ({ url }: TourStep): boolean => {
    try {
        return !url || isCurrentUrl(url);
    } catch {
        return false;
    }
};

const matchText = (selector: string): string => {
    const count = countMatches(selector);
    if (count === 1) {
        return '1 match';
    }
    return count === -1
        ? 'Not a valid CSS selector'
        : count
            ? `${count} matches: the first one is highlighted`
            : 'No match on this page right now';
};

function injectStyles(root: ShadowRoot): void {
    try {
        // Not subject to the page's Content Security Policy, unlike a <style> element.
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(css);
        root.adoptedStyleSheets = [sheet];
    } catch {
        // Safari before 16.4, Firefox before 101.
        root.appendChild(h('style', {}, css));
    }
}

/** `getEngine` supplies the tour class for the preview: bundled on npm, `window.GuideMeFast` on the CDN. */
export function createBuilder(
    options: BuilderOptions,
    getEngine: () => typeof EnhancedGuideMeFast | undefined,
): TourBuilder {
    openInstance?.close();

    const previousFocus = document.activeElement as HTMLElement | null;
    let steps = normalize(options.steps || []);
    let config: Partial<TourConfig> = { ...options.config };
    delete config.steps;

    let view: View = 'steps';
    let format: ExportFormat = 'json';
    /** Index of the step being edited. */
    let edited = -1;
    let collapsed = false;
    let closed = false;
    let undo: (() => void) | null = null;
    let stopPicking: (() => void) | null = null;
    let tour: EnhancedGuideMeFast | null = null;

    // ------------------------------------------------------------------
    // Draft
    // ------------------------------------------------------------------

    const plain = (list: TourStep[]): TourStep[] => toPlain({}, list).config.steps as TourStep[];
    /** A draft belongs to the steps it was made from: new steps in the code start a new one. */
    const origin = JSON.stringify(plain(steps));

    const saveDraft = (): void => {
        if (options.persist !== false) {
            try {
                sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ origin, steps: plain(steps) }));
            } catch {
                // Storage is full or blocked: work without a draft.
            }
        }
    };

    if (options.persist !== false) {
        try {
            const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
            if (draft && draft.origin === origin) {
                steps = parseTour(JSON.stringify(draft.steps)).steps;
            }
        } catch {
            // Unreadable draft: ignore it.
        }
    }

    // ------------------------------------------------------------------
    // Panel
    // ------------------------------------------------------------------

    // An unknown element name: `div` rules of the page do not apply, nor does the host match them.
    const host = document.createElement('guidemefast-builder');
    host.style.cssText =
        'all:initial!important;position:fixed!important;top:0!important;left:0!important;width:0!important;height:0!important;z-index:2147483000!important';
    host.setAttribute('dir', 'ltr');
    host.setAttribute('lang', 'en');
    const root = host.attachShadow({ mode: 'open' });
    injectStyles(root);
    PRIVATE_EVENTS.split(' ').forEach((name) => host.addEventListener(name, (event) => event.stopPropagation()));

    const outline = createOutline(root);
    const nav = h('div');
    const body = h('div', { class: 'body' });
    const footer = h('div', { class: 'footer' });
    const statusText = h('span', { role: 'status' });
    const undoButton = button('Undo', 'link', () => {
        const restore = undo;
        say('');
        restore?.();
    });
    const status = h('div', { class: 'status' }, statusText, undoButton);
    const collapseButton = iconButton('down', 'Collapse', () => {
        collapsed = !collapsed;
        panel.classList.toggle('collapsed', collapsed);
        const label = collapsed ? 'Expand' : 'Collapse';
        collapseButton.setAttribute('aria-expanded', String(!collapsed));
        collapseButton.setAttribute('aria-label', label);
        collapseButton.title = label;
        collapseButton.replaceChild(icon(collapsed ? 'up' : 'down'), collapseButton.firstChild as Node);
    }, { 'aria-expanded': 'true' });
    const panel = h(
        'section',
        { class: 'panel', role: 'dialog', 'aria-labelledby': 'heading', tabindex: -1 },
        h(
            'header',
            {},
            h('h2', { id: 'heading' }, 'Tour builder'),
            iconButton('side', 'Move to the other side', () => panel.classList.toggle('other-side')),
            collapseButton,
            iconButton('close', 'Close the builder', () => close()),
        ),
        nav,
        body,
        status,
        footer,
    );
    root.appendChild(panel);

    /** Show a message; with `restore`, offer to undo what it is about. */
    function say(message: string, restore?: () => void): void {
        undo = restore || null;
        statusText.textContent = message;
        undoButton.hidden = !undo;
        status.classList.toggle('empty', !message);
    }

    const focus = (id: string): void => {
        root.getElementById(id)?.focus();
    };

    const changed = (): void => {
        saveDraft();
        options.onChange?.(getSteps());
    };

    /** Change the list as a whole. The previous one can be restored when there is a message. */
    const replaceSteps = (next: TourStep[], message = ''): void => {
        const before = steps;
        const beforeConfig = config;
        steps = next;
        say(message, message ? () => {
            config = beforeConfig;
            edited = -1;
            replaceSteps(before);
            panel.focus();
        } : undefined);
        changed();
        render();
    };

    // ------------------------------------------------------------------
    // Steps
    // ------------------------------------------------------------------

    const titleOf = (step: TourStep): string => {
        if (typeof step.title === 'function') {
            return 'Title set in code';
        }
        const text = step.title || (typeof step.content === 'string' ? step.content.replace(/<[^>]*>/g, ' ').trim() : '');
        return text || 'Untitled step';
    };

    /** Fill in the summary of a step, on its own so that typing does not redraw the form. */
    const describe = (index: number): void => {
        const step = steps[index];
        const row = root.getElementById(`step-${index}`);
        if (!step || !row) {
            return;
        }
        const { target } = step;
        const summary =
            typeof target === 'string' && target ? target : target ? 'Target set in code' : 'Centered, without a target';
        const count = typeof target === 'string' && target && isOnThisPage(step) ? countMatches(target) : 1;
        const warning = count === 1 ? null : count > 1 ? `${count} matches` : count ? 'Invalid selector' : 'No match';
        const content = [
            h('span', { class: 'number' }, String(index + 1)),
            h(
                'span',
                { class: 'summary' },
                h('span', { class: 'title' }, titleOf(step)),
                h('span', { class: typeof target === 'string' && target ? 'target code' : 'target' }, summary),
                warning && h('span', { class: 'warning' }, icon('warn'), warning),
            ),
        ];
        // iOS does not fire `click` when `mouseenter` (see below) changes what was tapped.
        if (row.textContent !== content.map((node) => node.textContent).join('')) {
            row.textContent = '';
            row.append(...content);
        }
    };

    const refreshWarnings = (): void => {
        if (view === 'steps') {
            steps.forEach((_step, index) => describe(index));
            const matches = root.getElementById('matches');
            if (matches && typeof steps[edited]?.target === 'string') {
                matches.textContent = matchText(steps[edited].target as string);
            }
        }
    };

    const edit = (index: number, focusId: string): void => {
        view = 'steps';
        edited = index;
        render();
        root.getElementById(`step-${index}`)?.scrollIntoView({ block: 'nearest' });
        focus(focusId);
    };

    const add = (step: TourStep, focusId: string): void => {
        // After the step being edited, else at the end.
        const index = edited === -1 ? steps.length : edited + 1;
        view = 'steps';
        replaceSteps([...steps.slice(0, index), step, ...steps.slice(index)]);
        edit(index, focusId);
    };

    const move = (index: number, by: 1 | -1): void => {
        const next = steps.slice();
        next.splice(index + by, 0, ...next.splice(index, 1));
        if (edited === index) {
            edited += by;
        } else if (edited === index + by) {
            edited = index;
        }
        replaceSteps(next);
        const to = index + by;
        // The button used is disabled at either end of the list: continue on the other one.
        const atEnd = by === -1 ? to === 0 : to === steps.length - 1;
        focus(`${(by === -1) === atEnd ? 'down' : 'up'}-${to}`);
        statusText.textContent = `Step moved to position ${to + 1}`;
        status.classList.remove('empty');
    };

    const remove = (index: number): void => {
        edited = -1;
        replaceSteps(steps.filter((_step, i) => i !== index), `Step ${index + 1} deleted`);
        focus(steps.length ? `step-${Math.min(index, steps.length - 1)}` : 'pick');
    };

    const pick = (index = -1): void => {
        stopPicking?.();
        if (tour || closed) {
            return;
        }
        panel.hidden = true;
        const message = index === -1 ? 'Click an element to add a step' : 'Click the new target of this step';
        const stop = startPicker(root, outline, message, (element) => {
            stopPicking = null;
            panel.hidden = false;
            if (!element) {
                focus(index === -1 ? 'pick' : 'repick');
            } else if (index === -1) {
                add({ target: getSelector(element), content: '' }, 'title');
            } else {
                steps[index].target = getSelector(element);
                say('');
                changed();
                edit(index, 'repick');
            }
        });
        stopPicking = () => {
            stopPicking = null;
            stop();
            panel.hidden = false;
        };
    };

    const form = (step: TourStep, index: number): HTMLElement => {
        const update = <K extends keyof TourStep>(key: K, value: TourStep[K] | undefined): void => {
            if (value === undefined) {
                delete step[key];
            } else {
                step[key] = value;
            }
            say('');
            describe(index);
            changed();
        };
        /** Values set in code (functions) are shown as such, not edited. */
        const text = (value: unknown): Record<string, unknown> =>
            typeof value === 'function'
                ? { value: '', placeholder: 'Set in code', readOnly: true }
                : { value: value || '' };
        const field = (label: string, control: HTMLElement, hint?: Node | string, action?: HTMLElement): HTMLElement =>
            h(
                'div',
                { class: 'field' },
                h('label', { for: control.id }, label),
                action ? h('div', { class: 'with-button' }, control, action) : control,
                hint && h('p', { class: 'hint', id: `${control.id}-hint` }, hint),
            );

        const target = typeof step.target === 'string' ? step.target : '';
        const matches = h(
            'span',
            { id: 'matches', role: 'status' },
            target ? matchText(target) : 'Leave empty for a centered step',
        );
        const locate = (selector: string): void => {
            const found = countMatches(selector) > 0 && document.querySelector(selector);
            if (found) {
                outline.show(found);
            } else {
                outline.hide();
            }
        };
        const targetInput = h('input', {
            id: 'target',
            class: 'code',
            ...text(step.target),
            autocomplete: 'off',
            autocapitalize: 'off',
            spellcheck: 'false',
            'aria-describedby': 'target-hint',
            input: () => {
                const value = targetInput.value.trim();
                update('target', value || undefined);
                matches.textContent = value ? matchText(value) : 'Leave empty for a centered step';
                locate(value);
            },
            focus: () => locate(targetInput.value.trim()),
            blur: () => outline.hide(),
        });
        const repick = button('Pick', 'secondary', () => pick(index), 'pick', { id: 'repick' });

        const { advanceOn } = step;
        const event = advanceOn && (typeof advanceOn === 'string' ? advanceOn : advanceOn.event);

        return h(
            'div',
            { class: 'form', role: 'group', 'aria-label': `Edit step ${index + 1}` },
            field('Element (CSS selector)', targetInput, matches, repick),
            field('Title', h('input', {
                id: 'title',
                dir: 'auto',
                ...text(step.title),
                input: (e: Event) => update('title', (e.target as HTMLInputElement).value || undefined),
            })),
            field('Text', h('textarea', {
                id: 'content',
                rows: 3,
                dir: 'auto',
                ...text(step.content),
                'aria-describedby': 'content-hint',
                input: (e: Event) => update('content', (e.target as HTMLTextAreaElement).value),
            }), 'HTML is allowed, for example <b>bold</b>'),
            field('Placement', h('select', {
                id: 'placement',
                change: (e: Event) => {
                    const value = (e.target as HTMLSelectElement).value as TourPlacement;
                    update('placement', value === 'auto' ? undefined : value);
                },
            }, ...PLACEMENTS.map((value) => {
                const option = h('option', { value }, value[0].toUpperCase() + value.slice(1));
                option.selected = value === (step.placement || 'auto');
                return option;
            }))),
            h(
                'label',
                { class: 'check' },
                h('input', {
                    type: 'checkbox',
                    id: 'advance',
                    checked: event === 'click',
                    change: (e: Event) => update('advanceOn', (e.target as HTMLInputElement).checked ? 'click' : undefined),
                }),
                `Continue when the user clicks the element${event && event !== 'click' ? ` (now: on ${event})` : ''}`,
            ),
            h(
                'div',
                { class: 'actions' },
                button('Preview from here', 'secondary', () => void preview(index), 'play', { id: 'preview-here' }),
                button('Delete', 'danger', () => remove(index)),
            ),
        );
    };

    const renderSteps = (): void => {
        if (!steps.length) {
            body.append(
                h(
                    'div',
                    { class: 'empty' },
                    icon('pick'),
                    h('strong', {}, 'No steps yet'),
                    h('p', {}, 'Pick an element on the page, or add a blank step for a welcome message.'),
                ),
            );
        } else {
            body.append(
                h('ol', {}, ...steps.map((step, index) => h(
                    'li',
                    { class: index === edited ? 'open' : '' },
                    h(
                        'div',
                        { class: 'row' },
                        h('button', {
                            type: 'button',
                            id: `step-${index}`,
                            class: 'step',
                            'aria-expanded': index === edited,
                            click: () => edit(index === edited ? -1 : index, `step-${index}`),
                        }),
                        iconButton('up', `Move step ${index + 1} up`, () => move(index, -1), {
                            id: `up-${index}`,
                            disabled: index === 0,
                        }),
                        iconButton('down', `Move step ${index + 1} down`, () => move(index, 1), {
                            id: `down-${index}`,
                            disabled: index === steps.length - 1,
                        }),
                    ),
                    index === edited && form(step, index),
                ))),
                button('Delete all steps', 'link', () => {
                    edited = -1;
                    replaceSteps([], 'All steps deleted');
                    focus('pick');
                }),
            );
        }
        footer.append(
            button('Pick element', 'primary', () => pick(), 'pick', { id: 'pick' }),
            button('Blank', 'secondary blank', () => add({ content: '' }, 'target'), 'plus', { 'aria-label': 'Add a blank step' }),
            button('Preview', 'secondary', () => void preview(), 'play', { id: 'preview', disabled: !steps.length }),
        );
    };

    const renderExport = (): void => {
        const { skipped } = toPlain(config, steps);
        const code = h('textarea', {
            class: 'code',
            readOnly: true,
            spellcheck: 'false',
            'aria-label': 'Exported tour',
            value: exportAs(format),
        });
        body.append(
            tabs('Format', 'formats', FORMATS, format, (id) => {
                format = id;
                render();
                focus(`tab-${id}`);
            }),
            h('div', { id: 'formats-panel', role: 'tabpanel', 'aria-labelledby': `tab-${format}` }, code),
            ...(skipped ? [h('p', { class: 'warning' }, icon('warn'), `Left out ${skipped} value(s) that only exist in code, such as functions.`)] : []),
        );
        footer.append(
            button('Copy', 'primary', () => {
                void copyField(code).then((copied) => say(copied ? 'Copied to the clipboard' : 'Press Ctrl+C or Cmd+C to copy'));
            }),
        );
    };

    const renderImport = (): void => {
        const error = h('p', { class: 'warning', role: 'alert' });
        const input = h('textarea', { id: 'json', class: 'code', spellcheck: 'false', placeholder: '{ "steps": [ … ] }' });
        body.append(h('label', { for: 'json' }, 'Paste a list of steps or an exported JSON tour'), input, error);
        footer.append(
            button('Import and replace steps', 'primary', () => {
                try {
                    const parsed = parseTour(input.value);
                    view = 'steps';
                    edited = -1;
                    replaceSteps(parsed.steps, `${parsed.steps.length} step(s) imported`);
                    config = { ...config, ...parsed.config };
                    panel.focus();
                } catch (problem) {
                    error.textContent = '';
                    error.append(icon('warn'), (problem as Error).message);
                    error.scrollIntoView({ block: 'nearest' });
                }
            }),
        );
    };

    function render(): void {
        const { scrollTop } = body;
        outline.hide();
        [nav, body, footer].forEach((part) => {
            part.textContent = '';
        });
        const views: Array<[View, string]> = [
            ['steps', `Steps (${steps.length})`],
            ['export', 'Export'],
            ['import', 'Import'],
        ];
        nav.append(tabs('Tour builder', 'views', views, view, (id) => {
            view = id;
            say('');
            render();
            focus(`tab-${id}`);
        }));
        body.id = 'views-panel';
        body.setAttribute('role', 'tabpanel');
        body.setAttribute('aria-labelledby', `tab-${view}`);
        if (view === 'steps') {
            renderSteps();
            refreshWarnings();
        } else if (view === 'export') {
            renderExport();
        } else {
            renderImport();
        }
        body.scrollTop = scrollTop;
    }

    // ------------------------------------------------------------------
    // API
    // ------------------------------------------------------------------

    function getSteps(): TourStep[] {
        return steps.map((step) => ({ ...step }));
    }

    function exportAs(name: ExportFormat): string {
        return exportTour(name, toPlain(config, steps).config);
    }

    async function preview(from = 0): Promise<void> {
        stopPicking?.();
        const Engine = getEngine();
        if (tour || closed) {
            return;
        }
        if (!steps.length || !Engine) {
            say(Engine ? 'Add a step first' : 'The preview needs guidemefast.min.js on this page');
            return;
        }
        say('');
        outline.hide();
        panel.hidden = true;
        let ended = (): void => undefined;
        const finished = new Promise<void>((resolve) => {
            ended = resolve;
        });
        const started = new Engine({
            ...config,
            // Stay on this page, and keep the preview out of the app's own progress and analytics.
            steps: steps.map((step) => ({ ...step, url: undefined })),
            persist: false,
            onStart: undefined,
            onStepChange: undefined,
            onComplete: undefined,
            onSkip: undefined,
            onEvent: undefined,
            onClose: () => ended(),
        });
        tour = started;
        let shown = false;
        try {
            shown = await started.start(from);
            if (shown) {
                await finished;
            }
        } finally {
            tour = null;
            if (!closed) {
                panel.hidden = false;
                refreshWarnings();
                focus(from ? 'preview-here' : 'preview');
                if (!shown) {
                    say('Nothing to show: every step is hidden by showIf');
                }
            }
        }
    }

    function close(): void {
        if (closed) {
            return;
        }
        closed = true;
        stopPicking?.();
        tour?.stop();
        host.remove();
        window.removeEventListener('scroll', outline.hide, true);
        if (openInstance === builder) {
            openInstance = null;
        }
        previousFocus?.focus?.({ preventScroll: true });
        options.onClose?.(getSteps());
    }

    const builder: TourBuilder = {
        getSteps,
        setSteps(next) {
            steps = normalize(next);
            edited = -1;
            say('');
            saveDraft();
            render();
        },
        pick: () => pick(),
        preview: () => preview(),
        exportAs,
        close,
    };
    openInstance = builder;

    // The page changes while the panel is open: count again when the user returns to it.
    panel.addEventListener('mouseenter', refreshWarnings);
    window.addEventListener('scroll', outline.hide, true);

    say('');
    render();
    (options.container || document.body).appendChild(host);
    refreshWarnings();
    panel.focus({ preventScroll: true });
    return builder;
}
