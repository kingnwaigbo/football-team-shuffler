const { test, expect } = require('./fixture');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

async function update(page) {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return new Promise((resolve, reject) => {
      registration.onupdatefound = () => {
        const worker = registration.installing;
        worker.onstatechange = () => {
          if (['activated', 'redundant'].includes(worker.state)) resolve(worker.state);
        };
      };
      registration.update().catch(reject);
    });
  });
}

test('v2 survives failed install, upgrades live and works offline in isolation', async ({ page, site, context }) => {
  const current = site.worker;
  site.worker = readFileSync(join(__dirname, 'legacy-v2.js'), 'utf8');
  await site.open();
  await page.getByText('TestD', { exact: true }).click();
  await page.click('#btn-shuffle');
  const saved = await page.evaluate(async () => {
    localStorage.fts_timer_state = '{"timerRemainingSecs":123,"timedMode":true}';
    const foreign = await caches.open('other');
    await foreign.put('./', new Response('foreign'));
    await foreign.put('./probe', new Response('foreign'));
    return { ...localStorage };
  });

  async function reloadOffline() {
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('.player-card.selected')).toHaveCount(3);
    expect(await page.evaluate(() => ({ ...localStorage }))).toEqual(saved);
    expect(await page.evaluate(() => [state.teamA, state.teamB, state.timerRemainingSecs]))
      .toEqual([...['teamA', 'teamB'].map(key => JSON.parse(saved.fts_last_teams)[key]), 123]);
  }

  site.worker = current.replace("'./icon-512.png'", "'./missing.png'");
  expect(await update(page)).toBe('redundant');
  await reloadOffline();
  await context.setOffline(false);
  site.worker = current;
  expect(await update(page)).toBe('activated');
  const keys = await page.evaluate(() => caches.keys());
  expect(keys).toEqual(expect.arrayContaining(['other', 'football-shuffler-v2']));
  expect(await page.evaluate(async () => (await fetch('./probe')).status)).toBe(404);

  // Remove the legacy fallback so only the new worker can serve the app.
  await page.evaluate(() => caches.delete('football-shuffler-v2'));
  await reloadOffline();
  for (const path of ['./', 'index.html', 'rotation.js', 'rotation-engine.js', 'rotation-session.js', 'manifest.json', 'icon-192.png', 'icon-512.png']) {
    expect(await page.evaluate(async path => (await fetch(path)).ok, path)).toBe(true);
  }
  for (const smart of [false, true]) {
    const result = await page.evaluate(smart => {
      state.smartMix = smart;
      executeShuffle();
      return [state.teamA, state.teamB];
    }, smart);
    expect(result.flat().sort()).toEqual(['TestA', 'TestB', 'TestC']);
    expect(Math.abs(result[0].length - result[1].length)).toBeLessThanOrEqual(1);
  }
});

test('FTS-021 scoped v3 upgrades to v7 with offline rotation assets', async ({ page, site, context }) => {
  const current = site.worker;
  const prefix = 'football-shuffler:' + encodeURIComponent(site.url) + ':v';
  site.worker = current.replace('VERSION = 7', 'VERSION = 3').replace("'./rotation.js', './rotation-engine.js', './rotation-session.js', ", '');
  await site.open();
  expect(await page.evaluate(() => caches.keys())).toContain(prefix + '3');
  await page.click('#btn-select-all');
  const before = await page.evaluate(() => ({ ...localStorage }));
  site.worker = current;
  expect(await update(page)).toBe('activated');
  expect(await page.evaluate(() => caches.keys())).toEqual([prefix + '7']);
  await context.setOffline(true);
  await page.reload();
  await page.click('#fair');
  await expect(page.locator('#participants')).toContainText('4 attending');
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual(before);
});

test('RF-04 upgrade actual d795eb8 installation and use rotation offline', async ({ page, site, context }) => {
  const { execFileSync } = require('node:child_process');
  const release = 'd795eb8f6cf1ed59914479b4eb0370e3f8a31e23';
  const files = ['index.html', 'sw.js', 'manifest.json', 'icon-192.png', 'icon-512.png'];
  site.baseline = new Map(files.map(file => [file, execFileSync('git', ['show', release + ':' + file])]));
  const prefix = 'football-shuffler:' + encodeURIComponent(site.url) + ':v';
  const roster = Array.from({ length: 9 }, (_, i) => 'Upgrade' + i);
  await site.open();
  await expect(page.locator('#fair')).toHaveCount(0);
  expect(await page.evaluate(() => caches.keys())).toEqual([prefix + '3']);
  await page.evaluate(async names => {
    localStorage.fts_roster = JSON.stringify(names);
    localStorage.fts_attendance = JSON.stringify(Object.fromEntries(names.map((name, i) => [name, i < 8])));
    localStorage.fts_timer_state = JSON.stringify({ timedMode: true, timerRemainingSecs: 123, timerRunning: false });
    const foreign = await caches.open('unrelated-app');
    await foreign.put('./probe', new Response('preserved'));
  }, roster);
  await page.reload();
  await page.click('#btn-shuffle');
  const before = await page.evaluate(() => ({ ...localStorage }));
  const teams = JSON.parse(before.fts_last_teams);
  expect([...teams.teamA, ...teams.teamB].sort()).toEqual(roster.slice(0, 8));
  async function verifyLegacy() {
    expect(await page.evaluate(() => ({ ...localStorage }))).toEqual(before);
    expect(await page.evaluate(() => [state.roster, state.attendance, state.teamA, state.teamB, state.timerRemainingSecs]))
      .toEqual([roster, JSON.parse(before.fts_attendance), teams.teamA, teams.teamB, 123]);
    await expect(page.locator('#timer-display')).toHaveText('02:03');
    await expect(page.locator('.player-card.selected')).toHaveCount(8);
  }
  await verifyLegacy();
  site.baseline = null;
  expect(await update(page)).toBe('activated');
  await expect(page.locator('#fair')).toHaveCount(0);
  expect((await page.evaluate(() => caches.keys())).sort()).toEqual([prefix + '7', 'unrelated-app'].sort());
  await context.setOffline(true);
  const script = page.waitForResponse(site.url + 'rotation.js');
  await page.reload();
  const response = await script;
  expect(response.ok() && response.fromServiceWorker()).toBe(true);
  await verifyLegacy();
  expect(await page.evaluate(async () => (await (await caches.open('unrelated-app')).match('./probe')).text()))
    .toBe('preserved');
  await page.click('#fair');
  await expect(page.locator('#participants')).toContainText('8 attending');
  await page.click('#confirm-players');
  await page.click('#generate');
  await expect(page.locator('#lineup p')).toHaveCount(3);
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual(before);
});

for (const [version, release] of [
  [5, 'f69f1103fa7f97853def4c1adb2331031768b901'],
  [6, 'a3f3d1bd41aab71956810e0b9d493091e6f088e5']
]) test('FTS-023 actual v' + version + ' teams, paused timer and draft survive offline v7 upgrade', async ({ page, site, context }) => {
  const { execFileSync } = require('node:child_process');

  const files = ['index.html', 'rotation.js', 'sw.js', 'manifest.json', 'icon-192.png', 'icon-512.png'];
  if (version === 6) files.push('rotation-engine.js');
  site.baseline = new Map(files.map(file => [file, execFileSync('git', ['show', release + ':' + file])]));
  const prefix = 'football-shuffler:' + encodeURIComponent(site.url) + ':v';
  await site.open();
  expect(await page.evaluate(() => caches.keys())).toEqual([prefix + version]);
  await page.evaluate(async () => {
    const names = Array.from({ length: 8 }, (_, i) => 'Fixture' + i);
    localStorage.fts_roster = JSON.stringify(names);
    localStorage.fts_attendance = JSON.stringify(Object.fromEntries(names.map(name => [name, true])));
    localStorage.fts_timer_state = JSON.stringify({
      timedMode: true, timerDurationMins: 15, timerRemainingSecs: 123, timerRunning: false, timerEndTime: null
    });
    await (await caches.open('another-scope')).put('./probe', new Response('intact'));
  });
  await page.reload();
  await page.click('#btn-shuffle');
  const teams = await page.evaluate(() => JSON.parse(localStorage.fts_last_teams));
  expect(teams.teamA).toHaveLength(4);
  expect(teams.teamB).toHaveLength(4);
  expect([...teams.teamA, ...teams.teamB].sort()).toEqual(Array.from({ length: 8 }, (_, i) => 'Fixture' + i));
  async function verifyLegacy() {
    expect(await page.evaluate(() => [state.teamA, state.teamB, state.timedMode, state.timerRunning, state.timerRemainingSecs]))
      .toEqual([teams.teamA, teams.teamB, true, false, 123]);
    await expect(page.locator('#timer-display')).toHaveText('02:03');
  }
  await verifyLegacy();
  for (const id of ['fair', 'confirm-players', 'generate', 'save-draft']) await page.click('#' + id);
  const saved = await page.evaluate(() => ({ ...localStorage }));
  const key = 'fts_rotation:/football-team-shuffler/';
  expect(JSON.parse(saved[key]).schemaVersion).toBe(1);
  site.baseline = null;
  expect(await update(page)).toBe('activated');
  expect((await page.evaluate(() => caches.keys())).sort()).toEqual([prefix + '7', 'another-scope'].sort());
  await context.setOffline(true);
  const script = page.waitForResponse(site.url + 'rotation-session.js');
  await page.reload();
  expect((await script).fromServiceWorker()).toBe(true);
  await verifyLegacy();
  await page.click('#fair');
  await expect(page.locator('#lineup p')).toHaveCount(3);
  await expect(page.locator('#start-session')).toBeVisible();
  expect(await page.evaluate(key => {
    const start = rotationEngine.start(JSON.parse(localStorage.getItem(key)));
    return rotationEngine.propose(rotationEngine.advance(start, 900000)).reason.code;
  }, key)).toBe('SIDE_A');
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual(saved);
  expect(await page.evaluate(async () => (await (await caches.open('another-scope')).match('./probe')).text()))
    .toBe('intact');
});
