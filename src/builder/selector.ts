/** Attributes teams add on purpose, best first. */
const TEST_ATTRIBUTES = ['data-tour', 'data-testid', 'data-test', 'data-cy'];

const FORM_CONTROLS = /^(input|select|textarea|button)$/;

/** Ids and classes numbered or hashed by libraries: they change between renders or releases. */
const GENERATED = [
    /[:«»[\]/()!%,&*]/, // React's `:r1:` and `«r1»`, Tailwind's `hover:x` and `w-1/2`
    /^_r_/,
    /\d{4}/,
    /^(css|sc|svelte|emotion|jss|styled|makeStyles|withStyles)[-_\d]/,
    /^(radix|headlessui|mui|react|cdk|mat|ng|yui|chakra|mantine|rc)[-_].*\d/,
    /^ember\d/,
];

/** Classes that describe a state or a style, not the element. */
const NOT_MEANINGFUL = [
    /^.{1,2}$/,
    /^(is|has|js|ng|v)-/,
    /^(active|selected|open|opened|closed|current|disabled|enabled|focus|focused|hover|visible|hidden|show|shown|loading|checked)$/,
    /^(flex|grid|block|inline|inline-\w+|relative|absolute|fixed|sticky|static|container|row|col|truncate|uppercase|underline)$/,
    /^-?[a-z]+(-[a-z]+)*-(\d[\w.]*|px|auto|full|none|xs|sm|md|lg|xl|screen|min|max|fit|center|between|start|end|bold|medium|semibold)$/,
];

/** `3xY2z` and `bdVaJa` look random, `step12` and `mainTitle` do not. */
const isHash = (part: string): boolean =>
    part.length > 4 && (/\d[a-z]/i.test(part) || (part.match(/[a-z][A-Z]/g) || []).length * 3 >= part.length);

const isStable = (name: string): boolean =>
    !!name && !GENERATED.some((pattern) => pattern.test(name)) && !name.split(/[-_]+/).some(isHash);

const isMeaningful = (name: string): boolean =>
    isStable(name) && !NOT_MEANINGFUL.some((pattern) => pattern.test(name));

const attribute = (name: string, value: string): string => `[${name}="${value.replace(/["\\]/g, '\\$&')}"]`;

/** Number of elements a selector matches, or `-1` when it is not valid CSS. */
export function countMatches(selector: string): number {
    try {
        return document.querySelectorAll(selector).length;
    } catch {
        return -1;
    }
}

const isUniqueFor =
    (element: Element) =>
        (selector: string): boolean =>
            countMatches(selector) === 1 && document.querySelector(selector) === element;

/** Selectors that may identify the element on their own, best first. */
function candidates(element: Element): string[] {
    const tag = CSS.escape(element.localName);
    const result: string[] = [];
    const add = (prefix: string, name: string, usable: (value: string) => boolean): void => {
        const value = element.getAttribute(name);
        // Line breaks would need escaping that nobody can read.
        if (value && !/[\n\r\f]/.test(value) && usable(value)) {
            result.push(prefix + attribute(name, value));
        }
    };

    TEST_ATTRIBUTES.forEach((name) => add('', name, () => true));
    if (isStable(element.id)) {
        result.push(`#${CSS.escape(element.id)}`);
    }
    if (FORM_CONTROLS.test(element.localName)) {
        add(tag, 'name', isStable);
        add(tag, 'aria-label', () => true);
    }
    const classes = Array.from(element.classList)
        .filter(isMeaningful)
        .map((name) => `.${CSS.escape(name)}`);
    result.push(...classes);
    if (classes.length > 1) {
        result.push(classes.slice(0, 3).join(''));
    }
    return result;
}

/** `li:nth-of-type(3)`, or just `li` without siblings of the same type. */
function segment(element: Element): string {
    const tag = CSS.escape(element.localName);
    const { parentElement } = element;
    const siblings = parentElement
        ? Array.from(parentElement.children).filter((child) => child.localName === element.localName)
        : [];
    return siblings.length > 1 ? `${tag}:nth-of-type(${siblings.indexOf(element) + 1})` : tag;
}

/**
 * A short CSS selector that matches only this element and is likely to survive
 * the next release: test attributes, stable ids, form names, meaningful classes,
 * then a path from the nearest ancestor that has one of these.
 */
export function getSelector(element: Element): string {
    let target = element;
    // Selectors do not reach into shadow trees: point at the component instead.
    for (let root = target.getRootNode() as ShadowRoot; root.host; root = target.getRootNode() as ShadowRoot) {
        target = root.host;
    }

    if (target === document.documentElement || target === document.body) {
        return target.localName;
    }
    const own = candidates(target);
    const direct = own.find(isUniqueFor(target));
    if (direct) {
        return direct;
    }

    let path = segment(target);
    for (let parent = target.parentElement; parent; parent = parent.parentElement) {
        const anchor = parent === document.body ? 'body' : candidates(parent).find(isUniqueFor(parent));
        if (anchor) {
            const short = [...own, CSS.escape(target.localName)].map((selector) => `${anchor} ${selector}`);
            return short.find(isUniqueFor(target)) || `${anchor} > ${path}`;
        }
        path = `${segment(parent)} > ${path}`;
    }
    return path;
}
