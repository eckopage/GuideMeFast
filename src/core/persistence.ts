import type { PersistConfig, SavedTourState, TourConfig, TourStorage } from './types';

/** Reads and writes the saved progress of one tour. Never throws: storage may be blocked or full. */
export interface ProgressStore {
    once: boolean;
    read(): SavedTourState | null;
    write(state: SavedTourState): void;
    clear(): void;
}

/** `null` when the tour does not save its progress. */
export function createProgressStore(config: TourConfig): ProgressStore | null {
    const multiPage = config.steps.some((step) => step.url);
    const persist = config.persist ?? multiPage;
    if (!persist) {
        return null;
    }

    const options: PersistConfig = persist === true ? {} : persist;
    const key = options.key || `guidemefast:${config.id || 'tour'}`;
    const { version } = options;

    const access = <T>(action: (storage: TourStorage) => T): T | null => {
        try {
            // Reading `window.localStorage` itself throws when storage is blocked.
            return action(options.storage || (config.persist ? window.localStorage : window.sessionStorage));
        } catch {
            return null;
        }
    };

    return {
        once: !!options.once,
        read: () =>
            access((storage) => {
                const state = JSON.parse(storage.getItem(key) || 'null') as SavedTourState | null;
                return state && state.version === version ? state : null;
            }),
        write: (state) => {
            access((storage) => storage.setItem(key, JSON.stringify({ ...state, version })));
        },
        clear: () => {
            access((storage) => storage.removeItem(key));
        },
    };
}
