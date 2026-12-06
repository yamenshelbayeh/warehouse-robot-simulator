import { expect, test, type Page } from '@playwright/test';

const action = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const fleetTick = (page: Page) => page.locator('.kpi').filter({ hasText: 'FLEET TICK' }).locator('strong');
const demoStep = (page: Page, step: number) => page.getByText(`${step} / 7 steps`, { exact: true });
const status = (page: Page) => page.locator('.state-title');

test('local 2D auto-advances, pauses, resumes, steps, completes and resets', async ({ page }) => {
  const beginning = new Date('2026-01-01T12:00:00Z');
  await page.clock.install({ time: beginning });
  await page.clock.pauseAt(new Date(beginning.getTime() + 1000));
  await page.goto('/');
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await action(page, 'Start').click();
  await expect(status(page)).toHaveText('Running');
  await page.clock.fastForward(850);
  await expect(demoStep(page, 1)).toBeVisible();

  await action(page, 'Pause').click();
  await page.clock.fastForward(2500);
  await expect(demoStep(page, 1)).toBeVisible();
  await expect(status(page)).toHaveText('Paused');

  await action(page, 'Start').click();
  await page.clock.fastForward(850);
  await expect(demoStep(page, 2)).toBeVisible();
  await action(page, 'Step').click();
  await expect(demoStep(page, 3)).toBeVisible();
  await page.clock.fastForward(850);
  await expect(demoStep(page, 3)).toBeVisible();

  await action(page, 'Start').click();
  for (let step = 4; step <= 7; step++) {
    await page.clock.fastForward(850);
    await expect(demoStep(page, step)).toBeVisible();
  }
  await expect(status(page)).toHaveText('Completed');
  await expect(action(page, 'Start')).toBeDisabled();
  await page.clock.fastForward(2500);
  await expect(demoStep(page, 7)).toBeVisible();
  await action(page, 'Reset').click();
  await expect(demoStep(page, 0)).toBeVisible();
  await expect(status(page)).toHaveText('Ready');
});

test('local 3D playback does not retain a timer from a previous view or mode', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await action(page, 'Start').click();
  await action(page, '3D Demo').click();
  await expect(page.locator('canvas')).toBeVisible();
  await expect(action(page, 'Start')).toBeVisible();

  const progress = page.getByRole('progressbar', { name: 'Simulation progress' });
  const held = await progress.getAttribute('aria-valuenow');
  await page.waitForTimeout(1000); // A cancelled timer must stay quiet past one full tick.
  await expect(progress).toHaveAttribute('aria-valuenow', held!);

  await action(page, 'Start').click();
  await expect.poll(async () => Number(await progress.getAttribute('aria-valuenow')))
    .toBeGreaterThan(Number(held));
  await action(page, 'Live backend').click();
  await expect(action(page, 'Start')).toBeDisabled();
  await action(page, 'Local demo').click();
  await expect(action(page, 'Start')).toBeVisible();
  const afterSwitch = await progress.getAttribute('aria-valuenow');
  await page.waitForTimeout(1000);
  await expect(progress).toHaveAttribute('aria-valuenow', afterSwitch!);

  await action(page, 'Start').click();
  await expect.poll(async () => Number(await progress.getAttribute('aria-valuenow')))
    .toBeGreaterThan(Number(afterSwitch));
  await action(page, 'Reset').click();
  await expect(demoStep(page, 0)).toBeVisible();
});

test('local Main Warehouse automatically moves all three robots and stops at completion', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await action(page, 'Main Warehouse').click();
  const position = page.getByText('Current position', { exact: true }).locator('..').locator('strong');
  const starts = new Map<string, string>();
  for (const id of ['R1', 'R2', 'R3']) {
    await page.getByRole('button', { name: new RegExp(`^${id} ·`) }).click();
    starts.set(id, (await position.textContent())!);
  }

  await action(page, 'Start').click();
  await expect.poll(async () => Number(await fleetTick(page).textContent())).toBeGreaterThan(0);
  await action(page, 'Pause').click();
  await expect(status(page)).toHaveText('Paused');
  for (const [id, initial] of starts) {
    await page.getByRole('button', { name: new RegExp(`^${id} ·`) }).click();
    await expect(position).not.toHaveText(initial);
  }
  const paused = await fleetTick(page).textContent();
  await page.waitForTimeout(1000);
  await expect(fleetTick(page)).toHaveText(paused!);

  await action(page, 'Start').click();
  await expect(status(page)).toHaveText('Completed', { timeout: 50000 });
  await expect(action(page, 'Start')).toBeDisabled();
  const stopped = await fleetTick(page).textContent();
  await page.waitForTimeout(1000);
  await expect(fleetTick(page)).toHaveText(stopped!);
  await action(page, 'Reset').click();
  await expect(fleetTick(page)).toHaveText('0');
});
