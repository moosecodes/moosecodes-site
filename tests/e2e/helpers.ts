import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

export const THEMES = ['editorial', 'terminal', 'bold', 'warm'] as const;
export const SCHEMES = ['light', 'dark'] as const;

/** The Content-Security-Policy the production container sends (from deploy/Caddyfile). */
export function productionCsp(): string {
  const caddyfile = readFileSync('deploy/Caddyfile', 'utf8');
  const match = caddyfile.match(/Content-Security-Policy "([^"]+)"/);
  if (!match) throw new Error('No Content-Security-Policy in deploy/Caddyfile');
  return match[1];
}

/** Opens the page in a theme and color scheme, with fonts loaded. */
export async function openTheme(page: Page, theme: string, scheme: 'light' | 'dark', path = '/') {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  await page.goto(`${path}?theme=${theme}`);
  await page.evaluate(() => document.fonts.ready);
}
