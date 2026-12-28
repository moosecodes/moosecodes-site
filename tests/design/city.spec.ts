/**
 * The city's own checks (tests/shared/ has the ones every design passes). Blood
 * generates the page itself (moosecodes.site.main in build.sh) as well as the city.
 */
import { expect, openWithProductionCsp, test } from '../helpers';

const PROJECTS = [
  'compete', 'yesterbox', 'rag-chatbot', 'talent-match', 'shortlinks',
  'cipher-news', 'tiktok-hangman', 'secure-password-manager', 'tiktok-live-liker',
];

test('Blood starts the city', async ({ page }) => {
  const problems = await openWithProductionCsp(page, '/city/');
  await expect(page.locator('html')).toHaveClass(/\blive\b/, { timeout: 20_000 });
  const size = await page.locator('#city').evaluate((c: HTMLCanvasElement) => c.width * c.height);
  expect(size).toBeGreaterThan(0);
  expect(problems).toEqual([]);
});

test("Blood's page has every project, each with a summary and a link", async ({ page }) => {
  await page.goto('/city/');
  for (const id of PROJECTS) {
    const project = page.locator(`[id="${id}"]`);
    await expect(project, id).toHaveCount(1);
    await expect(project.locator('.summary, .points').first(), id).not.toBeEmpty();
    expect(await project.locator('a[href^="https://"]').count(), `${id} has a link`).toBeGreaterThan(0);
  }
});

test('a project link in the address lands on that project', async ({ page }) => {
  await page.goto('/city/#shortlinks');
  await expect(page.locator('html')).toHaveClass(/\blive\b/, { timeout: 20_000 });
  await expect(page.locator('#shortlinks')).toBeInViewport({ ratio: 0.1 });
});
