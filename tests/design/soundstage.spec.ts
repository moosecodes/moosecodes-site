/**
 * The Soundstage's own checks (tests/shared/ has the ones every design passes).
 */
import { expect, openWithProductionCsp, test } from '../helpers';

test('Blood starts the film', async ({ page }) => {
  const problems = await openWithProductionCsp(page, '/soundstage/');
  await expect(page.locator('html')).toHaveClass(/\blive\b/, { timeout: 20_000 });
  const size = await page.locator('#film').evaluate((c: HTMLCanvasElement) => c.width * c.height);
  expect(size).toBeGreaterThan(0);
  expect(problems).toEqual([]);
});

test('the reel has a link for every project scene', async ({ page }) => {
  await page.goto('/soundstage/');
  const scenes = await page.locator('.scene').evaluateAll((all) => all.map((s) => s.id));
  const reel = await page.locator('.reel a').evaluateAll((all) => all.map((a) => a.getAttribute('href')));
  // The opening and the closing scene frame the projects; the reel lists the projects.
  expect(scenes[0]).toBe('top');
  expect(scenes.at(-1)).toBe('contact');
  expect(reel).toEqual(scenes.slice(1, -1).map((id) => `#${id}`));
});

test("opening a scene's link marks it current in the reel", async ({ page }) => {
  await page.goto('/soundstage/#shortlinks');
  await expect(page.locator('html')).toHaveClass(/\blive\b/, { timeout: 20_000 });
  await expect(page.locator('.reel a[href="#shortlinks"]')).toHaveAttribute('aria-current', 'true', { timeout: 20_000 });
  await expect(page.locator('.reel a[aria-current]')).toHaveCount(1);
});
