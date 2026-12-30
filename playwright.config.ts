import { defineConfig, devices } from '@playwright/test';

const PORT = 4323;

/**
 * The built site, dist/ (./build.sh), served as files. The tests add the production
 * Content-Security-Policy from deploy/Caddyfile themselves. WebGL 2 runs on
 * SwiftShader, so CI needs no GPU.
 *
 * tests/site.spec.ts: the page and its contact form. tests/organism.spec.ts: the design's own.
 */
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  // One at a time in CI: a design animating in software WebGL on a 2-core runner
  // starves a second test's browser (contexts then fail to open in time).
  workers: process.env.CI ? 1 : undefined,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
    screenshot: 'only-on-failure',
  },
  webServer: {
    // A static server with a deeper connection queue than python's http.server,
    // which reset connections under the tests' parallel load.
    command: `python3 tests/serve.py ${PORT} dist`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
