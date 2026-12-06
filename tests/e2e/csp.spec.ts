/**
 * Serves the build with the production Content-Security-Policy (read from
 * deploy/Caddyfile) and fails on any violation, in every theme (each loads
 * different fonts).
 */
import { expect, test } from '@playwright/test';
import { THEMES, openTheme, productionCsp } from './helpers';

const csp = productionCsp();

test.beforeEach(async ({ page }) => {
  await page.route('**/*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': csp } });
  });
  await page.addInitScript(() => {
    const w = window as unknown as { __cspViolations: string[] };
    w.__cspViolations = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      w.__cspViolations.push(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });
});

for (const theme of THEMES) {
  test(`${theme}: no CSP violations under the production policy`, async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    await openTheme(page, theme, 'light');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme); // theme.js ran
    const violations = await page.evaluate(() => (window as unknown as { __cspViolations: string[] }).__cspViolations);
    expect(violations).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
}

test('terminal with motion allowed: the falling characters run under the production policy', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'no-preference' });
  await page.goto('/?theme=terminal');
  await expect(page.locator('#rain')).toBeVisible({ timeout: 5000 });
  await page.waitForTimeout(500);
  const violations = await page.evaluate(() => (window as unknown as { __cspViolations: string[] }).__cspViolations);
  expect(violations).toEqual([]);
  expect(errors).toEqual([]);
});
