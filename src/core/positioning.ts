import type { Rect, TourPlacement } from './types';

export type ResolvedPlacement = 'top' | 'bottom' | 'left' | 'right' | 'center';

export interface PositionInput {
    /** Target rectangle (viewport coordinates), or `null` for a centred step. */
    target: Rect | null;
    tooltip: { width: number; height: number };
    viewport: { width: number; height: number };
    placement?: TourPlacement;
    offset?: { x: number; y: number };
    /** Distance between target and tooltip. */
    gap?: number;
    /** Minimum distance between tooltip and viewport edge. */
    margin?: number;
    /** Keeps the arrow away from the rounded corners. */
    arrowPadding?: number;
    /** When `true`, swap `left` and `right` (right-to-left layouts). */
    rtl?: boolean;
}

export interface PositionResult {
    top: number;
    left: number;
    placement: ResolvedPlacement;
    /** Arrow offset along the tooltip edge (px from the tooltip's left/top), or `null` when hidden. */
    arrowOffset: number | null;
}

const OPPOSITE: Record<'top' | 'bottom' | 'left' | 'right', 'top' | 'bottom' | 'left' | 'right'> = {
    top: 'bottom',
    bottom: 'top',
    left: 'right',
    right: 'left',
};

const clamp = (value: number, min: number, max: number): number =>
    max < min ? min : Math.min(Math.max(value, min), max);

/** Free space on each side of the target. */
function spaceAround(target: Rect, viewport: { width: number; height: number }) {
    return {
        top: target.top,
        bottom: viewport.height - (target.top + target.height),
        left: target.left,
        right: viewport.width - (target.left + target.width),
    };
}

function fits(
    side: 'top' | 'bottom' | 'left' | 'right',
    space: ReturnType<typeof spaceAround>,
    tooltip: { width: number; height: number },
    gap: number,
    margin: number,
): boolean {
    const needed = side === 'top' || side === 'bottom' ? tooltip.height : tooltip.width;
    return space[side] >= needed + gap + margin;
}

/**
 * Pick the side to render on. The preferred side wins when it fits, then its
 * opposite, then whichever side has the most room. If nothing fits (tiny
 * screens), the tooltip is centred in the viewport.
 */
export function resolvePlacement(input: PositionInput): ResolvedPlacement {
    const { target, tooltip, viewport, gap = 14, margin = 8, rtl = false } = input;
    let preferred = input.placement || 'auto';

    if (!target || preferred === 'center') {
        return 'center';
    }

    if (rtl && (preferred === 'left' || preferred === 'right')) {
        preferred = OPPOSITE[preferred];
    }

    const space = spaceAround(target, viewport);
    const order: Array<'top' | 'bottom' | 'left' | 'right'> =
        preferred === 'auto'
            ? (['bottom', 'top', 'right', 'left'] as const).slice().sort((a, b) => space[b] - space[a])
            : [preferred, OPPOSITE[preferred], ...(['bottom', 'top', 'right', 'left'] as const)];

    for (const side of order) {
        if (fits(side, space, tooltip, gap, margin)) {
            return side;
        }
    }

    return 'center';
}

/** Compute the tooltip position, clamped to the viewport, and where its arrow should sit. */
export function computePosition(input: PositionInput): PositionResult {
    const {
        target,
        tooltip,
        viewport,
        offset = { x: 0, y: 0 },
        gap = 14,
        margin = 8,
        arrowPadding = 18,
    } = input;

    const placement = resolvePlacement(input);

    if (!target || placement === 'center') {
        return {
            top: Math.max(margin, (viewport.height - tooltip.height) / 2),
            left: Math.max(margin, (viewport.width - tooltip.width) / 2),
            placement: 'center',
            arrowOffset: null,
        };
    }

    const targetCenterX = target.left + target.width / 2;
    const targetCenterY = target.top + target.height / 2;
    let top: number;
    let left: number;

    switch (placement) {
        case 'top':
            top = target.top - tooltip.height - gap;
            left = targetCenterX - tooltip.width / 2;
            break;
        case 'bottom':
            top = target.top + target.height + gap;
            left = targetCenterX - tooltip.width / 2;
            break;
        case 'left':
            top = targetCenterY - tooltip.height / 2;
            left = target.left - tooltip.width - gap;
            break;
        case 'right':
        default:
            top = targetCenterY - tooltip.height / 2;
            left = target.left + target.width + gap;
            break;
    }

    top = clamp(top + offset.y, margin, viewport.height - tooltip.height - margin);
    left = clamp(left + offset.x, margin, viewport.width - tooltip.width - margin);

    const horizontal = placement === 'top' || placement === 'bottom';
    const size = horizontal ? tooltip.width : tooltip.height;
    const raw = horizontal ? targetCenterX - left : targetCenterY - top;
    const arrowOffset = clamp(raw, arrowPadding, size - arrowPadding);

    return { top, left, placement, arrowOffset };
}

/** Whether a rectangle is completely visible in the viewport. */
export function isRectInViewport(rect: Rect, viewport: { width: number; height: number }): boolean {
    return (
        rect.top >= 0 &&
        rect.left >= 0 &&
        rect.top + rect.height <= viewport.height &&
        rect.left + rect.width <= viewport.width
    );
}
