/**
 * Link check of the built page: every same-origin URL it references loads, and
 * every external link is one from the data files (no stray or broken URLs).
 */
import { expect, test } from '@playwright/test';
import { projects } from '../../src/data/projects';
import { site } from '../../src/data/site';
import { isPlaceholder, str } from '../../src/lib/text';

test('every local href, src and srcset on the page loads', async ({ page, request, baseURL }) => {
  await page.goto('/');
  const urls = await page.evaluate(() => {
    const out = new Set<string>();
    document.querySelectorAll<HTMLElement>('[href], [src], [srcset], [content]').forEach((el) => {
      for (const attr of ['href', 'src']) {
        const v = el.getAttribute(attr);
        if (v) out.add(new URL(v, location.href).href);
      }
      const srcset = el.getAttribute('srcset');
      srcset?.split(',').forEach((part) => out.add(new URL(part.trim().split(/\s+/)[0], location.href).href));
      const content = el.getAttribute('content');
      if (content?.startsWith('https://moosecodes.net/')) out.add(content);
    });
    return [...out];
  });
  const local = urls
    .map((u) => u.replace('https://moosecodes.net', baseURL!))
    .filter((u) => u.startsWith(baseURL!) && !new URL(u).hash);
  expect(local.length).toBeGreaterThan(10);
  for (const url of local) {
    const res = await request.get(url);
    expect(res.status(), url).toBe(200);
  }
});

test('every external link comes from the data files', async ({ page }) => {
  await page.goto('/');
  const hrefs = await page.$$eval('a[href^="http"], a[href^="mailto:"]', (as) => as.map((a) => a.getAttribute('href')!));
  const allowed = new Set<string>([site.github, site.repo, ...projects.flatMap((p) => [p.sourceUrl, p.liveUrl ?? ''])]);
  if (!isPlaceholder(site.contact.href)) allowed.add(str(site.contact.href));
  for (const href of hrefs) expect(allowed.has(href), href).toBe(true);
});

test('the live link uses its label, and projects without one show only a Source link', async ({ page }) => {
  await page.goto('/');
  for (const p of projects) {
    const card = page.locator(`article#${p.slug}`);
    await expect(card.getByRole('link', { name: /Source/ })).toHaveAttribute('href', p.sourceUrl);
    const live = card.getByRole('link', { name: new RegExp(`^${p.liveLabel ?? 'Live site'}`) });
    if (p.liveUrl) await expect(live).toHaveAttribute('href', p.liveUrl);
    else await expect(live).toHaveCount(0);
  }
});

test('a project image links to its live app, and stays out of the tab order', async ({ page }) => {
  await page.goto('/');
  for (const p of projects) {
    const frame = page.locator(`article#${p.slug} .project__frame`);
    if (p.liveUrl) {
      await expect(frame).toHaveAttribute('href', p.liveUrl);
      await expect(frame).toHaveAttribute('tabindex', '-1');
    } else {
      await expect(frame).not.toHaveAttribute('href');
    }
  }
});

test('images below the fold are lazy, and served as AVIF/WebP', async ({ page }) => {
  await page.goto('/');
  const imgs = await page.$$eval('article img', (els) =>
    els.map((img) => ({ loading: img.getAttribute('loading'), src: img.getAttribute('src') ?? '', alt: img.getAttribute('alt') ?? '' })),
  );
  expect(imgs.length).toBeGreaterThan(0);
  expect(imgs[0].loading).toBe('eager');
  for (const img of imgs.slice(1)) expect(img.loading).toBe('lazy');
  for (const img of imgs) {
    expect(img.src).toMatch(/\.webp$/);
    expect(img.alt.trim()).not.toBe('');
  }
  expect(await page.locator('article source[type="image/avif"]').count()).toBe(imgs.length);
});
