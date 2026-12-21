# FTS-022 Stage B | Fair rotation engine contract

The classic script `rotation-engine.js` exposes the frozen `rotationEngine` API and the same CommonJS export for Node tests. It accepts plain JSON records and explicit integer milliseconds. It has no side effects, clocks, randomness, DOM, device, storage or network access. Transitions return independent copies. Validation returns the original valid input without modifying it. The browser loads the module without starting a session. FTS-021 still handles setup and schema-1 storage.

## Operations and state machine

| Operation | Input and result |
|---|---|
| validateDraft(record) | Check a schema-1 draft. Does not migrate it. |
| start(draft) | Explicit operation only. Copy the validated draft into an active schema-2 session with revision 2, zero counters, null previous side and tokens. |
| advance(state, activeDeltaMs) | Nonnegative safe integer. Active credit stops at interval expiry and enters pending. Drop overshoot. Zero, paused and pending calls leave state values and revision unchanged. Reject ended sessions. |
| pause(state), resume(state) | Active → paused and paused → active respectively. Keep elapsed time and streaks. |
| propose(pending) | Validate and recompute the same proposal without changing phase, time or revision. |
| confirm(state, token) | Matching pending proposal → active at elapsed zero. Apply once, increment sequence, set previous, move pendingToken to lastToken. A retry of lastToken returns an unchanged copy even after later credit. Reject all other stale or foreign tokens. |
| end(state) | Active, paused or pending → ended. Preserve all credited time, clear pendingToken, never exchange. No further changes. |
| validateSession(record) | Validate the full schema, including the embedded draft and recomputed pending token. No repair or reconstruction. |

Each changing operation increments revision once. End a partial interval by advancing only the final active delta before end. At expiry, FTS-023 must wait for explicit coach confirmation and verified persistence before resuming the live clock. A no-op retry must never restart a clock. The caller owns the latest revision. Pure functions cannot prevent replay from an old snapshot held by a second editor.

`RotationError.code` identifies INVALID_DRAFT (including an invalid embedded draft), INVALID_SESSION (schema, counters, formation or stored token), INVALID_DELTA, ILLEGAL_PHASE, INVALID_TOKEN (confirmation without a matching pending or last token) or OVERFLOW (derived product or revision outside safe limits). Handle by retaining the last valid record and reporting the failure. No implicit fallback. Inputs must be JSON data, without accessors, functions or cyclic references.

## Schema 2

| Field | Meaning and validation |
|---|---|
| schemaVersion, policy | Exactly 2 and `alg-04-tie-v1`. Reject unknown versions. |
| draft | Unmodified schema-1 source snapshot. schemaVersion 1, phase draft, revision 1, nonblank sessionId and nonnegative safe savedAtMs. No wall-clock interpretation. |
| draft.players | Roster order, more than 2s participants. Each id equals sessionId + hyphen + zero-based index. Nonblank NFC names with trimmed, folded whitespace, distinct after lowercasing. |
| draft.config | side s in 2–5 and integer minutes in 1–120. I = minutes × 60000. The matrix ends at 30 people without imposing a new roster cap. |
| draft.initialOrder, draft.formation | Exact permutation of participant IDs. First s IDs are teamA, next s teamB, remainder bench in saved order. Independent of current. |
| current | teamA, teamB and bench arrays with original sizes, exact ID partition and original order before first confirmation. Survivors retain order. Append incoming and outgoing in selection order to the changed side and remaining bench respectively. |
| stats | Exactly one own entry per participant ID. Fields below use nonnegative safe integers. |
| stats[id].played | Total active milliseconds on pitch. Total wait is activeMs minus played. Sum played = 2s × activeMs. |
| stats[id].play, wait | Streaks in active milliseconds. Inactive group streak is zero. Current group streak equals elapsedMs plus whole intervals. Only exchanged players reset at confirmation. Pauses preserve both. |
| stats[id].maxPlay, maxWait | Include open streaks. At least the current streak and at most corresponding accumulated time. Closed peaks occupy whole intervals. |
| stats[id].appearances | Count first positive credit of each stint, including starters. Zero iff no play. Bounded by credited intervals and available separating waits. Aggregate entries equal starters plus k per exchange followed by positive credit. |
| activeMs, elapsedMs | Total active time = sequence × I + elapsedMs. Elapsed is 0 through I. No paused or pending time. Score arithmetic checks 2 × participant count × total player time and squared count for safe integer representation, including projections. |
| sequence, previous | Number of confirmed exchanges starting at zero. Previous is null initially, then teamA or teamB matching lastToken. |
| phase | active or paused below I, pending at I, ended at any elapsed value. No background or clock checkpoint fields yet. |
| revision | Safe monotone integer, at least 2 plus two operations per completed exchange and subsequent credit and phase changes where applicable. |
| pendingToken | Null except pending. Exact canonical JSON string of [sessionId, policy, revision, sequence, side, outgoing, incoming, reason code, chosen, alternative]. Full recomputation must match. |
| lastToken | Null before first confirmation. Otherwise canonical consumed token for sequence − 1, earlier revision, same identity and policy, previous side, exchanged suffixes and reset streak progress. |

Validation checks consistency, not historical reachability. Tokens detect stale commands and are not authentication credentials. Never accept caller-supplied exchange lists. Recompute from the validated pending snapshot.

## Selection and explanation

Select k = min(s, bench length) from the old bench by ascending played, descending wait, then ascending index in draft.initialOrder. On each side select k by descending played, descending play, then ascending initial index. For each candidate privately copy the mutable groups and statistics, exchange, and credit exactly I. Compare the following integer values in order, smaller first.

| Code | Comparison value |
|---|---|
| SPREAD | Maximum minus minimum projected played milliseconds. |
| MAD_NUMERATOR | Sum over players of abs(n × played − 2s × activeMs) after projection. Divide by n² for mean absolute deviation in ms. |
| WAIT | Maximum current projected wait. With the same incoming IDs, remaining waiters are identical and newly benched players wait I. This code cannot decide between sides under this policy. |
| PLAY | Maximum current projected play streak. |
| AVOID_REPEAT | 1 for the previous outgoing side, 0 otherwise. |
| SIDE_A | 0 for teamA, 1 for teamB. Resolves the initial tie. |

Return `{side, outgoing, incoming, reason: {code, chosen, alternative}, token}`. The reason is the first unequal pair. The final two codes express tie-breaks only. A stronger fairness score can repeat the previous side. No weights, multi-step projection or session-end optimisation. Time is O(n log n) for sorting with O(n) auxiliary storage for fixed-size IDs.

## FTS-023 storage boundary

1. On read, retain the exact deployment-scoped source bytes and revision. Validate without rewriting. Unsupported or malformed data remains available for recovery.
2. Only after explicit start compare current bytes and revision to the reviewed draft. Use start and validateSession in memory. Serialize and validate before writing.
3. Save the unchanged source to a separate scoped recovery key for that session and revision. Never overwrite a different backup. Verify exact read-back before touching the source.
4. Recheck source bytes and revision immediately before replacing the scoped session record. Abort on conflict. Write one validated record, read back, compare bytes and validate again before accepting. Apply equivalent stale checks to later confirmations.
5. On storage failure or mismatch stop. Keep the original or verified backup, offer explicit recovery and never overwrite newer foreign data in a rollback. A storage event can invalidate a view. localStorage has no transactional compare-and-swap, so use one editing tab.

The test-only Map adapter checks this contract. FTS-023 owns actual writes, recovery, live timing, controls, background handling, checkpoint metadata and coach confirmation. No new UI or live persistence is enabled here.

See the epic specification for PD-06 through PD-09 and all FAC definitions. Run `node --test tests/*.test.js` and `node node_modules/playwright/cli.js test` from the checkout twice. TESTING.md documents reference extraction and the offline upgrade.
