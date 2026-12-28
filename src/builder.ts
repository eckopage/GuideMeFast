/**
 * Visual tour builder: `import { openBuilder } from 'guidemefast/builder'`.
 * A development tool: load it on demand, not in every visitor's bundle.
 */
import { createBuilder } from './builder/open';
import type { BuilderOptions, TourBuilder } from './builder/open';
import { EnhancedGuideMeFast } from './core/tour';

export type { BuilderOptions, TourBuilder };
export type { ExportFormat } from './builder/export';
export { getSelector } from './builder/selector';

/** Open the builder on top of the page. An open one is closed first. */
export function openBuilder(options: BuilderOptions = {}): TourBuilder {
    return createBuilder(options, () => EnhancedGuideMeFast);
}
