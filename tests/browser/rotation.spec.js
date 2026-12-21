const { test, expect } = require('./fixture');
const key = 'fts_rotation:/football-team-shuffler/';

async function seed(page, site) {
  await site.open();
  await page.evaluate(() => {
    const roster = Array.from({ length: 9 }, (_, i) => 'Player' + i);
    localStorage.fts_roster = JSON.stringify(roster);
    localStorage.fts_attendance = JSON.stringify(Object.fromEntries(roster.map((p, i) => [p, i !== 8])));
    localStorage.fts_last_teams = JSON.stringify({ teamA: ['Player8'], teamB: [] });
    localStorage.fts_timer_state = '{"timerRemainingSecs":456}';
  });
  await page.reload();
}

async function preview(page) {
  await page.click('#fair');
  await expect(page.locator('#participants')).toContainText('8 attending');
  await expect(page.locator('#participants')).not.toContainText('Player8');
  await page.click('#confirm-players');
  await expect(page.locator('#side')).toHaveValue('3');
  await expect(page.locator('#minutes')).toHaveValue('15');
  await page.click('#generate');
}

test('FTS-021 narrow offline setup, snapshot, reload and confirmed discard', async ({ page, site, context }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seed(page, site);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#btn-shuffle')).toBeVisible();
  const legacy = () => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => !k.startsWith('fts_rotation:'))));
  const before = await legacy();
  await preview(page);
  await page.selectOption('#side', '5');
  await expect(page.locator('#capacity')).toContainText('Insufficient');
  await page.selectOption('#side', '4');
  await expect(page.locator('#capacity')).toContainText('No bench');
  await page.selectOption('#side', '3');
  await page.fill('#minutes', '0');
  await expect(page.locator('#generate')).toBeDisabled();
  await page.fill('#minutes', '12');
  await expect(page.locator('#capacity')).toContainText('Partial');
  await page.click('#generate');
  await page.getByText('Regenerate formation').click();
  const teams = await page.locator('#lineup p').allTextContents();
  expect(teams.map(t => t.split(',').length)).toEqual([3, 3, 2]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.click('#save-draft');
  await expect(page.locator('#notice')).toContainText('Saved draft');
  expect(await legacy()).toEqual(before);
  const record = await page.evaluate(k => JSON.parse(localStorage[k]), key);
  expect(new Set(record.initialOrder).size).toBe(8);
  expect(record.config.minutes).toBe(12);
  await page.click('#classic');
  await expect(page.locator('#timer-display')).toBeAttached();
  await page.click('#btn-select-all');
  await page.reload();
  await page.click('#fair');
  await expect(page.locator('#lineup p')).toHaveText(teams);
  page.once('dialog', d => d.dismiss());
  await page.click('#discard');
  await expect(page.locator('#lineup p')).toHaveText(teams);
  page.once('dialog', d => d.accept());
  await page.click('#discard');
  await expect(page.locator('#participants')).toContainText('9 attending');
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBeNull();
});

test('FTS-021 recovery survives broken legacy rendering and running timer permits inspection only', async ({ page, site }) => {
  await seed(page, site);
  await preview(page);
  await page.click('#save-draft');
  await page.click('#classic');
  await page.locator('#toggle-timed-mode').evaluate(el => el.click());
  await page.click('#btn-timer-start');
  await page.locator('#toggle-timed-mode').evaluate(el => el.click());
  await page.click('#fair');
  await expect(page.locator('#inspection')).toContainText('Pause');
  await expect(page.locator('#inspection')).toContainText('Bench');
  await expect(page.locator('#rotation')).toBeHidden();
  await page.locator('#toggle-timed-mode').evaluate(el => el.click());
  await page.click('#btn-timer-pause');
  await page.click('#fair');
  await expect(page.locator('#discard')).toBeVisible();
  await page.evaluate(() => localStorage.fts_roster = '{}');
  await page.reload();
  await expect(page.locator('#legacy-error')).toBeVisible();
  await page.click('#fair');
  await expect(page.locator('#lineup p')).toHaveCount(3);
});

test('FTS-021 missing, malformed and unsupported data stay protected', async ({ page, site }) => {
  await site.open();
  await page.click('#fair');
  await expect(page.locator('#notice')).toContainText('Missing');
  await page.evaluate(() => localStorage.fts_attendance = '{');
  await page.reload();
  await page.click('#fair');
  await expect(page.locator('#notice')).toContainText('Malformed');
  for (const raw of ['{', '{"schemaVersion":2}', '{"schemaVersion":1}']) {
    await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, raw]);
    await page.reload();
    await page.click('#fair');
    await expect(page.locator('#notice')).toContainText('Storage unchanged');
    await expect(page.locator('#discard')).toBeHidden();
    expect(await page.evaluate(k => localStorage[k], key)).toBe(raw);
  }
});

test('FTS-021 failed write retains preview and allows retry', async ({ page, site }) => {
  await seed(page, site);
  await preview(page);
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function () {
      Storage.prototype.setItem = write;
      throw new DOMException('Quota exceeded');
    };
  });
  await page.click('#save-draft');
  await expect(page.locator('#notice')).toContainText('not saved');
  await expect(page.locator('#lineup p')).toHaveCount(3);
  await page.click('#save-draft');
  await expect(page.locator('#notice')).toContainText('Saved draft');
});

test('FTS-021 switching preserves teams and snapshot, foreign draft prevents overwrite', async ({ page, site }) => {
  await seed(page, site);
  await page.click('#btn-shuffle');
  const teams = await page.locator('.team-player').allTextContents();
  await preview(page);
  await page.click('#classic');
  await expect(page.locator('.team-player')).toHaveText(teams);
  await page.click('#btn-manage-roster');
  await page.fill('#input-new-player', 'LatePlayer');
  await page.click('#btn-add-player');
  await page.click('#btn-close-roster-modal');
  await page.click('#fair');
  await expect(page.locator('#participants')).not.toContainText('LatePlayer');
  await page.evaluate(k => localStorage[k] = '{"schemaVersion":9}', key);
  await page.click('#save-draft');
  await expect(page.locator('#notice')).toContainText('Reload');
  expect(await page.evaluate(k => localStorage[k], key)).toBe('{"schemaVersion":9}');
});

test('RF-01/02 discard resets setup and interval edits invalidate the preview', async ({ page, site }) => {
  await seed(page, site);
  await preview(page);
  const minutes = page.locator('#minutes');
  const generate = page.locator('#generate');
  for (const value of ['0', '1.5', '121', '']) {
    await minutes.fill(value);
    await expect(generate).toBeDisabled();
    await expect(page.locator('#capacity')).toContainText('1 to 120');
    await expect(page.locator('#save-draft')).toBeHidden();
    await expect(page.locator('#lineup')).toBeEmpty();
  }
  for (const value of ['1', '120']) {
    await minutes.fill(value);
    await generate.click();
    await expect(page.locator('#save-draft')).toBeVisible();
  }
  await page.selectOption('#side', '2');
  await generate.click();
  await page.click('#classic');
  await page.click('#fair');
  await expect(minutes).toHaveValue('120');
  await expect(page.locator('#confirm-players')).toBeHidden();
  for (const persist of [false, true]) {
    if (persist) {
      await minutes.fill('120');
      await generate.click();
      await page.click('#save-draft');
      await expect(page.locator('#setup')).toBeHidden();
      await expect(page.locator('#save-draft')).toBeHidden();
      await page.reload();
      await page.click('#fair');
      await expect(page.locator('#notice')).toContainText('120 min');
    }
    page.once('dialog', dialog => dialog.accept());
    await page.click('#discard');
    await expect(page.locator('#confirm-players')).toBeVisible();
    for (const id of ['preview', 'discard', 'save-draft']) await expect(page.locator('#' + id)).toBeHidden();
    await expect(page.locator('#lineup')).toBeEmpty();
    await page.click('#confirm-players');
    await expect(page.locator('#side')).toHaveValue('3');
    await expect(minutes).toHaveValue('15');
    await expect(generate).toHaveText('Generate formation');
  }
});

test('RF-01 another tab invalidates inspection and recovery requires reload', async ({ page, site, context }) => {
  await seed(page, site);
  await preview(page);
  await page.click('#save-draft');
  await page.click('#classic');
  await page.locator('#toggle-timed-mode').evaluate(el => el.click());
  await page.click('#btn-timer-start');
  await page.click('#fair');
  await expect(page.locator('#inspection')).toContainText('Bench');
  const other = await context.newPage();
  await other.goto(site.url);
  await other.evaluate(k => localStorage.removeItem(k), key);
  await expect(page.locator('#inspection')).toContainText('Reload');
  await expect(page.locator('#inspection')).not.toContainText('Bench');
  await page.click('#btn-timer-pause');
  await page.click('#fair');
  await expect(page.locator('#notice')).toContainText('Reload');
  await expect(page.locator('#discard')).toBeHidden();
  await expect(page.locator('#lineup')).toBeEmpty();
  await page.reload();
  await preview(page);
});

test('RF-02/03 preserve out-of-range drafts and recheck attendance before confirmation', async ({ page, site }) => {
  await seed(page, site);
  await page.click('#fair');
  const flags = await page.evaluate(() => localStorage.fts_attendance);
  await page.evaluate(() => localStorage.fts_attendance = '{}');
  await page.click('#confirm-players');
  await expect(page.locator('#notice')).toContainText('Team Shuffler');
  await expect(page.locator('#setup')).toBeHidden();
  await page.evaluate(value => localStorage.fts_attendance = value, flags);
  await preview(page);
  await page.click('#save-draft');
  const raw = await page.evaluate(k => {
    const draft = JSON.parse(localStorage[k]);
    draft.config.minutes = 121;
    return localStorage[k] = JSON.stringify(draft);
  }, key);
  await page.reload();
  await page.click('#fair');
  await expect(page.locator('#notice')).toContainText('Storage unchanged');
  await expect(page.locator('#discard')).toBeHidden();
  expect(await page.evaluate(k => localStorage[k], key)).toBe(raw);
});
