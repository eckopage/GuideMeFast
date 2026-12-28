type Child = Node | string | null | false | undefined;
type Props = Record<string, unknown>;

/** Create an element. Functions become listeners, `value`-like props are set as properties. */
export function h<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props: Props = {},
    ...children: Child[]
): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);
    Object.keys(props).forEach((name) => {
        const value = props[name];
        if (typeof value === 'function') {
            element.addEventListener(name, value as EventListener);
        } else if (/^(value|checked|disabled|hidden|readOnly)$/.test(name)) {
            (element as unknown as Props)[name] = value;
        } else if (value !== undefined && value !== null) {
            element.setAttribute(name, String(value));
        }
    });
    children.forEach((child) => {
        if (child) {
            // Strings become text nodes: nothing the user types is parsed as HTML.
            element.append(child);
        }
    });
    return element;
}

const ICONS = {
    up: 'M6 15l6-6 6 6',
    down: 'M6 9l6 6 6-6',
    close: 'M6 6l12 12M18 6L6 18',
    side: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4',
    pick: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 8a4 4 0 100 8 4 4 0 000-8z',
    plus: 'M12 5v14M5 12h14',
    play: 'M8 5l11 7-11 7z',
    warn: 'M12 4L2.5 20h19zM12 10v4M12 17v.01',
};

export type IconName = keyof typeof ICONS;

export function icon(name: IconName): SVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', ICONS[name]);
    svg.appendChild(path);
    return svg;
}

export const button = (label: string, className: string, click: () => void, iconName?: IconName, props?: Props): HTMLButtonElement =>
    h('button', { type: 'button', class: `btn ${className}`, click, ...props }, iconName && icon(iconName), label);

export const iconButton = (name: IconName, label: string, click: () => void, props?: Props): HTMLButtonElement =>
    h('button', { type: 'button', class: 'icon', 'aria-label': label, title: label, click, ...props }, icon(name));

/** A tab list with arrow-key navigation. `select` is expected to render again. */
export function tabs<T extends string>(
    label: string,
    className: string,
    items: Array<[T, string]>,
    selected: T,
    select: (id: T) => void,
): HTMLElement {
    const move = (event: KeyboardEvent): void => {
        const index = items.findIndex(([id]) => id === selected);
        const next = {
            ArrowRight: (index + 1) % items.length,
            ArrowLeft: (index + items.length - 1) % items.length,
            Home: 0,
            End: items.length - 1,
        }[event.key];
        if (next !== undefined) {
            event.preventDefault();
            select(items[next][0]);
        }
    };
    return h(
        'div',
        { role: 'tablist', 'aria-label': label, class: className, keydown: move },
        ...items.map(([id, text]) =>
            h(
                'button',
                {
                    type: 'button',
                    role: 'tab',
                    id: `tab-${id}`,
                    'aria-selected': id === selected,
                    'aria-controls': `${className}-panel`,
                    tabindex: id === selected ? 0 : -1,
                    click: () => select(id),
                },
                text,
            ),
        ),
    );
}

/** Copy the text of a field. On failure it stays selected, ready for Ctrl+C. */
export async function copyField(field: HTMLTextAreaElement): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(field.value);
        return true;
    } catch {
        // No permission, or a page served over plain HTTP.
        field.focus();
        field.setSelectionRange(0, field.value.length);
        try {
            return document.execCommand('copy');
        } catch {
            return false;
        }
    }
}
