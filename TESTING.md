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

Production files are index.html, sw.js, manifest.json and the two icons. Jekyll exclusions apply to branch-based Pages builds. For manual static publishing copy only production files. Never publish the repository wholesale with test artifacts.
