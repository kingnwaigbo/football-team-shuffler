// FTS-023. The pure engine owns every change to accounting and membership.
const rotationSession = (() => {
  const engine = typeof module === 'undefined' ? rotationEngine : require('./rotation-engine');
  const remaining = x => x.draft.config.minutes * 60000 - x.elapsedMs;
  const timestamp = n => Number.isSafeInteger(n) && n >= 0 && n <= 8640000000000000;

  function decode(raw) {
    const { clock, ...state } = JSON.parse(raw);
    engine.validateSession(state);
    if (clock?.version !== 1 || clock.revision !== state.revision) throw Error('Invalid checkpoint');
    return { state, at: clock.atMs };
  }

  // Wall time is only an offer after interruption. Never infer consent from a clock jump.
  function offer(state, at, now) {
    return timestamp(at) && timestamp(now) && now >= at ? Math.min(now - at, remaining(state)) : null;
  }

  const validSample = s => timestamp(s.wall) && Number.isSafeInteger(s.mono) && s.mono >= 0;
  const forward = (from, to) => validSample(from) && validSample(to) &&
    to.wall >= from.wall && to.mono >= from.mono;

  function suspensionOffer(state, checkpoint, now) {
    if (!forward(checkpoint, now) || now.wall - checkpoint.wall <= now.mono - checkpoint.mono) return null;
    return offer(state, checkpoint.wall, now.wall);
  }

  // Compare cumulative clocks from the same origin, not rounded callback intervals.
  function elapsed(anchor, sample) {
    const wall = sample.wall - anchor.wall;
    const mono = sample.mono - anchor.mono;
    if (!forward(anchor, sample) || Math.abs(wall - mono) > 2000) return null;
    return mono;
  }

  function store(storage, key) {
    const backup = key + ':draft-backup';
    const read = () => storage.getItem(key);
    function check(source) {
      if (read() !== source) throw Error('Session changed in another tab. Reload before continuing.');
    }
    function write(name, raw) {
      storage.setItem(name, raw);
      if (storage.getItem(name) !== raw) throw Error('Storage verification failed.');
    }
    function save(source, next, at) {
      check(source);
      const old = JSON.parse(source);
      const starting = old.schemaVersion === 1;
      const prior = starting ? engine.validateDraft(old) : decode(source).state;
      const draft = starting ? prior : prior.draft;
      if (!timestamp(at) || next.revision <= prior.revision ||
          JSON.stringify(draft) !== JSON.stringify(next.draft)) throw Error('Invalid session transition.');
      const raw = JSON.stringify({ ...engine.validateSession(next),
        clock: { version: 1, revision: next.revision, atMs: at } });
      decode(raw);
      if (starting) {
        const existing = storage.getItem(backup);
        if (existing !== null && existing !== source) throw Error('A different recovery draft exists.');
        if (existing === null) write(backup, source);
        if (storage.getItem(backup) !== source) throw Error('Backup verification failed.');
      }
      check(source);
      write(key, raw);
      decode(storage.getItem(key));
      check(raw);
      return raw;
    }
    function restore(copy) {
      check(null);
      engine.validateDraft(JSON.parse(copy));
      if (storage.getItem(backup) !== copy) throw Error('Recovery draft changed.');
      check(null);
      write(key, copy);
    }
    function clear(source, discardDraft = false) {
      check(source);
      const state = discardDraft ? null : decode(source).state;
      if (state && state.phase !== 'ended') throw Error('Session has not ended.');
      const draft = state ? state.draft : engine.validateDraft(JSON.parse(source));
      const copy = storage.getItem(backup);
      if (copy !== null) {
        if (JSON.stringify(engine.validateDraft(JSON.parse(copy))) !== JSON.stringify(draft)) {
          throw Error('Recovery draft conflict.');
        }
        check(source);
        storage.removeItem(backup);
        if (storage.getItem(backup) !== null) throw Error('Cannot remove recovery draft.');
      }
      check(source);
      storage.removeItem(key);
      check(null);
    }
    return { read, check, save, clear, restore, backup };
  }

  const format = ms => {
    const seconds = Math.floor(ms / 1000);
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  };
  const explanations = {
    SPREAD: 'Smaller projected playing-time gap.',
    MAD_NUMERATOR: 'Playing times stay closer to the group average.',
    WAIT: 'Shorter longest bench wait.',
    PLAY: 'Shorter longest playing streak.',
    AVOID_REPEAT: 'Fairness scores are equal. Change the other side.',
    SIDE_A: 'Fairness scores are equal. Team A goes first.'
  };

  function connect(key, legacyRunning, resetSetup, showClassic) {
    const el = id => document.getElementById(id);
    const db = () => store(localStorage, key);
    const sample = () => ({ wall: Date.now(), mono: Math.floor(performance.now()) });
    let state, source, anchor, lastSample, lastObserved, timer, uncertain, audio, busy = false, blocked = false;
    let problem;
    const running = () => state?.phase === 'active' && !uncertain && !blocked;
    const stop = () => { clearInterval(timer); timer = undefined; };
    const visible = (id, show) => { el(id).hidden = !show; };

    function fail(error) {
      blocked = true;
      stop();
      for (const id of ['live-controls', 'start-session', 'discard', 'new-session', 'recover-time', 'restore-draft']) visible(id, false);
      problem = (error?.message || 'Storage error.') +
        ' Timing stopped. Reload to verify the saved session before continuing.';
      el('notice').textContent = problem;
      if (el('rotation').hidden) el('inspection').textContent = problem;
    }

    // Serialize live writes across tabs where Web Locks is supported. Check bytes again inside.
    async function command(action) {
      if (busy || blocked || legacyRunning() || el('rotation').hidden) return;
      busy = true;
      try {
        if (navigator.locks) await navigator.locks.request(key, () => { if (!blocked) action(); });
        else action();
      } catch (e) { fail(e); }
      finally { busy = false; }
    }

    function unlockSound() {
      try {
        audio ??= new (window.AudioContext || window.webkitAudioContext)();
        audio.resume().catch(() => {});
      } catch { /* Visual alert remains available. */ }
    }
    function alertCoach() {
      if (!audio) return;
      try {
        for (const offset of [0, 0.35]) {
          const tone = audio.createOscillator(), volume = audio.createGain();
          const at = audio.currentTime + offset;
          tone.frequency.value = 880;
          volume.gain.setValueAtTime(0.35, at);
          volume.gain.exponentialRampToValueAtTime(0.001, at + 0.28);
          tone.connect(volume).connect(audio.destination);
          tone.start(at);
          tone.stop(at + 0.3);
        }
      } catch { /* Audio may be suspended or unsupported. */ }
    }

    function displayTime(delta = 0) {
      const credit = Math.min(remaining(state), delta);
      el('countdown').textContent = format(Math.ceil((remaining(state) - credit) / 1000) * 1000);
      el('active-time').textContent = format(state.activeMs + credit);
    }

    function render() {
      const { phase, draft, current, stats } = state;
      const ended = phase === 'ended', pending = phase === 'pending';
      const labels = new Map(draft.players.map(p => [p.id, p.name]));
      const names = ids => ids.map(id => labels.get(id)).join(', ');
      for (const id of ['start-session', 'discard', 'setup', 'save-draft', 'lineup']) visible(id, false);
      visible('live-session', true);
      visible('live-clock', !ended);
      visible('live-controls', !ended && !uncertain);
      visible('recover-time', !!uncertain);
      visible('pause-session', running());
      visible('resume-session', phase === 'paused');
      visible('change-side', pending);
      visible('confirm-rotation', pending);
      visible('live-teams', !ended);
      visible('session-summary', ended);
      visible('new-session', ended);
      el('notice').textContent = uncertain ? 'Timing stopped · Check elapsed time' :
        { active: 'Playing', paused: 'Paused', pending: 'Time up · Waiting for confirmation', ended: 'Session complete' }[phase];
      el('interval-number').textContent = state.sequence + 1;
      displayTime();
      for (const group of ['teamA', 'teamB', 'bench']) el('live-' + group).textContent = names(current[group]);
      if (pending) {
        const move = engine.propose(state);
        el('change-title').textContent = 'Rotate Team ' + move.side.at(-1);
        el('outgoing').textContent = names(move.outgoing);
        el('incoming').textContent = names(move.incoming);
        el('reason').textContent = explanations[move.reason.code];
        el('confirm-rotation').onclick = () => {
          if (state.pendingToken !== move.token || state.phase !== 'pending') return;
          unlockSound();
          command(() => commit(engine.confirm(state, move.token)));
        };
      }
      if (uncertain) {
        const gap = uncertain.gap;
        visible('credit-time', gap > 0);
        el('gap-message').textContent = gap === null ? 'Clock changed or invalid. Keep the last verified time.' :
          'Elapsed time is uncertain. Count ' + format(gap) + (gap % 1000 ? '.' + String(gap % 1000).padStart(3, '0') : '') +
          ' since the last save? Only count time actually played. Time past expiry is excluded.';
        el('credit-time').textContent = gap === remaining(state) ? 'Count time to expiry' : 'Count time and pause';
      }
      if (ended) {
        const totals = Object.values(stats).map(p => p.played);
        el('final-times').textContent = 'Active ' + format(state.activeMs) + ' · Playing-time gap ' +
          format(Math.max(...totals) - Math.min(...totals));
        const rows = el('player-stats');
        rows.replaceChildren();
        for (const { id, name } of draft.players) {
          const p = stats[id], row = rows.insertRow();
          for (const value of [name, format(p.played), format(state.activeMs - p.played), p.appearances]) {
            row.insertCell().textContent = value;
          }
        }
      }
    }

    function legacyActive() {
      return legacyRunning() || JSON.parse(localStorage.getItem('fts_timer_state') || 'null')?.timerRunning;
    }

    function commit(next, checkpoint) {
      if (next.phase === 'active' && legacyActive()) throw Error('Pause the Team Shuffler timer first.');
      const previous = state?.phase;
      const raw = db().save(source, next, checkpoint?.wall ?? Date.now());
      source = raw;
      state = next;
      uncertain = null;
      if (state.phase === 'active') {
        if (!checkpoint) {
          anchor = lastSample = lastObserved = sample();
          stop();
          timer = setInterval(() => tick(false), 250);
        } else {
          lastSample = checkpoint;
          displayTime();
          return;
        }
      } else stop();
      render();
      if (state.phase === 'pending' && previous !== 'pending') alertCoach();
    }

    function deltaAt(now) {
      // A rollback can happen between checkpoints, even above the last saved time.
      const ordered = forward(lastObserved, now);
      if (!ordered || elapsed(anchor, now) === null || elapsed(lastSample, now) === null) {
        stop();
        uncertain = { gap: ordered ? suspensionOffer(state, lastSample, now) : null };
        render();
        return null;
      }
      lastObserved = now;
      return now.mono - lastSample.mono;
    }

    function tick(force) {
      if (!running() || busy) return;
      const now = sample(), delta = deltaAt(now);
      if (delta === null || !delta) return;
      if (force || delta >= 5000 || delta >= remaining(state)) {
        command(() => commit(engine.advance(state, delta), now));
      } else displayTime(delta);
    }
    document.addEventListener('visibilitychange', () => tick(true));
    window.addEventListener('pageshow', () => tick(true));

    function finish(action, leave = false, now = sample()) {
      if (!state || blocked || busy || uncertain) return;
      if (action === 'end' && !confirm('End this session and keep the final summary?')) return;
      command(() => {
        let next = state;
        if (running()) {
          const delta = deltaAt(now);
          if (delta === null) return;
          next = engine.advance(state, delta);
        }
        if (action === 'end') next = engine.end(next);
        else if (next.phase === 'active') next = engine.pause(next);
        commit(next);
        if (leave) showClassic();
      });
    }

    function resolve(count) {
      if (!uncertain || (count && !uncertain.gap)) return;
      command(() => {
        const next = engine.advance(state, count ? uncertain.gap : 0);
        commit(next.phase === 'active' ? engine.pause(next) : next);
      });
    }
    el('credit-time').onclick = () => resolve(true);
    el('keep-time').onclick = () => resolve(false);
    el('pause-session').onclick = () => { if (running()) finish('pause'); };
    el('end-session').onclick = () => finish('end');
    el('resume-session').onclick = () => {
      if (state?.phase !== 'paused') return;
      unlockSound();
      command(() => commit(engine.resume(state)));
    };
    el('start-session').onclick = () => {
      if (state || blocked || !source) return;
      unlockSound();
      command(() => commit(engine.start(JSON.parse(source))));
    };
    el('new-session').onclick = () => {
      if (state?.phase !== 'ended' || !confirm('Remove this summary and start a new setup?')) return;
      command(() => {
        db().clear(source);
        state = source = null;
        visible('live-session', false);
        resetSetup();
      });
    };

    function open(raw) {
      if (blocked) {
        el('notice').textContent = problem;
        return true;
      }
      if (state) {
        if (raw !== source) {
          conflict();
          return true;
        }
        render();
        if (running()) tick(true);
        return true;
      }
      source = raw;
      if (raw === null) {
        const storage = db();
        const copy = localStorage.getItem(storage.backup);
        if (copy === null) return false;
        const draft = engine.validateDraft(JSON.parse(copy));
        el('notice').textContent = 'A saved starting formation is available for ' + draft.players.length +
          ' players. This backup contains no live playing time.';
        visible('restore-draft', true);
        el('restore-draft').onclick = () => command(() => {
          storage.restore(copy);
          resetSetup();
        });
        return true;
      }
      if (JSON.parse(raw)?.schemaVersion !== 2) return false;
      const record = decode(raw);
      state = record.state;
      if (state.phase === 'active') uncertain = { gap: offer(state, record.at, Date.now()) };
      render();
      return true;
    }

    function leave() {
      if (busy) return;
      if (!state || blocked || state.phase === 'ended') return showClassic();
      if (uncertain) {
        el('notice').textContent = 'Resolve the interrupted interval before switching.';
        return;
      }
      const now = sample();
      if (!confirm(running() ? 'Pause Fair Play Rotation and switch to Team Shuffler?' :
        'Leave this session on hold and switch to Team Shuffler?')) return;
      if (running()) finish('pause', true, now);
      else showClassic();
    }

    function canStartClassic() {
      try {
        const record = JSON.parse(db().read());
        return !busy && !(record?.schemaVersion === 2 && record.phase === 'active');
      } catch { return !running(); }
    }
    function conflict() {
      if (!state && !busy) return false;
      fail(Error('Session changed in another tab.'));
      return true;
    }
    function discard() {
      command(() => {
        db().clear(source, true);
        resetSetup();
      });
    }
    return { open, leave, canStartClassic, conflict, running, discard };
  }
  return { connect, store, decode, elapsed, offer, suspensionOffer };
})();
if (typeof module !== 'undefined') module.exports = rotationSession;
