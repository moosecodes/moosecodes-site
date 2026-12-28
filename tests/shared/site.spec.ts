/**
 * The checks every branch's site passes, whatever its design: it loads under the
 * production Content-Security-Policy (read from deploy/Caddyfile) with no violations
 * or console errors, with and without reduced motion; it passes axe; and every file
 * and link it uses works. A design's own checks go in tests/design/.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openWithProductionCsp } from '../helpers';

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`loads under the production policy with no violations or errors (motion: ${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    const problems = await openWithProductionCsp(page);
    // Give WebAssembly and WebGL time to start, and anything slower to fail. Only
    // listen: a design busy drawing on CI's software renderer can be slow to answer.
    await page.waitForTimeout(5000);
    expect(problems).toEqual([]);
  });
}

test('the page has a title and a language', async ({ request }) => {
  const html = await (await request.get('/')).text();
  expect(html).toMatch(/<title>[^<]+<\/title>/);
  // Either quote style: the city designs generate their HTML with single quotes.
  expect(html).toMatch(/<html[^>]*\slang=["'][^"']+["']/);
});

test('no axe violations (WCAG 2.2 A/AA)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.waitForTimeout(3000);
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
      .filter((url) => url && !/^(https?:|mailto:|#|data:)/.test(url)),
  );
  for (const url of new Set(local)) expect((await request.get(url)).status(), url).toBe(200);
  const anchors = await page.evaluate(() =>
    [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')!.slice(1)).filter(Boolean),
  );
  for (const id of anchors) expect(await page.locator(`[id="${id}"]`).count(), `#${id}`).toBe(1);
});

test('every external link is https', async ({ page }) => {
  await page.goto('/');
  const external = await page.evaluate(() =>
    [...document.querySelectorAll('a[href^="http"]')].map((a) => a.getAttribute('href')!),
  );
  for (const url of external) expect(url, url).toMatch(/^https:\/\//);
});
