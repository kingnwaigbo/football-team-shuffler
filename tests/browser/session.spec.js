const { test, expect } = require('./fixture');
const key = 'fts_rotation:/football-team-shuffler/';
const read = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
const click = (page, id) => page.locator('#' + id).evaluate(button => button.click());
const phase = async (page, name) => expect.poll(async () => (await read(page))?.phase).toBe(name);

async function setup(page, site, n = 8) {
  await site.open();
  await page.evaluate(count => {
    const players = Array.from({ length: count }, (_, i) => 'Synthetic' + i);
    localStorage.fts_roster = JSON.stringify(players);
    localStorage.fts_attendance = JSON.stringify(Object.fromEntries(players.map(p => [p, true])));
  }, n);
  await page.reload();
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
  await click(page, 'fair');
  await click(page, 'confirm-players');
  await page.fill('#minutes', '1');
  await click(page, 'generate');
  await click(page, 'save-draft');
  await expect(page.locator('#start-session')).toBeVisible();
  return read(page);
}

async function start(page) {
  await click(page, 'start-session');
  await phase(page, 'active');
  await expect(page.locator('#pause-session')).toBeVisible();
}

async function accept(page, id) {
  page.once('dialog', dialog => dialog.accept());
  await click(page, id);
}

for (const n of [8, 10]) test('FTS-023 live expiry, delayed confirmation and summary with ' + n, async ({ page, site, context }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const draft = await setup(page, site, n);
  await start(page);
  expect((await read(page)).draft).toEqual(draft);
  expect(await page.evaluate(k => JSON.parse(localStorage[k + ':draft-backup']), key)).toEqual(draft);
  await page.clock.fastForward(1234);
  await click(page, 'pause-session');
  await phase(page, 'paused');
  const paused = await read(page);
  expect(paused.activeMs).toBe(1234);
  await page.clock.fastForward(92000);
  expect(await read(page)).toEqual(paused);
  await page.reload();
  await expect(page.locator('#resume-session')).toBeVisible();
  await click(page, 'resume-session');
  await phase(page, 'active');
  await page.clock.fastForward(80000);
  await phase(page, 'pending');
  const pending = await read(page);
  expect(pending.activeMs).toBe(60000);
  expect(pending.current).toEqual(draft.formation);
  await expect(page.locator('#countdown')).toHaveText('0:00');
  await expect(page.locator('#reason')).toContainText('Team A');
  const names = await page.locator('#incoming').textContent();
  expect(names.split(', ')).toHaveLength(Math.min(3, n - 6));
  await page.clock.fastForward(180000);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('#incoming')).toHaveText(names);
  expect(await read(page)).toEqual(pending);
  await page.evaluate(() => {
    const button = document.getElementById('confirm-rotation');
    button.click();
    button.click();
  });
  await phase(page, 'active');
  const next = await read(page);
  expect(next.sequence).toBe(1);
  expect(next.activeMs).toBe(60000);
  expect(next.current.teamB).toEqual(draft.formation.teamB);
  expect(next.current.teamA.filter(id => draft.formation.bench.includes(id))).toHaveLength(Math.min(3, n - 6));
  await page.clock.fastForward(3123);
  await accept(page, 'end-session');
  await phase(page, 'ended');
  const ended = await read(page);
  expect(ended.activeMs).toBe(63123);
  await expect(page.locator('#player-stats tr')).toHaveCount(n);
  await expect(page.locator('#final-times')).toContainText('1:03');
  await page.reload();
  expect(await read(page)).toEqual(ended);
  await expect(page.locator('#session-summary')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await accept(page, 'new-session');
  await expect(page.locator('#setup')).toBeVisible();
  expect(await read(page)).toBeNull();
});

test('FTS-023 background delay and interruption require separate clock decisions', async ({ page, site }) => {
  await setup(page, site);
  await start(page);
  await page.clock.fastForward(18000);
  await expect.poll(async () => (await read(page)).activeMs).toBe(18000);
  await page.clock.fastForward(2000);
  await page.reload();
  await expect(page.locator('#recover-time')).toBeVisible();
  await page.clock.fastForward(80000);
  expect((await read(page)).activeMs).toBe(18000);
  await click(page, 'credit-time');
  await phase(page, 'paused');
  expect((await read(page)).activeMs).toBe(20000);
  await click(page, 'resume-session');
  await phase(page, 'active');
  await page.clock.setSystemTime(new Date('2026-01-01T04:00:00Z'));
  await page.clock.fastForward(500);
  await expect(page.locator('#recover-time')).toBeVisible();
  await expect(page.locator('#credit-time')).toHaveText('Count time to expiry');
  expect((await read(page)).activeMs).toBe(20000);
  await click(page, 'keep-time');
  await phase(page, 'paused');
  await accept(page, 'end-session');
  await phase(page, 'ended');
  expect((await read(page)).activeMs).toBe(20000);
});

test('RF-023-01 suspended clock freezes the offer and requires a new decision at expiry', async ({ page, site }) => {
  await setup(page, site);
  await start(page);
  await page.clock.fastForward(10000);
  await expect.poll(async () => (await read(page)).activeMs).toBe(10000);
  const checkpoint = await read(page);
  async function suspend(ms) {
    // Move only the wall clock, then simulate the first visibility callback on return.
    const before = await page.evaluate(() => [Date.now(), performance.now()]);
    await page.clock.setSystemTime(new Date(before[0] + ms));
    expect(await page.evaluate(() => performance.now())).toBe(before[1]);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.locator('#gap-message')).toContainText('uncertain');
  }
  await suspend(12000);
  await expect(page.locator('#gap-message')).toContainText('0:12');
  await page.clock.fastForward(90000);
  expect(await read(page)).toEqual(checkpoint);
  await click(page, 'credit-time');
  await phase(page, 'paused');
  await page.clock.fastForward(5000);
  expect((await read(page)).activeMs).toBe(22000);
  await click(page, 'resume-session');
  await phase(page, 'active');
  await suspend(120000);
  await expect(page.locator('#gap-message')).toContainText('0:38');
  expect((await read(page)).activeMs).toBe(22000);
  await click(page, 'credit-time');
  await phase(page, 'pending');
  await page.clock.fastForward(90000);
  const pending = await read(page);
  expect(pending.activeMs).toBe(60000);
  expect(pending.sequence).toBe(0);
  expect(pending.current).toEqual(checkpoint.current);
});

test('RF-023-01 rollback between checkpoints only allows keeping verified time', async ({ page, site }) => {
  await setup(page, site);
  await start(page);
  await page.clock.fastForward(3000);
  await page.clock.setSystemTime(new Date('2026-01-01T00:01:02Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('#recover-time')).toBeVisible();
  await expect(page.locator('#credit-time')).toBeHidden();
  await click(page, 'keep-time');
  await phase(page, 'paused');
  expect((await read(page)).activeMs).toBe(0);
});

test('RF-023-02 classic timer inspects current schema-2 teams without mutating the session', async ({ page, site }) => {
  await setup(page, site);
  await start(page);
  await page.clock.fastForward(60000);
  await phase(page, 'pending');
  await click(page, 'confirm-rotation');
  await phase(page, 'active');
  await accept(page, 'classic');
  await phase(page, 'paused');
  const bytes = await page.evaluate(k => localStorage.getItem(k), key);
  const { current, draft } = JSON.parse(bytes);
  expect(current).not.toEqual(draft.formation);
  await click(page, 'toggle-timed-mode');
  await click(page, 'btn-timer-start');
  await click(page, 'fair');
  await expect(page.locator('#inspection')).toContainText('Saved session · paused · Interval 2 · Read only');
  const names = new Map(draft.players.map(p => [p.id, p.name]));
  await expect(page.locator('#inspection p')).toHaveText(['teamA', 'teamB', 'bench'].map((group, i) =>
    ['Team A', 'Team B', 'Bench'][i] + ' · ' + current[group].map(id => names.get(id)).join(', ')));
  await expect(page.locator('#rotation')).toBeHidden();
  await click(page, 'resume-session');
  await page.clock.fastForward(2000);
  expect(await page.evaluate(k => localStorage.getItem(k), key)).toBe(bytes);
  expect(await page.evaluate(() => state.timerRunning)).toBe(true);
});

test('FTS-023 pending end never swaps, classic switch pauses and attendance stays frozen', async ({ page, site }) => {
  const draft = await setup(page, site);
  await start(page);
  await page.clock.fastForward(1000);
  await accept(page, 'classic');
  await phase(page, 'paused');
  await page.locator('.player-card').first().click();
  await click(page, 'toggle-timed-mode');
  await click(page, 'btn-timer-start');
  await click(page, 'fair');
  await expect(page.locator('#inspection')).toContainText('Pause');
  await click(page, 'btn-timer-pause');
  await click(page, 'fair');
  await click(page, 'resume-session');
  await phase(page, 'active');
  await page.clock.fastForward(80000);
  await phase(page, 'pending');
  await accept(page, 'end-session');
  await phase(page, 'ended');
  const x = await read(page);
  expect(x.current).toEqual(draft.formation);
  expect(x.draft).toEqual(draft);
  expect(x.sequence).toBe(0);
});

test('FTS-023 stale tab and failed confirmation stop mutations', async ({ page, site, context }) => {
  await setup(page, site);
  await start(page);
  await page.clock.fastForward(70000);
  await phase(page, 'pending');
  const pending = await read(page);
  const second = await context.newPage();
  await second.goto(site.url);
  await expect(second.locator('#confirm-rotation')).toBeVisible();
  await page.evaluate(k => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, data) {
      if (name === k) throw new DOMException('No storage');
      return write.call(this, name, data);
    };
  }, key);
  await click(page, 'confirm-rotation');
  await expect(page.locator('#notice')).toContainText('Timing stopped');
  expect(await read(page)).toEqual(pending);
  await page.reload();
  await click(second, 'confirm-rotation');
  await phase(second, 'active');
  await expect(page.locator('#notice')).toContainText('another tab');
  await expect(page.locator('#confirm-rotation')).toBeHidden();
  expect((await read(page)).sequence).toBe(1);
});

test('FTS-023 offline interruption offer caps at expiry and never auto-confirms', async ({ page, site, context }) => {
  await setup(page, site);
  await start(page);
  const original = await read(page);
  await context.setOffline(true);
  await page.clock.setSystemTime(new Date('2026-01-01T00:31:00Z'));
  await page.reload();
  await expect(page.locator('#credit-time')).toHaveText('Count time to expiry');
  await page.clock.fastForward(65000);
  expect(await read(page)).toEqual(original);
  await click(page, 'credit-time');
  await phase(page, 'pending');
  const pending = await read(page);
  expect(pending.activeMs).toBe(60000);
  expect(pending.current).toEqual(original.current);
  expect(pending.sequence).toBe(0);
});

test('FTS-023 backup recovery is explicit and a failed active checkpoint stops the clock', async ({ page, site }) => {
  const draft = await setup(page, site);
  await start(page);
  const original = await read(page);
  await page.evaluate(k => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name !== k) return write.call(this, name, value);
    };
  }, key);
  await page.clock.fastForward(6000);
  await expect(page.locator('#notice')).toContainText('verification failed');
  await page.clock.fastForward(65000);
  expect(await read(page)).toEqual(original);
  await page.evaluate(k => localStorage.removeItem(k), key);
  await page.reload();
  await click(page, 'fair');
  await expect(page.locator('#restore-draft')).toBeVisible();
  expect(await read(page)).toBeNull();
  await click(page, 'restore-draft');
  await phase(page, 'draft');
  expect(await read(page)).toEqual(draft);
  await start(page);
  await page.clock.fastForward(2500);
  await accept(page, 'end-session');
  await phase(page, 'ended');
  expect((await read(page)).activeMs).toBe(2500);
  await expect(page.locator('#final-times')).toHaveText('Active 0:02 · Playing-time gap 0:02');
});
