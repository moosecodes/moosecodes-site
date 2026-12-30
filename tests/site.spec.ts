/**
 * The site's checks: the page loads under the production Content-Security-Policy
 * (read from deploy/Caddyfile) with no violations or console errors, with and without
 * reduced motion; it passes axe; every file and link it uses works; and the contact
 * form works and sits where it should. The Organism's own checks: organism.spec.ts.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { expect, openWithProductionCsp, test } from './helpers';

const url = '/';

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`loads under the production policy with no violations or errors (motion: ${motion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: motion });
    const problems = await openWithProductionCsp(page, url);
    // Give WebAssembly and WebGL time to start, and anything slower to fail. Only
    // listen: a design busy drawing on CI's software renderer can be slow to answer.
    await page.waitForTimeout(5000);
    expect(problems).toEqual([]);
  });
}

test('the page has a title and a language', async ({ request }) => {
  const html = await (await request.get(url)).text();
  expect(html).toMatch(/<title>[^<]+<\/title>/);
  expect(html).toMatch(/<html[^>]*\slang=["'][^"']+["']/);
});

test('no axe violations (WCAG 2.2 A/AA)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(url);
  await page.waitForTimeout(3000);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
});

test('every local file loads, and every in-page link has a target', async ({ page, request }) => {
  await page.goto(url);
  const local = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[href], [src]')]
      .map((el) => (el as HTMLAnchorElement).href || (el as HTMLImageElement).src || '')
      .filter((u) => u.startsWith(location.origin) && !u.includes('#')),
  );
  for (const u of new Set(local)) expect((await request.get(u)).status(), u).toBe(200);
  const anchors = await page.evaluate(() =>
    [...document.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href')!.slice(1)).filter(Boolean),
  );
  for (const id of anchors) expect(await page.locator(`[id="${id}"]`).count(), `#${id}`).toBe(1);
});

test('every external link is https', async ({ page }) => {
  await page.goto(url);
  const external = await page.evaluate(() =>
    [...document.querySelectorAll('a[href^="http"]')].map((a) => a.getAttribute('href')!),
  );
  for (const u of external) expect(u, u).toMatch(/^https:\/\//);
});

test.describe('the contact form', () => {
  /** Opens the page with /api/contact answering `status` and `reply`; returns what was posted. */
  async function openForm(page: Page, status: number, reply: object) {
    const posted: Record<string, unknown>[] = [];
    await page.route('**/api/contact', async (route) => {
      posted.push(route.request().postDataJSON());
      await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(reply) });
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(url);
    const form = page.locator('form.mc-contact');
    await expect(form).toHaveCount(1);
    await expect(form).toHaveAttribute('action', '/api/contact');
    await form.scrollIntoViewIfNeeded();
    await expect(form.getByLabel('Name', { exact: true })).toBeVisible();
    return { form, posted };
  }

  async function fill(form: Locator) {
    await form.getByLabel('Name', { exact: true }).fill('Ada Lovelace');
    await form.getByLabel('Email', { exact: true }).fill('ada@example.com');
    await form.getByLabel('Message', { exact: true }).fill('Hello from the tests.');
    await form.getByRole('button', { name: 'Send message' }).click();
  }

  test('sends the message, says so and clears itself', async ({ page }) => {
    const { form, posted } = await openForm(page, 200, { status: 'sent', message: 'Thanks! Your message is on its way.' });
    const axe = await new AxeBuilder({ page })
      .include('form.mc-contact')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.help}`)).toEqual([]);
    await fill(form);
    await expect(form.getByRole('status')).toHaveText('Thanks! Your message is on its way.');
    await expect(form.getByLabel('Message', { exact: true })).toHaveValue('');
    expect(posted).toHaveLength(1);
    expect(posted[0]).toMatchObject({ name: 'Ada Lovelace', email: 'ada@example.com', message: 'Hello from the tests.', website: '', page: url });
    expect(typeof posted[0].elapsed).toBe('number');
  });

  test('shows the reason when the message is refused, and keeps it', async ({ page }) => {
    const { form } = await openForm(page, 429, { status: 'busy', message: "That's a lot of messages. Please try again later." });
    await fill(form);
    await expect(form.getByRole('status')).toHaveText("That's a lot of messages. Please try again later.");
    await expect(form.getByLabel('Message', { exact: true })).toHaveValue('Hello from the tests.');
  });
});


test.describe('the contact section on a wide screen', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('puts the form to the right of the words, all on screen', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#contact');
    const form = page.locator('#contact form.mc-contact');
    await expect(form).toBeVisible();
    await page.waitForTimeout(1500);
    const heading = (await page.locator('#contact h2').boundingBox())!;
    const actions = (await page.locator('#contact .actions').boundingBox())!;
    const box = (await form.boundingBox())!;
    // Beside the words, not under them.
    expect(box.x).toBeGreaterThan(Math.max(actions.x + actions.width, heading.x + heading.width) - 1);
    expect(box.y).toBeLessThan(actions.y + actions.height);
    // Nothing pushed off the top or the bottom of the screen.
    expect(heading.y).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(900);
  });
});
