/**
 * The scaffold's own checks (tests/shared/ has the ones every design passes).
 */
import { expect, openWithProductionCsp, test, urlOfSlug } from '../helpers';

test('Blood writes the heading', async ({ page }) => {
  const problems = await openWithProductionCsp(page, urlOfSlug('scaffold'));
  // main.blood's app_heading returns the site's name.
  await expect(page.locator('#heading')).toHaveText('Moosecodes', { timeout: 20_000 });
  expect(problems).toEqual([]);
});

test('without WebAssembly, the page still shows the site name', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.route('**/app.wasm', (route) => route.fulfill({ status: 404 }));
  await page.goto(urlOfSlug('scaffold'));
  await expect(page.locator('#heading')).toHaveText(await page.title());
  expect(errors.some((e) => e.includes('Could not start the Blood app'))).toBe(true);
});
