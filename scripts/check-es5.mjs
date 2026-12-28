/**
 * Check that the legacy bundle can run in Internet Explorer 11, as far as that is
 * possible without the browser: `node scripts/check-es5.mjs [files…]` (after a build).
 *
 * - every script parses as ECMAScript 5 (inline scripts of .html files too),
 * - no call to newer built-in methods that nobody polyfills,
 * - every CSS declaration IE 11 ignores has a replacement.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';
import { missingFallbacks } from './legacy-css.mjs';

const root = new URL('../', import.meta.url);
const files = process.argv.length > 2
    ? process.argv.slice(2)
    : ['dist/guidemefast.legacy.min.js', 'examples/legacy.html'].map((file) => fileURLToPath(new URL(file, root)));

/** Missing in IE 11 and not covered by src/legacy/polyfills.ts. */
const MISSING_METHODS = new Set([
    'after', 'append', 'at', 'before', 'codePointAt', 'copyWithin', 'endsWith', 'entries', 'fill', 'find',
    'findIndex', 'flat', 'flatMap', 'fromEntries', 'getOwnPropertyDescriptors', 'includes', 'matchAll', 'normalize',
    'padEnd', 'padStart', 'prepend', 'remove', 'repeat', 'replaceAll', 'replaceWith', 'scrollTo', 'startsWith',
    'toggleAttribute', 'trimEnd', 'trimStart', 'values',
]);
const MISSING_STATICS = { Array: ['from', 'of'], Object: ['entries', 'values', 'fromEntries'] };

/** `classList.remove()` and `window.scrollTo(x, y)` do exist. */
const isKnownGood = (object, name) =>
    (name === 'remove' && object.type === 'MemberExpression' && object.property.name === 'classList') ||
    (name === 'scrollTo' && object.type === 'Identifier' && object.name === 'window');

function walk(node, visit) {
    if (!node || typeof node !== 'object') {
        return;
    }
    if (Array.isArray(node)) {
        node.forEach((child) => walk(child, visit));
        return;
    }
    if (typeof node.type === 'string') {
        visit(node);
    }
    Object.keys(node).forEach((key) => walk(node[key], visit));
}

function check(code) {
    const problems = [];
    let ast;
    try {
        ast = parse(code, { ecmaVersion: 5 });
    } catch (error) {
        return [`not valid ES5: ${error.message}`];
    }
    walk(ast, (node) => {
        if (node.type === 'Literal' && typeof node.value === 'string' && node.value.includes('.guidemefast-overlay{')) {
            missingFallbacks(node.value).forEach((text) => problems.push(`no IE 11 fallback: ${text}`));
        }
        if (node.type !== 'CallExpression' || node.callee.type !== 'MemberExpression' || node.callee.computed) {
            return;
        }
        const { object, property } = node.callee;
        const isStatic = object.type === 'Identifier' && (MISSING_STATICS[object.name] || []).includes(property.name);
        if (isStatic || (MISSING_METHODS.has(property.name) && !isKnownGood(object, property.name))) {
            problems.push(`IE 11 has no ${property.name}(): …${code.slice(Math.max(0, node.start - 20), node.end).slice(0, 90)}…`);
        }
    });
    return problems;
}

let failed = false;
for (const file of files) {
    const source = readFileSync(file, 'utf8');
    const scripts = file.endsWith('.html')
        ? [...source.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1])
        : [source];
    const problems = scripts.flatMap(check);
    if (problems.length) {
        failed = true;
        console.error(`✖ ${file}\n${problems.map((problem) => `  ${problem}`).join('\n')}`);
    } else {
        console.log(`✔ ${file} is ES5 and has the fallbacks Internet Explorer 11 needs.`);
    }
}
process.exit(failed ? 1 : 0);
