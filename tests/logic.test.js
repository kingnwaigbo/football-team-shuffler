const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const html = readFileSync(join(__dirname, '../index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function app(saved = {}) {
  const context = vm.createContext({
    window: {}, navigator: {},
    document: { getElementById: () => ({}), addEventListener() {} },
    localStorage: { getItem: key => saved[key] ?? null, setItem() {} }
  });
  vm.runInContext(script, context);
  // Keep the actual shuffle, history and scoring code. Stub only DOM rendering.
  const state = vm.runInContext(`
    renderTeams = () => {};
    let seed = 42;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    state
  `, context);
  return { state, shuffle: context.executeShuffle, load: context.loadLocalStorage };
}

for (const smartMix of [false, true]) {
  for (const count of [0, 1, 2, 5, 10, 17]) {
    test(`${smartMix ? 'smart' : 'random'} with ${count} attending`, () => {
      const { state, shuffle } = app();
      const players = Array.from({ length: count }, (_, i) => 'Test' + i);
      state.roster = ['Absent', ...players];
      state.attendance = Object.fromEntries(state.roster.map(p => [p, p !== 'Absent']));
      state.smartMix = smartMix;
      for (let round = 1; round <= 8; round++) {
        shuffle();
        assert.equal(state.shuffleCount, count < 2 ? 0 : round);
        assert.deepEqual([...state.teamA, ...state.teamB].sort(), count < 2 ? [] : [...players].sort());
        assert.ok(Math.abs(state.teamA.length - state.teamB.length) <= 1);
        if (count >= 2) assert.ok(state.history.length);
      }
    });
  }
}

for (const saved of [{}, { fts_roster: '{' }]) {
  test(Object.keys(saved).length ? 'malformed roster JSON' : 'missing storage', () => {
    const { state, load } = app(saved);
    load();
    assert.ok(state.roster.length > 0);
    assert.ok(state.roster.every(p => state.attendance[p] === true));
  });
}

test('paused timer restores remaining seconds', () => {
  const { state, load } = app({ fts_timer_state: '{"timerRemainingSecs":123}' });
  load();
  assert.equal(state.timerRemainingSecs, 123);
});
