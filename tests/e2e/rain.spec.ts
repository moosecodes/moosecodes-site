import { expect, test, type Page } from '@playwright/test';

// The falling-characters canvas behind the hero (src/scripts/rain.js).

async function open(page: Page, theme: string, reducedMotion: 'reduce' | 'no-preference') {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion });
  await page.goto(`/?theme=${theme}`);
  await page.waitForLoadState('load');
}

/** True once the canvas has painted something. */
function hasInk(page: Page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('rain') as HTMLCanvasElement;
    if (canvas.hidden || !canvas.width) return false;
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return true;
    return false;
  });
}

test('terminal: characters fall behind the hero', async ({ page }) => {
  await open(page, 'terminal', 'no-preference');
  const rain = page.locator('#rain');
  await expect(rain).toBeVisible();
  await expect(rain).toHaveAttribute('aria-hidden', 'true');
  await expect.poll(() => hasInk(page), { timeout: 5000 }).toBe(true);
  // The hero stays on top and clickable.
  await page.getByRole('link', { name: 'See the projects' }).click();
  await expect(page).toHaveURL(/#projects$/);
});

test('terminal: no animation when the visitor prefers reduced motion', async ({ page }) => {
  await open(page, 'terminal', 'reduce');
  await page.waitForTimeout(2500);
  await expect(page.locator('#rain')).toBeHidden();
});

for (const theme of ['editorial', 'bold', 'warm']) {
  test(`${theme}: no falling characters`, async ({ page }) => {
    await open(page, theme, 'no-preference');
    await page.waitForTimeout(2500);
    await expect(page.locator('#rain')).toBeHidden();
  });
}

test('switching away from terminal stops it, switching back starts it', async ({ page }) => {
  await open(page, 'terminal', 'no-preference');
  await expect(page.locator('#rain')).toBeVisible({ timeout: 5000 });
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'warm'));
  await expect(page.locator('#rain')).toBeHidden();
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'terminal'));
  await expect.poll(() => hasInk(page), { timeout: 5000 }).toBe(true);
});
