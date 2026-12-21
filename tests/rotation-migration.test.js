// Executable FTS-023 boundary contract only. No production persistence.
const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../rotation-engine');
const { generate } = require('../rotation');
const players = Array.from({ length: 7 }, (_, i) => ({ id: 'fixture-' + i, name: 'Player ' + i }));
const draft = generate({
  sessionId: 'fixture', players, phase: 'draft', revision: 1, savedAtMs: 0, schemaVersion: 1
}, { side: 3, minutes: 15 }, () => 0.25);
const source = JSON.stringify(draft);

function explicitStart(store, reviewed) {
  const original = engine.validateDraft(JSON.parse(reviewed));
  function fresh() {
    const bytes = store.get('session');
    if (bytes !== reviewed || JSON.parse(bytes).revision !== original.revision) throw Error('stale');
  }
  fresh();
  const candidate = engine.start(original);
  const bytes = JSON.stringify(engine.validateSession(candidate));
  const backup = store.get('backup');
  if (backup !== undefined && backup !== reviewed) throw Error('backup conflict');
  if (backup === undefined) store.set('backup', reviewed);
  if (store.get('backup') !== reviewed) throw Error('backup unavailable');
  fresh();
  store.set('session', bytes);
  const saved = store.get('session');
  if (saved !== bytes) throw Error('unverified write');
  return engine.validateSession(JSON.parse(saved));
}

test('PD-09 explicit start verifies backup and read-back before accepting schema 2', () => {
  const store = new Map([['session', source]]);
  assert.deepEqual(explicitStart(store, source).draft, draft);
  assert.equal(store.get('backup'), source);
  assert.throws(() => explicitStart(store, source), /stale/);
});

test('PD-09 stale bytes, backup failure, quota and read-back conflict preserve recovery', () => {
  for (const mode of ['stale', 'revision', 'conflict', 'backup', 'race', 'quota', 'readback']) {
    const store = new Map([['session', source]]);
    if (mode === 'stale') store.set('session', source + ' ');
    if (mode === 'revision') store.set('session', JSON.stringify({ ...draft, revision: 2 }));
    if (mode === 'conflict') store.set('backup', 'prior recovery');
    const before = store.get('session');
    store.set = (key, value) => {
      if (mode === 'backup' && key === 'backup') return;
      if (mode === 'quota' && key === 'session') throw Error('quota');
      Map.prototype.set.call(store, key, value);
      if ((mode === 'race' && key === 'backup') || (mode === 'readback' && key === 'session')) {
        Map.prototype.set.call(store, 'session', 'foreign bytes');
      }
    };
    assert.throws(() => explicitStart(store, source), /stale|backup|quota|unverified/);
    assert.equal(store.get('session'), ['race', 'readback'].includes(mode) ? 'foreign bytes' : before);
    if (['race', 'quota', 'readback'].includes(mode)) assert.equal(store.get('backup'), source);
    if (mode === 'conflict') assert.equal(store.get('backup'), 'prior recovery');
  }
});
