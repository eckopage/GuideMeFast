import { computePosition, isRectInViewport, resolvePlacement } from '../positioning';

const viewport = { width: 1280, height: 800 };
const tooltip = { width: 320, height: 180 };
const middle = { top: 380, left: 600, width: 80, height: 40 };

describe('resolvePlacement', () => {
    it('returns center when there is no target', () => {
        expect(resolvePlacement({ target: null, tooltip, viewport })).toBe('center');
    });

    it('honours the preferred side when it fits', () => {
        (['top', 'bottom', 'left', 'right'] as const).forEach((placement) => {
            expect(resolvePlacement({ target: middle, tooltip, viewport, placement })).toBe(placement);
        });
    });

    it('flips to the opposite side when the preferred one has no room', () => {
        const nearTop = { top: 10, left: 600, width: 80, height: 40 };
        expect(resolvePlacement({ target: nearTop, tooltip, viewport, placement: 'top' })).toBe('bottom');
        const nearRight = { top: 380, left: 1200, width: 60, height: 40 };
        expect(resolvePlacement({ target: nearRight, tooltip, viewport, placement: 'right' })).toBe('left');
    });

    it('picks the side with the most room for auto', () => {
        const nearBottom = { top: 700, left: 600, width: 80, height: 40 };
        expect(resolvePlacement({ target: nearBottom, tooltip, viewport, placement: 'auto' })).toBe('top');
    });

    it('swaps left and right in RTL layouts', () => {
        expect(resolvePlacement({ target: middle, tooltip, viewport, placement: 'left', rtl: true })).toBe('right');
    });

    it('falls back to center when the tooltip fits nowhere', () => {
        const huge = { top: 0, left: 0, width: 1280, height: 800 };
        expect(resolvePlacement({ target: huge, tooltip, viewport, placement: 'bottom' })).toBe('center');
    });
});

describe('computePosition', () => {
    it('places the tooltip below the target with a gap', () => {
        const result = computePosition({ target: middle, tooltip, viewport, placement: 'bottom', gap: 10 });
        expect(result.placement).toBe('bottom');
        expect(result.top).toBe(middle.top + middle.height + 10);
        expect(result.left).toBe(middle.left + middle.width / 2 - tooltip.width / 2);
        expect(result.arrowOffset).toBe(tooltip.width / 2);
    });

    it('keeps the tooltip inside the viewport and moves the arrow to the target', () => {
        const nearLeft = { top: 380, left: 4, width: 40, height: 40 };
        const result = computePosition({ target: nearLeft, tooltip, viewport, placement: 'bottom', margin: 8 });
        expect(result.left).toBe(8);
        // Arrow points at the target centre (24px), clamped away from the corner.
        expect(result.arrowOffset).toBe(18);
    });

    it('applies the step offset', () => {
        const base = computePosition({ target: middle, tooltip, viewport, placement: 'bottom' });
        const moved = computePosition({ target: middle, tooltip, viewport, placement: 'bottom', offset: { x: 20, y: 5 } });
        expect(moved.left - base.left).toBe(20);
        expect(moved.top - base.top).toBe(5);
    });

    it('centres modal steps and hides the arrow', () => {
        const result = computePosition({ target: null, tooltip, viewport });
        expect(result).toEqual({ top: 310, left: 480, placement: 'center', arrowOffset: null });
    });

    it('never returns a negative position on tiny screens', () => {
        const result = computePosition({ target: null, tooltip, viewport: { width: 200, height: 100 } });
        expect(result.top).toBeGreaterThanOrEqual(8);
        expect(result.left).toBeGreaterThanOrEqual(8);
    });
});

describe('isRectInViewport', () => {
    it('detects fully visible rectangles', () => {
        expect(isRectInViewport(middle, viewport)).toBe(true);
        expect(isRectInViewport({ ...middle, top: -5 }, viewport)).toBe(false);
        expect(isRectInViewport({ ...middle, top: 790 }, viewport)).toBe(false);
    });
});
