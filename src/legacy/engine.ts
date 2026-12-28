/**
 * Adapts the engine to browsers without CSS custom properties and `clip-path`.
 * It patches the copy of the class inside the legacy bundle, nothing on the page.
 */
import { EnhancedGuideMeFast } from '../core';
import type { TourConfig } from '../core';

const LEGACY_CLASS = 'guidemefast-legacy';
const STYLE_CLASS = 'guidemefast-legacy-theme';
/** The opacity compiled into the legacy stylesheet. */
const DEFAULT_OPACITY = 0.65;

/** Variables that can still be set at runtime: `[selectors, property]` pairs per variable. */
const THEMEABLE: Record<string, Array<[string[], string]>> = {
    '--gmf-surface': [[['tooltip', 'arrow'], 'background']],
    '--gmf-text': [[['tooltip', 'title', 'btn-secondary'], 'color']],
    '--gmf-text-muted': [[['body', 'close', 'btn-ghost'], 'color']],
    '--gmf-primary': [
        [['progress-bar', 'btn-primary', 'btn-primary:hover:not(:disabled)'], 'background'],
        [['step-counter', 'body a', 'ai-personalize'], 'color'],
    ],
    '--gmf-primary-hover': [[['btn-primary:hover:not(:disabled)'], 'background']],
    '--gmf-primary-contrast': [[['btn-primary'], 'color']],
    '--gmf-radius': [[['tooltip'], 'border-radius']],
    '--gmf-button-radius': [[['btn'], 'border-radius']],
};

const supportsVariables = (): boolean =>
    !!(window.CSS && window.CSS.supports && window.CSS.supports('color', 'var(--a)'));

/** Rules for `cssVariables` and `backdropOpacity`, limited to one tour. */
export function themeRules(config: TourConfig, scope: string): string {
    const variables: Record<string, string> = {};
    Object.keys(config.cssVariables || {}).forEach((name) => {
        const value = String((config.cssVariables as Record<string, string>)[name]);
        // Values land in a stylesheet: keep them from ending the declaration.
        if (!/[{}<;]/.test(value)) {
            variables[name.indexOf('--') === 0 ? name : `--${name}`] = value;
        }
    });

    const rule = (names: string[], property: string, value: string): string =>
        `${names.map((name) => `${scope} .guidemefast-${name}`).join(',')}{${property}:${value}}`;

    const rules: string[] = [];
    Object.keys(THEMEABLE).forEach((name) => {
        if (variables[name]) {
            THEMEABLE[name].forEach(([names, property]) => rules.push(rule(names, property, variables[name])));
        }
    });

    const { backdropOpacity = DEFAULT_OPACITY } = config;
    const color = variables['--gmf-backdrop-color'];
    const ring = variables['--gmf-highlight-ring'];
    if (backdropOpacity !== DEFAULT_OPACITY || color || ring) {
        const dark = config.theme === 'dark';
        const shade = `rgba(${color || (dark ? '2,6,23' : '15,23,42')},${Number(backdropOpacity)})`;
        const line = ring || (dark ? 'rgba(129,140,248,.9)' : 'rgba(255,255,255,.85)');
        rules.push(rule(['highlight'], 'box-shadow', `0 0 0 2px ${line},0 0 0 5000px ${shade}`));
        rules.push(`${scope}.guidemefast-no-target .guidemefast-backdrop{background:${shade}}`);
    }
    return rules.join('');
}

/** Bracket access keeps the private names type-checked; the minifier renames both sides alike. */
export function adaptEngine(): void {
    const engine = EnhancedGuideMeFast.prototype;

    if (!supportsVariables()) {
        const applyRootAttributes = engine['applyRootAttributes'];
        engine['applyRootAttributes'] = function (this: EnhancedGuideMeFast): void {
            applyRootAttributes.call(this);
            const { overlay } = this['elements'];
            if (!overlay) {
                return;
            }
            overlay.classList.add(LEGACY_CLASS);

            let style = overlay.querySelector(`.${STYLE_CLASS}`);
            if (!style) {
                style = document.createElement('style');
                style.className = STYLE_CLASS;
                overlay.appendChild(style);
            }
            const id = overlay.getAttribute('data-guidemefast');
            style.textContent = themeRules(this.config, `.${LEGACY_CLASS}[data-guidemefast="${id}"]`);
        };
    }

    if (!('clipPath' in document.documentElement.style)) {
        const openBackdrop = engine['openBackdrop'];
        engine['openBackdrop'] = function (this: EnhancedGuideMeFast, backdrop, hole): void {
            openBackdrop.call(this, backdrop, hole);
            // IE keeps unknown style properties as plain values, so reading `clipPath`
            // back cannot tell that it has no effect.
            backdrop.style.pointerEvents = hole ? 'none' : '';
        };
    }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    adaptEngine();
}
