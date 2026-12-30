/**
 * The Organism's own checks (site.spec.ts has the page's general ones).
 */
import { expect, openWithProductionCsp, test } from './helpers';

test('Blood starts and moves the particles under the production policy', async ({ page }) => {
  const problems = await openWithProductionCsp(page, '/');
  // organism.js writes the particle count once Blood is running.
  await expect(page.locator('#reading')).toContainText('particles', { timeout: 20_000 });
  await expect(page.locator('html')).toHaveClass(/\blive\b/);
  expect(problems).toEqual([]);
});

test('with reduced motion, the finished form is shown without moving', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const problems = await openWithProductionCsp(page, '/');
  await expect(page.locator('#reading')).toContainText('placed by Blood', { timeout: 20_000 });
  await expect(page.locator('html')).toHaveClass(/\bformed\b/);
  await expect(page.locator('#replay')).toBeHidden();
  expect(problems).toEqual([]);
});

test('there is a stop, and a pulse link, for every project', async ({ page }) => {
  await page.goto('/');
  const stops = await page.locator('.stop').count();
  expect(stops).toBeGreaterThan(2);
  expect(await page.locator('#pulse a').count()).toBe(stops);
});

test('the benchmark settings fix the particle count and resolution, and record every frame', async ({ page }) => {
  // npm run bench depends on these (docs/BENCHMARKING.md).
  const problems = await openWithProductionCsp(page, '/?bench&adaptive=off&particles=20000&resolution=0.5');
  await expect(page.locator('#reading')).toContainText('20,000 particles', { timeout: 20_000 });
  await expect.poll(() => page.evaluate(() => (window as any).organismBench.frames.length), { timeout: 20_000 }).toBeGreaterThan(10);
  const sample = await page.evaluate(() => {
    const bench = (window as any).organismBench;
    const frame = bench.frames.at(-1);
    return { count: bench.count(), resolution: bench.resolution(), keys: Object.keys(frame).sort(), blood: frame.blood };
  });
  expect(sample.count).toBe(20000);
  expect(sample.resolution).toBe(0.5);
  expect(sample.keys).toEqual(['blood', 'count', 'cpu', 'gap', 'pixels', 'post', 'scene']);
  expect(sample.blood).toBeGreaterThan(0);
  expect(problems).toEqual([]);
});

test('without the settings, the page keeps its own defaults and records nothing', async ({ page }) => {
  const problems = await openWithProductionCsp(page, '/');
  await expect(page.locator('#reading')).toContainText('80,000 particles', { timeout: 20_000 });
  expect(await page.evaluate(() => 'organismBench' in window)).toBe(false);
  expect(problems).toEqual([]);
});
