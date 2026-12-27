/** axe (WCAG 2.2 A/AA, including color contrast) on every theme in light and dark mode. */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { SCHEMES, THEMES, openTheme } from './helpers';

for (const path of ['/', '/404.html']) {
  for (const theme of THEMES) {
    for (const scheme of SCHEMES) {
      test(`${path} ${theme} ${scheme}: no axe violations`, async ({ page }) => {
        await openTheme(page, theme, scheme, path);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        // Lazy images below the fold: scroll so everything is rendered and checked.
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
          .analyze();
        const summary = results.violations.map(
          (v) => `${v.id}: ${v.help}\n  ${v.nodes.map((n) => n.target.join(' ') + ' ' + (n.failureSummary ?? '')).join('\n  ')}`,
        );
        expect(summary, summary.join('\n')).toEqual([]);
      });
    }
  }
}

test('mode override: ?mode=dark wins over a light system setting', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/?theme=warm&mode=dark');
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(27, 20, 16)');
});

test('terminal is always dark, even with a light system setting or ?mode=light', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  for (const url of ['/?theme=terminal', '/?theme=terminal&mode=light']) {
    await page.goto(url);
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg, url).toBe('rgb(5, 8, 7)'); // terminal's dark --color-bg, #050807
  }
});

test('an unknown ?theme= keeps the default theme', async ({ page }) => {
  await page.goto('/?theme=nope');
  const theme = await page.locator('html').getAttribute('data-theme');
  expect(['editorial', 'terminal', 'bold', 'warm']).toContain(theme);
  expect(theme).not.toBe('nope');
});

test('keyboard: the skip link is the first stop and is visible with a focus outline', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  const skip = page.locator('.skip-link');
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  const outline = await skip.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).not.toBe('none');
});

for (const theme of THEMES) {
  test(`${theme}: no horizontal scrolling on a 360 px phone`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await openTheme(page, theme, 'light');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
