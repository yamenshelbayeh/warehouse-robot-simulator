import { expect, test, type Page } from '@playwright/test';

const action = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const model = (page: Page) => page.getByRole('group', { name: 'Interactive warehouse model' });
const status = (page: Page) => page.locator('.state-title');

async function robotAnchor(page: Page) {
  // The leader starts at the projection of the rendered model, independent of label placement.
  const leader = model(page).locator('[data-robot-label="R1"]').locator('..').locator('.robot-label-leader');
  return leader.evaluate(element => {
    const { m41, m42 } = new DOMMatrix(element.style.transform);
    return [m41, m42];
  });
}

function expectStep(page: Page, step: number) {
  return expect(page.getByText(`${step} / 7 steps`, { exact: true })).toBeVisible();
}

for (const [device, viewport] of [
  ['desktop', { width: 1440, height: 1100 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  test(`3D Demo reaches each rendered cell despite missed frames on ${device}`, async ({ page, context }) => {
    const openDemo = async (target: Page) => {
      await target.setViewportSize(viewport);
      await target.goto('/');
      await target.getByRole('tab', { name: 'Simulation' }).click();
      await action(target, '3D Demo').click();
      await expect(model(target).locator('[data-robot-label="R1"]')).toBeVisible();
    };

    // Record exact cell projections with reduced motion before exercising animated playback.
    const reference = await context.newPage();
    await reference.emulateMedia({ reducedMotion: 'reduce' });
    await openDemo(reference);
    const cells = [await robotAnchor(reference)];
    for (let step = 1; step <= 7; step++) {
      await action(reference, 'Step').click();
      await expectStep(reference, step);
      await expect.poll(() => robotAnchor(reference)).not.toEqual(cells[step - 1]);
      cells.push(await robotAnchor(reference));
    }
    await reference.close();

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await openDemo(page);
    expect(await robotAnchor(page)).toEqual(cells[0]);

    const beginning = new Date('2026-01-01T12:00:00Z');
    await page.clock.install({ time: beginning });
    await page.clock.pauseAt(new Date(beginning.getTime() + 1000));
    await action(page, 'Step').click();
    await expectStep(page, 1);
    // Inspect an in-between frame, then fast-forward over a gap in frame delivery.
    await page.clock.runFor(90);
    const inTransit = await robotAnchor(page);
    expect(inTransit).not.toEqual(cells[0]);
    expect(inTransit).not.toEqual(cells[1]);
    await page.clock.fastForward(310);
    await expect.poll(() => robotAnchor(page)).toEqual(cells[1]);

    await action(page, 'Start').click();
    await page.clock.runFor(850);
    await expectStep(page, 2);
    await action(page, 'Pause').click();
    await expect(status(page)).toHaveText('Paused');
    await page.clock.fastForward(400);
    await expect.poll(() => robotAnchor(page)).toEqual(cells[2]);
    await page.clock.fastForward(1700);
    await expectStep(page, 2);
    expect(await robotAnchor(page)).toEqual(cells[2]);

    await action(page, 'Start').click();
    await page.clock.runFor(850);
    for (let step = 3; step <= 7; step++) {
      await expectStep(page, step);
      await page.clock.fastForward(400);
      await expect.poll(() => robotAnchor(page)).toEqual(cells[step]);
      if (step < 7) await page.clock.runFor(450);
    }
    await expect(status(page)).toHaveText('Completed');
    await expect(action(page, 'Start')).toBeDisabled();
    await action(page, 'Reset').click();
    await page.clock.runFor(32);
    await expectStep(page, 0);
    await expect.poll(() => robotAnchor(page)).toEqual(cells[0]);

    // Toggling the browser preference applies to the already mounted scene.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await action(page, 'Step').click();
    await expectStep(page, 1);
    await page.clock.runFor(32);
    await expect.poll(() => robotAnchor(page)).toEqual(cells[1]);
  });
}
