import { readFileSync } from 'node:fs';

/** Every design on the site, in the switch's order (site/designs.json). */
export const DESIGNS: { slug: string; path: string; name: string; summary: string }[] = JSON.parse(
  readFileSync('site/designs.json', 'utf8'),
);
/** Where a design is served: / for the scaffold, /<path>/ for the others. */
export const urlOf = (design: { path: string }) => (design.path ? `/${design.path}/` : '/');
import { test as base, type Page } from '@playwright/test';

/**
 * Every test gets a browser of its own, launched for it and killed after it. A
 * design busy drawing in software WebGL (CI has no GPU) can wedge its browser: a
 * shared one then fails the tests after it, and even closing it politely can
 * outlast the time limit. So each test's browser is a process of its own, killed
 * outright when the test ends.
 */
export const test = base.extend({
  page: async ({ playwright, browserName, launchOptions, baseURL, viewport }, use) => {
    const server = await playwright[browserName].launchServer(launchOptions);
    try {
      const browser = await playwright[browserName].connect(server.wsEndpoint());
      // A context of its own (axe needs one), in a browser of its own.
      const context = await browser.newContext({ baseURL, viewport });
      await use(await context.newPage());
    } finally {
      await server.kill();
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
