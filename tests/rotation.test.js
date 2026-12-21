const test = require('node:test');
const assert = require('node:assert/strict');
const { attending, capacity, generate, validate } = require('../rotation');

test('FTS-021 strict attendance and normalized names', () => {
  assert.deepEqual(attending([' A ', 'B'], { ' A ': true, B: false }), ['A']);
  for (const names of [['A', 'A'], ['a b', ' A  B '], [' '], [2], null])
    assert.throws(() => attending(names, {}), /name|roster/i);
  for (const flags of [null, [], {}, { A: 1 }, { A: 'false' }, { B: true }, { A: true, B: false }])
    assert.throws(() => attending(['A'], flags));
});

function form(n, side) {
  const players = Array.from({ length: n }, (_, i) => ({ id: 'session-' + i, name: 'Test' + i }));
  return generate({ sessionId: 'session', players }, { side, minutes: 15 }, () => 0);
}

test('FTS-021 configuration and partition across 2v2 to 5v5', () => {
  for (const side of [1, 2.5, 6, '3']) assert.throws(() => form(12, side));
  for (const minutes of [0, -1, 1.5, NaN, Infinity, '15', Number.MAX_SAFE_INTEGER])
    assert.throws(() => capacity(8, { side: 3, minutes }));
  for (let side = 2; side <= 5; side++) {
    for (let n = 0; n <= 30; n++) {
      if (n <= side * 2) {
        assert.throws(() => form(n, side), n === side * 2 ? /No bench/ : /Insufficient/);
        continue;
      }
      const { formation, initialOrder, players, config } = form(n, side);
      assert.match(capacity(n, config), n >= 3 * side ? /Full-side/ : /Partial/);
      assert.deepEqual(Object.values(formation).map(a => a.length), [side, side, n - 2 * side]);
      assert.deepEqual(Object.values(formation).flat(), initialOrder);
      assert.deepEqual(initialOrder, [...players.slice(1), players[0]].map(p => p.id));
    }
  }
});

test('FTS-021 reject corrupt draft records', () => {
  const good = { ...form(10, 3), schemaVersion: 1, revision: 1, phase: 'draft', savedAtMs: 42 };
  assert.deepEqual(validate(JSON.parse(JSON.stringify(good))), good);
  for (const patch of [{ schemaVersion: 2 }, { phase: 'live' }, { sessionId: '' }, { revision: -1 },
    { initialOrder: good.initialOrder.toReversed() }, { formation: { ...good.formation, bench: [] } },
    { players: good.players.with(0, good.players[1]) }, { initialOrder: good.initialOrder.with(0, 'unknown') }])
    assert.throws(() => validate({ ...good, ...patch }));
});

test('RF-02 interval boundaries apply to generation and stored drafts', () => {
  const draft = { ...form(8, 3), schemaVersion: 1, phase: 'draft', revision: 1, savedAtMs: 42 };
  for (const minutes of [1, 15, 120]) {
    const config = { side: 3, minutes };
    assert.equal(generate(draft, config).config.minutes, minutes);
    assert.equal(validate({ ...draft, config }).config.minutes, minutes);
  }
  for (const minutes of [0, 1.5, 120.1, 121, '120', null]) {
    const config = { side: 3, minutes };
    assert.throws(() => generate(draft, config), /1 to 120/);
    assert.throws(() => validate({ ...draft, config }), /1 to 120/);
  }
});
