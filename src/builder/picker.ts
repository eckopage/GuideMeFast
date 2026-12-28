import { getSelector } from './selector';
import { button, h, iconButton } from './ui';

/** What people mean when they point at the icon or label inside a control. */
const CONTROLS = 'button,a[href],summary,[role="button"],[role="tab"],[role="menuitem"]';

export interface Outline {
    show(element: Element, label?: string): void;
    hide(): void;
}

/** A frame drawn over an element of the page, with an optional label. */
export function createOutline(root: ShadowRoot): Outline {
    const label = h('span', { class: 'outline-label' });
    const box = h('div', { class: 'outline', 'aria-hidden': 'true', hidden: true }, label);
    root.appendChild(box);
    return {
        show(element, text = '') {
            const { top, left, width, height } = element.getBoundingClientRect();
            box.hidden = false;
            box.style.transform = `translate(${left}px, ${top}px)`;
            box.style.width = `${width}px`;
            box.style.height = `${height}px`;
            label.textContent = text;
            label.hidden = !text;
            // Above the element, or inside it at the top of the window; never past the edges.
            label.style.top = top < 28 ? `${Math.max(4, 4 - top)}px` : '-28px';
            label.style.left = '0';
            const overflow = left + label.offsetWidth - document.documentElement.clientWidth + 4;
            label.style.left = `${Math.max(4 - left, Math.min(0, -overflow))}px`;
        },
        hide() {
            box.hidden = true;
        },
    };
}

/** Nearest ancestor (below the page itself) that scrolls. */
function findScroller(element: Element | null): Element | null {
    for (let el = element; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(el);
        const scrolls = (overflow: string): boolean => /auto|scroll/.test(overflow);
        if (
            (scrolls(overflowY) && el.scrollHeight > el.clientHeight) ||
            (scrolls(overflowX) && el.scrollWidth > el.clientWidth)
        ) {
            return el;
        }
    }
    return null;
}

/**
 * Let the user point at an element. A transparent shield covers the page, so that it
 * never sees the click and disabled controls can be picked too. Returns a function that
 * stops; `done` gets `null` when the user cancels.
 */
export function startPicker(
    root: ShadowRoot,
    outline: Outline,
    message: string,
    done: (element: Element | null) => void,
): () => void {
    let current: Element | null = null;
    /** Inner elements left behind with Arrow Up, for Arrow Down. */
    let inner: Element[] = [];
    let touch: Touch | null = null;

    const elementAt = (x: number, y: number): Element | null =>
        document.elementsFromPoint(x, y).find((element) => element !== root.host) || null;

    const highlight = (element: Element | null): void => {
        if (element !== current) {
            current = element;
            draw();
        }
    };
    const draw = (): void => {
        if (current) {
            outline.show(current, getSelector(current));
        } else {
            outline.hide();
        }
    };
    const point = (event: MouseEvent): void => {
        const element = elementAt(event.clientX, event.clientY);
        const svg = element && element.closest('svg');
        const wanted = element && (element.closest(CONTROLS) || svg || element);
        if (wanted !== current) {
            inner = element && wanted !== element ? [element] : [];
        }
        highlight(wanted);
    };
    const scroll = (x: number, y: number, dx: number, dy: number, event: Event): void => {
        const scroller = findScroller(elementAt(x, y));
        // The browser scrolls the page itself; it cannot know about areas below the shield.
        if (scroller) {
            event.preventDefault();
            scroller.scrollLeft += dx;
            scroller.scrollTop += dy;
        }
    };

    const shield = h('div', {
        class: 'shield',
        mousemove: point,
        mouseleave: () => highlight(null),
        // Keep the focus where it is: menus often close on blur.
        mousedown: (event: Event) => event.preventDefault(),
        click: (event: MouseEvent) => {
            // Arrow Up may have chosen a parent of what is under the pointer.
            if (!current || !contains(current, event)) {
                point(event);
            }
            finish(current);
        },
        wheel: (event: WheelEvent) => {
            const unit = event.deltaMode === 1 ? 16 : 1;
            scroll(event.clientX, event.clientY, event.deltaX * unit, event.deltaY * unit, event);
        },
        touchstart: (event: TouchEvent) => {
            touch = event.touches[0];
        },
        touchmove: (event: TouchEvent) => {
            const next = event.touches[0];
            if (touch && event.touches.length === 1) {
                scroll(next.clientX, next.clientY, touch.clientX - next.clientX, touch.clientY - next.clientY, event);
            }
            touch = next;
        },
    });
    const contains = (element: Element, event: MouseEvent): boolean => {
        const { top, left, right, bottom } = element.getBoundingClientRect();
        return event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom;
    };

    const bar = h(
        'div',
        { class: 'bar', role: 'group', 'aria-label': 'Pick an element', tabindex: -1 },
        h('p', { role: 'status' }, message, h('small', {}, 'Esc cancels, arrow up selects the parent')),
        iconButton('side', 'Move this bar', () => bar.classList.toggle('bar-top')),
        button('Cancel', 'secondary', () => finish(null)),
    );

    const handleKey = (event: KeyboardEvent): void => {
        const { key } = event;
        const onButton = !!root.activeElement && root.activeElement !== bar;
        if (key === 'Escape') {
            finish(null);
        } else if (key === 'ArrowUp' && current && current.parentElement) {
            inner.push(current);
            highlight(current.parentElement);
        } else if (key === 'ArrowDown' && inner.length) {
            highlight(inner.pop() as Element);
        } else if (key === 'Enter' && current && !onButton) {
            finish(current);
        } else {
            return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
    };

    const stop = (): void => {
        window.removeEventListener('keydown', handleKey, true);
        window.removeEventListener('scroll', draw, true);
        window.removeEventListener('resize', draw);
        shield.remove();
        bar.remove();
        outline.hide();
    };
    const finish = (element: Element | null): void => {
        stop();
        done(element);
    };

    window.addEventListener('keydown', handleKey, true);
    window.addEventListener('scroll', draw, true);
    window.addEventListener('resize', draw);
    root.append(shield, bar);
    bar.focus({ preventScroll: true });
    return stop;
}
