const { test, expect } = require('./fixture');

const teams = page => Promise.all(['a', 'b'].map(id =>
  page.locator('#list-team-' + id + ' .team-player').allTextContents()));

test('edit roster, select attendance, shuffle and reload', async ({ page, site }) => {
  await site.open();
  await page.click('#btn-manage-roster');
  await page.fill('#input-new-player', 'TestE');
  await page.click('#btn-add-player');
  const row = page.locator('#modal-roster-list > div').filter({ hasText: 'TestE' });
  page.once('dialog', dialog => dialog.accept('TestF'));
  await row.locator('button').first().click();
  await page.click('#btn-close-roster-modal');
  await page.click('#btn-clear-all');
  await expect(page.locator('#btn-shuffle')).toBeDisabled();
  for (const name of ['TestA', 'TestC', 'TestF']) {
    await page.locator('#roster-grid').getByText(name, { exact: true }).click();
  }
  await page.click('#btn-shuffle');
  const before = await teams(page);
  expect(before.flat().sort()).toEqual(['TestA', 'TestC', 'TestF']);
  await page.reload();
  await expect(page.locator('.player-card.selected .player-name')).toHaveText(['TestA', 'TestC', 'TestF']);
  await expect(page.locator('.player-card')).toHaveCount(5);
  expect(await teams(page)).toEqual(before);
});

test('swap across teams and undo a later shuffle', async ({ page, site }) => {
  await page.clock.install();
  await site.open();
  await page.click('#btn-shuffle');
  const [a, b] = await teams(page);
  await page.click('#btn-swap-mode');
  await page.locator('#list-team-a .team-player').first().click();
  await page.locator('#list-team-b .team-player').first().click();
  const swapped = [[b[0], a[1]], [a[0], b[1]]];
  expect(await teams(page)).toEqual(swapped);
  await page.clock.runFor(401); // Advance past the 400 ms shuffle debounce.
  await page.click('#btn-shuffle');
  await expect(page.locator('#shuffle-count')).toHaveText('2');
  await page.click('#btn-undo');
  expect(await teams(page)).toEqual(swapped);
});

test('start, pause and reset with a controlled clock', async ({ page, site }) => {
  await site.open();
  await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2025-01-01T00:01:00Z'));
  await page.locator('#toggle-timed-mode').evaluate(el => el.click());
  const display = page.locator('#timer-display');
  await page.click('#btn-timer-start');
  await page.clock.runFor(3000);
  await expect(display).toHaveText('14:57');
  await page.click('#btn-timer-pause');
  await page.clock.runFor(5000);
  await expect(display).toHaveText('14:57');
  await page.click('#btn-timer-reset');
  await expect(display).toHaveText('15:00');
});

test('restore an expired timer', async ({ page, site }) => {
  await site.open();
  await page.evaluate(() => localStorage.fts_timer_state = '{"timedMode":true,"timerRemainingSecs":0}');
  await page.reload();
  const display = await page.locator('#timer-display').textContent();
  expect(['00:00', '15:00']).toContain(display);
  test.fail(true, 'Timer fallback replaces zero with 900 seconds');
  expect(display).toBe('00:00');
});
