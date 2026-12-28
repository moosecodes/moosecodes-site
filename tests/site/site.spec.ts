/**
 * The live site (site/): it starts under the production Content-Security-Policy,
 * passes axe, and every local file and in-page link it uses exists.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { productionCsp } from '../e2e/helpers';

const csp = productionCsp();

/** Serves every response with the production policy and records violations and errors. */
async function withProductionCsp(page: Page) {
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
  return problems;
}

test('the organism starts under the production policy, with no violations or errors', async ({ page }) => {
  const problems = await withProductionCsp(page);
  await page.goto('/');
  // organism.js writes the particle count once Blood is running.
  await expect(page.locator('#reading')).toContainText('particles', { timeout: 20_000 });
  await expect(page.locator('html')).toHaveClass(/\blive\b/);
  expect(problems).toEqual([]);
});

test('with reduced motion, the finished form is shown without moving', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const problems = await withProductionCsp(page);
  await page.goto('/');
  await expect(page.locator('#reading')).toContainText('placed by Blood', { timeout: 20_000 });
  await expect(page.locator('html')).toHaveClass(/\bformed\b/);
  await expect(page.locator('#replay')).toBeHidden();
  expect(problems).toEqual([]);
});

test('no axe violations (WCAG 2.2 A/AA)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('#reading')).toContainText('placed by Blood', { timeout: 20_000 });
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
});

test('every local file loads, and every in-page link has a target', async ({ page, request }) => {
  await page.goto('/');
  const local = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[href], [src]')]
      .map((el) => el.getAttribute('href') ?? el.getAttribute('src') ?? '')
      .filter((url) => url && !/^(https?:|mailto:|#)/.test(url)),
  );
  for (const url of [...new Set([...local, 'organism.wasm'])]) {
    expect((await request.get(url)).status(), url).toBe(200);
  }
  const anchors = await page.evaluate(() =>
    [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')!.slice(1)),
  );
  for (const id of anchors) expect(await page.locator(`[id="${id}"]`).count(), `#${id}`).toBe(1);
});

test('every external link is https', async ({ page }) => {
  await page.goto('/');
  const external = await page.evaluate(() =>
    [...document.querySelectorAll('a[href^="http"]')].map((a) => a.getAttribute('href')!),
  );
  expect(external.length).toBeGreaterThan(0);
  for (const url of external) expect(url, url).toMatch(/^https:\/\//);
});
