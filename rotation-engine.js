// FTS-022. Pure transitions over plain JSON records. No clock or storage.
const rotationEngine = (() => {
  const policy = 'alg-04-tie-v1';
  const sides = ['teamA', 'teamB'];
  const groups = [...sides, 'bench'];
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  const equal = (a, b) => Array.isArray(a) && a.length === b.length && b.every((v, i) => a[i] === v);
  const interval = x => x.draft.config.minutes * 60000;

  class RotationError extends Error {
    constructor(code) {
      super(code);
      this.name = 'RotationError';
      this.code = code;
    }
  }

  function requireThat(condition, code = 'INVALID_SESSION') {
    if (!condition) throw new RotationError(code);
  }

  function validateDraft(draft) {
    const valid = condition => requireThat(condition, 'INVALID_DRAFT');
    valid(draft && draft.schemaVersion === 1 && draft.phase === 'draft' && draft.revision === 1);
    const { sessionId, savedAtMs, players, config, initialOrder, formation } = draft;
    valid(typeof sessionId === 'string' && sessionId.trim() && natural(savedAtMs));
    valid(config && [2, 3, 4, 5].includes(config.side) && natural(config.minutes) &&
      config.minutes >= 1 && config.minutes <= 120);
    const s = config.side;
    valid(Array.isArray(players) && players.length > 2 * s && Array.isArray(initialOrder) &&
      initialOrder.length === players.length && formation);
    const ids = new Set(initialOrder);
    const names = new Set();
    for (const [i, player] of players.entries()) {
      valid(player && player.id === sessionId + '-' + i && ids.has(player.id));
      const name = player.name;
      valid(typeof name === 'string' && name && name === name.normalize().trim().replace(/\s+/gu, ' ') &&
        !names.has(name.toLowerCase()));
      names.add(name.toLowerCase());
    }
    valid(equal(formation.teamA, initialOrder.slice(0, s)) &&
      equal(formation.teamB, initialOrder.slice(s, 2 * s)) &&
      equal(formation.bench, initialOrder.slice(2 * s)));
    return draft;
  }

  function start(record) {
    const draft = structuredClone(validateDraft(record));
    const stats = Object.fromEntries(draft.initialOrder.map(id => [id, {
      played: 0, play: 0, wait: 0, maxPlay: 0, maxWait: 0, appearances: 0
    }]));
    return validateSession({
      schemaVersion: 2, policy, draft, current: structuredClone(draft.formation), stats,
      activeMs: 0, elapsedMs: 0, sequence: 0, previous: null, phase: 'active',
      revision: 2, pendingToken: null, lastToken: null
    });
  }

  // Protect all score products, including the sum of absolute deviations.
  function bounds(n, s, time) {
    requireThat(natural(time) && natural(2 * n * (2 * s * time)) && natural(n * n), 'OVERFLOW');
  }

  function validateSession(x) {
    inspect(x);
    return x;
  }

  function inspect(x) {
    requireThat(x && x.schemaVersion === 2 && x.policy === policy);
    const { config: { side: s }, initialOrder: ids, formation } = validateDraft(x.draft);
    const { current, stats, activeMs: time, elapsedMs: u, sequence: q, revision, phase } = x;
    const I = interval(x), n = ids.length, k = Math.min(s, n - 2 * s);
    bounds(n, s, time);
    requireThat(natural(u) && u <= I && natural(q) && natural(q * I) && time === q * I + u);
    requireThat(['active', 'paused', 'pending', 'ended'].includes(phase) &&
      (phase === 'ended' || (phase === 'pending') === (u === I)));
    requireThat(natural(revision) && revision >= 2 + 2 * q + Number(u > 0) + Number(phase === 'ended' || phase === 'paused'));
    requireThat(current && groups.every(g => Array.isArray(current[g]) && current[g].length === formation[g].length));
    const membership = new Map();
    for (const group of groups) for (const id of current[group]) membership.set(id, group);
    requireThat(membership.size === n && stats && !Array.isArray(stats) && Object.keys(stats).length === n);
    if (!q) {
      requireThat(x.previous === null && x.lastToken === null && groups.every(g => equal(current[g], formation[g])));
    } else {
      requireThat(sides.includes(x.previous));
      validateLast(x, k);
    }

    let total = 0, entries = 0, joined = 0, left = 0;
    for (const id of ids) {
      requireThat(membership.has(id) && Object.hasOwn(stats, id) && stats[id]);
      const { played, play, wait, maxPlay, maxWait, appearances: a } = stats[id];
      const off = membership.get(id) === 'bench', streak = off ? wait : play;
      requireThat([played, play, wait, maxPlay, maxWait, a].every(natural));
      requireThat(play <= maxPlay && maxPlay <= played && wait <= maxWait && maxWait <= time - played);
      requireThat((off ? play : wait) === 0 && streak >= u && (streak - u) % I === 0 &&
        played % I === (off ? 0 : u % I));
      requireThat((maxPlay === play || maxPlay % I === 0) && (maxWait === wait || maxWait % I === 0) &&
        (maxPlay > 0) === (played > 0) && (maxWait > 0) === (time > played));
      if (q && streak === u) {
        if (off) left++;
        else {
          requireThat(membership.get(id) === x.previous);
          joined++;
        }
      }
      requireThat((a === 0) === (played === 0) && a <= Math.ceil(played / I) &&
        a <= 1 + Math.floor((time - played) / I) && (!a || Math.ceil(played / a) <= maxPlay));
      if (a === 1) requireThat(maxPlay === played && (!play || play === played));
      if (play) {
        const prior = played - play;
        requireThat(prior >= (a - 1) * I && (!prior || Math.ceil(prior / (a - 1)) <= maxPlay));
        requireThat(maxPlay === play || maxPlay <= prior - (a - 2) * I);
      }
      entries += a;
      total += played;
    }
    requireThat(!q || (joined === k && left === k));
    requireThat(total === 2 * s * time && entries === (time ? 2 * s + k * (q - Number(!u)) : 0));
    const proposal = phase === 'pending' ? recommend(x) : null;
    requireThat(x.pendingToken === (proposal ? proposal.token : null));
    return proposal;
  }

  function credit(x, delta) {
    const off = new Set(x.current.bench);
    for (const id of x.draft.initialOrder) {
      const p = x.stats[id];
      if (off.has(id)) {
        p.wait += delta;
        p.maxWait = Math.max(p.maxWait, p.wait);
      } else {
        if (!p.play && delta) p.appearances++;
        p.played += delta;
        p.play += delta;
        p.maxPlay = Math.max(p.maxPlay, p.play);
      }
    }
    x.activeMs += delta;
    x.elapsedMs += delta;
  }

  function transition(state, allowed) {
    validateSession(state);
    requireThat(allowed.includes(state.phase), 'ILLEGAL_PHASE');
    const x = structuredClone(state);
    requireThat(natural(++x.revision), 'OVERFLOW');
    return x;
  }

  function advance(state, delta) {
    requireThat(natural(delta), 'INVALID_DELTA');
    validateSession(state);
    requireThat(state.phase !== 'ended', 'ILLEGAL_PHASE');
    if (!delta || state.phase !== 'active') return structuredClone(state);
    const x = structuredClone(state);
    requireThat(natural(++x.revision), 'OVERFLOW');
    const I = interval(x);
    credit(x, Math.min(delta, I - x.elapsedMs));
    if (x.elapsedMs === I) {
      x.phase = 'pending';
      x.pendingToken = recommend(x).token;
    }
    return validateSession(x);
  }

  function changePhase(state, allowed, phase) {
    const x = transition(state, allowed);
    x.phase = phase;
    x.pendingToken = null;
    return validateSession(x);
  }

  // Only called on private copies, for both scoring and confirmation.
  function exchange(x, { side, outgoing, incoming }) {
    const remove = new Set([...outgoing, ...incoming]);
    x.current[side] = x.current[side].filter(id => !remove.has(id)).concat(incoming);
    x.current.bench = x.current.bench.filter(id => !remove.has(id)).concat(outgoing);
    for (const id of remove) x.stats[id].play = x.stats[id].wait = 0;
    x.elapsedMs = 0;
  }

  function project(state, move) {
    // Draft and group arrays are read-only. Exchange replaces affected arrays.
    const x = { ...state, current: { ...state.current }, stats: {} };
    for (const id of state.draft.initialOrder) x.stats[id] = { ...state.stats[id] };
    const { initialOrder, config } = x.draft;
    const n = initialOrder.length;
    bounds(n, config.side, x.activeMs + interval(x));
    exchange(x, move);
    credit(x, interval(x));
    const total = 2 * config.side * x.activeMs;
    let low = x.activeMs, high = 0, deviation = 0, wait = 0, play = 0;
    for (const id of initialOrder) {
      const p = x.stats[id];
      low = Math.min(low, p.played);
      high = Math.max(high, p.played);
      deviation += Math.abs(n * p.played - total);
      wait = Math.max(wait, p.wait);
      play = Math.max(play, p.play);
    }
    return [high - low, deviation, wait, play, Number(move.side === x.previous), sides.indexOf(move.side)];
  }

  const reasons = ['SPREAD', 'MAD_NUMERATOR', 'WAIT', 'PLAY', 'AVOID_REPEAT', 'SIDE_A'];

  function recommend(x) {
    const { stats, current, draft } = x;
    const ranks = new Map(draft.initialOrder.map((id, i) => [id, i]));
    const k = Math.min(draft.config.side, current.bench.length);
    const incoming = [...current.bench].sort((a, b) =>
      stats[a].played - stats[b].played || stats[b].wait - stats[a].wait || ranks.get(a) - ranks.get(b)
    ).slice(0, k);
    const candidates = sides.map(side => {
      const outgoing = [...current[side]].sort((a, b) =>
        stats[b].played - stats[a].played || stats[b].play - stats[a].play || ranks.get(a) - ranks.get(b)
      ).slice(0, k);
      const move = { side, outgoing, incoming };
      return { move, key: project(x, move) };
    });
    const i = candidates[0].key.findIndex((v, j) => v !== candidates[1].key[j]);
    const pick = Number(candidates[0].key[i] > candidates[1].key[i]);
    const { move, key } = candidates[pick];
    const reason = { code: reasons[i], chosen: key[i], alternative: candidates[1 - pick].key[i] };
    const token = JSON.stringify([draft.sessionId, policy, x.revision, x.sequence,
      move.side, move.outgoing, incoming, reason.code, reason.chosen, reason.alternative]);
    return { ...move, reason, token };
  }

  function validateLast(x, k) {
    let fields;
    requireThat(typeof x.lastToken === 'string');
    try { fields = JSON.parse(x.lastToken); } catch { throw new RotationError('INVALID_SESSION'); }
    requireThat(Array.isArray(fields) && fields.length === 10 && JSON.stringify(fields) === x.lastToken);
    const [session, version, rev, seq, side, out, ins, code, chosen, other] = fields;
    requireThat(session === x.draft.sessionId && version === policy && seq === x.sequence - 1 &&
      natural(rev) && rev >= 3 + 2 * seq &&
      x.revision - rev >= 1 + Number(x.elapsedMs > 0) + Number(['ended', 'paused'].includes(x.phase)) &&
      side === x.previous &&
      equal(out, x.current.bench.slice(-k)) && equal(ins, x.current[side].slice(-k)) &&
      reasons.includes(code) && natural(chosen) && natural(other) && chosen < other);
    requireThat(out.every(id => x.stats[id]?.wait === x.elapsedMs) &&
      ins.every(id => x.stats[id]?.play === x.elapsedMs));
    if (code === 'AVOID_REPEAT' || code === 'SIDE_A') requireThat(chosen === 0 && other === 1);
    requireThat(code !== 'SIDE_A' || (seq === 0 && side === 'teamA'));
    requireThat(code !== 'AVOID_REPEAT' || seq > 0);
  }

  function propose(state) {
    const move = inspect(state);
    requireThat(move, 'ILLEGAL_PHASE');
    return move;
  }

  function confirm(state, token) {
    const move = inspect(state);
    if (state.lastToken !== null && token === state.lastToken) return structuredClone(state);
    requireThat(move && move.token === token, 'INVALID_TOKEN');
    const x = structuredClone(state);
    requireThat(natural(++x.revision), 'OVERFLOW');
    exchange(x, move);
    x.sequence++;
    x.previous = move.side;
    x.lastToken = token;
    x.pendingToken = null;
    x.phase = 'active';
    return validateSession(x);
  }

  return Object.freeze({
    policy, RotationError, validateDraft, start, advance, validateSession, propose, confirm,
    pause: x => changePhase(x, ['active'], 'paused'),
    resume: x => changePhase(x, ['paused'], 'active'),
    end: x => changePhase(x, ['active', 'paused', 'pending'], 'ended')
  });
})();

if (typeof module !== 'undefined') module.exports = rotationEngine;
