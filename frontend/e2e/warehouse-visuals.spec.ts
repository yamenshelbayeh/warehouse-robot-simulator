import { expect, test, type Page } from '@playwright/test';

const action = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const model = (page: Page) => page.getByRole('group', { name: 'Interactive warehouse model' });
const label = (page: Page, id: string) => model(page).locator(`[data-robot-label="${id}"]`);

async function expectReadableFleet(page: Page) {
  const robots = ['R1', 'R2', 'R3'].map(id => label(page, id));
  for (const robot of robots) await expect(robot).toBeVisible();
  const bounds = await model(page).boundingBox();
  expect(bounds).not.toBeNull();
  const boxes = await Promise.all(robots.map(robot => robot.boundingBox()));
  for (const [index, box] of boxes.entries()) {
    expect(box).not.toBeNull();
    if (!box || !bounds) continue;
    expect(box.x).toBeGreaterThanOrEqual(bounds.x - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
    expect(box.y).toBeGreaterThanOrEqual(bounds.y - 1);
    expect(box.y + box.height).toBeLessThanOrEqual(bounds.y + bounds.height + 1);
    for (const other of boxes.slice(index + 1)) {
      if (!other) continue;
      expect(box.x + box.width <= other.x || other.x + other.width <= box.x ||
        box.y + box.height <= other.y || other.y + other.height <= box.y).toBeTruthy();
    }
  }
  const colors = await Promise.all(robots.map(robot => robot.evaluate(element => getComputedStyle(element).color)));
  expect(new Set(colors).size).toBe(3);
}

test('fleet callouts stay in the local scene through movement, orbit, zoom and mobile layout', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.screenshot({ path: testInfo.outputPath('redesign-overview.png'), fullPage: true });
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await action(page, 'Main Warehouse').click();
  await expectReadableFleet(page);
  await page.screenshot({ path: testInfo.outputPath('redesign-local-fleet.png'), fullPage: true });

  const start = await label(page, 'R1').boundingBox();
  await action(page, 'Step').click();
  await expect.poll(async () => {
    const next = await label(page, 'R1').boundingBox();
    return next && start ? Math.hypot(next.x - start.x, next.y - start.y) : 0;
  }).toBeGreaterThan(3);
  await expectReadableFleet(page);

  await model(page).scrollIntoViewIfNeeded();
  const scene = (await model(page).boundingBox())!;
  const x = scene.x + scene.width / 2;
  const y = scene.y + scene.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 54, y + 24, { steps: 7 });
  await page.mouse.up();
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -75);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(x + 18, y + 9, { steps: 5 });
  await page.mouse.up({ button: 'right' });
  await expectReadableFleet(page);
  await action(page, 'Reset camera').click();
  await expectReadableFleet(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await expectReadableFleet(page);
  const viewportOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(viewportOverflow).toBe(0);
  await page.screenshot({ path: testInfo.outputPath('redesign-mobile.png'), fullPage: true });
});

test('all three fleet callouts are visible in a real live warehouse', async ({ page, request }, testInfo) => {
  const apiUrl = process.env.WAREHOUSE_E2E_API_URL;
  expect(apiUrl).toBeTruthy();
  await expect.poll(async () => (await request.get(`${apiUrl}/health/ready`)).status(), { timeout: 30000 }).toBe(200);
  await page.goto('/');
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await action(page, 'Main Warehouse').click();
  await action(page, 'Live backend').click();
  await action(page, 'Create live Main Warehouse').click();
  await page.getByRole('tab', { name: 'Deliveries' }).click();
  await expect(page.getByRole('region', { name: 'Delivery tasks' })).toBeVisible();
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await expectReadableFleet(page);
  await action(page, 'Step').click();
  await expect(page.locator('.kpi').filter({ hasText: 'FLEET TICK' }).locator('strong')).toHaveText('1');
  await expectReadableFleet(page);
  await page.screenshot({ path: testInfo.outputPath('redesign-live-fleet.png'), fullPage: true });
});
