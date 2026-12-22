const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(require.resolve('../sw.js'), 'utf8');

function worker(path = '/football/', stores = new Map()) {
  const scope = 'https://example.org' + path;
  const handlers = {};
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async key => stores.delete(key),
    match: async request => {
      for (const cache of stores.values()) {
        const hit = await cache.match(request);
        if (hit) return hit;
      }
    },
    open: async key => {
      if (!stores.has(key)) {
        const urls = new Set();
        stores.set(key, {
          addAll: async assets => assets.forEach(asset => urls.add(new URL(asset, scope).href)),
          match: async request => urls.has(request.url) ? scope : undefined
        });
      }
      return stores.get(key);
    }
  };
  const self = {
    location: new URL('sw.js', scope), registration: { scope },
    clients: { claim() {} }, skipWaiting() {},
    addEventListener(type, fn) { handlers[type] = fn; }
  };
  vm.runInNewContext(source, { self, caches, URL, fetch: async () => 'network' });
  function dispatch(type, asset = './') {
    let result;
    const capture = promise => { result = promise; };
    handlers[type]({ waitUntil: capture, respondWith: capture,
      request: { method: 'GET', url: new URL(asset, scope).href } });
    return result;
  }
  return { stores, dispatch, scope };
}

test('FTS-001 activation preserves unrelated and ambiguous legacy caches', async () => {
  const { stores, dispatch } = worker();
  await dispatch('install');
  for (const key of ['other-pwa', 'football-shuffler-v1', 'football-shuffler-v2']) stores.set(key, {});
  const before = [...stores.keys()];
  await dispatch('activate');
  assert.deepEqual([...stores.keys()], before);
});

test('FTS-001 fetch ignores foreign hits for both cached and missing assets', async () => {
  const { stores, dispatch, scope } = worker();
  stores.set('other-pwa', { match: async () => 'foreign' });
  await dispatch('install');
  assert.equal(await dispatch('fetch'), scope);
  assert.equal(await dispatch('fetch', 'missing'), 'network');
});

test('FTS-001 cleanup removes only older versions of this exact scope', async () => {
  const { stores, dispatch, scope } = worker();
  const nested = worker('/football/demo/', stores);
  await dispatch('install');
  await nested.dispatch('install');
  assert.equal(stores.size, 2);
  const prefix = 'football-shuffler:' + encodeURIComponent(scope) + ':v';
  const old = prefix + '4';
  stores.set(prefix + '99', {});
  stores.set(prefix + '1-backup', {});
  const keep = [...stores.keys()];
  stores.set(old, {});
  await dispatch('activate');
  assert.deepEqual([...stores.keys()], keep);
  assert.equal(await nested.dispatch('fetch'), nested.scope);
  assert.equal(dispatch('fetch', '../other/'), undefined);
  for (const asset of ['./', 'index.html', 'rotation.js', 'rotation-engine.js', 'rotation-session.js', 'manifest.json', 'icon-192.png', 'icon-512.png']) {
    assert.equal(await dispatch('fetch', asset), scope);
  }
});

test('FTS-001 failed precache rejects installation and preserves previous cache', async () => {
  const { stores, dispatch, scope } = worker();
  const prefix = 'football-shuffler:' + encodeURIComponent(scope) + ':v';
  const previous = { match: async () => 'working' };
  stores.set(prefix + '2', previous);
  stores.set(prefix + '7', { addAll: async () => { throw Error('missing asset'); } });
  await assert.rejects(dispatch('install'), /missing asset/);
  assert.equal(stores.get(prefix + '2'), previous);
});
