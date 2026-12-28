/**
 * Report bundle sizes and enforce the "under 15 KB gzipped" promise for the
 * all-in-one CDN bundle (JavaScript + inlined CSS).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const LIMIT = 15 * 1024;

const files = [
    'guidemefast.min.js',
    'styles.min.css',
    'index.esm.js',
    'vanilla.esm.js',
    'material-ui.esm.js',
    ...readdirSync(join(dist, 'shared'))
        .filter((f) => f.endsWith('.esm.js'))
        .map((f) => `shared/${f}`),
];

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
let failed = false;

console.log('File'.padEnd(40), 'Raw'.padStart(10), 'Gzip'.padStart(10));
for (const file of files) {
    const buffer = readFileSync(join(dist, file));
    const gz = gzipSync(buffer, { level: 9 }).length;
    console.log(file.padEnd(40), kb(buffer.length).padStart(10), kb(gz).padStart(10));
    if (file === 'guidemefast.min.js' && gz > LIMIT) {
        failed = true;
        console.error(`\n✖ ${file} is ${kb(gz)} gzipped, over the ${kb(LIMIT)} budget.`);
    }
}

if (failed) {
    process.exit(1);
}
console.log(`\n✔ CDN bundle (JS + CSS) is within the ${kb(LIMIT)} gzip budget.`);
