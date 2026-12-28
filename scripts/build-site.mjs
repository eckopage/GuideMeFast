/**
 * Build the website into site-dist/: `npm run build && node scripts/build-site.mjs`.
 *
 * Pages come from site/pages, the documentation from docs/*.md and README.md. Every
 * URL is relative, so the result works under any path. Dead links are reported;
 * `--strict` turns them into an error.
 */
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { Marked } from 'marked';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const site = join(root, 'site');
const out = join(root, 'site-dist');
const read = (...path) => readFileSync(join(...path), 'utf8');
const pkg = JSON.parse(read(root, 'package.json'));

const SITE_URL = 'https://eckopage.github.io/GuideMeFast/';
const REPO = 'https://github.com/eckopage/GuideMeFast';

const warnings = [];
const warn = (message) => warnings.push(message);

if (!existsSync(join(root, 'dist/guidemefast.min.js'))) {
    console.error('dist/ is missing: run `npm run build` first.');
    process.exit(1);
}

// ------------------------------------------------------------------
// Highlighting
// ------------------------------------------------------------------

const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const token = (type, text) => (type ? `<span class="t-${type}">${escapeHtml(text)}</span>` : escapeHtml(text));

/** Each rule: token class (`c`omment, `s`tring, `k`eyword, `n`umber, `t`ag) and pattern. */
const KEYWORDS =
    'as|async|await|break|case|catch|class|const|continue|default|delete|do|else|export|extends|false|finally|for|from|function|if|import|in|instanceof|interface|let|new|null|of|return|static|switch|this|throw|true|try|type|typeof|undefined|var|void|while';
const SCRIPT = [
    ['c', /\/\/[^\n]*|\/\*[\s\S]*?\*\//],
    ['s', /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/],
    ['t', /(?<=<\/?)[A-Za-z][\w.]*(?=[\s/>])|@\w+/],
    ['k', new RegExp(`(?<![\\w$.-])(?:${KEYWORDS})(?![\\w$:-])`)],
    ['n', /(?<![\w$#.-])\d[\d_.]*(?![\w$])/],
];
const LANGUAGES = {
    script: SCRIPT,
    css: [
        ['c', /\/\*[\s\S]*?\*\//],
        ['s', /'[^'\n]*'|"[^"\n]*"/],
        ['k', /@[\w-]+|--[\w-]+/],
        ['n', /#[\da-fA-F]{3,8}\b|(?<![\w-])-?\d[\d.]*(?:%|[a-z]+)?/],
    ],
    shell: [
        ['c', /(?<=^|\s)#[^\n]*/],
        ['s', /'[^']*'|"[^"]*"/],
        ['k', /(?<=^|\n)(?:npm|npx|yarn|pnpm|node)(?=\s)/],
    ],
    markup: [
        ['c', /<!--[\s\S]*?-->/],
        ['t', /<\/?[A-Za-z][\w.-]*|\/?>/],
        ['s', /(?<==)(?:"[^"]*"|'[^']*')/],
    ],
};
const ALIASES = {
    js: 'script', jsx: 'script', ts: 'script', tsx: 'script', json: 'script', javascript: 'script', typescript: 'script', mjs: 'script',
    css: 'css', bash: 'shell', sh: 'shell', html: 'markup', vue: 'markup', svelte: 'markup',
};

const tokenize = (code, rules) => {
    const pattern = new RegExp(rules.map(([, rule]) => `(${rule.source})`).join('|'), 'g');
    let html = '';
    let last = 0;
    for (const match of code.matchAll(pattern)) {
        const rule = rules[match.slice(1).findIndex((group) => group !== undefined)];
        html += token(null, code.slice(last, match.index)) + token(rule[0], match[0]);
        last = match.index + match[0].length;
    }
    return html + token(null, code.slice(last));
};

const highlight = (code, lang) => {
    const language = ALIASES[lang];
    if (language !== 'markup') {
        return language ? tokenize(code, LANGUAGES[language]) : escapeHtml(code);
    }
    // The contents of <script> and <style> have their own rules.
    return code
        .split(/(<(script|style)\b[^>]*>[\s\S]*?<\/\2>)/)
        .filter((_, index) => index % 3 !== 2)
        .map((part) => {
            const [, open, tag, inner, close] = part.match(/^(<(script|style)\b[^>]*>)([\s\S]*)(<\/\2>)$/) || [];
            return open
                ? tokenize(open, LANGUAGES.markup) + tokenize(inner, LANGUAGES[tag === 'style' ? 'css' : 'script']) + tokenize(close, LANGUAGES.markup)
                : tokenize(part, LANGUAGES.markup);
        })
        .join('');
};

const codeBlock = (code, lang) => {
    const text = code.replace(/\s+$/, '');
    // Focusable, so that wide code can be scrolled with the keyboard.
    return `<div class="code"><pre tabindex="0"><code>${highlight(text, lang)}</code></pre></div>\n`;
};

// ------------------------------------------------------------------
// Templates
// ------------------------------------------------------------------

const layout = read(site, 'templates/layout.html');
const fill = (template, values) =>
    template.replace(/\{\{(\w+)\}\}/g, (_, name) => {
        if (!(name in values)) {
            throw new Error(`Unknown placeholder {{${name}}}`);
        }
        return values[name];
    });

const pages = [];
const save = (path, html) => {
    mkdirSync(dirname(join(out, path)), { recursive: true });
    writeFileSync(join(out, path), html);
};

const renderPage = (path, { title, description, css, js, bodyClass = '', body, nav }) => {
    const depth = path.split('/').length - 1;
    const base = '../'.repeat(depth);
    const list = (names) => (names ? names.split(',').map((name) => name.trim()) : []);
    const link = (href, label, current) => `<a href="${base}${href}"${current ? ' aria-current="page"' : ''}>${label}</a>`;
    const url = SITE_URL + path.replace(/(^|\/)index\.html$/, '$1');

    pages.push(url);
    save(
        path,
        fill(layout, {
            title: escapeHtml(title),
            description: escapeHtml(description),
            canonical: url,
            siteUrl: SITE_URL,
            repo: REPO,
            version: pkg.version,
            root: base,
            bodyClass,
            body,
            head: list(css).map((name) => `<link rel="stylesheet" href="${base}css/${name}.css">`).join('\n    '),
            scripts: list(js).map((name) => `<script src="${base}js/${name}.js"></script>`).join('\n'),
            nav: [
                link('docs/index.html', 'Docs', nav === 'docs'),
                link('playground.html', 'Playground', path === 'playground.html'),
                existsSync(join(root, 'docs/comparison.md')) ? link('docs/comparison.html', 'Comparison', nav === 'comparison') : '',
                `<a href="${REPO}">GitHub</a>`,
            ].join('\n            '),
        }),
    );
};

// ------------------------------------------------------------------
// Assets
// ------------------------------------------------------------------

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'js/vendor'), { recursive: true });
['css', 'js', 'assets'].forEach((folder) => cpSync(join(site, folder), join(out, folder), { recursive: true }));
copyFileSync(join(root, 'public/banner.png'), join(out, 'assets/banner.png'));
// GitHub Pages: serve the files as they are.
writeFileSync(join(out, '.nojekyll'), '');

const BUNDLES = [
    ['guidemefast.min.js', 'Tours, with styles'],
    ['guidemefast-extras.min.js', 'Hints and checklist'],
    ['guidemefast-builder.min.js', 'Visual builder, for development'],
];
const sizes = [];
BUNDLES.forEach(([file, label]) => {
    const source = join(root, 'dist', file);
    if (!existsSync(source)) {
        return;
    }
    const code = readFileSync(source, 'utf8');
    // The source maps are not published with the site.
    writeFileSync(join(out, 'js/vendor', file), code.replace(/\n?\/\/# sourceMappingURL=.*\s*$/, '\n'));
    const bytes = gzipSync(code, { level: 9 }).length;
    // An empty stub is not worth mentioning.
    if (bytes > 1024) {
        sizes.push({ label, bytes });
    }
});
const largest = Math.max(...sizes.map(({ bytes }) => bytes));
const sizeList = `<ul class="sizes">${sizes
    .map(({ label, bytes }) => `<li><span>${label} <b>${(bytes / 1024).toFixed(1)} KB</b></span><i style="width:${Math.round((bytes / largest) * 100)}%"></i></li>`)
    .join('')}</ul>`;

// ------------------------------------------------------------------
// Playground presets
// ------------------------------------------------------------------

const PRESET_ORDER = ['basic', 'interactive', 'branching', 'hints', 'checklist', 'template', 'theming', 'rtl'];
const presets = {};
for (const name of PRESET_ORDER) {
    const file = join(site, 'presets', `${name}.js`);
    const { default: preset } = await import(pathToFileURL(file).href);
    // Visitors get the source as written: with comments and functions.
    const [, code] = readFileSync(file, 'utf8').match(/\n {4}config: (\{[\s\S]*\}),\n\};\s*$/);
    presets[name] = { label: preset.label, addon: preset.addon, code: code.replace(/\n {4}/g, '\n') };
}
writeFileSync(join(out, 'js/presets.js'), `window.PLAYGROUND_PRESETS = ${JSON.stringify(presets)};\n`);

// ------------------------------------------------------------------
// Documentation
// ------------------------------------------------------------------

/** Order of the sidebar. Files that are not listed end up under “More”. */
const SECTIONS = [
    ['Guides', ['README', 'tours', 'hints', 'checklist', 'builder', 'analytics', 'testing']],
    ['Frameworks', ['react', 'material-ui', 'vue', 'svelte', 'angular']],
    ['Reference', ['reference', 'browser-support']],
    ['Choosing and switching', ['comparison', 'migrating-from-introjs', 'migrating-from-shepherd']],
];

const docsDir = join(root, 'docs');
const sources = new Map(
    (existsSync(docsDir) ? readdirSync(docsDir) : [])
        .filter((file) => file.endsWith('.md'))
        .map((file) => [basename(file, '.md'), read(docsDir, file)]),
);

/** The parts of the main README that describe the API, without badges and project chores. */
const reference = read(root, 'README.md');
const from = reference.indexOf('\n## Installation');
const to = reference.indexOf('\n## Development');
sources.set('reference', `# API reference\n${reference.slice(Math.max(0, from), to === -1 ? undefined : to)}`);

const known = SECTIONS.flatMap(([, names]) => names);
const sections = [...SECTIONS, ['More', [...sources.keys()].filter((name) => !known.includes(name)).sort()]]
    .map(([label, names]) => [label, names.filter((name) => sources.has(name))])
    .filter(([, names]) => names.length);
const order = sections.flatMap(([, names]) => names);
const pageOf = (name) => (name === 'README' ? 'index.html' : `${name}.html`);

const plain = (html) => html.replace(/<[^>]+>/g, '').trim();
const decode = (html) => html.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&amp;/g, '&');

/** The same ids GitHub generates, so that anchors work in both places. */
const slugger = () => {
    const seen = new Map();
    return (text) => {
        const slug = text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replace(/ /g, '-');
        const count = seen.get(slug) || 0;
        seen.set(slug, count + 1);
        return count ? `${slug}-${count}` : slug;
    };
};

const docs = new Map();
const anchorLinks = [];

/** Rewrite a link of docs/<name>.md: other documents become pages, other files point to GitHub. */
const rewriteLink = (href, name) => {
    if (/^[a-z][a-z\d+.-]*:|^\/\//i.test(href)) {
        return href;
    }
    const [path, hash] = href.split('#');
    const suffix = hash ? `#${hash}` : '';
    if (!path) {
        anchorLinks.push({ name, target: name, hash });
        return href;
    }
    // The reference is the root README, seen from the root.
    const file = relative(root, resolve(name === 'reference' ? root : docsDir, path)).split(sep).join('/');
    const target = file === 'README.md' ? 'reference' : (file.match(/^docs\/([^/]+)\.md$/) || [])[1];
    if (target && sources.has(target)) {
        if (hash) {
            anchorLinks.push({ name, target, hash });
        }
        return pageOf(target) + suffix;
    }
    if (file.startsWith('..') || !existsSync(join(root, file))) {
        warn(`docs/${name}.md: dead link to ${href}`);
    }
    return `${REPO}/blob/main/${file}${suffix}`;
};

const renderDoc = (name, markdown) => {
    const slug = slugger();
    const headings = [];
    const ids = new Set();
    const marked = new Marked({
        renderer: {
            code: ({ text, lang }) => codeBlock(text, (lang || '').split(/\s/)[0]),
            heading({ tokens, depth }) {
                const html = this.parser.parseInline(tokens);
                const id = slug(decode(plain(html)));
                ids.add(id);
                headings.push({ depth, id, text: plain(html) });
                const anchor = depth > 1 ? `<a class="anchor" href="#${id}" aria-label="Link to ${plain(html)}">#</a>` : '';
                return `<h${depth} id="${id}">${html}${anchor}</h${depth}>\n`;
            },
            link({ href, title, tokens }) {
                const label = title ? ` title="${escapeHtml(title)}"` : '';
                return `<a href="${escapeHtml(rewriteLink(href, name))}"${label}>${this.parser.parseInline(tokens)}</a>`;
            },
            table(tableToken) {
                const row = (cells, tag) =>
                    `<tr>${cells.map((cell) => `<${tag}${cell.align ? ` style="text-align:${cell.align}"` : ''}>${this.parser.parseInline(cell.tokens)}</${tag}>`).join('')}</tr>`;
                return `<div class="table" tabindex="0" role="region" aria-label="Table"><table><thead>${row(tableToken.header, 'th')}</thead><tbody>${tableToken.rows.map((cells) => row(cells, 'td')).join('')}</tbody></table></div>\n`;
            },
        },
    });
    const html = marked.parse(markdown);
    if (/<(?:img|script|iframe|link)\b[^>]*(?:src|href)=["']?(?:https?:)?\/\//i.test(html)) {
        warn(`docs/${name}.md: loads something from another server`);
    }
    const title = decode(headings.find(({ depth }) => depth === 1)?.text || name);
    const summary = plain((html.match(/<p>([\s\S]*?)<\/p>/) || ['', title])[1]).replace(/\s+/g, ' ');
    docs.set(name, { html, headings, ids, title, description: decode(summary).slice(0, 180) });
};

sources.forEach((markdown, name) => renderDoc(name, markdown));
anchorLinks.forEach(({ name, target, hash }) => {
    if (!docs.get(target).ids.has(hash)) {
        warn(`docs/${name}.md: no heading #${hash} in ${target === 'reference' ? 'README' : `docs/${target}`}.md`);
    }
});

/** Runs right after the sidebar: folded on small screens, always open next to the text. */
const foldSidebar = `(function (d, m) { (m.onchange = function () { d.open = !m.matches; })(); })(document.currentScript.previousElementSibling, matchMedia('(max-width: 860px)'));`;

const shortTitle = (name) => escapeHtml(name === 'README' ? 'Overview' : docs.get(name).title);

order.forEach((name, index) => {
    const { html, headings, title, description } = docs.get(name);
    const sidebar = sections
        .map(
            ([label, names]) =>
                `<h2>${label}</h2><ul>${names
                    .map((item) => `<li><a href="${pageOf(item)}"${item === name ? ' aria-current="page"' : ''}>${shortTitle(item)}</a></li>`)
                    .join('')}</ul>`,
        )
        .join('');
    const toc = headings.filter(({ depth }) => depth === 2);
    const pager = [
        [order[index - 1], 'Previous'],
        [order[index + 1], 'Next'],
    ].map(([other, label]) => (other ? `<a href="${pageOf(other)}">${label}: ${shortTitle(other)}</a>` : '<span></span>'));
    const source = name === 'reference' ? 'README.md' : `docs/${name}.md`;

    renderPage(`docs/${pageOf(name)}`, {
        title: `${title}: GuideMeFast`,
        description,
        bodyClass: 'page-docs',
        nav: name === 'comparison' ? 'comparison' : 'docs',
        body: `<div class="docs">
<div class="docs-nav"><details open><summary>All pages</summary><div><nav aria-label="Documentation">${sidebar}</nav></div></details><script>${foldSidebar}</script></div>
<div class="docs-body">
<main id="main" class="prose">
${html}
<div class="docs-foot"><nav class="docs-pager" aria-label="Neighboring pages">${pager.join('')}</nav><p class="small"><a href="${REPO}/blob/main/${source}">Improve this page on GitHub</a></p></div>
</main>
${toc.length > 1 ? `<div class="toc"><nav aria-label="On this page"><h2>On this page</h2><ul>${toc.map(({ id, text }) => `<li><a href="#${id}">${text}</a></li>`).join('')}</ul></nav></div>` : ''}
</div>
</div>`,
    });
});

// ------------------------------------------------------------------
// Pages
// ------------------------------------------------------------------

const app = read(site, 'partials/app.html');
const compareLinks = [
    ['comparison', 'Read the comparison'],
    ['migrating-from-introjs', 'Migrate from Intro.js'],
    ['migrating-from-shepherd', 'Migrate from Shepherd'],
    ['README', 'Start with the documentation'],
]
    .filter(([name]) => docs.has(name))
    .map(([name, label]) => `<li><a href="docs/${pageOf(name)}">${label}</a></li>`)
    .join('');

readdirSync(join(site, 'pages')).forEach((file) => {
    const [, matter, template] = read(site, 'pages', file).match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    const meta = Object.fromEntries(matter.split('\n').map((line) => line.match(/^(\w+): (.*)$/).slice(1)));
    const values = {
        app,
        compareLinks,
        sizes: sizeList,
        coreSize: `${(sizes[0].bytes / 1024).toFixed(1)} KB`,
        siteUrl: SITE_URL,
        title: escapeHtml(meta.title),
        addonScripts: BUNDLES.slice(1)
            .filter(([bundle]) => existsSync(join(out, 'js/vendor', bundle)))
            .map(([bundle]) => `<script src="js/vendor/${bundle}"></script>`)
            .join('\n'),
    };
    const code = [];
    const body = fill(
        template.replace(/^```(\w+)\n([\s\S]*?)^```$/gm, (_, lang, text) => {
            code.push(codeBlock(text, lang));
            return `{{code${code.length - 1}}}`;
        }),
        { ...values, ...Object.fromEntries(code.map((html, index) => [`code${index}`, html])) },
    );
    if (meta.layout === 'none') {
        save(file, body);
    } else {
        renderPage(file, { ...meta, body });
    }
});

writeFileSync(
    join(out, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
        .sort()
        .map((url) => `    <url><loc>${url}</loc></url>`)
        .join('\n')}\n</urlset>\n`,
);

warnings.forEach((message) => console.warn(`! ${message}`));
console.log(`Built ${pages.length} pages into ${relative(process.cwd(), out) || out}/`);
if (warnings.length && process.argv.includes('--strict')) {
    process.exit(1);
}
