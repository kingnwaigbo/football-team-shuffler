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
  for (const path of ['./', 'index.html', 'manifest.json', 'icon-192.png', 'icon-512.png']) {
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
