import { expect, test, type Page } from '@playwright/test';

const action = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });

test('workspace tabs support keyboard navigation and Deliveries is live-only', async ({ page }) => {
  await page.goto('/');
  const tabs = page.getByRole('tablist', { name: 'Workspace' }).getByRole('tab');
  await expect(tabs).toHaveText(['Overview', 'Simulation']);
  await expect(tab(page, 'Overview')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('region', { name: 'Fleet summary' })).toBeVisible();
  await tab(page, 'Overview').focus();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'Simulation')).toBeFocused();
  await expect(page.getByRole('tabpanel', { name: 'Simulation' })).toBeVisible();
  await page.keyboard.press('Home');
  await expect(tab(page, 'Overview')).toBeFocused();
  await action(page, 'Live backend').click();
  await expect(tabs).toHaveText(['Overview', 'Simulation', 'Deliveries']);
  await tab(page, 'Deliveries').click();
  await expect(page.getByRole('heading', { name: 'No warehouse selected' })).toBeVisible();
  await expect(page.getByLabel('Select warehouse')).toBeVisible();
  await expect(action(page, 'Create live delivery demo')).toBeVisible();
  await action(page, 'Local demo').click();
  await expect(tabs).toHaveText(['Overview', 'Simulation']);
  await expect(tab(page, 'Simulation')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'Simulation' })).toBeVisible();
});

test('local playback advances exactly once per interval across workspace changes', async ({ page }) => {
  const beginning = new Date('2026-01-01T12:00:00Z');
  await page.clock.install({ time: beginning });
  await page.clock.pauseAt(new Date(beginning.getTime() + 1000));
  await page.goto('/');
  await page.getByRole('button', { name: 'Open simulation' }).click();
  await expect(tab(page, 'Simulation')).toBeFocused();
  await action(page, 'Start').click();
  await tab(page, 'Overview').click();
  await expect(action(page, 'Pause')).toBeHidden();
  await page.clock.runFor(850);
  await expect(page.getByText('Step 1 of 7', { exact: true })).toBeVisible();
  await tab(page, 'Simulation').click();
  await expect(page.getByText('1 / 7 steps', { exact: true })).toBeVisible();
  await expect(action(page, 'Pause')).toBeVisible();
  await tab(page, 'Overview').click();
  await page.clock.runFor(850);
  await expect(page.getByText('Step 2 of 7', { exact: true })).toBeVisible();
});

test('live playback, warehouse and inspected robot survive workspace changes', async ({ page, request }) => {
  const apiUrl = process.env.WAREHOUSE_E2E_API_URL;
  await page.goto('/');
  await tab(page, 'Simulation').click();
  await action(page, 'Main Warehouse').click();
  await action(page, 'Live backend').click();
  await action(page, 'Create live Main Warehouse').click();
  const picker = page.getByLabel('Select warehouse');
  await expect(picker).not.toHaveValue('');
  const id = await picker.inputValue();
  const selectedRobot = page.getByRole('heading', { name: 'Robot R2', exact: true });
  await page.getByRole('button', { name: /^R2 ·/ }).click();
  await expect(selectedRobot).toBeVisible();

  const scene = page.getByRole('group', { name: 'Interactive warehouse model' });
  const canvas = page.locator('#workspace-simulation canvas');
  const robotLabel = scene.locator('[data-robot-label="R2"]');
  const labelPosition = () => robotLabel.evaluate(element => element.style.transform);
  const projection = () => scene.locator('.robot-label-chip, .robot-label-leader')
    .evaluateAll(labels => labels.map(label => (label as HTMLElement).style.transform));
  const viewportSize = () => canvas.evaluate(element => {
    const { width, height } = element.getBoundingClientRect();
    return { width, height };
  });
  await expect.poll(labelPosition).toMatch(/^translate/);
  const initialProjection = await projection();
  await canvas.evaluate(element => { element.dataset.workspaceTest = 'same-canvas'; });
  const bounds = (await scene.boundingBox())!;
  const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x + 55, center.y + 18, { steps: 8 });
  await page.mouse.up();
  await expect.poll(projection).not.toEqual(initialProjection);
  const orbited = await projection();
  await page.mouse.wheel(0, -180);
  await expect.poll(projection).not.toEqual(orbited);
  const zoomed = await projection();
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(center.x + 78, center.y + 32, { steps: 4 });
  await page.mouse.up({ button: 'right' });
  await expect.poll(projection).not.toEqual(zoomed);
  const cameraPose = await projection();
  expect(cameraPose).toHaveLength(6);
  const canvasSize = await viewportSize();
  const stateUrl = `${apiUrl}/api/warehouses/${id}`;
  const pausedState = await (await request.get(stateUrl)).json();
  for (const workspace of ['Deliveries', 'Overview']) {
    await tab(page, workspace).click();
    await expect(scene).toBeHidden();
    // Hiding a tab must not send a zero-sized viewport to the renderer.
    expect(await viewportSize()).toEqual(canvasSize);
    await expect(picker).toHaveValue(id);
    await tab(page, 'Simulation').click();
    await expect(canvas).toHaveAttribute('data-workspace-test', 'same-canvas');
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect.poll(projection).toEqual(cameraPose);
    await expect(selectedRobot).toBeVisible();
  }
  const afterSwitch = await (await request.get(stateUrl)).json();
  expect(afterSwitch.tick).toBe(pausedState.tick);
  expect(afterSwitch.robots).toEqual(pausedState.robots);

  await action(page, 'Start').click();
  await tab(page, 'Deliveries').click();
  await expect.poll(async () => (await (await request.get(stateUrl)).json()).tick).toBeGreaterThan(pausedState.tick);
  await expect(picker).toHaveValue(id);
  await tab(page, 'Overview').click();
  await expect(page.getByRole('region', { name: 'Fleet summary' }).getByRole('listitem')).toHaveCount(3);
  await tab(page, 'Simulation').click();
  await expect(selectedRobot).toBeVisible();
  await expect(action(page, 'Pause')).toBeVisible();
});

for (const [device, viewport] of [
  ['desktop', { width: 1440, height: 1100 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  test(`all workspaces fit on ${device}`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await tab(page, 'Simulation').click();
    await action(page, 'Main Warehouse').click();

    const capture = async (mode: string, name: string) => {
      await tab(page, name).click();
      await expect(page.getByRole('tabpanel', { name })).toBeVisible();
      if (name === 'Simulation') {
        await expect(page.locator('[data-robot-label="R3"]')).toBeVisible();
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBe(0);
      await page.screenshot({ path: testInfo.outputPath(`workspace-${device}-${mode}-${name.toLowerCase()}.png`), fullPage: true });
    };

    await capture('local', 'Overview');
    await capture('local', 'Simulation');
    await action(page, 'Live backend').click();
    await action(page, 'Create live Main Warehouse').click();
    await expect(page.getByLabel('Select warehouse')).not.toHaveValue('');
    await capture('live', 'Overview');
    await capture('live', 'Simulation');
    await capture('live', 'Deliveries');

    if (device === 'desktop') {
      await page.setViewportSize({ width: 820, height: 1180 });
      for (const name of ['Overview', 'Simulation', 'Deliveries']) {
        await tab(page, name).click();
        await expect(page.getByRole('tabpanel', { name })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(820);
      }
    }
  });
}
