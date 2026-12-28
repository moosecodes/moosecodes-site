import { readFileSync } from 'node:fs';

/** The Content-Security-Policy the production container sends (from deploy/Caddyfile). */
export function productionCsp(): string {
  const caddyfile = readFileSync('deploy/Caddyfile', 'utf8');
  const match = caddyfile.match(/Content-Security-Policy "([^"]+)"/);
  if (!match) throw new Error('No Content-Security-Policy in deploy/Caddyfile');
  return match[1];
}
