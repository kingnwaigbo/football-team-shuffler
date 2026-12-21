# FTS-EPIC-01 — Fair Play Rotation product specification

**Approved by the Product Owner on 21 December 2026**

These decisions are binding requirements for FTS-021, FTS-022 and FTS-023. Each increment implements only its assigned scope.

## PD-01 — Outgoing team selection

Select the outgoing team according to fairness. Consider accumulated playing time, waiting time and continuous playing time. Alternation between Team A and Team B is optional.

FTS-022 will define the detailed algorithm and quantitative fairness acceptance criteria.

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

## Increment boundaries

| Increment | Application of the decisions |
|---|---|
| FTS-021 — Foundation | Apply PD-04 and preserve the confirmed participant snapshot under PD-05. Indicate full-side or partial rotation under PD-02 without exchanging players. |
| FTS-022 — Fair rotation engine | Define and test fairness under PD-01 and implement the one-sided replacement rules in PD-02. Respect the fixed participants and playing-time boundaries. |
| FTS-023 — Training session management | Apply PD-03 to the live clock and coach confirmation workflow. Provide safe session ending under PD-05 and preserve confirmed state on recovery. |

These decisions leave existing testing, change control and release approval requirements in force.
