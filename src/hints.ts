/**
 * Hints: pulsing beacons anchored to elements that open a small, non-modal
 * popover. Framework-free: `import { GuideMeFastHints } from 'guidemefast/hints'`.
 */
import {
    applyStyles,
    escapeHtml,
    getViewport,
    isBrowser,
    isEditableTarget,
    isFocusable,
    isVisible,
    prefersReducedMotion,
    resolveTarget,
} from './core/dom';
import { createProgressStore } from './core/persistence';
import { computePosition } from './core/positioning';
import { isRtlLocale } from './core/translations';
import type { SavedTourState, TourPlacement, TourStorage, TourTarget, TourTheme } from './core/types';

export type HintPosition =
    | 'top-left'
    | 'top'
    | 'top-right'
    | 'right'
    | 'bottom-right'
    | 'bottom'
    | 'bottom-left'
    | 'left'
    | 'center';

export interface Hint {
    /** Stable name, used by `open()`, `dismiss()` and saved state. Default: the index. */
    id?: string;
    /** Element to attach to: a CSS selector, an element or a function returning one. */
    target: TourTarget;
    /** Rendered as plain text. */
    title?: string;
    /** Rendered as HTML: never pass unsanitized user input here. */
    content: string;
    /** Where the beacon sits on the target. Mirrored in right-to-left layouts. Default: `top-right`. */
    position?: HintPosition;
    /** Preferred side of the popover. Default: `top` for beacons at the top of the target, else `bottom`. */
    placement?: TourPlacement;
    /** Leave the hint out when this returns `false`. Keep it fast: it runs on every layout change. */
    showIf?: () => boolean;
    /** Extra button. It closes the popover but does not dismiss the hint. */
    action?: { label: string; onClick: () => void };
}

export interface HintsTexts {
    /** Button that dismisses the hint. */
    gotIt: string;
    /** Accessible name of a beacon, followed by the hint's title. */
    label: string;
}

export interface HintsOptions {
    hints: Hint[];
    /** Name of this set of hints, used for saved state. */
    id?: string;
    /** Default: `light`. */
    theme?: TourTheme;
    className?: string;
    /** CSS custom properties, e.g. `{ '--gmf-primary': '#e11d48' }`. */
    cssVariables?: Record<string, string>;
    /** Default: 9000 (below a running tour). */
    zIndex?: number;
    locale?: string;
    /** Default: `auto`, which follows `<html dir>`, then the locale. */
    dir?: 'ltr' | 'rtl' | 'auto';
    /** Remember dismissed hints, in `localStorage` unless told otherwise. Default: `false`. */
    persist?: boolean | { key?: string; storage?: TourStorage };
    texts?: Partial<HintsTexts>;
    onOpen?: (hint: Hint, index: number) => void;
    onDismiss?: (hint: Hint, index: number) => void;
}

/** `[label, gotIt]` */
const TEXTS: Record<string, [string, string]> = {
    en: ['Hint', 'Got it'],
    pl: ['Wskazówka', 'Rozumiem'],
    de: ['Hinweis', 'Verstanden'],
    fr: ['Astuce', 'Compris'],
    es: ['Sugerencia', 'Entendido'],
    it: ['Suggerimento', 'Ho capito'],
    pt: ['Dica', 'Entendi'],
    ar: ['تلميح', 'فهمت'],
};

/** Half the size of `.guidemefast-hint`. */
const RADIUS = 12;

const WATCHED_EVENTS = ['scroll', 'resize', 'transitionend', 'animationend'];

interface Item {
    hint: Hint;
    id: string;
    index: number;
    button: HTMLButtonElement;
    /** Center of the beacon, or `null` while the hint cannot be shown. */
    point: { x: number; y: number } | null;
    /** Scrolled out of view: invisible, but still reachable with the keyboard. */
    off: boolean;
    target: Element | null;
    clips: Element[];
}

let counter = 0;

/** Ancestors that can cut `element` off (scroll containers and the like). */
function clippingAncestors(element: Element): Element[] {
    const clips: Element[] = [];
    let { position } = getComputedStyle(element);
    let parent = element.parentElement;
    while (parent && parent !== document.body && position !== 'fixed') {
        const style = getComputedStyle(parent);
        // An absolutely positioned element escapes ancestors that are not positioned.
        if (position !== 'absolute' || style.position !== 'static') {
            position = style.position;
            if (/auto|scroll|hidden|clip/.test(style.overflow)) {
                clips.push(parent);
            }
        }
        parent = parent.parentElement;
    }
    return clips;
}

/** Keep beacons at the very edge of the screen whole; leave those beyond it alone. */
const nudge = (value: number, size: number): number =>
    value < 0 || value > size ? value : Math.max(RADIUS, Math.min(value, size - RADIUS));

/** Write only what changed: other widgets on the page may be watching for mutations. */
function setStyle(element: HTMLElement, name: 'display' | 'left' | 'top', value: string): void {
    if (element.style[name] !== value) {
        element.style[name] = value;
    }
}

const px = (value: number): string => `${Math.round(value)}px`;

export class GuideMeFastHints {
    private options: HintsOptions;
    private root: HTMLElement | null = null;
    private popover: HTMLElement | null = null;
    private active: Item | null = null;
    private items: Item[] = [];
    private dismissed: string[];
    private frame = 0;
    private mutations: MutationObserver | null = null;
    private sizes: ResizeObserver | null = null;

    constructor(options: HintsOptions) {
        this.options = options;
        const saved = this.store()?.read() as { dismissed?: string[] } | null | undefined;
        this.dismissed = saved?.dismissed || [];
        this.schedule = this.schedule.bind(this);
        this.handlePointer = this.handlePointer.bind(this);
        this.handleKey = this.handleKey.bind(this);
    }

    /** Show a beacon for every hint that has not been dismissed. */
    show(): void {
        if (!isBrowser() || this.root) {
            return;
        }
        const root = (this.root = document.createElement('div'));
        this.items = this.options.hints.map((hint, index) => this.createItem(hint, index));
        this.applyOptions();
        document.body.appendChild(root);
        this.update();
        this.listen(true);

        this.mutations = new MutationObserver((records) => {
            if (records.some((record) => !root.contains(record.target))) {
                this.schedule();
            }
        });
        this.mutations.observe(document.documentElement, {
            attributeFilter: ['class', 'style', 'hidden', 'open', 'dir'],
            characterData: true,
            childList: true,
            subtree: true,
        });
        if (typeof ResizeObserver !== 'undefined') {
            this.sizes = new ResizeObserver(this.schedule);
            this.sizes.observe(document.body);
        }
    }

    /** Remove every beacon. Dismissed hints stay dismissed. */
    hide(): void {
        if (!this.root) {
            return;
        }
        this.close();
        this.listen(false);
        this.mutations?.disconnect();
        this.sizes?.disconnect();
        this.sizes = null;
        cancelAnimationFrame(this.frame);
        this.frame = 0;
        this.root.remove();
        this.root = null;
        this.items = [];
    }

    /** Open a hint's popover, by index or `id`. Shows the beacons first if needed. */
    open(hint: number | string): void {
        this.show();
        const item = this.find(hint);
        if (!item || !item.point || item === this.active) {
            return;
        }
        this.close();
        this.active = item;
        this.reveal(item);
        this.renderPopover(item);
        item.button.setAttribute('aria-expanded', 'true');
        this.update();
        this.options.onOpen?.(item.hint, item.index);
    }

    /** Close the open popover. The beacon stays. */
    close(): void {
        this.closePopover(true);
    }

    /** Close a hint for good (until `reset()`), by index or `id`. */
    dismiss(hint: number | string): void {
        const index = this.options.hints.findIndex((_hint, i) => i === hint || this.idOf(i) === hint);
        const id = this.idOf(index);
        if (index === -1 || this.dismissed.indexOf(id) !== -1) {
            return;
        }
        const item = this.items[index];
        const hadFocus = !!item && (this.popover || item.button).contains(document.activeElement);
        this.dismissed.push(id);
        this.store()?.write({ dismissed: this.dismissed } as unknown as SavedTourState);
        if (item) {
            if (item === this.active) {
                this.closePopover(false);
            }
            this.update();
            // The focused button is gone: continue from the element the hint was about,
            // unless that would open an on-screen keyboard.
            if (hadFocus && item.target && isFocusable(item.target) && !isEditableTarget(item.target)) {
                item.target.focus({ preventScroll: true });
            }
        }
        this.options.onDismiss?.(this.options.hints[index], index);
    }

    /** Bring dismissed hints back and forget the saved state. */
    reset(): void {
        this.dismissed = [];
        this.store()?.clear();
        this.update();
    }

    /** Recalculate everything now. Only needed after changes the browser does not report. */
    refresh(): void {
        this.items.forEach((item) => {
            item.target = null;
        });
        this.applyOptions();
        this.update();
    }

    /** Remove the hints and every listener. The instance can be shown again. */
    destroy(): void {
        this.hide();
    }

    private store() {
        const { id = 'default', persist } = this.options;
        return createProgressStore({ id: `hints:${id}`, persist: persist || false, steps: [] });
    }

    private idOf(index: number): string {
        return this.options.hints[index]?.id || String(index);
    }

    private find(hint: number | string): Item | undefined {
        return this.items.filter((item) => item.index === hint || item.id === hint)[0];
    }

    private text(key: keyof HintsTexts): string {
        const { locale = 'en', texts } = this.options;
        const defaults = TEXTS[locale.split(/[-_]/)[0]] || TEXTS.en;
        return texts?.[key] || defaults[key === 'label' ? 0 : 1];
    }

    private createItem(hint: Hint, index: number): Item {
        const button = document.createElement('button');
        const item: Item = { hint, index, id: this.idOf(index), button, point: null, off: false, target: null, clips: [] };
        button.type = 'button';
        button.className = 'guidemefast-hint';
        button.style.display = 'none';
        button.setAttribute('aria-haspopup', 'dialog');
        button.setAttribute('aria-expanded', 'false');
        button.setAttribute('aria-label', [this.text('label'), hint.title].filter(Boolean).join(': '));
        button.addEventListener('click', () => {
            if (item === this.active) {
                this.close();
            } else {
                this.open(index);
                this.popover?.focus({ preventScroll: true });
            }
        });
        button.addEventListener('focus', () => this.reveal(item));
        this.root?.appendChild(button);
        return item;
    }

    private applyOptions(): void {
        const { root } = this;
        if (!root) {
            return;
        }
        const { theme = 'light', className, cssVariables, zIndex = 9000, locale = 'en', dir } = this.options;
        const pageDir = document.documentElement.dir || document.body.dir;
        root.className = ['guidemefast-hints', `guidemefast-theme-${theme}`, className].filter(Boolean).join(' ');
        root.dir = dir && dir !== 'auto' ? dir : pageDir || (isRtlLocale(locale) ? 'rtl' : 'ltr');
        root.style.zIndex = String(zIndex);
        applyStyles(root, cssVariables);
    }

    private renderPopover(item: Item): void {
        const { title, content, action } = item.hint;
        const popover = (this.popover = document.createElement('div'));
        const id = `gmf-hint-${++counter}`;
        const button = (name: string, primary: boolean, label: string): string =>
            `<button type="button" class="guidemefast-hint-btn${primary ? ' guidemefast-hint-primary' : ''}" data-gmf-hint="${name}">${escapeHtml(label)}</button>`;

        popover.className = 'guidemefast-hint-popover';
        popover.tabIndex = -1;
        popover.setAttribute('role', 'dialog');
        popover.setAttribute(title ? 'aria-labelledby' : 'aria-label', title ? id : this.text('label'));
        popover.innerHTML = [
            title ? `<h3 class="guidemefast-hint-title" id="${id}">${escapeHtml(title)}</h3>` : '',
            `<div class="guidemefast-hint-body">${content}</div>`,
            '<div class="guidemefast-hint-actions">',
            button('dismiss', !action, this.text('gotIt')),
            action ? button('action', true, action.label) : '',
            '</div><div class="guidemefast-hint-arrow" aria-hidden="true"></div>',
        ].join('');

        popover.addEventListener('click', (event) => {
            const control = (event.target as Element).closest('[data-gmf-hint]');
            if (!control) {
                return;
            }
            if (control.getAttribute('data-gmf-hint') === 'dismiss') {
                this.dismiss(item.index);
            } else {
                this.close();
                action?.onClick();
            }
        });
        popover.addEventListener('focusout', ({ relatedTarget }) => {
            if (relatedTarget && !this.root?.contains(relatedTarget as Node)) {
                this.closePopover(false);
            }
        });

        // Right after its beacon, so that Tab moves from one to the other.
        item.button.insertAdjacentElement('afterend', popover);
        this.sizes?.observe(popover);
    }

    private closePopover(returnFocus: boolean): void {
        const { popover, active } = this;
        if (!popover || !active) {
            return;
        }
        // Cleared first: moving the focus triggers `focusout`.
        this.popover = this.active = null;
        active.button.setAttribute('aria-expanded', 'false');
        if (returnFocus && popover.contains(document.activeElement)) {
            active.button.focus({ preventScroll: true });
        }
        this.sizes?.unobserve(popover);
        popover.remove();
    }

    /** Scroll the target into view when its beacon cannot be seen. */
    private reveal(item: Item): void {
        if (item.off) {
            item.target?.scrollIntoView({
                behavior: prefersReducedMotion() ? 'auto' : 'smooth',
                block: 'center',
                inline: 'nearest',
            });
        }
    }

    private listen(on: boolean): void {
        const method = on ? 'addEventListener' : 'removeEventListener';
        // Capture: scroll events of nested containers do not bubble.
        WATCHED_EVENTS.forEach((name) => window[method](name, this.schedule, { capture: true, passive: true }));
        window.visualViewport?.[method]('resize', this.schedule);
        document[method]('pointerdown', this.handlePointer, true);
        document[method]('pointerup', this.handlePointer, true);
        document[method]('keydown', this.handleKey);
    }

    private handlePointer(event: Event): void {
        // Touch closes on release, which does not happen when the finger scrolls the page.
        const touch = (event as PointerEvent).pointerType === 'touch';
        if (touch === (event.type === 'pointerup') && !this.root?.contains(event.target as Node)) {
            this.closePopover(false);
        }
    }

    private handleKey(event: Event): void {
        if ((event as KeyboardEvent).key === 'Escape' && !event.defaultPrevented && this.active) {
            event.preventDefault();
            this.close();
        }
    }

    private schedule(): void {
        if (!this.frame) {
            this.frame = requestAnimationFrame(() => {
                this.frame = 0;
                this.update();
            });
        }
    }

    private measure(item: Item, viewport: { width: number; height: number }, rtl: boolean): void {
        const { hint } = item;
        const usable = this.dismissed.indexOf(item.id) === -1 && (!hint.showIf || hint.showIf());
        const target = usable ? resolveTarget(hint.target) : null;
        if (!target || !isVisible(target) || getComputedStyle(target).visibility === 'hidden') {
            item.point = null;
            return;
        }
        if (target !== item.target) {
            item.target = target;
            item.clips = clippingAncestors(target);
        }

        const rect = target.getBoundingClientRect();
        const position = hint.position || 'top-right';
        const along = (start: string, end: string): number =>
            position.indexOf(start) !== -1 ? 0 : position.indexOf(end) !== -1 ? 1 : 0.5;
        const ratio = along('left', 'right');
        const x = nudge(rect.left + rect.width * (rtl ? 1 - ratio : ratio), viewport.width);
        const y = nudge(rect.top + rect.height * along('top', 'bottom'), viewport.height);

        item.point = { x, y };
        item.off =
            x < 0 ||
            y < 0 ||
            x > viewport.width ||
            y > viewport.height ||
            item.clips.some((clip) => {
                const box = clip.getBoundingClientRect();
                return (
                    x < box.left - RADIUS || x > box.right + RADIUS || y < box.top - RADIUS || y > box.bottom + RADIUS
                );
            });
    }

    private update(): void {
        const { root } = this;
        if (!root) {
            return;
        }
        const viewport = getViewport();
        const rtl = root.dir === 'rtl';
        // Read everything before writing, to avoid repeated layouts.
        this.items.forEach((item) => this.measure(item, viewport, rtl));
        if (this.active && !this.active.point) {
            this.closePopover(false);
        }

        this.items.forEach(({ button, point, off }) => {
            setStyle(button, 'display', point ? '' : 'none');
            button.classList.toggle('guidemefast-hint-off', off);
            if (point) {
                setStyle(button, 'left', px(point.x - RADIUS));
                setStyle(button, 'top', px(point.y - RADIUS));
            }
        });
        this.placePopover(viewport, rtl);
    }

    private placePopover(viewport: { width: number; height: number }, rtl: boolean): void {
        const { active, popover } = this;
        if (!active?.point || !popover) {
            return;
        }
        const { x, y } = active.point;
        const { placement: preferred, position = 'top' } = active.hint;
        const { top, left, placement, arrowOffset } = computePosition({
            target: { top: y - RADIUS, left: x - RADIUS, width: RADIUS * 2, height: RADIUS * 2 },
            tooltip: { width: popover.offsetWidth, height: popover.offsetHeight },
            viewport,
            // Away from the target, so that the popover does not cover it.
            placement: preferred || (position.indexOf('top') === 0 ? 'top' : 'bottom'),
            gap: 8,
            rtl,
        });
        setStyle(popover, 'left', px(left));
        setStyle(popover, 'top', px(top));
        popover.classList.toggle('guidemefast-hint-off', active.off);
        popover.setAttribute('data-placement', placement);

        const arrow = popover.lastElementChild as HTMLElement;
        const horizontal = placement === 'top' || placement === 'bottom';
        const offset = arrowOffset === null ? '' : px(arrowOffset);
        setStyle(arrow, 'left', horizontal ? offset : '');
        setStyle(arrow, 'top', horizontal ? '' : offset);
    }
}

export default GuideMeFastHints;
