/**
 * Build-time support for the Internet Explorer 11 stylesheet: a tiny CSS parser,
 * the fallback generator, and a model of what IE 11 drops, used by the checks.
 */

const LEGACY = '.guidemefast-legacy';
const ROOT = '.guidemefast-overlay';

/**
 * Parse a stylesheet into `{ selectors, declarations }` and `{ at, children }` nodes.
 * Enough for our own CSS: no semicolons or braces inside values.
 */
export function parseCss(css) {
    const source = css.replace(/\/\*[\s\S]*?\*\//g, '');
    let position = 0;

    const parseBlock = () => {
        const nodes = [];
        while (position < source.length) {
            const open = source.indexOf('{', position);
            const close = source.indexOf('}', position);
            if (open === -1 || (close !== -1 && close < open)) {
                position = close === -1 ? source.length : close + 1;
                break;
            }
            const prelude = source.slice(position, open).replace(/\s+/g, ' ').trim();
            position = open + 1;
            if (prelude.startsWith('@')) {
                nodes.push({ at: prelude, children: parseBlock() });
                continue;
            }
            const end = source.indexOf('}', position);
            const declarations = source
                .slice(position, end)
                .split(';')
                .map((text) => text.replace(/\s+/g, ' ').trim())
                .filter(Boolean)
                .map((text) => {
                    const colon = text.indexOf(':');
                    return [text.slice(0, colon).trim(), text.slice(colon + 1).trim()];
                });
            position = end + 1;
            nodes.push({ selectors: splitList(prelude), declarations });
        }
        return nodes;
    };

    return parseBlock();
}

export const printCss = (nodes) =>
    nodes
        .map((node) =>
            node.at
                ? `${node.at} {\n${printCss(node.children)}}\n`
                : `${node.selectors.join(', ')} {\n${node.declarations.map(([p, v]) => `    ${p}: ${v};\n`).join('')}}\n`,
        )
        .join('');

/** Split at commas outside parentheses. */
function splitList(text) {
    const parts = [''];
    let depth = 0;
    for (const char of text) {
        depth += char === '(' ? 1 : char === ')' ? -1 : 0;
        if (char === ',' && depth === 0) {
            parts.push('');
        } else {
            parts[parts.length - 1] += char;
        }
    }
    return parts.map((part) => part.trim());
}

const customProperties = (node) =>
    Object.fromEntries((node.declarations || []).filter(([property]) => property.startsWith('--')));

/** The declaration IE 11 gets instead: variables filled in, newer values replaced. */
function legacyDeclaration([property, value], variables) {
    let result = value;
    while (result.includes('var(')) {
        result = result.replace(/var\((--[\w-]+)\)/g, (_match, name) => {
            if (variables[name] === undefined) {
                throw new Error(`No value for ${name}`);
            }
            return variables[name];
        });
    }
    // Our `min()` calls list the preferred size first; overrides.css guards the viewport.
    result = result.replace(/^min\((.*)\)$/, (_match, args) => splitList(args)[0]);
    result = result.replace(/\b200vmax\b/g, '5000px');
    result = result.replace(/^calc\((\d+)px \/ -2\)$/, (_match, size) => `${size / -2}px`);
    if (property === 'overflow-wrap') {
        return ['word-wrap', 'break-word'];
    }
    if (property === 'font-weight' && /^\d+$/.test(result)) {
        result = String(Math.round(result / 100) * 100);
    }
    return [property, result];
}

const usesVariables = ([property, value]) => !property.startsWith('--') && value.includes('var(');

/** The theme, legacy and state classes all sit on `.guidemefast-overlay`, so they need no descendant space. */
const scoped = (prefix, selector) => {
    if (selector === ROOT) {
        return prefix;
    }
    const onRoot = /^\.guidemefast-(no-target|animating)\b/.test(selector);
    return `${prefix}${onRoot ? '' : ' '}${selector.replace(/:focus-visible/g, ':focus')}`;
};

/** Rules for the declarations that come out differently with other variables. */
function differences(rules, base, variables, prefix) {
    return rules.flatMap((rule) => {
        const declarations = rule.declarations
            .filter(usesVariables)
            .map((declaration) => {
                const [property, value] = legacyDeclaration(declaration, variables);
                if (value === legacyDeclaration(declaration, base)[1]) {
                    return null;
                }
                // Only the color varies. The shorthand would bring back borders that the arrows remove.
                return property === 'border' ? ['border-color', value.replace(/^\S+ \S+ /, '')] : [property, value];
            })
            .filter(Boolean);
        return declarations.length
            ? [{ selectors: rule.selectors.map((selector) => scoped(prefix, selector)), declarations }]
            : [];
    });
}

/** Turn src/styles.css into a stylesheet that also works in Internet Explorer 11. */
export function buildLegacyCss(css, overrides) {
    const nodes = parseCss(css);
    const styleRules = nodes.filter((node) => node.selectors);
    const base = customProperties(styleRules.find((rule) => rule.selectors.includes(ROOT)));
    const extra = [];

    // Themes. The engine always sets the backdrop opacity from the config, so themes never decide it.
    styleRules.forEach((rule) => {
        const own = customProperties(rule);
        if (!rule.selectors.includes(ROOT) && Object.keys(own).length) {
            const variables = { ...base, ...own, '--gmf-backdrop-opacity': base['--gmf-backdrop-opacity'] };
            extra.push(...differences(styleRules, base, variables, LEGACY + rule.selectors[0]));
        }
    });

    // One unknown pseudo-class makes IE drop the whole rule.
    const focus = styleRules
        .filter((rule) => rule.selectors.some((selector) => selector.includes(':focus-visible')))
        .map((rule) => ({
            selectors: rule.selectors.map((selector) => scoped(LEGACY, selector)),
            declarations: rule.declarations.map((declaration) => legacyDeclaration(declaration, base)),
        }));

    // Variables that depend on the window width.
    nodes
        .filter((node) => node.at && /max-width|min-width/.test(node.at))
        .forEach((node) => {
            const root = node.children.find((rule) => rule.selectors.includes(ROOT));
            const own = root ? customProperties(root) : {};
            if (Object.keys(own).length) {
                extra.push({ at: node.at, children: differences(styleRules, base, { ...base, ...own }, LEGACY) });
            }
        });

    // Browsers use the last declaration they understand, so the fallback goes first.
    const withFallbacks = (list) =>
        list.map((node) =>
            node.at
                ? { at: node.at, children: withFallbacks(node.children) }
                : {
                      selectors: node.selectors,
                      declarations: node.declarations.flatMap((declaration) => {
                          if (declaration[0].startsWith('--')) {
                              return [declaration];
                          }
                          const fallback = legacyDeclaration(declaration, base);
                          return fallback.join() === declaration.join() ? [declaration] : [fallback, declaration];
                      }),
                  },
        );

    return printCss([...withFallbacks(nodes), ...focus, ...extra, ...parseCss(overrides)]);
}

// ----------------------------------------------------------------------
// What Internet Explorer 11 ignores
// ----------------------------------------------------------------------

const UNSUPPORTED_SELECTOR = /:(focus-visible|focus-within|is|where|has|dir)\b/;
const UNSUPPORTED_MEDIA = /prefers-|forced-colors|\b(any-)?(pointer|hover)\b/;
const UNSUPPORTED_PROPERTY =
    /^(--|(margin|padding|border|inset)-(inline|block)|inset$|(row-|column-)?gap$|clip-path$|overflow-wrap$|will-change$|appearance$|user-select$|text-size-adjust$|font-variant-numeric$|(-webkit-)?backdrop-filter$|-webkit-|-moz-|aspect-ratio$|object-fit$|position-)/;
const UNSUPPORTED_VALUE =
    /\b(var|min|max|clamp|env)\(|\b\d*(vmax|dvh|svh|lvh)\b|\b(max|min|fit)-content\b|\b(sticky|anywhere|unset|revert|CanvasText)\b|#[\da-f]{4}\b(?![\da-f])|#[\da-f]{8}\b/i;

export const ieSupports = ([property, value]) =>
    !UNSUPPORTED_PROPERTY.test(property) &&
    !UNSUPPORTED_VALUE.test(value) &&
    !(property === 'font-weight' && /^\d+$/.test(value) && value % 100 !== 0);

/** The stylesheet as IE 11 would keep it. */
export function emulateIe(css) {
    const filter = (nodes) =>
        nodes.flatMap((node) => {
            if (node.at) {
                return UNSUPPORTED_MEDIA.test(node.at) ? [] : [{ at: node.at, children: filter(node.children) }];
            }
            return node.selectors.some((selector) => UNSUPPORTED_SELECTOR.test(selector))
                ? []
                : [{ selectors: node.selectors, declarations: node.declarations.filter(ieSupports) }];
        });
    return printCss(filter(parseCss(css)));
}

/** Purely cosmetic in this stylesheet: fine to lose without a replacement. */
const OPTIONAL =
    /^(will-change|appearance|user-select|text-size-adjust|font-variant-numeric|backdrop-filter|-webkit-.*|-moz-.*)$/;

const EQUIVALENT = {
    'margin-inline-start': ['margin-left'],
    'margin-inline-end': ['margin-right'],
    'overflow-wrap': ['word-wrap'],
};

/** Selectors whose `gap` overrides.css replaces with margins on the children. */
const GAP_REPLACED = ['.guidemefast-header', '.guidemefast-navigation', '.guidemefast-btn'];

/** Declarations IE 11 drops although nothing takes their place. */
export function missingFallbacks(css) {
    const problems = [];
    const nodes = parseCss(css);
    const legacy = {};
    nodes
        .filter((node) => node.selectors)
        .forEach((node) =>
            node.selectors
                .filter((selector) => selector.startsWith(`${LEGACY} `))
                .forEach((selector) => {
                    const key = selector.slice(LEGACY.length + 1);
                    legacy[key] = [...(legacy[key] || []), ...node.declarations.filter(ieSupports).map(([p]) => p)];
                }),
        );

    const visit = (list) =>
        list.forEach((node) => {
            if (node.at) {
                if (!UNSUPPORTED_MEDIA.test(node.at)) {
                    visit(node.children);
                }
                return;
            }
            const dropped = node.selectors.some((selector) => UNSUPPORTED_SELECTOR.test(selector));
            node.declarations.forEach((declaration, index) => {
                const [property] = declaration;
                if (property.startsWith('--') || OPTIONAL.test(property) || (!dropped && ieSupports(declaration))) {
                    return;
                }
                const names = [property, ...(EQUIVALENT[property] || [])];
                const before = dropped ? [] : node.declarations.slice(0, index).filter(ieSupports);
                const covered = node.selectors.every((selector) => {
                    const own = legacy[selector.replace(/:focus-visible/g, ':focus')] || [];
                    return (
                        names.some((name) => own.includes(name)) ||
                        (property === 'gap' && GAP_REPLACED.includes(selector))
                    );
                });
                if (!before.some(([name]) => names.includes(name)) && !covered) {
                    problems.push(`${node.selectors.join(', ')} { ${declaration.join(': ')} }`);
                }
            });
        });
    visit(nodes);
    return problems;
}
