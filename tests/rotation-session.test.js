const test = require('node:test');
const assert = require('node:assert/strict');
const session = require('../rotation-session');
const engine = require('../rotation-engine');
const { generate } = require('../rotation');

const draft = generate({
  schemaVersion: 1, sessionId: 'test', phase: 'draft', revision: 1, savedAtMs: 0,
  players: Array.from({ length: 8 }, (_, i) => ({ id: 'test-' + i, name: 'Test ' + i }))
}, { side: 3, minutes: 1 }, () => 0.25);
const source = JSON.stringify(draft);
const active = engine.start(draft);

function fixture(fault = () => false) {
  const records = new Map([['primary', source]]);
  const db = session.store({
    getItem: k => records.get(k) ?? null,
    setItem(k, value) {
      if (!fault(k, records)) records.set(k, value);
    },
    removeItem: k => records.delete(k)
  }, 'primary');
  return { records, db };
}

test('FTS-023 verified draft migration and exact revision checkpoint round trip', () => {
  const { db, records } = fixture();
  const first = db.save(source, active, 200);
  assert.equal(records.get(db.backup), source);
  assert.deepEqual(session.decode(first), { state: active, at: 200 });
  assert.throws(() => db.save(source, active, 400), /another tab/);
  assert.throws(() => db.save(first, active, 400), /transition/);
  const pending = engine.advance(active, 61000);
  const second = db.save(first, pending, 62000);
  assert.deepEqual(engine.propose(session.decode(second).state), engine.propose(pending));
  assert.throws(() => db.clear(second));
  const last = db.save(second, engine.end(pending), 65000);
  db.clear(last);
  assert.equal(records.size, 0);
});

test('FTS-023 storage faults, stale bytes and failed verification stop before further writes', () => {
  for (const mode of ['backup', 'quota', 'race', 'readback', 'conflict', 'stale']) {
    const { db, records } = fixture((k, map) => {
      if (k !== 'primary') {
        if (mode === 'race') map.set('primary', 'other');
        return mode === 'backup';
      }
      if (mode === 'quota') throw Error('quota');
      if (mode === 'readback') {
        map.set('primary', 'foreign write');
        return true;
      }
    });
    if (mode === 'conflict') records.set(db.backup, 'unrelated');
    if (mode === 'stale') records.set('primary', source + ' ');
    assert.throws(() => db.save(source, active, 123));
    assert.equal(db.read(), { race: 'other', readback: 'foreign write', stale: source + ' ' }[mode] ?? source);
    if (['quota', 'race', 'readback'].includes(mode)) assert.equal(records.get(db.backup), source);
    if (mode === 'conflict') assert.equal(records.get(db.backup), 'unrelated');
  }
});

test('FTS-023 timestamps, suspension, invalid checkpoints and capped recovery', () => {
  const anchor = { mono: 100, wall: 1000 };
  assert.equal(session.elapsed(anchor, { mono: 60100, wall: 61000 }), 60000);
  for (const now of [{ mono: 99, wall: 1000 }, { mono: 200, wall: 999 },
    { mono: 200, wall: 9000 }, { mono: NaN, wall: 1100 }]) assert.equal(session.elapsed(anchor, now), null);
  const part = engine.advance(active, 12345);
  assert.equal(session.offer(part, 300, 999999), 47655);
  assert.equal(session.offer(part, 300, 500), 200);
  for (const at of [-1, null, 1.5, NaN, Infinity, 501]) assert.equal(session.offer(part, at, 500), null);
  for (const clock of [null, { version: 2, revision: 2 }, { version: 1, revision: 3 }]) {
    assert.throws(() => session.decode(JSON.stringify({ ...active, clock })), /checkpoint/);
  }
});

test('RF-023-01 suspended monotonic time offers only the uncredited wall gap up to expiry', () => {
  const part = engine.advance(active, 12345);
  const saved = { wall: 30000, mono: 25000 };
  for (const gap of [3000, 47654, 47655, 47656, 3600000]) {
    const now = { wall: saved.wall + gap, mono: saved.mono };
    assert.equal(session.elapsed(saved, now), null);
    assert.equal(session.suspensionOffer(part, saved, now), Math.min(gap, 47655));
  }
  assert.equal(session.suspensionOffer(part, saved, { wall: 40000, mono: 26000 }), 10000);
  assert.equal(part.activeMs, 12345);
});

test('RF-023-01 backward or invalid samples and a lagging wall clock cannot offer credit', () => {
  const saved = { wall: 30000, mono: 25000 };
  for (const now of [{ wall: 29999, mono: 25001 }, { wall: 60000, mono: 24999 },
    { wall: 31000, mono: 30000 }, { wall: Infinity, mono: 25000 }, { wall: 40000, mono: NaN }]) {
    assert.equal(session.elapsed(saved, now), null);
    assert.equal(session.suspensionOffer(active, saved, now), null);
  }
  for (const bad of [null, NaN, -1, Infinity, 0.5]) {
    for (const field of ['wall', 'mono']) {
      assert.equal(session.suspensionOffer(active, { ...saved, [field]: bad }, { wall: 60000, mono: 25000 }), null);
    }
  }
});

test('FTS-023 recovery backup cannot replace a newer primary or a changed backup', () => {
  const { db, records } = fixture();
  const live = db.save(source, active, 200);
  assert.throws(() => db.restore(source), /another tab/);
  assert.equal(db.read(), live);
  records.delete('primary');
  records.set(db.backup, source + ' ');
  assert.throws(() => db.restore(source), /changed/);
  assert.equal(db.read(), null);
});
