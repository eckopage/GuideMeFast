/**
 * CDN build of the builder (`dist/guidemefast-builder.min.js`): exposes
 * `window.GuideMeFastBuilder`. The preview uses `window.GuideMeFast` instead of
 * a second copy of the engine and its styles.
 */
import { createBuilder } from './builder/open';
import type { BuilderOptions, TourBuilder } from './builder/open';
import type { EnhancedGuideMeFast } from './core/tour';

export { getSelector } from './builder/selector';

export function openBuilder(options: BuilderOptions = {}): TourBuilder {
    return createBuilder(
        options,
        () => (window as unknown as { GuideMeFast?: typeof EnhancedGuideMeFast }).GuideMeFast,
    );
}
