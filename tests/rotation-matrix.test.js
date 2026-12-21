const test = require('node:test');
const assert = require('node:assert/strict');
const engine = require('../rotation-engine');
const { seeds, order } = require('./rotation-reference');
const fixtures = require('./rotation-reference.json');
const minute = 60000;
const sum = values => values.reduce((a, b) => a + b, 0);

function draft(side, n, minutes, seed) {
  const players = Array.from({ length: n }, (_, i) => ({ id: 'test-' + i, name: 'Player ' + i }));
  const initialOrder = order(n, seed).map(i => players[i].id);
  return {
    schemaVersion: 1, phase: 'draft', sessionId: 'test', revision: 1, savedAtMs: 0,
    config: { side, minutes }, players, initialOrder,
    formation: { teamA: initialOrder.slice(0, side), teamB: initialOrder.slice(side, 2 * side),
      bench: initialOrder.slice(2 * side) }
  };
}

function simulate(input, duration, reasons) {
  const { side, minutes } = input.config;
  const ids = input.initialOrder, size = Math.min(side, ids.length - 2 * side);
  let x = engine.start(input), sequence = '';
  while (x.activeMs < duration) {
    const delta = Math.min(minutes * minute, duration - x.activeMs);
    const beforeTime = x.activeMs;
    x = engine.advance(x, delta);
    assert.equal(x.activeMs, beforeTime + delta);
    assert.equal(sum(ids.map(id => x.stats[id].played)), 2 * side * x.activeMs);
    if (x.activeMs === duration) break;
    const snapshot = JSON.stringify(x);
    const move = engine.propose(x);
    assert.deepEqual(engine.propose(x), move);
    assert.equal(JSON.stringify(x), snapshot);
    reasons.add(move.reason.code);
    const { incoming, outgoing } = move;
    const opposite = move.side === 'teamA' ? 'teamB' : 'teamA';
    assert.equal(new Set(incoming).size, size);
    assert.equal(new Set(outgoing).size, size);
    assert.equal(incoming.length, size);
    assert.equal(outgoing.length, size);
    assert(incoming.every(id => x.current.bench.includes(id)));
    assert(outgoing.every(id => x.current[move.side].includes(id)));
    const y = engine.confirm(x, move.token);
    assert.deepEqual(y.current[opposite], x.current[opposite]);
    assert(incoming.every(id => y.current[move.side].includes(id)));
    assert(outgoing.every(id => y.current.bench.includes(id)));
    assert.equal(y.activeMs, x.activeMs);
    assert.equal(y.sequence, x.sequence + 1);
    sequence += move.side.at(-1);
    x = y;
  }
  return { state: engine.end(x), sequence: sequence || 'none' };
}

function metrics(stats, total, lower, best, reference) {
  const t = stats.map(p => p.played), n = t.length;
  const high = Math.max(...t), low = Math.min(...t), spread = high - low;
  const mad = sum(t.map(v => Math.abs(n * v - total))) / (n * n);
  const jain = total ** 2 / (n * sum(t.map(v => v ** 2)));
  return [high, low, spread, mad, Math.max(...stats.map(p => p.maxWait)),
    Math.max(...stats.map(p => p.maxPlay)), t.filter(v => !v).length, jain,
    spread - best, spread - (reference === 'bounded' ? lower : best)];
}

test('FTS-022 FAC-01–10 production versus reviewed Tie and paired FIFO', t => {
  const exportRows = ['scenario,seed,side,n,intervalMin,activeMin,sequence,totalsByRankMs,appearancesByRank,' +
    'FM01ms,FM02ms,FM03ms,FM04ms,FM05ms,FM06ms,FM07,FM08,FM09lowMs,FM09highMs,reference,lowerMs,bestKnownMs,' +
    'fifoFM03ms,fifoFM04ms,fifoFM05ms,fifoFM06ms,fifoFM07,fifoFM08,tieMatch,fifoNoWorse'];
  const reasons = new Set();
  assert.equal(fixtures.length, 403);
  for (const [scenario, s, n, m, d, seq, totals, appearances, expected, ref, lower, best] of fixtures) {
    for (const seed of seeds) {
      const input = draft(s, n, m, seed);
      const { state, sequence } = simulate(input, d * minute, reasons);
      const stats = input.initialOrder.map(id => state.stats[id]);
      const played = stats.map(p => p.played), counts = stats.map(p => p.appearances);
      assert.equal(sequence, seq);
      assert.deepEqual(played, totals);
      assert.deepEqual(counts, appearances);
      const actual = metrics(stats, 2 * s * d * minute, lower, best, ref);
      // The extractor verifies that both reference policies have identical FM03–08.
      const fifo = expected.slice(2, 8);
      actual.forEach((v, i) => {
        const eps = [3, 7].includes(i) ? 64 * Number.EPSILON * Math.max(1, expected[i]) : 0;
        assert(Math.abs(v - expected[i]) <= eps, [scenario, seed, s, n, m, d, i, v, expected[i]].join());
        if (i >= 2 && i <= 6) assert(v <= fifo[i - 2] + eps);
        if (i === 7) assert(v >= fifo[5] - eps);
      });
      const I = m * minute;
      assert(actual[2] <= 2 * I);
      assert(actual[4] <= Math.ceil((n - 2 * s) / s) * I);
      assert(actual[5] <= 2 * s * I);
      if (scenario === 'long') assert.equal(actual[6], 0);
      exportRows.push([scenario, seed, s, n, m, d, sequence, played.join('|'), counts.join('|'),
        ...actual, ref, lower, best, ...fifo, true, true].join(','));
    }
  }
  assert.equal(exportRows.length, 1210);
  t.diagnostic('1209 Tie and FIFO pairs. Observed reasons ' + [...reasons].join(', '));
  if (process.env.FTS022_RESULTS) {
    require('node:fs').writeFileSync(process.env.FTS022_RESULTS, exportRows.join('\n') + '\n');
  }
});
