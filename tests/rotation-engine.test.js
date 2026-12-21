const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../rotation-engine');
const foundation = require('../rotation');
const { start, advance, propose, confirm, pause, resume, end, validateSession } = engine;
const M = 60000;
const error = code => e => e instanceof engine.RotationError && e.code === code;

function draft(n = 8, sessionId = 'local', side = 3, minutes = 1) {
  const players = Array.from({ length: n }, (_, i) => ({ id: sessionId + '-' + i, name: 'Player ' + i }));
  return foundation.generate({
    schemaVersion: 1, phase: 'draft', revision: 1, savedAtMs: 123, sessionId, players
  }, { side, minutes }, () => 0.999);
}

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

function play(n, rounds) {
  let x = start(draft(n, 'test', 3, 15));
  for (let i = 0; i < rounds; i++) {
    if (i) x = confirm(x, propose(x).token);
    x = advance(x, 15 * M);
  }
  return Object.values(end(x).stats).map(p => p.played / M).sort((a, b) => a - b);
}

test('FAC-04/05 approved 3v3 distributions', () => {
  assert.deepEqual(play(9, 3), Array(9).fill(30));
  assert.deepEqual(play(10, 4), [...Array(6).fill(30), ...Array(4).fill(45)]);
});

test('PD-07 accepted misses remain 30 minutes with certified alternatives 15/0/15', () => {
  const fixtures = require('./rotation-reference.json');
  for (const [n, duration, optimum] of [[11, 90, 15], [12, 90, 0], [15, 120, 15]]) {
    const times = play(n, duration / 15);
    assert.equal(times.at(-1) - times[0], 30);
    const row = fixtures.find(([name, s, count, m, d]) =>
      name === 'focus' && s === 3 && count === n && m === 15 && d === duration);
    assert.equal(row[9], 'search');
    assert.equal(row[11], optimum * M);
  }
});

test('PD-09 schema 1 remains intact and independently validated through rotation', () => {
  const source = freeze(draft());
  const bytes = JSON.stringify(source);
  assert.equal(engine.validateDraft(source), foundation.validate(source));
  const x = advance(freeze(start(source)), M);
  const y = confirm(freeze(x), propose(x).token);
  assert.equal(y.schemaVersion, 2);
  assert.equal(y.policy, 'alg-04-tie-v1');
  assert.deepEqual(y.draft, source);
  assert.notDeepEqual(y.current, source.formation);
  assert.equal(JSON.stringify(source), bytes);
  for (const change of [
    d => d.schemaVersion++, d => d.phase = 'active', d => d.revision++, d => d.savedAtMs = -1,
    d => d.config.minutes = 121, d => d.config.side = 6, d => d.players[1].name = 'PLAYER 0',
    d => d.initialOrder.reverse(), d => d.formation.bench.pop(), d => d.players[0].id = 'wrong'
  ]) {
    const copy = structuredClone(source);
    change(copy);
    const before = JSON.stringify(copy);
    assert.throws(() => start(copy), error('INVALID_DRAFT'));
    assert.equal(JSON.stringify(copy), before);
  }
});

test('FAC-01 full and partial replacements, same saved order and zero streaks at entry', () => {
  for (const n of [7, 8, 9, 10]) {
    const x = advance(start(draft(n)), M);
    const move = propose(x), k = Math.min(3, n - 6);
    assert.deepEqual(move.outgoing, x.current.teamA.slice(0, k));
    assert.deepEqual(move.incoming, x.current.bench.slice(0, k));
    const y = confirm(x, move.token);
    assert.deepEqual(y.current.teamB, x.current.teamB);
    assert.equal(y.elapsedMs, 0);
    for (const id of [...move.outgoing, ...move.incoming]) {
      assert.equal(y.stats[id].play + y.stats[id].wait, 0);
    }
    for (const id of move.incoming) {
      assert.equal(y.stats[id].appearances, 0);
      assert.equal(advance(y, 1).stats[id].appearances, 1);
    }
  }
});

test('FAC-03 clamp, split credit, inactive time, early and pending endings', () => {
  const x = freeze(start(draft()));
  assert.deepEqual(advance(x, 0), x);
  const part = advance(x, 17);
  const paused = pause(freeze(part));
  assert.deepEqual(advance(paused, M), paused);
  assert.deepEqual(advance(resume(paused), 9).stats, advance(x, 26).stats);
  assert.equal(end(paused).activeMs, 17);
  assert.equal(end(x).activeMs, 0);
  const pending = advance(x, Number.MAX_SAFE_INTEGER);
  assert.equal(pending.activeMs, M);
  assert.deepEqual(advance(pending, M), pending);
  const stopped = end(pending);
  assert.equal(stopped.pendingToken, null);
  assert.equal(stopped.sequence, 0);
  assert.deepEqual(stopped.current, x.current);
  const y = end(advance(confirm(pending, pending.pendingToken), 123));
  assert.equal(y.activeMs, M + 123);
  assert.equal(y.stats['local-3'].play, M + 123);
  assert.equal(y.stats['local-0'].wait, 123);
});

test('FAC-02/12 serialize pending, reject foreign and stale tokens, replay last once', () => {
  const x = freeze(advance(start(draft()), M));
  const saved = freeze(JSON.parse(JSON.stringify(x)));
  const move = propose(x);
  assert.deepEqual(propose(saved), move);
  const foreign = advance(start(draft(8, 'other')), M);
  assert.throws(() => confirm(foreign, move.token), error('INVALID_TOKEN'));
  const revised = advance(resume(pause(start(draft()))), M);
  assert.throws(() => confirm(revised, move.token), error('INVALID_TOKEN'));
  move.incoming.reverse();
  const y = freeze(confirm(saved, move.token));
  assert.deepEqual(y.current.teamA.slice(-2), x.current.bench);
  assert.deepEqual(confirm(y, move.token), y);
  const z = advance(y, M);
  assert.deepEqual(confirm(z, move.token), z);
  const next = confirm(z, propose(z).token);
  assert.throws(() => confirm(next, move.token), error('INVALID_TOKEN'));
  assert.throws(() => confirm(z, null), error('INVALID_TOKEN'));
});

test('reject illegal transitions, invalid deltas and unsafe derived products', () => {
  const x = start(draft());
  for (const d of [-1, 1.5, NaN, Infinity, '1', 2 ** 53]) {
    assert.throws(() => advance(x, d), error('INVALID_DELTA'));
  }
  for (const operation of [() => pause(pause(x)), () => resume(x), () => resume(advance(x, M)),
    () => propose(x), () => end(end(x)), () => advance(end(x), 0), () => pause(advance(x, M))]) {
    assert.throws(operation, error('ILLEGAL_PHASE'));
  }
  assert.throws(() => validateSession({ ...x, activeMs: Math.floor(Number.MAX_SAFE_INTEGER / 6) }), error('OVERFLOW'));
  assert.throws(() => advance({ ...x, revision: Number.MAX_SAFE_INTEGER }, 1), error('OVERFLOW'));
});

test('malformed partition, clock, stats, token and rotation metadata fail closed', () => {
  const p = advance(start(draft()), M);
  const x = advance(confirm(p, p.pendingToken), 123);
  for (const change of [
    y => y.policy = 'future', y => y.schemaVersion = 1, y => y.draft.formation.teamA.reverse(),
    y => y.current.bench[0] = y.current.teamB[0], y => y.stats.extra = {}, y => delete y.stats['local-0'],
    y => y.stats['local-6'].play = 0, y => y.stats['local-0'].wait--, y => y.stats['local-6'].wait = 1,
    y => y.stats['local-3'].maxPlay++, y => y.stats['local-3'].played--, y => y.stats['local-0'].appearances++,
    y => y.stats['local-0'].maxWait = Infinity, y => y.elapsedMs++, y => y.sequence++, y => y.previous = 'teamB',
    y => y.revision = 2, y => y.lastToken = 'bad', y => y.pendingToken = 'unexpected', y => y.phase = 'pending'
  ]) {
    const bad = structuredClone(x);
    change(bad);
    assert.throws(() => validateSession(bad), engine.RotationError);
  }
  for (const change of [y => y.revision++, y => y.pendingToken = null, y => y.current.teamA.reverse(),
    y => y.pendingToken = y.pendingToken.replace('SIDE_A', 'SPREAD')]) {
    const bad = structuredClone(p);
    change(bad);
    assert.throws(() => propose(bad), error('INVALID_SESSION'));
  }
});

// Construct otherwise legal, non-policy histories to isolate side scoring.
// The previous token records exchange identity, not proof of historical optimality.
function history(sequence) {
  let x = start(draft(5, 'fixture', 2));
  for (const letter of sequence) {
    x = advance(x, M);
    const side = 'team' + letter;
    const out = x.current[side].shift(), incoming = x.current.bench.shift();
    x.current[side].push(incoming);
    x.current.bench.push(out);
    x.stats[out].play = x.stats[incoming].wait = 0;
    x.lastToken = JSON.stringify(['fixture', x.policy, x.revision, x.sequence, side,
      [out], [incoming], 'SPREAD', 0, M]);
    x.sequence++;
    x.revision++;
    x.previous = side;
    x.pendingToken = null;
    x.elapsedMs = 0;
    x.phase = 'active';
  }
  return advance(x, M);
}

test('FAC-11 first differing reason and values, including fairness over side preference', () => {
  for (const [seq, code, chosen, alternative] of [
    ['', 'SIDE_A', 0, 1], ['A', 'AVOID_REPEAT', 0, 1], ['AA', 'SPREAD', M, 2 * M],
    ['AAA', 'MAD_NUMERATOR', 10 * M, 20 * M], ['AAABB', 'PLAY', 4 * M, 5 * M],
    ['AAAAB', 'SPREAD', M, 2 * M]
  ]) {
    const x = freeze(history(seq));
    const move = propose(x);
    assert.deepEqual(move.reason, { code, chosen, alternative });
    if (seq === 'AAAAB') assert.equal(move.side, x.previous);
  }
});
