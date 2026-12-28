import { defineConfig, devices } from '@playwright/test';

const port = process.env.E2E_PORT || '5175';

/** End-to-end tests of the CDN bundle in Chromium (Chrome, Edge, Opera), Firefox and WebKit (Safari). */
export default defineConfig({
    testDir: 'tests/e2e',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? 'github' : 'list',
    use: {
        baseURL: `http://localhost:${port}`,
        trace: 'retain-on-failure',
    },
    webServer: {
        command: 'node scripts/serve.mjs',
        env: { PORT: port },
        url: `http://localhost:${port}/examples/index.html`,
        reuseExistingServer: !process.env.CI,
    },
    projects: [
        { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
        { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
        { name: 'webkit', use: { ...devices['Desktop Safari'] } },
        { name: 'mobile-safari', use: { ...devices['iPhone 13'] } },
        { name: 'mobile-chrome', use: { ...devices['Pixel 7'] } },
        // The browsers people actually install. Opt in, because they must be on the machine.
        ...(process.env.E2E_BRANDED
            ? [
                { name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
                { name: 'edge', use: { ...devices['Desktop Edge'], channel: 'msedge' } },
            ]
            : []),
    ],
});
