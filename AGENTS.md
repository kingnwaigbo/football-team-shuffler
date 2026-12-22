# Football Team Shuffler — Development Guidelines

## Product vision

Maintain and extend a lightweight, offline-first
football training assistant optimised for mobile use.

## Architecture constraints

- Retain vanilla HTML, CSS and JavaScript.
- Maintain zero production runtime dependencies.
- Do not introduce a backend or database.
- Do not introduce a mandatory build process.
- Maintain compatibility with GitHub Pages.
- Use relative paths for application resources.
- Keep the application lightweight.

## Functional principles

- Preserve existing functionality unless explicitly
  authorised to change it.
- Keep the primary team shuffling workflow simple.
- Support random and smart shuffling.
- Make advanced functionality optional.
- Prioritise usability during outdoor training.

## Data integrity

- Preserve existing player rosters and attendance.
- Validate data before saving and restoring.
- Prevent invalid or duplicate player references.
- Maintain consistency between teams, history,
  attendance and undo operations.
- Introduce storage versioning and migration when
  changing persistent data structures.
- Never silently discard valid existing user data.
- Keep player information local to the device.

## PWA and offline requirements

- All core functionality must work offline.
- Preserve manifest identity, scope and start URL.
- Never delete caches belonging to other applications.
- Restrict cache operations to this application's
  deployment scope.
- Update cache versions when cached assets change.
- Verify application updates without reinstallation.
- Preserve user data across application updates.

## Testing requirements

- Add regression tests for every confirmed defect.
- Use deterministic tests where appropriate.
- Verify that every attending player is assigned
  exactly once.
- Verify that absent players are excluded.
- Verify that team sizes differ by at most one
  in the existing two-team shuffle modes.
- Test roster editing, swapping and undo.
- Test timer restoration, including zero seconds.
- Test malformed and missing stored data.
- Test service worker cache isolation.
- Test offline operation and application updates.
- Use synthetic player data in automated tests.
- Keep testing dependencies development-only.

## Mobile usability

- Prioritise Android Chrome and installed PWAs.
- Maintain responsive layouts.
- Use comfortable touch targets.
- Preserve outdoor mode and fullscreen support.
- Avoid unnecessary scrolling.
- Maintain accessibility and browser zoom.
- Communicate browser-dependent limitations.

## Development workflow

1. Analyse the requested change.
2. Identify affected functionalities and risks.
3. Clarify ambiguous requirements.
4. Create a separate feature or defect branch.
5. Implement the smallest appropriate change.
6. Add or update automated tests.
7. Execute relevant regression tests.
8. Report results and limitations.
9. Request approval before pushing or merging.

## Change control

- Do not perform unrelated refactoring.
- Do not implement unrequested features.
- Do not introduce breaking changes without approval.
- Do not commit credentials or personal data.
- Do not push, merge or deploy without approval.
- Keep changes traceable to a feature or defect ID.

## Backlog maintenance

- Before closing a task, record every deferred defect,
  enhancement and technical debt item, outstanding
  verification task and accepted limitation in
  [the backlog](docs/BACKLOG.md).
- Search open and closed GitHub Issues and merged PRs
  first. Reuse existing IDs and issues. Keep completed
  findings closed. Link related work and evidence.
- GitHub Issues are authoritative for actionable work.
  Record ID, title, description, category, proposed
  priority, status, reproduction steps where applicable,
  acceptance criteria, dependencies and source.
  Use synthetic players only.
- Update the index and links in the same change.
  If GitHub is unavailable, keep the full entry in the
  index until reconciled. Cite Product Owner decisions
  for accepted limitations and changes to their scope.

## Definition of Done

A change is ready for acceptance testing when:

- Acceptance criteria are satisfied.
- Relevant automated tests pass.
- Existing functionality is preserved.
- Offline behaviour has been considered and tested
  where affected.
- Existing saved data remains compatible.
- Documentation is updated where necessary.
- Known limitations and unexecuted tests are reported.

## Completion report

For every task, report:

1. Task or defect ID.
2. Root cause or implementation approach.
3. Files modified.
4. Acceptance criteria results.
5. Tests executed and results.
6. Regression testing results.
7. Assumptions and decisions.
8. Known limitations and remaining risks.
9. Manual acceptance testing instructions.
10. Git branch and working tree status.
