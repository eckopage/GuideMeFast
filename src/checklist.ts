/**
 * Onboarding checklist: a floating launcher with a panel, or an inline list, whose
 * items start tours, open links or run your code. Framework-free:
 * `import { GuideMeFastChecklist } from 'guidemefast/checklist'`.
 */
import { applyStyles, escapeHtml, isBrowser, resolveTarget } from './core/dom';
import { createProgressStore } from './core/persistence';
import { EnhancedGuideMeFast } from './core/tour';
import { formatText, isRtlLocale, resolveTranslations } from './core/translations';
import type { SavedTourState, TourConfig, TourStorage, TourTexts, TourTheme } from './core/types';

/** The part of a tour the checklist uses. Any `GuideMeFast` instance fits. */
export type ChecklistTour = Pick<
    EnhancedGuideMeFast,
    'config' | 'start' | 'restart' | 'resume' | 'stop' | 'updateConfig'
>;

export interface ChecklistItem {
    /** Stable name, used by the methods and by saved progress. */
    id: string;
    /** Rendered as plain text. */
    title: string;
    /** Rendered as plain text. */
    description?: string;
    /** Tour to start when the item is clicked. */
    tour?: TourConfig | ChecklistTour;
    onClick?: () => void;
    /** Render the item as a link. Ignored when the item has a `tour`. */
    href?: string;
    /**
     * What ticks the item off: clicking it, finishing its tour, or only your own
     * call to `complete()`. Default: `tour` when the item has one, else `click`.
     */
    completeOn?: 'click' | 'tour' | 'manual';
}

export interface ChecklistTexts {
    /** Heading, unless `title` is set. */
    title: string;
    /** `{current}` and `{total}` are replaced. */
    progress: string;
    /** Replaces the progress text once every item is completed. */
    allDone: string;
    /** Read by screen readers in front of completed items. */
    done: string;
    close: string;
    dismiss: string;
}

export interface ChecklistOptions {
    items: ChecklistItem[];
    /** Name of the checklist, used for saved progress. */
    id?: string;
    title?: string;
    /** Rendered as plain text. */
    description?: string;
    /** Render inline in this element instead of floating in a corner. */
    container?: string | Element;
    /** Corner of the floating checklist. Mirrored in right-to-left layouts. Default: `bottom-right`. */
    position?: 'bottom-right' | 'bottom-left';
    /** Start with the floating panel open. Default: `false`. */
    open?: boolean;
    /** Default: `light`. */
    theme?: TourTheme;
    className?: string;
    /** CSS custom properties, e.g. `{ '--gmf-primary': '#e11d48' }`. */
    cssVariables?: Record<string, string>;
    /** Default: 9001 (above hints, below a running tour). */
    zIndex?: number;
    locale?: string;
    /** Default: `auto`, which follows `<html dir>`, then the locale. */
    dir?: 'ltr' | 'rtl' | 'auto';
    /** Remember progress, in `localStorage` unless told otherwise. Default: `true`. */
    persist?: boolean | { key?: string; storage?: TourStorage };
    texts?: Partial<ChecklistTexts>;
    /** Offer a button that removes the checklist for good. Default: `true`. */
    dismissible?: boolean;
    onItemClick?: (item: ChecklistItem) => void;
    onItemComplete?: (item: ChecklistItem) => void;
    /** Every item is completed. */
    onComplete?: () => void;
    onDismiss?: () => void;
}

/** What the checklist needs from the tour engine. */
export interface ChecklistEngine {
    createTour(config: TourConfig): ChecklistTour;
    texts(locale: string): Pick<TourTexts, 'close' | 'stepCounter'>;
}

/** `[title, allDone, done, dismiss]` */
const TEXTS: Record<string, [string, string, string, string]> = {
    en: ['Getting started', 'All done!', 'Done', 'Dismiss'],
    pl: ['Pierwsze kroki', 'Wszystko gotowe!', 'Gotowe', 'Ukryj'],
    de: ['Erste Schritte', 'Alles erledigt!', 'Erledigt', 'Ausblenden'],
    fr: ['Premiers pas', 'Tout est prêt !', 'Terminé', 'Masquer'],
    es: ['Primeros pasos', '¡Todo listo!', 'Hecho', 'Ocultar'],
    it: ['Primi passi', 'Tutto fatto!', 'Fatto', 'Nascondi'],
    pt: ['Primeiros passos', 'Tudo pronto!', 'Concluído', 'Ocultar'],
    ar: ['الخطوات الأولى', 'اكتمل كل شيء!', 'تم', 'إخفاء'],
};

interface SavedChecklist {
    completed?: string[];
    dismissed?: boolean;
}

interface LinkedTour {
    tour: ChecklistTour;
    /** Undo the changes made to the tour's callbacks. */
    unlink: () => void;
}

let counter = 0;

const icon = (size: number, path: string): string =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;

/**
 * The checklist without a tour engine of its own, so that the CDN add-on can use the
 * one from `guidemefast.min.js`. Use `GuideMeFastChecklist` instead.
 *
 * @internal
 */
export class ChecklistBase {
    private options: ChecklistOptions;
    private engine: ChecklistEngine;
    private root: HTMLElement | null = null;
    private mounted = false;
    private expanded: boolean;
    private completed: string[];
    private dismissed: boolean;
    private texts = {} as ChecklistTexts;
    private tours: Record<string, LinkedTour> = {};
    /** Item whose tour was started from the list: gets the focus back. */
    private launched: string | null = null;
    private readonly uid = `gmf-checklist-${++counter}`;

    constructor(options: ChecklistOptions, engine: ChecklistEngine) {
        this.options = options;
        this.engine = engine;
        this.expanded = !!options.open;
        const saved = this.store()?.read() as unknown as SavedChecklist | null | undefined;
        this.completed = saved?.completed || [];
        this.dismissed = !!saved?.dismissed;
    }

    /** Add the checklist to the page, unless the user has dismissed it. */
    mount(): void {
        if (!isBrowser() || this.mounted) {
            return;
        }
        this.mounted = true;
        this.render();
        this.options.items.forEach((item, index) => this.link(item, index));
    }

    /** Open the floating panel. */
    open(): void {
        this.expanded = true;
        this.update();
    }

    /** Collapse the floating panel to its launcher. */
    close(): void {
        const hadFocus = this.root?.contains(document.activeElement);
        this.expanded = false;
        this.update();
        if (hadFocus) {
            this.focus('toggle');
        }
    }

    complete(id: string): void {
        const item = this.options.items.filter((other) => other.id === id)[0];
        if (!item || this.isComplete(id)) {
            return;
        }
        this.completed.push(id);
        this.save();
        const { completed, total } = this.getProgress();
        if (completed === total) {
            this.root?.classList.add('guidemefast-checklist-celebrate');
        }
        this.update();
        this.options.onItemComplete?.(item);
        if (completed === total) {
            this.options.onComplete?.();
        }
    }

    uncomplete(id: string): void {
        if (this.isComplete(id)) {
            this.completed = this.completed.filter((other) => other !== id);
            this.save();
            this.update();
        }
    }

    isComplete(id: string): boolean {
        return this.completed.indexOf(id) !== -1;
    }

    getProgress(): { completed: number; total: number } {
        const { items } = this.options;
        return { completed: items.filter((item) => this.isComplete(item.id)).length, total: items.length };
    }

    /** Forget all progress. A mounted checklist that was dismissed comes back. */
    reset(): void {
        this.completed = [];
        this.dismissed = false;
        this.store()?.clear();
        if (this.mounted) {
            this.render();
        }
    }

    /** Remove the checklist and stop following its tours. Progress is kept; it can be mounted again. */
    destroy(): void {
        this.mounted = false;
        this.launched = null;
        Object.keys(this.tours).forEach((id) => this.tours[id].unlink());
        this.tours = {};
        this.removeRoot();
    }

    // ------------------------------------------------------------------
    // State
    // ------------------------------------------------------------------

    private store() {
        const { id = 'default', persist = true } = this.options;
        return createProgressStore({ id: `checklist:${id}`, persist, steps: [] });
    }

    private save(): void {
        const state: SavedChecklist = { completed: this.completed, dismissed: this.dismissed };
        this.store()?.write(state as unknown as SavedTourState);
    }

    private dismiss(): void {
        this.dismissed = true;
        this.save();
        this.removeRoot();
        this.options.onDismiss?.();
    }

    // ------------------------------------------------------------------
    // Tours
    // ------------------------------------------------------------------

    /** Follow an item's tour, wherever it is started from. */
    private link(item: ChecklistItem, index: number): void {
        if (!item.tour) {
            return;
        }
        const own = !('start' in item.tour);
        const tour = own ? this.engine.createTour(item.tour as TourConfig) : (item.tour as ChecklistTour);
        const { onStart, onComplete, onClose } = tour.config;

        tour.updateConfig({
            onStart: () => {
                this.setHidden(true);
                onStart?.();
            },
            onComplete: () => {
                if ((item.completeOn || 'tour') === 'tour') {
                    this.complete(item.id);
                }
                onComplete?.();
            },
            onClose: (reason) => {
                this.setHidden(false);
                // The tour could not return the focus to an item that was hidden.
                if (this.launched === item.id) {
                    this.launched = null;
                    if (document.activeElement === document.body) {
                        this.focus(this.expanded || this.options.container ? `item-${index}` : 'toggle');
                    }
                }
                onClose?.(reason);
            },
        });

        this.tours[item.id] = {
            tour,
            unlink: () => {
                if (own) {
                    tour.stop();
                }
                tour.updateConfig({ onStart, onComplete, onClose });
            },
        };

        // Nobody else can continue a multi-page tour that only the checklist knows.
        if (own && tour.config.steps.some((step) => step.url)) {
            void tour.resume();
        }
    }

    private launch(id: string): void {
        const { tour } = this.tours[id];
        this.launched = id;
        void tour.start().then((started) => {
            // `persist.once` keeps a finished tour from starting, but the user asked for it.
            if (!started) {
                void tour.restart();
            }
        });
    }

    // ------------------------------------------------------------------
    // Rendering
    // ------------------------------------------------------------------

    private resolveTexts(): ChecklistTexts {
        const { locale = 'en', texts, title } = this.options;
        const { close, stepCounter } = this.engine.texts(locale);
        const [heading, allDone, done, dismiss] = TEXTS[locale.split(/[-_]/)[0]] || TEXTS.en;
        const all = { title: heading, allDone, done, dismiss, close, progress: stepCounter, ...texts };
        return title ? { ...all, title } : all;
    }

    private part(name: string): HTMLElement | null {
        return this.root && this.root.querySelector<HTMLElement>(`[data-gmf-checklist="${name}"]`);
    }

    private focus(name: string): void {
        this.part(name)?.focus({ preventScroll: true });
    }

    private setHidden(hidden: boolean): void {
        if (this.root) {
            this.root.style.display = hidden ? 'none' : '';
        }
    }

    private removeRoot(): void {
        this.root?.remove();
        this.root = null;
    }

    private render(): void {
        this.removeRoot();
        const { options, uid } = this;
        const parent = options.container ? resolveTarget(options.container) : document.body;
        if (!parent) {
            // eslint-disable-next-line no-console
            console.error('[GuideMeFast] Checklist container not found:', options.container);
        }
        if (!parent || this.dismissed) {
            return;
        }

        const inline = !!options.container;
        const { theme = 'light', position = 'bottom-right', zIndex = 9001, locale = 'en', dir } = options;
        const pageDir = document.documentElement.dir || document.body.dir;
        const texts = (this.texts = this.resolveTexts());
        const title = escapeHtml(texts.title);
        const root = (this.root = document.createElement('div'));
        root.className = [
            'guidemefast-checklist',
            `guidemefast-checklist-${inline ? 'inline' : position}`,
            `guidemefast-theme-${theme}`,
            options.className,
        ]
            .filter(Boolean)
            .join(' ');
        root.dir = dir && dir !== 'auto' ? dir : pageDir || (isRtlLocale(locale) ? 'rtl' : 'ltr');
        if (!inline) {
            root.style.zIndex = String(zIndex);
        }
        applyStyles(root, options.cssVariables);

        root.innerHTML = [
            inline
                ? ''
                : `<button type="button" class="guidemefast-checklist-launcher" data-gmf-checklist="toggle" aria-controls="${uid}"><svg viewBox="0 0 36 36" width="22" height="22" fill="none" stroke="currentColor" stroke-width="5" aria-hidden="true" focusable="false"><circle cx="18" cy="18" r="15" opacity=".3"/><circle cx="18" cy="18" r="15" data-gmf-checklist="ring" transform="rotate(-90 18 18)"/></svg><span>${title}</span> <span class="guidemefast-checklist-badge" data-gmf-checklist="badge"></span></button>`,
            `<div class="guidemefast-checklist-panel" id="${uid}" role="region" aria-labelledby="${uid}-title" data-gmf-checklist="panel">`,
            `<div class="guidemefast-checklist-header"><h2 class="guidemefast-checklist-title" id="${uid}-title">${title}</h2>`,
            inline
                ? ''
                : `<button type="button" class="guidemefast-checklist-close" data-gmf-checklist="close" aria-label="${escapeHtml(texts.close)}">${icon(16, 'M6 6l12 12M18 6L6 18')}</button>`,
            '</div>',
            options.description ? `<p class="guidemefast-checklist-description">${escapeHtml(options.description)}</p>` : '',
            '<div class="guidemefast-checklist-status" role="status" data-gmf-checklist="status"></div>',
            `<div class="guidemefast-checklist-track" role="progressbar" aria-labelledby="${uid}-title" aria-valuemin="0" aria-valuemax="${options.items.length}" data-gmf-checklist="track"><div data-gmf-checklist="bar"></div></div>`,
            '<ul class="guidemefast-checklist-items" role="list">',
            ...options.items.map((item, index) => this.itemTemplate(item, index)),
            '</ul>',
            options.dismissible === false
                ? ''
                : `<button type="button" class="guidemefast-checklist-dismiss" data-gmf-checklist="dismiss">${escapeHtml(texts.dismiss)}</button>`,
            '</div>',
        ].join('');

        root.addEventListener('click', (event) => this.handleClick(event));
        root.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !inline && this.expanded) {
                event.preventDefault();
                this.close();
            }
        });
        this.update();
        parent.appendChild(root);
    }

    private itemTemplate(item: ChecklistItem, index: number): string {
        const { title, description, tour, onClick, href, completeOn } = item;
        const link = href && !tour;
        const passive = completeOn === 'manual' && !tour && !onClick && !href && !this.options.onItemClick;
        const tag = link ? 'a' : passive ? 'div' : 'button';
        return [
            `<li><${tag} class="guidemefast-checklist-item" data-gmf-checklist="item-${index}"`,
            link ? ` href="${escapeHtml(href)}">` : passive ? '>' : ' type="button">',
            `<span class="guidemefast-checklist-check">${icon(14, 'M5 12.5l4.5 4.5L19 7.5')}</span>`,
            '<span class="guidemefast-checklist-text"><span class="guidemefast-checklist-sr" data-gmf-done></span>',
            `<span class="guidemefast-checklist-label">${escapeHtml(title)}</span>`,
            description ? `<span class="guidemefast-checklist-hint">${escapeHtml(description)}</span>` : '',
            `</span></${tag}></li>`,
        ].join('');
    }

    /** Bring the markup in line with the state, without rebuilding it (keeps focus and transitions). */
    private update(): void {
        const { root } = this;
        if (!root) {
            return;
        }
        const { completed, total } = this.getProgress();
        const allDone = total > 0 && completed === total;
        const progress = formatText(this.texts.progress, { current: completed, total });
        const percent = total ? (completed / total) * 100 : 0;
        const setText = (name: string, value: string): void => {
            const element = this.part(name);
            // Leave live regions alone unless there is something new to announce.
            if (element && element.textContent !== value) {
                element.textContent = value;
            }
        };

        root.classList.toggle('guidemefast-checklist-open', this.expanded);
        root.classList.toggle('guidemefast-checklist-complete', allDone);
        if (!allDone) {
            root.classList.remove('guidemefast-checklist-celebrate');
        }
        setText('status', allDone ? this.texts.allDone : progress);
        setText('badge', progress);
        this.part('toggle')?.setAttribute('aria-expanded', String(this.expanded));
        // 94.25 is the circumference of the ring (r = 15).
        this.part('ring')?.setAttribute('stroke-dasharray', `${(percent * 94.25) / 100} 95`);
        const track = this.part('track');
        track?.setAttribute('aria-valuenow', String(completed));
        track?.setAttribute('aria-valuetext', progress);
        (this.part('bar') as HTMLElement).style.width = `${percent}%`;

        this.options.items.forEach((item, index) => {
            const element = this.part(`item-${index}`);
            const done = this.isComplete(item.id);
            element?.classList.toggle('guidemefast-checklist-done', done);
            const label = element?.querySelector('[data-gmf-done]');
            if (label) {
                label.textContent = done ? `${this.texts.done}: ` : '';
            }
        });
    }

    private handleClick(event: Event): void {
        const control = (event.target as Element).closest('a,button');
        const [action, index] = (control?.getAttribute('data-gmf-checklist') || '').split('-');
        if (action === 'item') {
            this.activate(this.options.items[Number(index)]);
        } else if (action === 'dismiss') {
            this.dismiss();
        } else if (action === 'close' || (action === 'toggle' && this.expanded)) {
            this.close();
        } else if (action) {
            this.open();
        }
    }

    private activate(item: ChecklistItem): void {
        this.options.onItemClick?.(item);
        item.onClick?.();
        if ((item.completeOn || (item.tour ? 'tour' : 'click')) === 'click') {
            this.complete(item.id);
        }
        // A callback may have destroyed the checklist.
        if (this.tours[item.id]) {
            this.launch(item.id);
        }
    }
}

const engine: ChecklistEngine = {
    createTour: (config) => new EnhancedGuideMeFast(config),
    texts: (locale) => resolveTranslations(locale),
};

export class GuideMeFastChecklist extends ChecklistBase {
    constructor(options: ChecklistOptions) {
        super(options, engine);
    }
}

export default GuideMeFastChecklist;
