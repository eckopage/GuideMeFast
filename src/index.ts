/**
 * Main entry point: the tour engine plus React bindings.
 *
 * - Vanilla JS without React: `guidemefast/vanilla`
 * - Material-UI components:   `guidemefast/material-ui`
 * - Default styles:           `guidemefast/styles.css`
 */
export * from './core';
export { GuideMeFast, useGuideMeFast, useEnhancedGuideMeFast } from './react';
export type { GuideMeFastProps, UseGuideMeFastResult, UseEnhancedGuideMeFastResult } from './react';
export { EnhancedGuideMeFast as GuideMeFastVanilla } from './core';
export { GuideMeFast as default } from './react';
