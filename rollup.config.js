import { readFileSync } from 'node:fs';
import resolve from '@rollup/plugin-node-resolve';
import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';
import { dts } from 'rollup-plugin-dts';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const banner = `/*! GuideMeFast v${pkg.version} | MIT License | ${pkg.homepage} */`;

/** Strip comments and collapse whitespace: good enough for our hand-written stylesheet. */
const minifyCss = (css) =>
    css
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\s+/g, ' ')
        .replace(/\s*([{}:;,>])\s*/g, '$1')
        .replace(/;}/g, '}')
        .replace(/([\s:,(])0\.(\d)/g, '$1.$2')
        .trim();

/** `import css from './styles.css'` → the minified stylesheet as a string (CDN builds and the builder). */
const cssAsString = () => ({
    name: 'css-as-string',
    transform(code, id) {
        if (id.endsWith('.css')) {
            return { code: `export default ${JSON.stringify(minifyCss(code))};`, map: { mappings: '' } };
        }
        return null;
    },
});

/** Replace the `__VERSION__` constant with the package version. */
const defineVersion = () => ({
    name: 'define-version',
    transform(code) {
        if (code.indexOf('__VERSION__') === -1) {
            return null;
        }
        return { code: code.replace(/__VERSION__/g, JSON.stringify(pkg.version)), map: null };
    },
});

/** Ship the stylesheets next to the bundles: readable and minified. */
const emitStyles = () => ({
    name: 'emit-styles',
    generateBundle() {
        ['styles', 'hints', 'checklist'].forEach((name) => {
            const css = readFileSync(new URL(`./src/${name}.css`, import.meta.url), 'utf8');
            this.emitFile({ type: 'asset', fileName: `${name}.css`, source: css });
            this.emitFile({ type: 'asset', fileName: `${name}.min.css`, source: `${banner}\n${minifyCss(css)}\n` });
        });
    },
});

/**
 * Names of the engine classes' `private` members, shortened in the CDN bundle. Nothing
 * outside the classes can refer to them; names that are also public are left alone.
 */
const privateNames = () => {
    const read = (file) => readFileSync(new URL(`./src/core/${file}`, import.meta.url), 'utf8');
    const publicTypes = read('types.ts');
    const sources = ['tour.ts', 'ai.ts', 'keyboard.ts'].map(read).join('\n');
    const names = [...sources.matchAll(/^ {4}private (?:readonly |async )*(\w+)/gm)].map((match) => match[1]);
    const safe = names.filter((name) => /[A-Z]/.test(name) && !new RegExp(`\\b${name}\\b`).test(publicTypes));
    return new RegExp(`^(${safe.join('|')})$`);
};

/** React entry points use hooks: mark them as client modules for React Server Components. */
const entryBanner = (chunk) =>
    chunk.isEntry && (chunk.name === 'index' || chunk.name === 'material-ui') ? `'use client';\n${banner}` : banner;

const external = (id) =>
    /^(react|react-dom|vue|svelte|playwright-core|@angular\/|@mui\/|@emotion\/)/.test(id) || id === 'react/jsx-runtime';

const onwarn = (warning, warn) => {
    if (warning.code === 'MODULE_LEVEL_DIRECTIVE') {
        return;
    }
    warn(warning);
};

const ts = () =>
    typescript({
        tsconfig: './tsconfig.build.json',
        outputToFilesystem: false,
    });

const input = {
    index: 'src/index.ts',
    vanilla: 'src/vanilla.ts',
    'material-ui': 'src/material-ui.tsx',
    hints: 'src/hints.ts',
    checklist: 'src/checklist.ts',
    analytics: 'src/analytics.ts',
    vue: 'src/vue.ts',
    svelte: 'src/svelte.ts',
    angular: 'src/angular.ts',
    testing: 'src/testing.ts',
    builder: 'src/builder.ts',
};

export default [
    // npm: ES modules and CommonJS. Shared code lands in one chunk so every
    // entry point uses the very same engine instance.
    {
        input,
        external,
        onwarn,
        plugins: [cssAsString(), resolve(), ts(), emitStyles()],
        output: [
            {
                dir: 'dist',
                format: 'es',
                entryFileNames: '[name].esm.js',
                chunkFileNames: 'shared/[name]-[hash].esm.js',
                sourcemap: true,
                banner: entryBanner,
            },
            {
                dir: 'dist',
                format: 'cjs',
                entryFileNames: '[name].cjs',
                chunkFileNames: 'shared/[name]-[hash].cjs',
                exports: 'named',
                sourcemap: true,
                banner: entryBanner,
            },
        ],
    },

    // CDN: one self-contained, minified script that injects its own styles.
    {
        input: 'src/cdn.ts',
        onwarn,
        plugins: [cssAsString(), resolve(), ts(), defineVersion()],
        output: {
            file: 'dist/guidemefast.min.js',
            format: 'iife',
            name: 'GuideMeFast',
            exports: 'default',
            sourcemap: true,
            banner,
            plugins: [terser({ ecma: 2019, compress: { passes: 3 }, mangle: { properties: { regex: privateNames() } }, format: { comments: /^!/ } })],
        },
    },

    // CDN add-ons, loaded next to (not instead of) guidemefast.min.js.
    ...[
        ['extras', 'GuideMeFastExtras'],
        ['builder', 'GuideMeFastBuilder'],
    ].map(([name, global]) => ({
        input: `src/cdn-${name}.ts`,
        onwarn,
        plugins: [cssAsString(), resolve(), ts()],
        output: {
            file: `dist/guidemefast-${name}.min.js`,
            format: 'iife',
            name: global,
            exports: 'named',
            sourcemap: true,
            banner,
            plugins: [terser({ ecma: 2019, compress: { passes: 3 }, format: { comments: /^!/ } })],
        },
    })),

    // Type declarations, one bundle per entry point.
    ...Object.keys(input).map((name) => ({
        input: input[name],
        external: (id) => external(id) || id.endsWith('.css'),
        plugins: [dts({ tsconfig: './tsconfig.build.json' })],
        output: { file: `dist/${name}.d.ts`, format: 'es' },
    })),
];
