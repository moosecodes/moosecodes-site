/**
 * The Organism's own checks (tests/shared/ has the ones every design passes).
 */
import { expect, openWithProductionCsp, test, urlOfSlug } from '../helpers';

test('Blood starts and moves the particles under the production policy', async ({ page }) => {
  const problems = await openWithProductionCsp(page, urlOfSlug('organism'));
  // organism.js writes the particle count once Blood is running.
  await expect(page.locator('#reading')).toContainText('particles', { timeout: 20_000 });
  await expect(page.locator('html')).toHaveClass(/\blive\b/);
  expect(problems).toEqual([]);
});

test('with reduced motion, the finished form is shown without moving', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const problems = await openWithProductionCsp(page, urlOfSlug('organism'));
  await expect(page.locator('#reading')).toContainText('placed by Blood', { timeout: 20_000 });
  await expect(page.locator('html')).toHaveClass(/\bformed\b/);
  await expect(page.locator('#replay')).toBeHidden();
  expect(problems).toEqual([]);
});

test('there is a stop, and a pulse link, for every project', async ({ page }) => {
  await page.goto(urlOfSlug('organism'));
  const stops = await page.locator('.stop').count();
  expect(stops).toBeGreaterThan(2);
  expect(await page.locator('#pulse a').count()).toBe(stops);
});
