/**
 * The data file is the whole site: check every project's fields, URLs and images.
 * (The built page itself is checked in tests/e2e/.)
 */
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { projects } from '../src/data/projects';
import { site } from '../src/data/site';
import { isPlaceholder, str } from '../src/lib/text';

const httpsUrl = (value: string) => {
  const url = new URL(value); // throws if malformed
  expect(url.protocol, value).toBe('https:');
  expect(url.username + url.password, `${value} has credentials`).toBe('');
  expect(url.hostname, value).toMatch(/^[a-z0-9.-]+\.[a-z]{2,}$/);
  return url;
};

describe('projects', () => {
  it('has unique, kebab-case slugs', () => {
    const slugs = projects.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('has unique integer orders', () => {
    const orders = projects.map((p) => p.order);
    expect(new Set(orders).size).toBe(orders.length);
    for (const o of orders) expect(Number.isInteger(o)).toBe(true);
  });

  it('features at most one project', () => {
    expect(projects.filter((p) => p.featured).length).toBeLessThanOrEqual(1);
  });

  describe.each(projects.map((p) => [p.slug, p] as const))('%s', (_slug, p) => {
    it('has a name, a one-sentence summary, 2-3 highlights and a stack', () => {
      expect(p.name.trim()).not.toBe('');
      expect(p.summary.trim()).not.toBe('');
      expect(p.highlights.length).toBeGreaterThanOrEqual(2);
      expect(p.highlights.length).toBeLessThanOrEqual(3);
      for (const h of p.highlights) expect(h.trim()).not.toBe('');
      expect(p.bestFit.trim()).not.toBe('');
      if (p.aiSkills) {
        expect(p.aiSkills.length).toBeGreaterThanOrEqual(2);
        expect(p.aiSkills.length).toBeLessThanOrEqual(4);
        for (const s of p.aiSkills) expect(s.trim()).not.toBe('');
      }
      expect(p.stack.length).toBeGreaterThan(0);
      expect(new Set(p.stack).size, 'duplicate stack tag').toBe(p.stack.length);
    });

    it('has a well-formed https source URL on GitHub', () => {
      const url = httpsUrl(p.sourceUrl);
      expect(url.hostname).toBe('github.com');
      expect(url.pathname).toMatch(/^\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/?$/);
    });

    it('has a well-formed https live URL, if any', () => {
      if (p.liveUrl === undefined) return;
      const url = httpsUrl(p.liveUrl);
      expect(url.search + url.hash, 'no query or fragment').toBe('');
    });

    it('has its image in src/assets/projects/ with alt text, if any', () => {
      if (p.image === undefined) {
        expect(p.imageAlt, 'imageAlt without image').toBeUndefined();
        return;
      }
      expect(p.image).toMatch(/^[a-z0-9-]+\.(png|jpe?g|webp)$/);
      expect(existsSync(`src/assets/projects/${p.image}`), `missing src/assets/projects/${p.image}`).toBe(true);
      expect(p.imageAlt?.trim(), 'imageAlt is required with image').toBeTruthy();
    });
  });
});

describe('site', () => {
  it('has well-formed links', () => {
    httpsUrl(site.url);
    expect(new URL(site.github).hostname).toBe('github.com');
    expect(new URL(site.repo).hostname).toBe('github.com');
    const contact = str(site.contact.href);
    if (!isPlaceholder(site.contact.href)) expect(contact).toMatch(/^(mailto:\S+@\S+\.\S+|https:\/\/\S+)$/);
  });
});
