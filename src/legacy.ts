/**
 * Opt-in CDN build for Internet Explorer 11 (`dist/guidemefast.legacy.min.js`):
 * the same `window.GuideMeFast` as `cdn.ts`, compiled to ES5. The order matters:
 * `cdn.ts` may start declarative tours as soon as it is evaluated.
 */
import './legacy/polyfills';
import './legacy/engine';

export { default } from './cdn';
