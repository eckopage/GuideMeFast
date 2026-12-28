/**
 * Tiny static server for the demo: `npm run demo` → http://localhost:5173/examples/
 * Serves the repository root so the demo can load ../dist/, or the folder given
 * as an argument: `node scripts/serve.mjs site-dist`.
 */
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const folder = process.argv[2] || '';
const root = resolve(fileURLToPath(new URL('..', import.meta.url)), folder);
const port = Number(process.env.PORT) || 5173;
const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.map': 'application/json',
    '.json': 'application/json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
};

createServer((req, res) => {
    const url = new URL(req.url || '/', `http://localhost:${port}`);
    let path = normalize(join(root, decodeURIComponent(url.pathname)));
    if (!path.startsWith(root)) {
        res.writeHead(403).end('Forbidden');
        return;
    }
    try {
        if (statSync(path).isDirectory()) {
            path = join(path, 'index.html');
        }
        statSync(path);
    } catch {
        if (url.pathname === '/') {
            res.writeHead(302, { Location: '/examples/' }).end();
            return;
        }
        res.writeHead(404).end('Not found');
        return;
    }
    res.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    createReadStream(path).pipe(res);
}).listen(port, () => {
    console.log(`GuideMeFast → http://localhost:${port}/${folder ? '' : 'examples/'}`);
});
