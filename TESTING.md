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

Production files are index.html, rotation.js, sw.js, manifest.json and the two icons. Jekyll exclusions apply to branch-based Pages builds. For manual static publishing copy only production files. Never publish the repository wholesale with test artifacts.

## FTS-021 rotation foundation

Run the complete suite twice before acceptance. With dependencies and Chromium already installed, the equivalent direct commands are `node --test tests/*.test.js` followed by `node node_modules/playwright/cli.js test`.

- tests/rotation.test.js exercises strict attendance, normalized collisions, deterministic allocations for 0–30 players across all four sizes, interval boundaries in generation and recovery, configuration and corrupt records.
- tests/browser/rotation.spec.js covers a 320 CSS pixel viewport, offline setup, mode and timer isolation, snapshot stability, independent recovery, saved and unsaved discard, setup reset, stale timer inspection, interval boundaries, attendance rechecks and storage errors. Use synthetic data only.
- tests/browser/offline.spec.js retains both earlier lifecycle tests. RF-04 reads all five original production assets using git show at d795eb8f6cf1ed59914479b4eb0370e3f8a31e23. Run from a Git checkout containing that commit. The regression job checks out full history. No historical files are published.
- RF-04 installs the actual v3 worker and HTML on a fresh loopback origin, verifies a synthetic roster, attendance, generated teams and paused timer, then serves current files on that origin. After v5 activation it reloads offline, checks the rotation.js service worker response, verifies all four legacy values and an unrelated cache entry, and generates a formation. Verify installed Android updates separately.
- For manual testing, select attendance in Team Shuffler first. Confirm eight players at 3v3 and check two substitutes. Repeat with ten for four substitutes. Save, close, reopen offline and inspect the identical formation in Fair Play Rotation. Confirm that a running legacy timer allows inspection only. Test discard in an isolated browser profile.

### Rotation storage contract

One localStorage entry per deployment at `fts_rotation:` plus the URL directory pathname including trailing slash. Directory and index.html share a key. Only final confirmation persists a draft. The stored JSON object contains

- `schemaVersion: 1`, `phase: "draft"`, `revision: 1`, a random sessionId and integer savedAtMs since the Unix epoch.
- players in roster order with normalized display name and id formed from sessionId, a hyphen and zero-based position. All names are distinct after NFC normalization, whitespace folding and lowercasing.
- config with integer side (2–5) and whole minutes from 1 through 120 inclusive (default 15).
- initialOrder as an exact permutation of participant IDs. formation.teamA and formation.teamB take successive side-sized slices, formation.bench takes the nonempty remainder.

Future phases, per-ID accounting, proposals and clock checkpoints require a validated schema upgrade. Never reinterpret unsupported records. Use one editing tab. Storage events and pre-write checks cannot make localStorage transactional. No rotation data is sent to a server.
