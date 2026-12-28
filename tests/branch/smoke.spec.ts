/**
 * Any site a branch deploy would put live: it loads under the production
 * Content-Security-Policy with no violations and no console errors, and every
 * local file it references exists.
 */
import { expect, test } from '@playwright/test';
import { productionCsp } from '../site/helpers';

const csp = productionCsp();

test('the page loads under the production policy, with no violations or errors', async ({ page }) => {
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
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  // Give WebAssembly and WebGL time to start, and anything slower to fail.
  await page.waitForTimeout(6000);
  expect(await page.title()).not.toBe('');
  expect(problems).toEqual([]);
});

test('every local file the page references loads', async ({ page, request }) => {
  await page.goto('/');
  const local = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[href], [src]')]
      .map((el) => el.getAttribute('href') ?? el.getAttribute('src') ?? '')
      .filter((url) => url && !/^(https?:|mailto:|#|data:)/.test(url)),
  );
  for (const url of new Set(local)) expect((await request.get(url)).status(), url).toBe(200);
});
