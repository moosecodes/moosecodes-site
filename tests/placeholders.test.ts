/**
 * Placeholders (src/lib/text.ts) mark text the owner still has to write.
 * Normal runs only list them; the Deploy workflow sets REQUIRE_NO_PLACEHOLDERS=1,
 * so a release can't ship with "Your Name" on it.
 */
import { expect, it } from 'vitest';
import { site } from '../src/data/site';
import { isPlaceholder, type Text } from '../src/lib/text';

const fields: [string, Text][] = [
  ['name', site.name],
  ['role', site.role],
  ['pitch', site.pitch],
  ...site.bio.map((b, i): [string, Text] => [`bio[${i}]`, b]),
  ['contact.href', site.contact.href],
];
const left = fields.filter(([, value]) => isPlaceholder(value)).map(([name]) => name);

it('has no placeholders left in src/data/site.ts', (ctx) => {
  if (process.env.REQUIRE_NO_PLACEHOLDERS !== '1') {
    if (left.length) console.warn(`Placeholders still in src/data/site.ts: ${left.join(', ')}`);
    ctx.skip();
  }
  expect(left, 'replace these placeholder(...) values in src/data/site.ts').toEqual([]);
});
