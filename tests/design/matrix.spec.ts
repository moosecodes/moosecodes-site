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
  const problems = await openWithProductionCsp(page, '/matrix/');
  await expect(page.locator('html')).toHaveClass(/\blive\b/, { timeout: 20_000 });
  const size = await page.locator('#city').evaluate((c: HTMLCanvasElement) => c.width * c.height);
  expect(size).toBeGreaterThan(0);
  expect(problems).toEqual([]);
});

test("Blood's page has every project, each with a summary and a link", async ({ page }) => {
  await page.goto('/matrix/');
  for (const id of PROJECTS) {
    const project = page.locator(`[id="${id}"]`);
    await expect(project, id).toHaveCount(1);
    await expect(project.locator('.summary, .points').first(), id).not.toBeEmpty();
    expect(await project.locator('a[href^="https://"]').count(), `${id} has a link`).toBeGreaterThan(0);
  }
});

test('a project link in the address lands on that project', async ({ page }) => {
  await page.goto('/matrix/#shortlinks');
  await expect(page.locator('html')).toHaveClass(/\blive\b/, { timeout: 20_000 });
  await expect(page.locator('#shortlinks')).toBeInViewport({ ratio: 0.1 });
});

test('headings decode themselves back to their real text', async ({ page, request }) => {
  const html = await (await request.get('/matrix/')).text();
  const real = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)![1].replace(/<[^>]+>/g, '').trim();
  // Record every state the heading passes through, from before the page's own script
  // runs: "MooseCodes" decodes in under a second.
  await page.addInitScript(() => {
    const seen: { text: string; label: string | null }[] = [];
    (window as unknown as { seen: typeof seen }).seen = seen;
    new MutationObserver(() => {
      const h1 = document.querySelector('h1');
      if (h1) seen.push({ text: h1.textContent ?? '', label: h1.getAttribute('aria-label') });
    }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-label'] });
  });
  await page.goto('/matrix/');
  // It ends on the real text, with no label left.
  await expect(page.locator('h1')).toHaveText(real, { timeout: 20_000 });
  await expect(page.locator('h1')).not.toHaveAttribute('aria-label');
  const seen = await page.evaluate(() => (window as unknown as { seen: { text: string; label: string | null }[] }).seen);
  // The decode ran: it gave screen readers the real text as soon as it started, and
  // any scrambled state it showed on the way carried that label. (How many it shows
  // depends on timing: it runs by the clock, under a second for this heading.)
  expect(seen.some((s) => s.label === real)).toBe(true);
  for (const s of seen.filter((s) => s.text !== real)) expect(s.label, s.text).toBe(real);
});
