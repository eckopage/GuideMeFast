/**
 * Framework-free entry point: `import GuideMeFast from 'guidemefast/vanilla'`.
 * Has no dependency on React or Material-UI.
 */
import { EnhancedGuideMeFast } from './core';

export * from './core';
export { EnhancedGuideMeFast as GuideMeFast };
export default EnhancedGuideMeFast;
