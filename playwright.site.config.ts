import { defineConfig, devices } from '@playwright/test';

const PORT = 4323;

/**
 * The live site: site/ (the Blood project's build, scripts/sync-site.sh) as the
 * container serves it. The tests add the production Content-Security-Policy from
 * deploy/Caddyfile themselves. WebGL 2 runs on SwiftShader, so CI needs no GPU.
 */
export default defineConfig({
  testDir: 'tests/site',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: `python3 -m http.server ${PORT} --bind 127.0.0.1 --directory site`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    stderr: 'ignore', // python's request log
    timeout: 30_000,
  },
});
