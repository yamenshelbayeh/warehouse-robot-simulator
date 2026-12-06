import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const apiUrl = process.env.WAREHOUSE_E2E_API_URL;
if (!apiUrl) throw new Error('Set WAREHOUSE_E2E_API_URL to the disposable test API.');

const action = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const warehousePicker = (page: Page) => page.getByLabel('Select warehouse');
const feedback = (page: Page) => page.locator('.command-feedback');
const rows = (page: Page) => page.locator('.task-table tbody tr');
const apiPath = (id: string) => `${apiUrl}/api/warehouses/${id}`;

async function scenario(request: APIRequestContext, assignTasks = true) {
  const created = await request.post(`${apiUrl}/api/warehouses/`, { data: {
    name: `Workflow test ${crypto.randomUUID()}`, rows: 2, columns: 5,
    cells: [
      { position: { row: 0, column: 1 }, type: 'Pickup' },
      { position: { row: 0, column: 4 }, type: 'Dropoff' },
    ],
    robots: [
      { position: { row: 0, column: 0 }, battery: 95, capacity: 5 },
      { position: { row: 1, column: 0 }, battery: 90, capacity: 5 },
    ],
    tasks: [{ pickup: { row: 0, column: 1 }, dropoff: { row: 0, column: 4 }, load: 2, priority: 2 }],
    assignTasks,
  } });
  expect(created.status()).toBe(201);
  return created.json();
}

async function selectLive(page: Page, id: string) {
  await page.goto('/');
  await action(page, 'Live backend').click();
  await action(page, 'Check connection / refresh').click();
  await warehousePicker(page).selectOption(id);
  await page.getByRole('tab', { name: 'Deliveries' }).click();
  await expect(rows(page)).toHaveCount(1);
  await page.getByRole('tab', { name: 'Simulation' }).click();
}

test.beforeEach(async ({ request }) => {
  await expect.poll(async () => (await request.get(`${apiUrl}/health/ready`)).status(), { timeout: 30000 }).toBe(200);
});

test('live restart requires confirmation, restores starting state and keeps history', async ({ page, request }) => {
  const start = await scenario(request);
  await selectLive(page, start.id);
  for (let tick = 1; tick <= 6; tick++) {
    await action(page, 'Step').click();
    await expect.poll(async () => (await (await request.get(apiPath(start.id))).json()).tick).toBe(tick);
  }
  await page.getByRole('tab', { name: 'Deliveries' }).click();
  await expect(rows(page).first()).toContainText('Completed');
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await expect(action(page, 'Start')).toBeDisabled();

  page.once('dialog', dialog => dialog.dismiss());
  await action(page, 'Restart Simulation').click();
  await expect(warehousePicker(page)).toHaveValue(start.id);

  page.once('dialog', async dialog => {
    expect(dialog.message()).toContain('keeps the current warehouse');
    await dialog.accept();
  });
  await action(page, 'Restart Simulation').click();
  await expect(feedback(page)).toContainText('Simulation restarted');
  const copyId = await warehousePicker(page).inputValue();
  expect(copyId).not.toBe(start.id);
  const copy = await (await request.get(apiPath(copyId))).json();
  const original = await (await request.get(apiPath(start.id))).json();
  expect(copy.tick).toBe(0);
  expect(copy.robots).toEqual(start.robots);
  expect(copy.reservations).toEqual([]);
  expect(copy.tasks[0].status).toBe('Assigned');
  expect(original.tick).toBe(6);
  expect(original.tasks[0].status).toBe('Completed');
  expect(original.robots[0].battery).toBeLessThan(start.robots[0].battery);
  await action(page, 'Step').click();
  await expect.poll(async () => (await (await request.get(apiPath(copyId))).json()).tick).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  const controls = page.locator('.actions');
  await expect.poll(() => controls.evaluate(element => element.scrollWidth - element.clientWidth)).toBe(0);
});

test('manual assignment excludes disabled robots and lets a completed robot deliver a new task', async ({ page, request }) => {
  const start = await scenario(request, false);
  const disabled = await request.put(`${apiPath(start.id)}/robots/1/enabled`, {
    data: { expectedRevision: start.revision, enabled: false }
  });
  expect(disabled.ok()).toBeTruthy();
  await selectLive(page, start.id);
  await expect(action(page, 'Start')).toBeDisabled();
  await expect(page.getByText('Assign a pending delivery to a robot before starting.')).toBeVisible();
  await page.getByRole('tab', { name: 'Deliveries' }).click();
  const assignToR2 = async () => {
    await action(page, 'Choose robot').click();
    const robot = page.getByRole('combobox', { name: /Robot for task/ });
    await expect(robot.getByRole('option', { name: /R1 · Disabled/ })).toHaveAttribute('disabled', '');
    await expect(robot.getByRole('option', { name: /R2 · Available/ })).toBeAttached();
    await expect(action(page, 'Assign selected robot')).toBeDisabled();
    await robot.selectOption('2');
    await action(page, 'Assign selected robot').click();
    await expect(feedback(page)).toContainText('Robot R2 assigned');
    await expect(rows(page).first()).toContainText('Assigned');
  };

  const rejected = await request.post(`${apiPath(start.id)}/tasks/${start.tasks[0].id}/assign`, {
    data: { expectedRevision: (await disabled.json()).revision, robotId: 1 },
  });
  expect(rejected.status()).toBe(409);
  expect((await rejected.json()).code).toBe('robot_ineligible');
  await assignToR2();
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await action(page, 'Start').click();
  await page.getByRole('tab', { name: 'Deliveries' }).click();
  await expect(rows(page).first()).toContainText('Completed', { timeout: 25000 });

  await page.getByLabel('Load', { exact: true }).fill('3');
  await page.getByLabel('Priority', { exact: true }).fill('8');
  await action(page, 'Add delivery task').click();
  await expect(feedback(page)).toContainText('created');
  await expect(rows(page)).toHaveCount(2);
  await expect(rows(page).first()).toContainText('Pending');
  await expect(rows(page).first().locator('.task-new-label')).toHaveText('New');
  expect(await rows(page).first().locator('td').nth(2).textContent()).toBe('3');
  expect(await rows(page).first().locator('td').nth(3).textContent()).toBe('8');

  await assignToR2();
  await page.getByRole('tab', { name: 'Simulation' }).click();
  await action(page, 'Start').click();
  await page.getByRole('tab', { name: 'Deliveries' }).click();
  await expect(rows(page).filter({ hasText: 'Completed' })).toHaveCount(2, { timeout: 30000 });
  const persisted = await (await request.get(apiPath(start.id))).json();
  expect(persisted.assignments.map((entry: { robotId: number }) => entry.robotId)).toEqual([2, 2]);
  expect(persisted.tasks.map((task: { load: number }) => task.load).sort()).toEqual([2, 3]);
});

test('silent polling cannot replace a newer snapshot and manual refresh reports its outcome', async ({ page, request }) => {
  const first = await scenario(request);
  const second = await scenario(request);
  await selectLive(page, first.id);
  const pollSeen = Promise.withResolvers<void>();
  const releasePoll = Promise.withResolvers<void>();
  await page.route(apiPath(first.id), async route => {
    const old = await route.fetch();
    pollSeen.resolve();
    await releasePoll.promise;
    await route.fulfill({ response: old });
  }, { times: 1 });
  await pollSeen.promise;
  try {
    await expect(action(page, 'Step')).toBeEnabled();
    await expect(warehousePicker(page)).toBeEnabled();
    await expect(feedback(page)).toBeEmpty();
    await action(page, 'Step').click();
    await expect(page.locator('.kpi').filter({ hasText: 'CURRENT TICK' }).locator('strong')).toHaveText('1');
  } finally {
    releasePoll.resolve();
  }

  const refreshSeen = Promise.withResolvers<void>();
  const releaseRefresh = Promise.withResolvers<void>();
  await page.route(apiPath(first.id), async route => {
    refreshSeen.resolve();
    await releaseRefresh.promise;
    await route.continue();
  }, { times: 1 });
  await action(page, 'Refresh snapshot').click();
  await refreshSeen.promise;
  try {
    await expect(feedback(page)).toContainText('Refreshing snapshot');
    await expect(action(page, 'Step')).toBeDisabled();
  } finally {
    releaseRefresh.resolve();
  }
  await expect(feedback(page)).toContainText('Snapshot refreshed');
  const time = page.locator('#restart-help time');
  await expect(time).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}T/);
  const timestamp = await time.getAttribute('datetime');
  const saved = await (await request.get(apiPath(first.id))).json();
  expect(saved.tick).toBe(1);
  expect(saved.revision).toBe(first.revision + 1);
  expect(saved.robots[0].battery).toBe(94);

  await page.route(apiPath(first.id), route => route.abort(), { times: 1 });
  await action(page, 'Refresh snapshot').click();
  await expect(page.getByRole('alert')).toContainText('Refresh failed');
  await expect(time).toHaveAttribute('datetime', timestamp!);
  await action(page, 'Refresh snapshot').click();
  await expect(feedback(page)).toContainText('Snapshot refreshed');

  await warehousePicker(page).selectOption(second.id);
  await expect(page.locator('.kpi').filter({ hasText: 'CURRENT TICK' }).locator('strong')).toHaveText('0');
  await warehousePicker(page).selectOption(first.id);
  await expect(page.locator('.kpi').filter({ hasText: 'CURRENT TICK' }).locator('strong')).toHaveText('1');
});
