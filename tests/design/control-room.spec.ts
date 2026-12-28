/**
 * The Control Room's own checks (tests/shared/ has the ones every design passes).
 */
import { expect, openWithProductionCsp, test } from '../helpers';

// The status line (#trace) is written after about ten frames. CI draws in software
// WebGL, where a frame of the full console can take seconds, so the tests that wait
// for it use a smaller window and more time.
test.describe('the beam', () => {
  test.use({ viewport: { width: 800, height: 500 } });
  test.describe.configure({ timeout: 90_000 });

  test('Blood starts the console and steers the beam', async ({ page }) => {
    const problems = await openWithProductionCsp(page, '/control-room/');
    // console.js writes the beam's stroke count once Blood is running.
    await expect(page.locator('#trace')).toContainText('strokes a frame', { timeout: 60_000 });
    await expect(page.locator('html')).toHaveClass(/\blive\b/);
    expect(problems).toEqual([]);
  });

  test('the power switch turns the machine off', async ({ page }) => {
    await page.goto('/control-room/');
    await expect(page.locator('#trace')).toContainText('strokes a frame', { timeout: 60_000 });
    await page.locator('#power').click();
    await expect(page.locator('#power')).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('#trace')).toHaveText('The machine is off.', { timeout: 30_000 });
  });
});

test('the selector and the channel keys switch the project', async ({ page }) => {
  await page.goto('/control-room/');
  const memos = page.locator('#memos article');
  const keys = page.locator('[data-channel]');
  const showing = async (i: number) => {
    const memo = memos.nth(i);
    await expect(memo).toBeVisible();
    await expect(page.locator('#value')).toHaveText((await memo.getAttribute('data-value'))!);
    await expect(page.locator('#label')).toHaveText((await memo.getAttribute('data-label'))!);
    await expect(page.locator('#tube')).toHaveAttribute('aria-label', (await memo.getAttribute('data-picture'))!);
    await expect(keys.nth(i)).toHaveAttribute('aria-pressed', 'true');
    expect(await memos.evaluateAll((all) => all.filter((m) => !(m as HTMLElement).hidden).length)).toBe(1);
  };
  await showing(0);
  await page.locator('#selector').dispatchEvent('click');
  await showing(1);
  await keys.nth(5).click();
  await showing(5);
  // The selector wraps around from the last project to the first.
  await keys.last().click();
  await page.locator('#selector').dispatchEvent('click');
  await showing(0);
});

test('every project has a figure, a label, a picture and a key', async ({ page }) => {
  await page.goto('/control-room/');
  const memos = await page.locator('#memos article').evaluateAll((all) =>
    all.map((m) => ({ id: m.id, ...(m as HTMLElement).dataset })),
  );
  expect(memos.length).toBe(await page.locator('[data-channel]').count());
  for (const m of memos) {
    expect(m.value, m.id).toBeTruthy();
    expect(m.label, m.id).toBeTruthy();
    expect(m.picture, m.id).toBeTruthy();
    // A reading is the needle's place, from 0 to 1, or -1 for a project with no figure.
    const reading = Number(m.reading);
    expect(reading === -1 || (reading >= 0 && reading <= 1), `${m.id}: ${m.reading}`).toBe(true);
  }
});
