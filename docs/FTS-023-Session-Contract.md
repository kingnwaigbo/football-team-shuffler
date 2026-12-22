# FTS-023 | Live Fair Play Rotation session contract

This integration uses the FTS-022 policy alg-04-tie-v1 unchanged. The approved PD-01 through PD-09 and FAC-01 through FAC-12 continue to apply. The FTS-022 engine contract describes the pure state. This document describes the browser adapter and supersedes the earlier statements that the live workflow was deferred.

## Ownership and lifecycle

- rotation-engine.js is the only authority for accounting, eligibility, projection, reason values, exchange and end. The live adapter supplies active milliseconds and consumes validated results. There is no second shuffling or fairness implementation.
- rotation.js retains the schema-1 setup, initial randomisation, draft review and the classic mode bridge. A saved draft alone offers **Start Session**. Neither loading nor inspecting a draft migrates it.
- rotation-session.js owns time sampling, storage, confirmation, display and recovery. All display names come from the immutable session snapshot, inserted as text. Subsequent roster changes never affect membership.
- index.html provides the mobile controls. The legacy timer start guard checks stored active rotation state. When the classic timer runs, rotation entry stays in classic inspection mode. Switching away from active rotation requires confirmation and a verified pause or pending state. Paused and pending sessions require confirmation to leave. A restored, unresolved active session must be reviewed first.

**RF-023-02 · Classic timer inspection.** With the classic timer running, the Fair Play button keeps the classic workflow visible. Schema 1 uses the existing draft validator. Schema 2 uses the session decoder and shows the saved phase, interval number and current teams and bench with the frozen player names. The inspection does not open the session, trigger a recovery decision or write storage. Live commands are blocked while the classic timer runs or the rotation panel is hidden. Pause the classic timer before entering Fair Play. Invalid or unsupported records stay untouched.

| Event | Result after verification |
|---|---|
| Start | Preserve the exact draft, create schema 2 and start interval 1 with no credit yet. |
| Active time | Call advance with elapsed milliseconds. Only the engine updates play, wait, peaks and appearances. |
| Pause or switch | Settle credit at the action timestamp and pause unless the interval already expired. |
| Resume | From paused only, establish a new time origin. No catch-up. |
| Expiry | Clamp to I, show pending with zero remaining, stop the clock. No automatic exchange. |
| Confirm Rotation | Recompute and confirm the displayed token once. Only after verified persistence render the new sides and start the next interval. |
| End Session | Ask first. Use the request timestamp for active play, exclude dialog time on acceptance, preserve the pending formation, persist ended. Cancellation leaves play running. |
| Start a new session | Ask before removing the verified ended record and matching draft backup. Return to setup. No history or automatic start. |

Interval number is sequence + 1. Remaining time rounds up to whole seconds. Active totals and gap round down for display only. Stored precision remains integer milliseconds. Active waiting for each participant equals activeMs minus played. The summary reports active duration once, not a sum of all individual minutes. An appearance begins only on the first positive credit of a stint. The maximum-minus-minimum gap uses exact totals before display rounding.

## Clock and interruptions

A new active segment samples Date.now and floored performance.now after successful start, resume or confirmation. A 250 ms callback only schedules a display refresh. The elapsed value is a difference of timestamps. Preview time is capped at the remaining interval. At approximately five active seconds, on visibility changes or page show, at a control action and at expiry, advance from the last verified sample. When the checkpoint is saved, move the elapsed origin to that sample. Retain the original segment anchor to detect cumulative drift. Do not count callback invocations. Overshoot cannot spill into another interval.

The adapter checks every observed timestamp against the preceding sample, as well as checking elapsed time since the segment started and since the last verified save. Invalid or backward wall or monotonic samples stop timing and permit only keeping saved time. This also catches a rollback between saves. A difference greater than two seconds between wall and monotonic elapsed time stops automatic accounting. This is the existing sampling tolerance. During consistent operation only monotonic time drives credit.

**RF-023-01 · Suspension review.** When valid, nondecreasing wall time advances farther than the monotonic clock and the clocks disagree beyond tolerance, freeze one uncertain offer. It equals the smaller of wall time since the last verified active sample and the remaining interval. A device suspension and a manual forward clock change may look identical, even without a visibility event. The coach should count the displayed amount only if it was actually played. If wall time lags, or either timestamp is invalid or goes backward, no positive amount is offered.

- **Keep saved time and pause** adds zero. This remains available even when a positive offer exists.
- **Count time and pause** credits the frozen amount once through the engine, then pauses. Decision time is excluded. Resume is a separate action.
- **Count time to expiry** credits only to the boundary and enters pending. No exchange occurs until a separate Confirm Rotation command. Neither recovery choice restarts the clock.

A reloaded active record has no trustworthy monotonic origin. Never start from it automatically. Freeze a one-time offer at opening, min(now minus checkpoint, remaining interval). A coach may keep saved time or explicitly count a positive gap. The result is paused unless the interval expires, in which case it is pending. Time spent deciding is excluded. Missing, invalid or future wall timestamps give no credit option. A large forward change across reload cannot be distinguished from elapsed wall time. The coach must judge the capped offer. Unrecognised checkpoint versions and mismatched revisions are rejected without rewriting. Paused, pending and ended records are displayed without catch-up.

## Storage, failure and recovery

The deployment key is fts_rotation: plus the URL directory pathname including its trailing slash. Schema 2 stores the full engine record and one additional top-level clock object. It contains version 1, revision equal to the engine revision and atMs, the integer UTC epoch milliseconds sampled for that save. Remove this metadata before validating the pure session. A single JSON write binds phase, membership, stats, revision, pending and last tokens to the clock. No live data is sent off-device.

1. Retain the exact reviewed source string and validate it. On explicit start save its original bytes under the same scoped key with suffix :draft-backup. A different backup blocks migration. Verify exact read-back before touching the primary record.
2. Compare current bytes to the reviewed source, including revision. Require increasing revision and identical draft contents. Validate the proposed state and serialized envelope. Recheck source immediately before writing. Read back, compare bytes, validate and recheck before accepting the result in memory.
3. Serialize adapter commands using a busy guard and same-origin Web Locks keyed by deployment where supported. The engine validates pending and last tokens. A stale button cannot apply a different pending recommendation. No-op retries do not start another clock.
4. On failed write, mismatched read-back or conflicting storage event stop timing, block changes and require reload. Never roll back over a competing record. A reported error can follow a successful physical write, so inspect the stored record on reload. A verified original draft is retained through the session. If the primary is missing, offer explicit restoration of that formation only. It cannot reconstruct lost statistics. Do not overwrite damaged, unsupported or conflicting primary data. Keep such bytes for inspection. A failed migration with the original still present can be retried with the identical backup.
5. Ending retains the session. Removing it requires confirmation, a matching ended source and a matching backup if present. The draft backup is removed before clearing the primary. The same protections apply when discarding a saved draft after a failed start.

Use a single editing tab. localStorage has no atomic cross-key transaction or compare-and-swap. Web Locks serialize participating live writers only. Stale views stop on storage events and exact byte checks. Other browser versions, external tools, storage eviction or clearing site data can bypass these protections. If a competing tab starts a classic timer, live timing is stopped on the timer storage event. Never assume a different device shares this state.

## Pending recommendation and alerts

Both full and partial changes display the engine-selected side, outgoing and incoming names and the first distinguishing reason. SPREAD means smaller projected gap, MAD_NUMERATOR closer to average, WAIT shorter longest wait and PLAY shorter longest playing stint. AVOID_REPEAT and SIDE_A explicitly say scores are equal. WAIT cannot distinguish the two sides with the same incoming group. The same recommendation is recomputed from persisted pending state on reload.

The visual alert remains until coach action. Start, resume and confirmation attempt to unlock Web Audio. Two tones signal expiry if available. Browser autoplay rules, background suspension, audio settings and screen locks can delay or suppress sound or callbacks. No service-worker timer or guaranteed alarm. On return, consistent clocks catch up to expiry, otherwise require review. Fullscreen depends on browser support.

## Distribution

Cache v7 adds rotation-session.js under the existing relative scope. The service worker lifecycle, manifest identity, original cache isolation and legacy keys remain unchanged. The app uses no runtime packages, server or build step. The previous production release for offline tests is a3f3d1bd41aab71956810e0b9d493091e6f088e5.
