const rotation = (() => {
  function names(roster) {
    if (!Array.isArray(roster)) throw Error('Missing or invalid roster.');
    const seen = new Set();
    return roster.map(name => {
      if (typeof name !== 'string' || !name.trim()) throw Error('Blank or invalid player name.');
      const label = name.normalize().trim().replace(/\s+/gu, ' ');
      const key = label.toLowerCase();
      if (seen.has(key)) throw Error('Duplicate player names. Make each roster name distinct.');
      seen.add(key);
      return label;
    });
  }

  function attending(roster, attendance) {
    const labels = names(roster);
    if (!attendance || typeof attendance !== 'object' || Array.isArray(attendance) ||
        Object.keys(attendance).length !== roster.length ||
        roster.some(n => !Object.hasOwn(attendance, n) || typeof attendance[n] !== 'boolean')) {
      throw Error('Missing or inconsistent attendance. Review and save attendance in Team Shuffler.');
    }
    return labels.filter((_, i) => attendance[roster[i]]);
  }

  function capacity(count, { side, minutes }) {
    if (![2, 3, 4, 5].includes(side)) throw Error('Choose 2v2 through 5v5.');
    if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 120)
      throw Error('Enter whole minutes from 1 to 120.');
    const bench = count - 2 * side;
    if (bench < 0) throw Error('Insufficient attendance. Need ' + (2 * side) + ' players plus a substitute.');
    if (!bench) throw Error('No bench. Add a player or choose a smaller format.');
    return bench + ' on bench · ' + (bench >= side ? 'Full-side' : 'Partial') + ' rotation';
  }

  function partition(order, side) {
    return { teamA: order.slice(0, side), teamB: order.slice(side, side * 2), bench: order.slice(side * 2) };
  }

  function generate(snapshot, config, random = Math.random) {
    capacity(snapshot.players.length, config);
    const order = snapshot.players.map(p => p.id);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return { ...snapshot, config, initialOrder: order, formation: partition(order, config.side) };
  }

  function validate(record) {
    const { schemaVersion, sessionId, players, config, initialOrder, formation, savedAtMs } = record;
    if (schemaVersion !== 1) throw Error('Unsupported version');
    if (record.phase !== 'draft' || record.revision !== 1 || !Number.isSafeInteger(savedAtMs) ||
        savedAtMs < 0 || typeof sessionId !== 'string' || !sessionId.trim()) throw Error('Invalid draft');
    capacity(players.length, config);
    const labels = names(players.map(p => p.name));
    const ids = new Set(players.map(p => p.id));
    if (players.some((p, i) => p.id !== sessionId + '-' + i || p.name !== labels[i]) ||
        !Array.isArray(initialOrder) || initialOrder.length !== players.length ||
        new Set(initialOrder).size !== players.length || initialOrder.some(id => !ids.has(id)))
      throw Error('Invalid participants');
    for (const [key, expected] of Object.entries(partition(initialOrder, config.side))) {
      if (JSON.stringify(formation[key]) !== JSON.stringify(expected)) throw Error('Invalid formation');
    }
    return record;
  }

  if (typeof document === 'undefined') {
    module.exports = { attending, capacity, generate, validate };
    return;
  }

  const key = 'fts_rotation:' + new URL('./', location.href).pathname;
  const el = id => document.getElementById(id);
  const notice = el('notice');
  let legacy, reviewed, snapshot, candidate, saved, stale = false;
  const live = rotationSession.connect(key, () => legacy?.().running, () => enter(true), () => mode(false));

  function showTeams(container, draft) {
    const labels = new Map(draft.players.map(p => [p.id, p.name]));
    container.replaceChildren();
    for (const [group, title] of [['teamA', 'Team A'], ['teamB', 'Team B'], ['bench', 'Bench']]) {
      const row = document.createElement('p');
      row.textContent = title + ' · ' + draft.formation[group].map(id => labels.get(id)).join(', ');
      container.append(row);
    }
  }

  function summary(draft) {
    const { side, minutes } = draft.config;
    return 'Saved draft · ' + side + 'v' + side + ' · ' + minutes + ' min · ' +
      capacity(draft.players.length, draft.config);
  }

  function mode(active) {
    el('legacy').hidden = active;
    el('rotation').hidden = !active;
    el('fair').setAttribute('aria-pressed', String(active));
    el('classic').setAttribute('aria-pressed', String(!active));
    el('inspection').replaceChildren();
  }

  function reset() {
    reviewed = snapshot = saved = null;
    for (const id of ['setup', 'preview', 'discard', 'start-session', 'restore-draft']) el(id).hidden = true;
    el('lineup').hidden = false;
    el('confirm-players').hidden = false;
    el('side').value = '3';
    el('minutes').value = '15';
    el('participants').textContent = '';
    el('capacity').textContent = '';
    notice.textContent = '';
    el('inspection').replaceChildren();
    clearFormation();
  }

  function changed() {
    const inspecting = el('inspection').hasChildNodes();
    stale = true;
    reset();
    notice.textContent = 'Draft changed in another tab. Reload before continuing.';
    if (inspecting) el('inspection').textContent = notice.textContent;
  }

  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      if (!live.conflict()) changed();
    }
    if (event.key === 'fts_timer_state' && live.running()) live.conflict();
  });

  function review() {
    reviewed = null;
    el('setup').hidden = true;
    el('participants').textContent = '';
    try {
      const roster = JSON.parse(localStorage.getItem('fts_roster'));
      const attendance = JSON.parse(localStorage.getItem('fts_attendance'));
      if (roster === null) throw Error('Missing roster. Select attendance in Team Shuffler first.');
      const labels = attending(roster, attendance);
      const current = legacy();
      if (JSON.stringify(roster) !== JSON.stringify(current.roster) ||
          roster.some(n => attendance[n] !== current.attendance[n]))
        throw Error('Attendance differs from saved data. Review attendance in Team Shuffler and reload.');
      if (!labels.length) throw Error('Nobody attending. Select players in Team Shuffler.');
      reviewed = JSON.stringify(labels);
      el('participants').textContent = labels.length + ' attending · ' + labels.join(', ');
      el('setup').hidden = false;
      notice.textContent = 'Review current attendance before setup.';
      return labels;
    } catch (error) {
      notice.textContent = error instanceof SyntaxError ? 'Malformed roster or attendance. Review Team Shuffler.' :
        error instanceof DOMException ? 'Cannot read local storage.' : error.message;
      if (!(error instanceof DOMException) && !notice.textContent.includes('Team Shuffler'))
        notice.textContent += ' Review the roster in Team Shuffler.';
    }
  }

  function enter(fresh = false) {
    const inspection = el('inspection');
    if (legacy?.().running) {
      mode(false);
      inspection.textContent = 'Pause the Team Shuffler timer before setup. Enable timed mode if hidden. ';
      if (stale) {
        inspection.append(notice.textContent);
        return;
      }
      try {
        const raw = localStorage.getItem(key);
        if (raw !== null) {
          const teams = document.createElement('div');
          const record = JSON.parse(raw);
          if (record?.schemaVersion === 2) {
            const { state } = rotationSession.decode(raw);
            showTeams(teams, { players: state.draft.players, formation: state.current });
            inspection.append('Saved session · ' + state.phase + ' · Interval ' + (state.sequence + 1) +
              ' · Read only', teams);
          } else {
            const draft = validate(record);
            showTeams(teams, draft);
            inspection.append(summary(draft), teams);
          }
        }
      } catch { inspection.append('Rotation unavailable, invalid or unsupported. Storage unchanged.'); }
      return;
    }
    mode(true);
    if (stale || (snapshot && !fresh)) return;
    reset();
    try {
      const raw = localStorage.getItem(key);
      if (live.open(raw)) return;
      saved = raw === null ? null : validate(JSON.parse(raw));
    } catch {
      notice.textContent = 'Draft unavailable, invalid or unsupported. Storage unchanged. Check browser storage or app version.';
      return;
    }
    if (saved) {
      notice.textContent = summary(saved);
      showTeams(el('lineup'), saved);
      el('start-session').hidden = false;
      el('discard').hidden = false;
    } else if (legacy?.().roster !== undefined) review();
    else notice.textContent = 'No saved draft. Team Shuffler must start before importing attendance.';
  }

  function config() {
    return { side: Number(el('side').value), minutes: el('minutes').valueAsNumber };
  }

  function clearFormation() {
    candidate = null;
    el('lineup').replaceChildren();
    el('save-draft').hidden = true;
    el('generate').textContent = 'Generate formation';
    el('generate').disabled = true;
  }

  function configure() {
    clearFormation();
    notice.textContent = 'Participants confirmed · Not saved yet';
    try {
      el('capacity').textContent = capacity(snapshot.players.length, config());
      el('generate').disabled = false;
    } catch (error) { el('capacity').textContent = error.message; }
  }

  el('classic').onclick = live.leave;
  el('live-contrast').onclick = () => el('btn-contrast').click();
  el('live-fullscreen').onclick = () => el('btn-fullscreen').click();
  el('fair').onclick = () => enter();
  el('confirm-players').onclick = () => {
    const previous = reviewed;
    const labels = review();
    if (!labels || previous !== reviewed) return;
    const sessionId = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    snapshot = { sessionId, players: labels.map((name, i) => ({ name, id: sessionId + '-' + i })) };
    el('confirm-players').hidden = true;
    el('preview').hidden = false;
    el('discard').hidden = false;
    configure();
  };
  el('side').oninput = el('minutes').oninput = configure;
  el('generate').onclick = () => {
    candidate = generate(snapshot, config());
    showTeams(el('lineup'), candidate);
    el('generate').textContent = 'Regenerate formation';
    el('save-draft').hidden = false;
    notice.textContent = 'Review formation · Not saved yet';
  };
  el('save-draft').onclick = () => {
    try {
      if (localStorage.getItem(key) !== null) return changed();
      const draft = validate({ ...candidate, schemaVersion: 1, revision: 1, phase: 'draft', savedAtMs: Date.now() });
      localStorage.setItem(key, JSON.stringify(draft));
    } catch {
      notice.textContent = 'Draft not saved. Check local storage and retry.';
      return;
    }
    enter(true);
  };
  el('discard').onclick = () => {
    if (!confirm('Discard this rotation draft and start again?')) return;
    if (saved) return live.discard();
    enter(true);
  };
  return {
    canStartClassic: live.canStartClassic,
    connect(read) {
      legacy = read;
      try {
        if (!legacy().running && JSON.parse(localStorage.getItem(key))?.schemaVersion === 2) enter();
      } catch { /* Mode entry reports unreadable records without overwriting them. */ }
    }
  };
})();
