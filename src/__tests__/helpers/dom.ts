/** Give an element a fake layout box (jsdom does not compute layout). */
export function setRect(element: Element, rect: { top: number; left: number; width: number; height: number }): void {
    element.getBoundingClientRect = () =>
        ({
            ...rect,
            x: rect.left,
            y: rect.top,
            right: rect.left + rect.width,
            bottom: rect.top + rect.height,
            toJSON: () => rect,
        }) as DOMRect;
}

/** Wait for pending promises and one animation frame. */
export async function flush(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
}

export function addTarget(id: string, rect = { top: 300, left: 400, width: 120, height: 40 }): HTMLElement {
    const el = document.createElement('button');
    el.id = id;
    el.textContent = id;
    document.body.appendChild(el);
    setRect(el, rect);
    return el;
}

export const tooltip = (): HTMLElement => document.querySelector('.guidemefast-tooltip') as HTMLElement;

export const button = (action: string): HTMLButtonElement | null =>
    document.querySelector(`[data-gmf-action="${action}"]`);

export function press(key: string, init: KeyboardEventInit = {}, target: EventTarget = document.activeElement || document.body): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
}
