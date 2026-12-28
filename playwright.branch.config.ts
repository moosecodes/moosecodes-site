import { defineConfig, devices } from '@playwright/test';

const PORT = 4324;
const SITE_DIR = process.env.SITE_DIR ?? 'site';

/**
 * The check a branch deploy runs (.github/workflows/deploy-branch.yml): any built
 * site in SITE_DIR, under the production Content-Security-Policy. The organism's own,
 * stricter tests are tests/site/.
 */
export default defineConfig({
  testDir: 'tests/branch',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: `python3 -m http.server ${PORT} --bind 127.0.0.1 --directory "${SITE_DIR}"`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    timeout: 30_000,
    stderr: 'ignore', // python's request log
  },
});
