/**
 * The checks every design's page passes, whatever it draws: it loads under the
 * production Content-Security-Policy (read from deploy/Caddyfile) with no violations
 * or console errors, with and without reduced motion; it passes axe; every file and
 * link it uses works; and its theme switch, when it is on, reaches every design. A design's own
 * checks go in tests/design/.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { DESIGNS, SWITCH, expect, openWithProductionCsp, test, urlOf, urlOfSlug } from '../helpers';

for (const design of DESIGNS) {
  const url = urlOf(design);

  test.describe(`${design.name} (${url})`, () => {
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
      // Either quote style: the city designs generate their HTML with single quotes.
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
        const box = page.locator('.mc-contact-box > summary');
        if (await box.count()) {
          await box.scrollIntoViewIfNeeded();
          await box.click();
        } else await form.scrollIntoViewIfNeeded();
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

    if (!SWITCH) {
      test('has no theme switch, since site/designs.json turns it off', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto(url);
        await expect(page.locator('nav.mc-switch')).toHaveCount(0);
        await expect(page.locator('link[href="/switch.css"]')).toHaveCount(0);
      });
    } else test('the theme switch lists every design, marks this one, and opens the others', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(url);
      const switcher = page.locator('nav.mc-switch');
      await expect(switcher).toHaveCount(1);
      await expect(switcher.locator('summary')).toHaveText(`Theme: ${design.name}`);
      const links = switcher.locator('a');
      expect(await links.evaluateAll((all) => all.map((a) => a.getAttribute('href')))).toEqual(DESIGNS.map(urlOf));
      await expect(switcher.locator('a[aria-current="page"]')).toHaveAttribute('href', url);
      // Open the switch and go to the next design: its page marks itself current.
      const next = DESIGNS[(DESIGNS.indexOf(design) + 1) % DESIGNS.length];
      await switcher.locator('summary').click();
      await switcher.locator(`a[href="${urlOf(next)}"]`).click();
      await expect(page).toHaveURL(new RegExp(`${urlOf(next).replace(/\//g, '\\/')}$`));
      await expect(page.locator('nav.mc-switch a[aria-current="page"]')).toHaveAttribute('href', urlOf(next));
    });
  });
}

test('a design without its trailing slash is redirected to it', async ({ request }) => {
  for (const design of DESIGNS.filter((d) => d.path)) {
    const response = await request.get(`/${design.path}`, { maxRedirects: 0 });
    expect(response.status(), design.path).toBeGreaterThanOrEqual(301);
    expect(response.status(), design.path).toBeLessThanOrEqual(308);
    expect(response.headers()['location'], design.path).toMatch(new RegExp(`/${design.path}/$`));
  }
});

test('the scaffold lists every other design, with its summary', async ({ page }) => {
  await page.goto(urlOfSlug('scaffold'));
  const listed = await page.locator('ul.designs li').evaluateAll((all) =>
    all.map((li) => ({ href: li.querySelector('a')!.getAttribute('href'), summary: li.querySelector('p')!.textContent })),
  );
  expect(listed).toEqual(DESIGNS.filter((d) => d.slug !== 'scaffold').map((d) => ({ href: urlOf(d), summary: d.summary })));
});
