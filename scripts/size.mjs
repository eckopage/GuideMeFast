/**
 * Report bundle sizes and enforce the gzip budgets of the CDN files, first of
 * all the "under 15 KB" promise for the all-in-one bundle (JavaScript + CSS).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
/** KB, gzipped. */
const LIMITS = {
    'guidemefast.min.js': 15,
    'guidemefast-extras.min.js': 11,
    'guidemefast-builder.min.js': 15,
    'guidemefast.legacy.min.js': 22,
};

const files = [
    ...Object.keys(LIMITS),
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
    if (gz > LIMITS[file] * 1024) {
        failed = true;
        console.error(`\n✖ ${file} is ${kb(gz)} gzipped, over its budget of ${LIMITS[file]} KB.`);
    }
}

if (failed) {
    process.exit(1);
}
console.log(`\n✔ Every CDN file is within its gzip budget.`);
