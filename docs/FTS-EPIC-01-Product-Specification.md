# FTS-EPIC-01 — Fair Play Rotation product specification

**Approved by the Product Owner on 21 December 2026**

**Epic status — Fair Play Rotation MVP complete · 22 December 2026**

FTS-021, FTS-022 and FTS-023 are complete. Technical review and Product Owner acceptance testing have passed. The [live session contract](FTS-023-Session-Contract.md) documents timing, coach confirmation, persistence and recovery.

These decisions are binding requirements for FTS-021, FTS-022 and FTS-023. Each increment implements only its assigned scope.

## PD-01 — Outgoing team selection

Select the outgoing team according to fairness. Consider accumulated playing time, waiting time and continuous playing time. Alternation between Team A and Team B is optional.

PD-06 and PD-08 define the algorithm and quantitative fairness acceptance criteria.

## PD-02 — Partial rotation

Prefer replacing a full side whenever the bench has enough players. When the bench has fewer players than the configured team size, bring on every available substitute and replace the same number of players from one side. Leave the opposing side unchanged.

For example, in 3v3 with two substitutes, two players leave the same team. Its third player and all three opponents stay on.

## PD-03 — Timer expiry

At the configured interval boundary, stop accumulating playing time and enter the pending-rotation state. Expiry must never automatically exchange players or start the next interval.

Resume timing only after explicit coach confirmation. Exclude time spent organising substitutions and taking breaks from playing time.

## PD-04 — Initial allocation

Randomly allocate confirmed attending players to Team A, Team B and the bench. Allow the coach to regenerate the allocation before final confirmation. Persist the confirmed allocation and restore it without reshuffling.

## PD-05 — Fixed attendance

Freeze the participant list when the session is confirmed. Subsequent edits to the Team Shuffler roster or attendance must leave that session unchanged.

Late arrivals, early departures and temporary absences are outside the MVP. The coach must be able to end a session safely if circumstances change.

## PD-06 — Production fairness algorithm

Approved 21 December 2026. FTS-022 uses ALG-04 Tie, policy `alg-04-tie-v1`. Select k = min(side size, bench size). Rank incoming players by least accumulated play, then longest current wait, then earliest saved initial rank. For each side rank outgoing players by most accumulated play, then longest current play, then earliest saved initial rank. Use only the pre-exchange bench for entry.

Project a full active interval after each candidate exchange. Choose the lexicographically smaller vector of playing-time spread, exact aggregate absolute deviation numerator, longest current wait, longest current play, repeat indicator and side index (A first). The opposite side wins only on equal fairness. Explain the first difference. No mandatory alternation, weights, second interval, planned end time or experimental waiting guard.

## PD-07 — Accepted limitations

Keep these three 3v3 cases as regression fixtures. All use 15-minute intervals. The minima are supported by the Stage A legal-state search.

| Participants | Active minutes | Policy spread (min) | Achievable minimum (min) |
|---|---:|---:|---:|
| 11 | 90 | 30 | 15 |
| 12 | 90 | 30 | 0 |
| 15 | 120 | 30 | 15 |

For twelve, four initial trios W, X, Y and Z can play WX, WY, WZ, XZ, XY, YZ for 45 minutes each. This alternative keeps W on for three intervals. Optimisation for a known session horizon is deferred. Never promise universal optimality or equal playing time.

## PD-08 — Fairness acceptance criteria

The approved reference comprises 403 schedules and three identity permutations each. These regression limits apply to those fixtures only. They provide no universal guarantee, starvation proof or physical workload recommendation. Any deviation requires documented evidence and explicit Product Owner approval. I denotes interval duration, s side size and b bench size.

| ID | Required result |
|---|---|
| FAC-01 | Zero mandatory invariant violations. Every ID appears exactly once, sizes are fixed, k distinct pre-bench players replace k players from one side, opponents stay unchanged, and no outgoing player immediately returns. Counters are finite, safe and nonnegative. Proposals never mutate inputs. |
| FAC-02 | Identical state produces an identical recommendation. |
| FAC-03 | Sum of individual playing time equals 2s times active session time exactly. |
| FAC-04 | Nine players in 3v3 receive equal playing time after three complete intervals. |
| FAC-05 | Ten players in 3v3 after four 15-minute intervals receive four allocations of 45 minutes and six of 30. |
| FAC-06 | Playing-time spread ≤ 2I on the matrix. |
| FAC-07 | Maximum continuous bench wait ≤ ceil(b/s) × I on the matrix. |
| FAC-08 | Maximum continuous play ≤ 2s × I on the matrix. |
| FAC-09 | No unplayed participants after 100 intervals on long fixtures. |
| FAC-10 | For every matched schedule and seed, spread, mean absolute deviation, maximum wait, maximum play and never-played count (FM03–07) do not exceed alternating FIFO. Jain's index (FM08) is at least FIFO's. |
| FAC-11 | Deterministic explanation reports the first differing criterion with accurate chosen and alternative values, distinguishing tie-breaks. |
| FAC-12 | Reapplying the last confirmation causes no duplicate exchange or time credit. |

## PD-09 — Draft compatibility

Keep FTS-021 schema-1 drafts readable and recoverable. Migrate only on explicit start, preserving session identity, player IDs and names, configuration, shuffled order and original teams and bench. Validate the source and candidate, verify a scoped backup, compare source revision and bytes, verify read-back and stop on stale data or write failure. Never silently overwrite, discard, reset or reshuffle. FTS-023 owns live persistence and recovery.

See the [FTS-022 engine contract](FTS-022-Engine-Contract.md) and [regression instructions](../TESTING.md).

## Increment boundaries

| Increment | Application of the decisions |
|---|---|
| FTS-021 — Foundation | Apply PD-04 and preserve the confirmed participant snapshot under PD-05. Indicate full-side or partial rotation under PD-02 without exchanging players. |
| FTS-022 — Fair rotation engine | Define and test fairness under PD-01 and implement the one-sided replacement rules in PD-02. Respect the fixed participants and playing-time boundaries. |
| FTS-023 — Training session management | Apply PD-03 to the live clock and coach confirmation workflow. Provide safe session ending under PD-05 and preserve confirmed state on recovery. |

These decisions leave existing testing, change control and release approval requirements in force.
