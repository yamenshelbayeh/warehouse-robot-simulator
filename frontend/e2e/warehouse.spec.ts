import { test, expect } from '@playwright/test';

const apiUrl = process.env.WAREHOUSE_E2E_API_URL;
if (!apiUrl) throw new Error('Set WAREHOUSE_E2E_API_URL to the disposable test API and build with the same VITE_API_BASE_URL.');

test.beforeEach(async ({ request }) => {
  // Wait for database readiness and first-start initialization before UI timings.
  await expect.poll(async () => (await request.get(`${apiUrl}/health/ready`)).status(),
    { timeout: 30000 }).toBe(200);
});

test('Main Warehouse completes real deliveries and survives reload in every view', async ({ page, request }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await page.getByRole('button', { name: 'Main Warehouse', exact: true }).click();
  await expect(page.getByText('● LOCAL MULTI-ROBOT DEMO')).toBeVisible();
  await page.getByRole('button', { name: 'Step', exact: true }).click();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await page.getByRole('button', { name: 'Live backend', exact: true }).click();
  await page.getByRole('button', { name: 'Create live Main Warehouse', exact: true }).click();
  await page.getByRole('tab', { name: 'Deliveries' }).click();
  await expect(page.locator('.task-table tbody tr')).toHaveCount(3);
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await expect(page.locator('.kpis')).toContainText('12 × 16');
  const id = await page.getByLabel('Select warehouse').inputValue();
  let state = await (await request.get(`${apiUrl}/api/warehouses/${id}`)).json();
  expect(state.robots).toHaveLength(3);
  expect(state.tick).toBe(0);
  await page.getByRole('button', { name: 'Step', exact: true }).click();
  await expect.poll(async () => (await (await request.get(`${apiUrl}/api/warehouses/${id}`)).json()).tick).toBe(1);
  await page.getByRole('button', { name: /^R2 ·/ }).click();
  await expect(page.getByRole('heading', { name: 'Robot R2', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('tab', { name: 'Deliveries' }).click();
  await expect(page.locator('.task-table tbody tr').filter({ hasText: 'Completed' })).toHaveCount(3, { timeout: 60000 });
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeDisabled();
  state = await (await request.get(`${apiUrl}/api/warehouses/${id}`)).json();
  expect(state.tasks.every((t: { status: string }) => t.status === 'Completed')).toBeTruthy();
  expect(state.assignments.every((a: { active: boolean }) => !a.active)).toBeTruthy();
  await expect(page.locator('canvas')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('main-live-completed.png'), fullPage: true });
  await page.reload();
  await page.getByRole('button', { name: 'Live backend', exact: true }).click();
  await page.getByRole('button', { name: 'Check connection / refresh' }).click();
  await page.getByLabel('Select warehouse').selectOption(id);
  await page.getByRole('tab', { name: 'Deliveries' }).click();
  await expect(page.locator('.task-table tbody tr').filter({ hasText: 'Completed' })).toHaveCount(3);
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await expect(page.locator('.cell-robot')).toHaveCount(3);
  await page.getByRole('button', { name: '3D Demo', exact: true }).click();
  await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Main Warehouse', exact: true }).click();
  await expect(page.locator('.kpis')).toContainText(String(state.tick));
  expect(errors).toEqual([]);
});

test('task controls and stale revisions recover without replaying commands', async ({ page, request }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await page.getByRole('button', { name: 'Live backend', exact: true }).click();
  await page.getByRole('button', { name: 'Create live delivery demo', exact: true }).click();
  await page.getByRole('tab', { name: 'Deliveries' }).click();
  await expect(page.locator('.task-table tbody tr')).toHaveCount(1);
  await page.getByRole('tab', { name: 'Simulation' }).click();
  const id = await page.getByLabel('Select warehouse').inputValue();
  // Inject a second client's tick immediately before the browser submits its own.
  await page.route(`**/api/warehouses/${id}/ticks`, async route => {
    const body = route.request().postDataJSON();
    const other = await request.post(`${apiUrl}/api/warehouses/${id}/ticks`, { data: body });
    expect(other.ok()).toBeTruthy();
    await route.continue();
  }, { times: 1 });
  await page.getByRole('button', { name: 'Step', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('warehouse changed');
  let state = await (await request.get(`${apiUrl}/api/warehouses/${id}`)).json();
  expect(state.tick).toBe(1);
  await page.getByRole('button', { name: 'Step', exact: true }).click();
  await expect.poll(async () => (await (await request.get(`${apiUrl}/api/warehouses/${id}`)).json()).tick).toBe(2);
  await page.getByRole('tab', { name: 'Deliveries' }).click();
  await page.getByRole('button', { name: 'Mark failed', exact: true }).click();
  await expect(page.locator('.task-table')).toContainText('Failed');
  await page.getByRole('button', { name: 'Add delivery task', exact: true }).click();
  await expect(page.locator('.task-table tbody tr')).toHaveCount(2);
  await page.getByRole('button', { name: 'Assign next task', exact: true }).click();
  // The failed robot still carries its picked-up item and must not be reassigned.
  await expect(page.getByRole('alert')).toContainText('No pending delivery currently has an eligible robot');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.locator('.task-table')).toContainText('Cancelled');
  state = await (await request.get(`${apiUrl}/api/warehouses/${id}`)).json();
  expect(state.tasks.map((t: { status: string }) => t.status).sort()).toEqual(['Cancelled', 'Failed']);
});

test('API failure is visible in Main Warehouse without switching to local data', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await page.getByRole('button', { name: 'Main Warehouse', exact: true }).click();
  await page.getByRole('button', { name: 'Live backend', exact: true }).click();
  await page.route('**/health/ready', route => route.abort());
  await page.getByRole('button', { name: 'Create live Main Warehouse', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByText('● LIVE API MODE')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeDisabled();
});
