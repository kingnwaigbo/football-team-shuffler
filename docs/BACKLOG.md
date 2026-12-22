# Product backlog

BACKLOG-001 · 22 December 2026 · [main at 23830d3](https://github.com/kingnwaigbo/football-team-shuffler/tree/23830d3)

[GitHub Issues](https://github.com/kingnwaigbo/football-team-shuffler/issues) owns current status, scope, dependencies and acceptance criteria. This index records triage at the baseline above. Search by FTS or BUG ID before adding work. Follow [AGENTS.md](../AGENTS.md#backlog-maintenance).

The Product Owner approved these priorities and backlog consolidation on 22 December 2026. P0 protects identities, team integrity and startup. P1 covers reliability, access and release confidence. P2 improves day-to-day use. P3 covers exploratory or longer-term work. Deferred items carry no delivery commitment.

## Original defects

[Original register §9](Football-Team-Shuffler-Analysis.md) reassessed by inspection of [classic state and controls](../index.html), [worker](../sw.js), [rotation setup](../rotation.js), [live session](../rotation-session.js) and [test register](../TESTING.md). BUG-01 is resolved by [FTS-001 · #3](https://github.com/kingnwaigbo/football-team-shuffler/pull/3). Cache access and older-version cleanup are scoped. Ambiguous v1/v2 caches stay untouched. An old worker can still act before update.

The other 16 remain open in classic play or the shared shell. Mitigation in Fair Play does not close them. Steps in issues are inspection-based unless supported by recorded test evidence. BUG-06 remains a guarded expected failure.

- **Mitigated in Fair Play** — BUG-02 and BUG-11 block ambiguous or incomplete imports. BUG-03, BUG-04 and BUG-12 are isolated by frozen membership and validated exchanges. BUG-05 has independent recovery. BUG-06 and BUG-08 have separate timing and running-state guards.
- **Temporarily tolerated for MVP** — BUG-13, BUG-14, BUG-16 and BUG-17. Use canonical offline launch and review imported names. Device locks and classic preferences remain separate concerns.
- **Classic only** — BUG-07, BUG-09, BUG-10 and BUG-15 concern presets, teammate history, undo counts and odd splits. Fair Play uses fixed equal sides and a bench.

### Open defects

| Priority | Issue | Work | Original IDs |
|---|---|---|---|
| P0 | [FTS-003 · #8](https://github.com/kingnwaigbo/football-team-shuffler/issues/8) | Validate classic player names consistently | BUG-02, BUG-11, BUG-17 |
| P0 | [FTS-004 · #9](https://github.com/kingnwaigbo/football-team-shuffler/issues/9) | Invalidate stale swap selections | BUG-03 |
| P0 | [FTS-005 · #10](https://github.com/kingnwaigbo/football-team-shuffler/issues/10) | Recover malformed classic state independently | BUG-05 |
| P1 | [FTS-006 · #11](https://github.com/kingnwaigbo/football-team-shuffler/issues/11) | Keep undo valid after roster edits | BUG-04 |
| P1 | [FTS-007 · #12](https://github.com/kingnwaigbo/football-team-shuffler/issues/12) | Restore the classic timer and stop hidden countdowns | BUG-06, BUG-07, BUG-08 |
| P1 | [FTS-008 · #13](https://github.com/kingnwaigbo/football-team-shuffler/issues/13) | Synchronise smart history and shuffle count | BUG-09, BUG-10 |
| P1 | [FTS-012 · #17](https://github.com/kingnwaigbo/football-team-shuffler/issues/17) | Remember classic preferences | BUG-16 |
| P1 | [FTS-030 · #28](https://github.com/kingnwaigbo/football-team-shuffler/issues/28) | Reconcile classic teams when attendance changes | BUG-12 |
| P1 | [FTS-031 · #29](https://github.com/kingnwaigbo/football-team-shuffler/issues/29) | Serve offline app navigations with a query string | BUG-14 |
| P2 | [FTS-014 · #19](https://github.com/kingnwaigbo/football-team-shuffler/issues/19) | Distribute the odd player across teams | BUG-15 |
| P2 | [FTS-032 · #30](https://github.com/kingnwaigbo/football-team-shuffler/issues/30) | Track and release the active screen wake lock | BUG-13 |

## Outstanding verification

| Priority | Issue | Work |
|---|---|---|
| P1 | [FTS-046 · #34](https://github.com/kingnwaigbo/football-team-shuffler/issues/34) | RF-05 · Verify physical Android and installed PWA behaviour |
| P1 | [FTS-047 · #36](https://github.com/kingnwaigbo/football-team-shuffler/issues/36) | Verify the live Pages shell and publishing exclusions |
| P2 | [FTS-048 · #38](https://github.com/kingnwaigbo/football-team-shuffler/issues/38) | Check Safari, desktop browsers and responsive layouts |
| P2 | [FTS-049 · #40](https://github.com/kingnwaigbo/football-team-shuffler/issues/40) | Verify CI failure diagnostics |
| P3 | [FTS-050 · #42](https://github.com/kingnwaigbo/football-team-shuffler/issues/42) | Measure regression coverage and application size |

## Deferred technical debt

| Priority | Issue | Work |
|---|---|---|
| P1 | [FTS-009 · #14](https://github.com/kingnwaigbo/football-team-shuffler/issues/14) | Use stable classic player IDs |
| P1 | [FTS-010 · #15](https://github.com/kingnwaigbo/football-team-shuffler/issues/15) | Version and scope classic persistence |
| P1 | [FTS-038 · #39](https://github.com/kingnwaigbo/football-team-shuffler/issues/39) | Make classic save failures visible and recoverable |
| P1 | [FTS-039 · #41](https://github.com/kingnwaigbo/football-team-shuffler/issues/41) | Support accessible player controls and dialogs |
| P2 | [FTS-040 · #43](https://github.com/kingnwaigbo/football-team-shuffler/issues/43) | Explain unavailable device features and alarm limits |
| P2 | [FTS-041 · #44](https://github.com/kingnwaigbo/football-team-shuffler/issues/44) | Expose offline readiness and manage shell updates |
| P2 | [FTS-042 · #45](https://github.com/kingnwaigbo/football-team-shuffler/issues/45) | Separate classic logic from rendering incrementally |

## Deferred enhancements

| Priority | Issue | Work |
|---|---|---|
| P1 | [FTS-011 · #16](https://github.com/kingnwaigbo/football-team-shuffler/issues/16) | Back up and restore a roster locally |
| P2 | [FTS-013 · #18](https://github.com/kingnwaigbo/football-team-shuffler/issues/18) | Allow custom classic timer durations |
| P2 | [FTS-015 · #20](https://github.com/kingnwaigbo/football-team-shuffler/issues/20) | Provide a compact mobile match view |
| P2 | [FTS-016 · #21](https://github.com/kingnwaigbo/football-team-shuffler/issues/21) | Copy or share confirmed teams |
| P2 | [FTS-017 · #22](https://github.com/kingnwaigbo/football-team-shuffler/issues/22) | Allocate and rotate goalkeepers |
| P2 | [FTS-026 · #25](https://github.com/kingnwaigbo/football-team-shuffler/issues/25) | Handle attendance changes during Fair Play |
| P2 | [FTS-027 · #26](https://github.com/kingnwaigbo/football-team-shuffler/issues/26) | Override and undo a rotation safely |
| P2 | [FTS-033 · #31](https://github.com/kingnwaigbo/football-team-shuffler/issues/31) | Change the next interval during a live session |
| P2 | [FTS-043 · #46](https://github.com/kingnwaigbo/football-team-shuffler/issues/46) | Improve smart teammate variety and scoring cost |
| P3 | [FTS-019 · #23](https://github.com/kingnwaigbo/football-team-shuffler/issues/23) | Offer optional skill and position balancing |
| P3 | [FTS-020 · #24](https://github.com/kingnwaigbo/football-team-shuffler/issues/24) | Support three or more teams |
| P3 | [FTS-029 · #27](https://github.com/kingnwaigbo/football-team-shuffler/issues/27) | Keep local session history and participation statistics |
| P3 | [FTS-034 · #32](https://github.com/kingnwaigbo/football-team-shuffler/issues/32) | Evaluate fairness optimisation for a known end time |
| P3 | [FTS-035 · #33](https://github.com/kingnwaigbo/football-team-shuffler/issues/33) | Evaluate fairness across sessions |
| P3 | [FTS-036 · #35](https://github.com/kingnwaigbo/football-team-shuffler/issues/35) | Evaluate a winner-stays rotation option |
| P3 | [FTS-037 · #37](https://github.com/kingnwaigbo/football-team-shuffler/issues/37) | Export an ended training report |
| P3 | [FTS-044 · #47](https://github.com/kingnwaigbo/football-team-shuffler/issues/47) | Manage multiple local rosters |
| P3 | [FTS-045 · #48](https://github.com/kingnwaigbo/football-team-shuffler/issues/48) | Undo multiple classic shuffles |

## Delivered work and accepted boundaries

- [FTS-002 · #4](https://github.com/kingnwaigbo/football-team-shuffler/pull/4) delivered regression infrastructure. The main Ubuntu regression run succeeded. Failure diagnostics remain a separate check. Historical upgrade tests need full Git history and an isolated origin.
- [FTS-EPIC-01](FTS-EPIC-01-Product-Specification.md) completed FTS-018 substitute rotation through [FTS-021 setup](https://github.com/kingnwaigbo/football-team-shuffler/pull/5), [FTS-022 engine](https://github.com/kingnwaigbo/football-team-shuffler/pull/6) and [FTS-023 live play](https://github.com/kingnwaigbo/football-team-shuffler/pull/7). Earlier proposals FTS-024 timer and confirmation, FTS-025 accounting and summary, and FTS-028 recovery were delivered within these increments. RF-01/02/04, RF-06 migration, AR-01–05 and RF-023-01/02 need no new tickets.
- **RF-03 and PD-05** require explicit, consistent attendance in Team Shuffler. Correct it there before confirmation. A session freezes names, participants and interval. End safely if circumstances change. One ended summary survives until confirmed removal.
- **[PD-07](FTS-EPIC-01-Product-Specification.md#pd-07--accepted-limitations)** retains all three 3v3 regression cases with 15-minute intervals. FTS-034 is research only. The 403 schedules × three identity permutations give fixture evidence, without universal optimality, starvation or workload guarantees.

| Players | Active minutes | ALG-04 Tie spread (min) | Legal minimum (min) |
|---:|---:|---:|---:|
| 11 | 90 | 30 | 15 |
| 12 | 90 | 30 | 0 |
| 15 | 120 | 30 | 15 |

- **[Persistence](FTS-023-Session-Contract.md)** assumes one editing tab and device. Web Locks help participating writers only. Storage can be evicted and writes across keys are non-atomic. A draft backup cannot recreate lost totals. Invalid, unsupported and out-of-range records stay blocked and preserved. [Engine checks](FTS-022-Engine-Contract.md) establish consistency, not complete historical reachability. Cloud sync remains excluded by local-only architecture.
- **Device limits** include suppressed background audio, vibration and callbacks, conditional fullscreen and wake lock, and indistinguishable suspension versus forward clock changes. Coach review caps uncertain credit at expiry. A visual prompt and explicit confirmation remain mandatory. Browser zoom is already enabled in the current viewport. Verify usability on devices.

## Remaining Product Owner decisions

Decide name equivalence, stale lineup handling, timer disable behaviour, odd-side alternation and preference defaults before the affected changes. Approve migration ownership, retention and sharing boundaries before data work. Changes to fixed attendance, timing, overrides or fairness require explicit policy and regression decisions. No MVP decision changes through this index.
