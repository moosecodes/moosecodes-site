import { readFileSync } from 'node:fs';
import { test as base, type Page } from '@playwright/test';

/**
 * Every test gets a browser of its own, launched for it and killed after it. A
 * design busy drawing in software WebGL (CI has no GPU) can wedge its browser, and
 * a shared one then fails the tests after it; this way it only fails its own.
 */
export const test = base.extend({
  page: async ({ playwright, browserName, launchOptions, baseURL, viewport }, use) => {
    const browser = await playwright[browserName].launch(launchOptions);
    // A context of its own (axe needs one), in a browser of its own.
    const context = await browser.newContext({ baseURL, viewport });
    const page = await context.newPage();
    try {
      await use(page);
    } finally {
      await browser.close();
    }
  },
});
export { expect } from '@playwright/test';

/** The Content-Security-Policy the production container sends (from deploy/Caddyfile). */
export function productionCsp(): string {
  const caddyfile = readFileSync('deploy/Caddyfile', 'utf8');
  const match = caddyfile.match(/Content-Security-Policy "([^"]+)"/);
  if (!match) throw new Error('No Content-Security-Policy in deploy/Caddyfile');
  return match[1];
}

/**
 * Opens the page with every response under the production policy, and returns the
 * list it fills with CSP violations, console errors and uncaught exceptions.
 */
export async function openWithProductionCsp(page: Page, path = '/'): Promise<string[]> {
  const csp = productionCsp();
  const problems: string[] = [];
  await page.route('**/*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': csp } });
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(msg.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('crash', () => problems.push('the page crashed'));
  await page.goto(path);
  return problems;
}
