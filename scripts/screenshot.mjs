/**
 * Regenerate the README screenshot: `npm run build && npm run screenshot`.
 */
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';

const port = 5174;
const server = spawn(process.execPath, ['scripts/serve.mjs'], { env: { ...process.env, PORT: String(port) } });
await new Promise((resolve) => server.stdout.once('data', resolve));

const browser = await chromium.launch();
try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 820 }, deviceScaleFactor: 2 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`http://localhost:${port}/examples/index.html?autostart&step=2`);
    await page.locator('.guidemefast-tooltip').waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: 'public/screenshot.png' });
    console.log('Saved public/screenshot.png');
} finally {
    await browser.close();
    server.kill();
}
