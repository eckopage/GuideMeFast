import { isActivatableTarget, isEditableTarget } from './dom';
import type { KeyboardConfig, KeyboardShortcuts } from './types';

/** Minimal surface the keyboard service needs from a tour. */
export interface KeyboardControllable {
    isActive: boolean;
    next(): unknown;
    prev(): unknown;
    skip(): unknown;
    close(reason?: 'escape' | 'close'): unknown;
    complete(): unknown;
    isLastStep(): boolean;
    /** `false` while the step waits for the user to do something else than press Next. */
    canGoNext?(): boolean;
}

export const DEFAULT_SHORTCUTS: KeyboardShortcuts = {
    next: ['arrowright', 'enter', 'space'],
    previous: ['arrowleft'],
    skip: [],
    close: [],
    finish: [],
};

/** Old browser `event.key` values and friendly aliases → canonical names. */
const KEY_ALIASES: Record<string, string> = {
    ' ': 'space',
    spacebar: 'space',
    esc: 'escape',
    right: 'arrowright',
    left: 'arrowleft',
    up: 'arrowup',
    down: 'arrowdown',
    return: 'enter',
    del: 'delete',
    control: 'ctrl',
    cmd: 'meta',
    command: 'meta',
    option: 'alt',
};

const normalizeKey = (key: string): string => {
    const lower = key.toLowerCase();
    return KEY_ALIASES[lower] || lower;
};

/** Normalise a user shortcut such as `Ctrl+Shift+N` to `ctrl+shift+n`. */
export function normalizeShortcut(shortcut: string): string {
    const parts = shortcut.split('+').map((part) => normalizeKey(part.trim()));
    const key = parts.pop() || '';
    const modifiers = ['ctrl', 'alt', 'shift', 'meta'].filter((mod) => parts.indexOf(mod) !== -1);
    return modifiers.concat(key).join('+');
}

/** Build the canonical string for a keyboard event, e.g. `ctrl+enter`. */
export function getKeyString(event: KeyboardEvent): string {
    const parts: string[] = [];
    if (event.ctrlKey) {
        parts.push('ctrl');
    }
    if (event.altKey) {
        parts.push('alt');
    }
    if (event.shiftKey) {
        parts.push('shift');
    }
    if (event.metaKey) {
        parts.push('meta');
    }
    parts.push(normalizeKey(event.key || ''));
    return parts.join('+');
}

export class KeyboardNavigationService {
    private config: KeyboardConfig;
    private tour: KeyboardControllable;
    private attached = false;
    private readonly boundHandler: (event: KeyboardEvent) => void;

    constructor(config: KeyboardConfig, tour: KeyboardControllable) {
        this.config = config;
        this.tour = tour;
        this.boundHandler = (event: KeyboardEvent) => {
            this.handleKeyDown(event);
        };
    }

    get shortcuts(): KeyboardShortcuts {
        const custom = this.config.shortcuts || {};
        const result = { ...DEFAULT_SHORTCUTS };
        (Object.keys(result) as Array<keyof KeyboardShortcuts>).forEach((action) => {
            const list = custom[action] || DEFAULT_SHORTCUTS[action];
            result[action] = list.map(normalizeShortcut);
        });
        return result;
    }

    attach(): void {
        if (!this.config.enabled || this.attached) {
            return;
        }
        document.addEventListener('keydown', this.boundHandler, true);
        this.attached = true;
    }

    detach(): void {
        document.removeEventListener('keydown', this.boundHandler, true);
        this.attached = false;
    }

    /** Returns `true` when the event triggered a tour action. */
    handleKeyDown(event: KeyboardEvent): boolean {
        if (!this.tour.isActive || event.isComposing || isEditableTarget(event.target)) {
            return false;
        }

        const key = getKeyString(event);

        // Let buttons and links keep their native Enter/Space behaviour.
        if ((key === 'enter' || key === 'space') && isActivatableTarget(event.target)) {
            return false;
        }

        const shortcuts = this.shortcuts;
        const mayAdvance = !this.tour.canGoNext || this.tour.canGoNext();
        let handled = true;

        if (!mayAdvance && (shortcuts.next.indexOf(key) !== -1 || shortcuts.finish.indexOf(key) !== -1)) {
            handled = false;
        } else if (shortcuts.finish.indexOf(key) !== -1 && this.tour.isLastStep()) {
            this.tour.complete();
        } else if (shortcuts.next.indexOf(key) !== -1) {
            this.tour.next();
        } else if (shortcuts.previous.indexOf(key) !== -1) {
            this.tour.prev();
        } else if (shortcuts.skip.indexOf(key) !== -1) {
            this.tour.skip();
        } else if (shortcuts.close.indexOf(key) !== -1) {
            this.tour.close(key === 'escape' ? 'escape' : 'close');
        } else {
            handled = false;
        }

        if (handled && this.config.preventDefaults !== false) {
            event.preventDefault();
            event.stopPropagation();
        }

        return handled;
    }
}
