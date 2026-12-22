const { test: base, expect } = require('@playwright/test');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const scope = '/football-team-shuffler/';
const read = file => readFileSync(join(__dirname, '../..', file));
const assets = new Map([
  ['rotation-engine.js', 'application/javascript'], ['rotation-session.js', 'application/javascript'],
  ['index.html', 'text/html; charset=utf-8'], ['sw.js', 'application/javascript'],
  ['rotation.js', 'application/javascript'], ['manifest.json', 'application/json'], ['icon-192.png', 'image/png'], ['icon-512.png', 'image/png']
]);

const test = base.extend({
  site: async ({ page }, use) => {
    const site = { worker: read('sw.js').toString() };
    const server = createServer((req, res) => {
      const file = req.url.slice(scope.length) || 'index.html';
      if (!req.url.startsWith(scope) || !assets.has(file) || (site.baseline && !site.baseline.has(file))) return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': assets.get(file), 'Cache-Control': 'no-store' });
      if (site.baseline) return res.end(site.baseline.get(file));
      res.end(file === 'sw.js' ? site.worker : read(file));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    site.url = 'http://127.0.0.1:' + server.address().port + scope;
    site.open = async () => {
      await page.goto(site.url);
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)).toBe(site.url);
    };
    try {
      await page.addInitScript(() => {
        if (!localStorage.fts_roster) localStorage.fts_roster = JSON.stringify(['TestA', 'TestB', 'TestC', 'TestD']);
      });
      await use(site);
    } finally {
      server.close();
      server.closeAllConnections();
    }
  }
});

module.exports = { test, expect };
