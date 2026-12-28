/**
 * Methods the engine calls that Internet Explorer 11 lacks or implements only in
 * part. Each one is feature-tested: a browser that has it keeps its own version.
 *
 * Only complete, standard behavior is added to shared prototypes. Constructors
 * (`Promise`, `Map`, `URL`) stay private to the bundle, see `ponyfills.ts`.
 */

const define = (owner: object, name: string, value: unknown): void => {
    Object.defineProperty(owner, name, { value, configurable: true, writable: true });
};

const defineMissing = (owner: object, name: string, value: unknown): void => {
    if (!(name in owner)) {
        define(owner, name, value);
    }
};

/** Does a DOM method read this member of its options object? */
function readsOption(call: (options: object) => void, name: string): boolean {
    let read = false;
    const options = Object.defineProperty({}, name, {
        get: () => {
            read = true;
            return undefined;
        },
    });
    try {
        call(options);
    } catch {
        // Only `read` matters.
    }
    return read;
}

function polyfillLanguage(): void {
    defineMissing(Object, 'assign', (target: Record<string, unknown>, ...sources: unknown[]) => {
        sources.forEach((source) => {
            if (source !== null && source !== undefined) {
                Object.keys(source).forEach((key) => {
                    target[key] = (source as Record<string, unknown>)[key];
                });
            }
        });
        return target;
    });
    defineMissing(
        Number,
        'isInteger',
        (value: unknown) => typeof value === 'number' && isFinite(value) && Math.floor(value) === value,
    );
}

function polyfillSelectors(): void {
    const proto = Element.prototype as Element & { msMatchesSelector?: Element['matches'] };
    defineMissing(proto, 'matches', proto.msMatchesSelector || proto.webkitMatchesSelector);
    defineMissing(proto, 'closest', function closest(this: Element, selector: string): Element | null {
        if (this.matches(selector)) {
            return this;
        }
        // `parentElement` does not exist on SVG elements in IE.
        const parent = this.parentNode;
        return parent && parent.nodeType === 1 ? closest.call(parent as Element, selector) : null;
    });
    // IE has it on HTML elements only: not on SVG elements or the document.
    defineMissing(Node.prototype, 'contains', function contains(this: Node, other: Node | null): boolean {
        let node = other;
        while (node && node !== this) {
            node = node.parentNode;
        }
        return !!node;
    });
    defineMissing(NodeList.prototype, 'forEach', Array.prototype.forEach);
}

/** IE ignores the second argument of `classList.toggle()`. */
function repairToggle(): void {
    const probe = document.createElement('i').classList;
    probe.toggle('a', false);
    if (!probe.contains('a')) {
        return;
    }
    const toggle = DOMTokenList.prototype.toggle;
    define(DOMTokenList.prototype, 'toggle', function (this: DOMTokenList, token: string, force?: boolean): boolean {
        if (force === undefined) {
            return toggle.call(this, token);
        }
        this[force ? 'add' : 'remove'](token);
        return !!force;
    });
}

/** IE scrolls to whatever receives focus, `preventScroll` or not. */
function repairFocus(): void {
    if (readsOption((options) => document.createElement('button').focus(options), 'preventScroll')) {
        return;
    }
    const focus = HTMLElement.prototype.focus;
    define(HTMLElement.prototype, 'focus', function (this: HTMLElement, options?: FocusOptions): void {
        if (!options || !options.preventScroll) {
            focus.call(this);
            return;
        }
        const x = window.pageXOffset;
        const y = window.pageYOffset;
        const scrolled: Array<[HTMLElement, number, number]> = [];
        for (let node = this.parentNode; node && node.nodeType === 1; node = node.parentNode) {
            const element = node as HTMLElement;
            scrolled.push([element, element.scrollLeft, element.scrollTop]);
        }
        focus.call(this);
        scrolled.forEach(([element, left, top]) => {
            if (element.scrollLeft !== left || element.scrollTop !== top) {
                element.scrollLeft = left;
                element.scrollTop = top;
            }
        });
        if (window.pageXOffset !== x || window.pageYOffset !== y) {
            window.scrollTo(x, y);
        }
    });
}

/**
 * IE takes an options object for `true` and aligns to the top edge, where sticky
 * headers cover the target. SVG elements have no `scrollIntoView()` at all.
 */
function repairScrollIntoView(): void {
    if (readsOption((options) => document.createElement('i').scrollIntoView(options), 'block')) {
        return;
    }
    const native = HTMLElement.prototype.scrollIntoView as Element['scrollIntoView'] | undefined;
    const scrollIntoView = function (this: Element, options?: boolean | ScrollIntoViewOptions): void {
        if (native && this instanceof HTMLElement) {
            native.call(this, options !== false);
        }
        if (typeof options === 'object' && options.block === 'center') {
            const rect = this.getBoundingClientRect();
            // Taller than the window: show its beginning.
            window.scrollBy(0, rect.top - Math.max(0, (window.innerHeight - rect.height) / 2));
        }
    };
    define(Element.prototype, 'scrollIntoView', scrollIntoView);
    define(HTMLElement.prototype, 'scrollIntoView', scrollIntoView);
}

export function installPolyfills(): void {
    polyfillLanguage();
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        polyfillSelectors();
        repairToggle();
        repairFocus();
        repairScrollIntoView();
    }
}

installPolyfills();
