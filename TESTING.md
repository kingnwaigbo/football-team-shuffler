# Regression testing (FTS-002)

Use Node.js 24 LTS with npm from the repository root. The static app needs no installation or build.

```sh
npm ci
npx playwright install chromium --only-shell
npm run test:unit
npm run test:browser
npm test
```

On Linux add `--with-deps` to the browser installation command if system libraries are missing.
The last command runs both suites in sequence and stops on failure. The Node suite can also run without npm using `node --test tests/*.test.js` on Node 24.

## Coverage and extension

- Add top-level `tests/*.test.js` files for Node. The original service worker tests use simulated cache events. The logic tests run the inline script in a fresh Node VM. Update the script selector and DOM stubs if the entry point changes. The deterministic random sequence exercises eight rounds per case, including smart mixing after history exists. Compare sorted membership and balance, never require two random splits to differ.
- With zero or one attending player, Shuffle is disabled and calling the shuffle function must leave the initial teams empty and count unchanged. Two is the minimum. Missing storage or syntactically invalid roster JSON should initialize a present default roster. No default names are recorded in assertions.
- Add `tests/browser/*.spec.js` cases importing test and expect from `./fixture`. Each test receives a fresh Chromium context and loopback port. Call `await site.open()` to wait for worker control under the repository path. Keep synthetic names, assert UI outcomes and use Playwright clocks for elapsed time. Update the server allowlist when adding core assets.
- The historical v2 worker from commit 04ce294 is for isolated tests only. It deletes unrelated caches on activation. Never register it on a shared origin. The upgrade test changes only in-memory HTTP responses and deliberately breaks one precache URL.
- Run `npm run test:browser -- --repeat-each=3` to investigate intermittent failures. Use `npx playwright show-report` or `npx playwright show-trace path/to/trace.zip` for diagnostics. CI runs on main pushes and PRs to main. On failure download browser-diagnostics from the Actions run within seven days.

## Known defect register

**FTS-007 / BUG-06 — Timer restoration and controls.** A saved zero should display 00:00. The fallback in loadLocalStorage restores 900 seconds and displays 15:00. The expired timer case marks only the final assertion as an expected failure. A different incorrect display or an unexpected pass fails the suite. Remove the annotation and guard when correcting the defect. Playwright counts expected failures toward successful completion.

Production files are index.html, rotation.js, rotation-engine.js, rotation-session.js, sw.js, manifest.json and the two icons. Jekyll exclusions apply to branch-based Pages builds. For manual static publishing copy only production files. Never publish the repository wholesale with test artifacts.

## FTS-023 live training

See [the clock and persistence contract](docs/FTS-023-Session-Contract.md). FTS-021 and FTS-022 sections below describe earlier milestones. The current deployment uses cache v7. The pinned v6 fixture requires Git history including a3f3d1bd41aab71956810e0b9d493091e6f088e5.

Run both commands twice with Node 24 and the installed Playwright Chromium. One worker limits contention on slower machines.

```sh
node --test tests/*.test.js
node node_modules/playwright/cli.js test --workers=1
```

Target the new checks with `node --test tests/rotation-session.test.js` and `node node_modules/playwright/cli.js test tests/browser/session.spec.js tests/browser/offline.spec.js --workers=1`. The live tests use synthetic participants and Playwright clocks. They cover 320px layout, pause, delayed callbacks, full and partial exchanges, pending reload, clock changes, explicit recovery, duplicate activation, ending, summary retention, missing primary, failed saves and stale tabs. The v5 and v6 upgrade cases load each release from Git and preserve generated teams, timer, draft and an unrelated cache. The full Node run includes all 1,209 FTS-022 comparisons.

For manual checks generate a saved one-minute 3v3 draft with eight synthetic attendees, then start explicitly. Pause and switch modes, return and resume. Lock the device, then check for a pending change or time review at expiry. Reopen offline and verify the coach must confirm each rotation. Confirm only two players change on one side. End, reload and verify the summary persists. Repeat with ten participants for a full replacement. Repeat on installed Android to check audio, fullscreen and background limitations. Never clear site data during an upgrade test.

## FTS-021 rotation foundation

Run the complete suite twice before acceptance. With dependencies and Chromium already installed, the equivalent direct commands are `node --test tests/*.test.js` followed by `node node_modules/playwright/cli.js test`.

- tests/rotation.test.js exercises strict attendance, normalized collisions, deterministic allocations for 0–30 players across all four sizes, interval boundaries in generation and recovery, configuration and corrupt records.
- tests/browser/rotation.spec.js covers a 320 CSS pixel viewport, offline setup, mode and timer isolation, snapshot stability, independent recovery, saved and unsaved discard, setup reset, stale timer inspection, interval boundaries, attendance rechecks and storage errors. Use synthetic data only.
- tests/browser/offline.spec.js retains both earlier lifecycle tests. RF-04 reads all five original production assets using git show at d795eb8f6cf1ed59914479b4eb0370e3f8a31e23. Run from a Git checkout containing that commit. The regression job checks out full history. No historical files are published.
- RF-04 installs the actual v3 worker and HTML on a fresh loopback origin, verifies a synthetic roster, attendance, generated teams and paused timer, then serves current files on that origin. After v6 activation it reloads offline, checks the rotation.js service worker response, verifies all four legacy values and an unrelated cache entry, and generates a formation. Verify installed Android updates separately.
- For manual testing, select attendance in Team Shuffler first. Confirm eight players at 3v3 and check two substitutes. Repeat with ten for four substitutes. Save, close, reopen offline and inspect the identical formation in Fair Play Rotation. Confirm that a running legacy timer allows inspection only. Test discard in an isolated browser profile.

### Rotation storage contract

One localStorage entry per deployment at `fts_rotation:` plus the URL directory pathname including trailing slash. Directory and index.html share a key. Only final confirmation persists a draft. The stored JSON object contains

- `schemaVersion: 1`, `phase: "draft"`, `revision: 1`, a random sessionId and integer savedAtMs since the Unix epoch.
- players in roster order with normalized display name and id formed from sessionId, a hyphen and zero-based position. All names are distinct after NFC normalization, whitespace folding and lowercasing.
- config with integer side (2–5) and whole minutes from 1 through 120 inclusive (default 15).
- initialOrder as an exact permutation of participant IDs. formation.teamA and formation.teamB take successive side-sized slices, formation.bench takes the nonempty remainder.

Future phases, per-ID accounting, proposals and clock checkpoints require a validated schema upgrade. Never reinterpret unsupported records. Use one editing tab. Storage events and pre-write checks cannot make localStorage transactional. No rotation data is sent to a server.

## FTS-022 Stage B

Run these commands twice from the repository root on Node 24 with the existing Playwright installation. Full Git history must include both d795eb8 and f69f110. The latter supplies the six actual v5 release files for the offline v6 upgrade test.

```sh
node --test tests/*.test.js
node node_modules/playwright/cli.js test
```

For a focused run use `node --test tests/rotation-engine.test.js tests/rotation-migration.test.js tests/rotation-matrix.test.js`. To export results in PowerShell set `$env:FTS022_RESULTS` to an external CSV path before running the matrix test. It writes only after all comparisons pass. Clear the variable afterwards with `Remove-Item Env:FTS022_RESULTS`.

The checked-in fixture needs no external data for normal tests. To reproduce it from the approved Stage A CSV, run `node tests/rotation-reference.js "PATH/FTS-022-Stage-A-Simulation-Results.csv"`. The extractor pins the SHA-256 digest and validates the initial permutations, equal aggregate outcomes for Tie and FIFO and identical ranked Tie results across seeds before retaining one row per schedule. FIFO player allocations need not match. Each row stores scenario, side, count, interval and duration in minutes, side sequence, ranked totals in ms, appearances, FM01–08 and both FM09 endpoints, reference type, lower bound and best known spread. FM09 uses the reviewed reference bounds, not a new optimality search.

The matrix runs production code on all 403 schedules with seeds 17, 421 and 2026. These permute identities within schedules. Compare integer values exactly and FM04 and FM08 within 64 machine epsilons scaled by max(1, reference). Focused cases cover time splits, inactive phases, invalid states, replay, reason codes, the three PD-07 limitations and a test-only storage boundary. See [the engine contract](docs/FTS-022-Engine-Contract.md) and [FAC-01 through FAC-12](docs/FTS-EPIC-01-Product-Specification.md).

For manual acceptance save a synthetic eight-person 3v3 draft on v5 in an isolated profile. Update to v6 without uninstalling, switch offline, reopen and inspect the unchanged lineup, legacy teams and timer. Confirm no session starts or rewrites the draft. On an installed Android PWA check worker activation and relaunch separately. No live rotation controls are expected.
