/**
 * `Promise`, `Map` and `URL` for browsers without them. The legacy build imports
 * them into every module that mentions the globals (see rollup.config.js), so these
 * partial versions never become visible to the page or fool its feature tests.
 */

type Settle = (value?: unknown) => void;
type Executor = (resolve: Settle, reject: Settle) => void;
type Callback = ((value: never) => unknown) | null | undefined;

/** Run a callback after the current script: a microtask, unlike `setTimeout`. */
const defer: (callback: () => void) => void = (() => {
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') {
        return (callback: () => void) => {
            setTimeout(callback, 0);
        };
    }
    let queue: Array<() => void> = [];
    let tick = 0;
    const node = document.createTextNode('');
    new MutationObserver(() => {
        const current = queue;
        queue = [];
        current.forEach((callback) => callback());
    }).observe(node, { characterData: true });
    return (callback: () => void) => {
        queue.push(callback);
        node.data = String(++tick);
    };
})();

/** Promises/A+ core plus the statics and methods the engine and tour authors use. */
export class PromisePonyfill {
    private state: 'pending' | 'fulfilled' | 'rejected' = 'pending';
    private result: unknown;
    private reactions: Array<() => void> = [];
    private handled = false;

    constructor(executor: Executor) {
        this.run(executor);
    }

    static resolve(value?: unknown): PromisePonyfill {
        return value instanceof PromisePonyfill ? value : new PromisePonyfill((resolve) => resolve(value));
    }

    static reject(reason?: unknown): PromisePonyfill {
        return new PromisePonyfill((_resolve, reject) => reject(reason));
    }

    static all(values: unknown[]): PromisePonyfill {
        return new PromisePonyfill((resolve, reject) => {
            const results: unknown[] = [];
            let left = values.length;
            if (!left) {
                resolve(results);
            }
            values.forEach((value, index) => {
                PromisePonyfill.resolve(value).then((result: unknown) => {
                    results[index] = result;
                    if (--left === 0) {
                        resolve(results);
                    }
                }, reject);
            });
        });
    }

    then(onFulfilled?: Callback, onRejected?: Callback): PromisePonyfill {
        this.handled = true;
        return new PromisePonyfill((resolve, reject) => {
            const react = (): void => {
                const fulfilled = this.state === 'fulfilled';
                const callback = fulfilled ? onFulfilled : onRejected;
                if (typeof callback !== 'function') {
                    (fulfilled ? resolve : reject)(this.result);
                    return;
                }
                let value: unknown;
                try {
                    value = callback(this.result as never);
                } catch (error) {
                    reject(error);
                    return;
                }
                resolve(value);
            };
            if (this.state === 'pending') {
                this.reactions.push(react);
            } else {
                defer(react);
            }
        });
    }

    catch(onRejected?: Callback): PromisePonyfill {
        return this.then(null, onRejected);
    }

    finally(callback: () => unknown): PromisePonyfill {
        return this.then(
            (value: unknown) => PromisePonyfill.resolve(callback()).then(() => value),
            (reason: unknown) =>
                PromisePonyfill.resolve(callback()).then(() => {
                    throw reason;
                }),
        );
    }

    /** Only the first call of either callback counts. */
    private run(executor: Executor): void {
        let done = false;
        const once =
            (settle: Settle): Settle =>
            (value) => {
                if (!done) {
                    done = true;
                    settle(value);
                }
            };
        const reject = once((reason) => this.settle('rejected', reason));
        try {
            executor(
                once((value) => this.adopt(value)),
                reject,
            );
        } catch (error) {
            reject(error);
        }
    }

    private adopt(value: unknown): void {
        if (value === this) {
            this.settle('rejected', new TypeError('A promise cannot resolve to itself'));
            return;
        }
        let then: unknown;
        try {
            then = value && /^(object|function)$/.test(typeof value) && (value as { then?: unknown }).then;
        } catch (error) {
            this.settle('rejected', error);
            return;
        }
        if (typeof then === 'function') {
            defer(() => this.run((resolve, reject) => (then as Executor).call(value, resolve, reject)));
        } else {
            this.settle('fulfilled', value);
        }
    }

    private settle(state: 'fulfilled' | 'rejected', result: unknown): void {
        this.state = state;
        this.result = result;
        this.reactions.forEach(defer);
        this.reactions = [];
        if (state === 'rejected') {
            setTimeout(() => {
                if (!this.handled) {
                    // eslint-disable-next-line no-console
                    console.error('[GuideMeFast] Unhandled promise rejection:', result);
                }
            }, 0);
        }
    }
}

/** The part of `Map` the engine uses. */
export class MapPonyfill<K, V> {
    private keys: K[] = [];
    private values: V[] = [];

    has(key: K): boolean {
        return this.keys.indexOf(key) !== -1;
    }

    get(key: K): V | undefined {
        return this.values[this.keys.indexOf(key)];
    }

    set(key: K, value: V): this {
        const index = this.keys.indexOf(key);
        if (index === -1) {
            this.keys.push(key);
            this.values.push(value);
        } else {
            this.values[index] = value;
        }
        return this;
    }

    clear(): void {
        this.keys = [];
        this.values = [];
    }
}

const DEFAULT_PORTS: Record<string, string> = { 'http:': ':80', 'https:': ':443' };

/** Scheme, authority, path, query and hash (RFC 3986, appendix B). */
const URL_PARTS = /^([a-z][a-z\d+.-]*:)?(\/\/[^/?#]*)?([^?#]*)(\?[^#]*)?(#[\s\S]*)?$/i;

const removeDots = (path: string): string => {
    const output: string[] = [];
    const segments = path.split('/');
    segments.forEach((segment, index) => {
        const last = index === segments.length - 1;
        if (segment === '..') {
            if (output.length > 1) {
                output.pop();
            }
        } else if (segment !== '.') {
            output.push(segment);
        }
        if (last && (segment === '..' || segment === '.')) {
            output.push('');
        }
    });
    return output.join('/');
};

/** Resolves http(s) URLs and exposes the members `core/navigation.ts` compares. */
export class UrlPonyfill {
    readonly href: string;
    readonly origin: string;
    readonly pathname: string;
    readonly search: string;
    readonly hash: string;

    constructor(url: string, base = '') {
        const part = (value: string): string[] =>
            (URL_PARTS.exec(value.trim()) || []).slice(1).map((match) => match || '');
        const own = part(url);
        const from = part(base);
        const [scheme, authority] = own;
        let [, , path, search] = own;

        if (!scheme && !authority) {
            if (!path) {
                path = from[2];
                search = search || from[3];
            } else if (path.charAt(0) !== '/') {
                path = from[2].replace(/[^/]*$/, '') + path;
            }
        }
        const protocol = (scheme || from[0]).toLowerCase();
        const host = (scheme || authority ? authority : from[1]).toLowerCase();
        const port = DEFAULT_PORTS[protocol];

        this.origin =
            protocol + (port && host.slice(-port.length) === port ? host.slice(0, -port.length) : host);
        // Like `location.href` in IE: the path is percent-encoded, the query is not.
        this.pathname = removeDots(path.charAt(0) === '/' ? path : `/${path}`).replace(/[^\x21-\x7e]+/g, encodeURIComponent);
        this.search = search === '?' ? '' : search;
        this.hash = own[4] === '#' ? '' : own[4];
        this.href = this.origin + this.pathname + search + own[4];
    }
}

/** IE has a `URL` object for blobs that is not a constructor. */
const hasUrl = (): boolean => {
    try {
        return new URL('/b', 'http://a.com/').href === 'http://a.com/b';
    } catch {
        return false;
    }
};

export const LocalPromise = typeof Promise === 'function' ? Promise : PromisePonyfill;
export const LocalMap = typeof Map === 'function' ? Map : MapPonyfill;
export const LocalURL = hasUrl() ? URL : UrlPonyfill;
