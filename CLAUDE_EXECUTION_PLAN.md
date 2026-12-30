# Claude Code Execution Plan — Right of Way

**Repository:** `sidcool007/right-of-way`  
**Base branch:** `main`  
**Companion document:** `MARKET_READINESS_AUDIT.md`  
**Objective:** Raise every internally auditable product dimension to at least 9/10 before conducting external human playtesting.  
**Execution policy:** Inspect first, plan, implement in small verified batches, test, document, and report. Do not perform a broad rewrite.

---

## 0. Non-negotiable operating instructions

### 0.1 Protect the existing product

1. Start by reading the full repository, not just this plan.
2. Record the current commit SHA and working-tree status.
3. Run the existing documented test/build commands before changing anything.
4. Preserve the deterministic simulation architecture unless a specific defect proves a targeted change necessary.
5. Keep simulation rules independent from rendering and UI.
6. Do not silently change gameplay semantics. Update the canonical rules document, tests, tutorials, level data, and UI together.
7. Do not delete tests to make a build green.
8. Do not lower thresholds, weaken validation, or skip failing tests to claim completion.
9. Do not use generated filler levels to inflate campaign count.
10. Do not introduce a backend, accounts, multiplayer, subscriptions, or ads without an approved design and cost/security review.
11. Do not commit secrets, signing keys, private credentials, or real user data.
12. Do not claim a task is complete without evidence.

### 0.2 Change management

- Work on a dedicated branch, e.g. `quality/pre-playtest-9-plus`.
- One coherent workstream per commit or PR.
- Keep commits small and reversible.
- Before each workstream, list affected files and expected behaviour.
- After each workstream, run relevant tests plus the full regression suite.
- If a test fails, determine whether the defect is in code, test assumptions, fixtures, or environment. Document the diagnosis.
- Preserve a rollback point before any data format, rules, or save migration change.
- Do not modify unrelated files.

### 0.3 Required completion report format

For every phase, report:
- Objective.
- Files changed.
- Decisions made and rationale.
- Tests executed (exact commands).
- Results and evidence.
- Remaining defects/risks.
- Score before/after and evidence for the score.
- Commit SHA.
- Whether the next phase is unblocked.

No phase may be marked complete with unresolved P0/P1 issues.

---

## 1. Phase 0 — Baseline, repository map, and evidence

**Priority:** P0  
**Goal:** Establish an accurate baseline before implementation.

### Tasks

1. Inspect all repository files and identify source of truth for:
   - Engine rules.
   - Level schemas/data.
   - Validator/solver.
   - UI rendering.
   - Save/progress.
   - Replay.
   - PWA.
   - Android wrapper/build.
   - Tests and test reports.
2. Record:
   - Commit SHA.
   - Branch.
   - Runtime versions.
   - Dependency versions.
   - Build commands.
   - Test commands.
   - Current test totals.
   - Known warnings.
   - Build output size.
   - Android package/application ID.
3. Re-run all existing tests and builds from a clean checkout where possible.
4. Reconcile the reported 50 unit tests, 152 browser checks, 700 stress scenarios, and seven validated levels with actual scripts and outputs.
5. Identify any test that is a smoke check rather than a behavioural assertion.
6. Identify all duplicated rule constants and hard-coded limits.
7. Create a traceability table mapping every audit finding to:
   - Code/data location.
   - Defect or gap.
   - Proposed fix.
   - Test.
   - Acceptance criterion.
8. Fix documentation drift only after verifying actual source of truth.

### Acceptance criteria

- Baseline can be reproduced.
- Every major subsystem has an identified owner/file map.
- No test statistic is quoted without a reproducible command and output.
- All audit findings have traceable work items.
- No source behaviour is changed in this phase.

**Gate:** Baseline evidence complete.

---

## 2. Phase 1 — Product identity and rules contract

**Priority:** P0  
**Goal:** Remove foundational ambiguity before expanding content or polishing UI.

### 2.1 Working title

1. Confirm the current name collision documented in the audit.
2. Generate a shortlist of distinctive candidate names.
3. Screen candidates across:
   - Google Play and Apple App Store.
   - Web search.
   - Domains.
   - Social handles.
   - Relevant trademark databases in intended markets.
4. Record screening date, query, results, and unresolved legal uncertainty.
5. Do not claim legal clearance without professional review.
6. Keep the code/repository rename separate from the game display-name change unless needed.
7. Do not finalise package ID, icon, store art, or public domain until the name decision is approved.

### 2.2 Canonical rules document

Create `docs/GAMEPLAY_RULES.md` (or extend an existing authoritative rules document after inspecting the repo).

It must define:
- Vehicle types and priority hierarchy.
- Emergency-vehicle handling.
- Route calculation and tie-breaking.
- Static versus dynamic routing.
- One-way semantics.
- Junction conflict model.
- Signal cycle and phase semantics.
- Stop-line, occupancy, and exit rules.
- Queue capacity and overflow.
- Spawn/despawn lifecycle.
- Objective evaluation.
- Deadlock and starvation.
- Failure and timeout.
- Determinism and replay versioning.
- Intentional abstractions from real-world traffic.

Ensure code constants derive from a canonical configuration or are validated against it. Avoid multiple independent definitions.

### 2.3 Level 1 contradiction

1. Trace Level 1 data, tutorial text, objective thresholds, reference solution, and simulation event output.
2. Decide the emergency priority policy. Preferred: emergency vehicles are protected from being deliberately delayed by ordinary traffic.
3. Update:
   - Level premise.
   - Tutorial.
   - Reference solution.
   - Objective thresholds.
   - Hints.
   - Tests.
4. Add regression assertions for ambulance arrival and priority ordering.
5. Verify the level still teaches a meaningful mechanic and is not trivially solved.

### Acceptance criteria

- One canonical rules document.
- No contradictory rule definitions across code, tutorial, level, or tests.
- Level 1 narrative and actual simulation outcome agree.
- Emergency priority is explicitly tested.
- Name decision is recorded as approved or clearly blocked pending legal review.

**Gate:** Rules contract stable.

---

## 3. Phase 2 — Engine correctness and validator completeness

**Priority:** P0  
**Goal:** Make the simulation and level validation dependable before creating more puzzles.

### 3.1 Candidate intervention generation

1. Inspect `candidateInterventions()` in `validator.js`.
2. Identify all legal intervention ranges from the UI, engine, and data schema.
3. Replace duplicated candidate definitions with a shared canonical source.
4. Ensure signal periods 1–4 are considered wherever the rules permit them.
5. Add tests proving each legal intervention can be generated.
6. Add tests for excluded/illegal interventions.
7. Add exhaustive enumeration tests for small scenarios.
8. Add search-budget reporting so “not found” is distinct from “proven unsolvable” and “search timed out.”
9. Verify pruning does not remove valid solutions.

### 3.2 Strict level schema

Implement versioned schema validation and semantic checks for:
- Required fields.
- IDs and uniqueness.
- Coordinates and dimensions.
- Vehicle definitions.
- Valid vehicle/priority classes.
- Graph nodes and edges.
- Valid intervention targets.
- Signal groups and phases.
- Duplicate/overlapping approaches.
- Objective ranges.
- Legal mechanic combinations.
- Reachability and destination validity.
- Unsupported fields and unknown enum values.

Return errors with file, JSON path, invalid value, and actionable explanation. Do not crash or silently repair malformed levels.

### 3.3 Simulation invariants

Create property-based tests for:
- No conflicting simultaneous junction occupancy.
- No vehicle duplication or unexplained disappearance.
- Valid vehicle state transitions.
- Legal movement only.
- Deterministic event ordering.
- Stable route tie-breaking.
- Monotonic progress where applicable.
- Correct deadlock/starvation classification.
- Capacity invariants.
- Signal transition invariants.

### 3.4 Junction matrix

Build a systematic test fixture set for:
- Four-way.
- T-junction.
- Asymmetric.
- Multiple merge.
- One-way.
- Adjacent junctions.
- Closely spaced junctions.
- Simultaneous arrivals.
- Priority ties.
- Signal phase changes.
- Blocked exits.
- Downstream congestion.

### 3.5 Replay and determinism

1. Define a stable replay schema/version.
2. Record enough inputs to reproduce the simulation.
3. Hash canonical state/event output.
4. Verify replay on repeated runs and supported runtime targets.
5. Add tests for corrupted, truncated, unsupported, and old replay files.
6. Ensure an engine change cannot silently reinterpret old replay data.

### Acceptance criteria

- Complete legal intervention coverage.
- Validator rejects all malformed fixtures with actionable messages.
- All defined invariants pass.
- Junction matrix has no unexplained gaps.
- Determinism is proven by repeatable hashes.
- Search timeout is never reported as proof of unsolvability.
- No P0/P1 engine defect remains.

**Gate:** Engine and validator correctness signed off.

---

## 4. Phase 3 — Level architecture and campaign

**Priority:** P0/P1  
**Goal:** Deliver a complete, coherent, hand-authored puzzle experience.

### 4.1 Level design framework

Create `docs/LEVEL_DESIGN_STANDARD.md`.

Every level record must contain:
- Level ID and title.
- Chapter and position.
- Learning objective.
- Premise.
- Starting network and traffic state.
- Mechanics available.
- Legal interventions.
- Primary objective.
- Secondary objective.
- Mastery objective.
- Intended solution(s).
- Minimal intervention count.
- Expected causal explanation.
- Common wrong moves and failure reasons.
- Hint ladder.
- Difficulty estimate and rationale.
- Accessibility description.
- Automated validation evidence.
- Regression test ID.

### 4.2 Audit existing seven levels

For each existing level:
1. Verify schema and semantics.
2. Independently solve using the complete legal intervention space.
3. Compare all winning solutions.
4. Detect trivial, unintended, duplicate, or dominated solutions.
5. Check objective thresholds.
6. Check mechanic prerequisites.
7. Check difficulty transition from previous level.
8. Check hint correctness.
9. Check board readability.
10. Add or update regression tests.

Investigate the L004 to L005 jump suggested by blind-guessing ratios. Treat ratios only as a diagnostic, not as player difficulty.

### 4.3 Campaign build

Target approximately 50 high-quality campaign levels, in five chapters:
- 1–10 Foundations.
- 11–20 Network thinking.
- 21–30 Control mastery.
- 31–40 Traffic crises.
- 41–50 Mastery.

Do not create all 43 additional levels in one unreviewed batch. Work chapter by chapter. For each chapter:
1. Define its learning arc.
2. Define mechanic introduction and reinforcement.
3. Build level prototypes.
4. Run complete solution-space analysis.
5. Remove duplicates and trivial wins.
6. Add hint ladders.
7. Verify transitions and progression.
8. Update chapter summary and tests.

If 50 levels cannot meet the quality bar, ship fewer. Quality is the constraint; 50 is a planning target, not a quota.

### 4.4 Scoring and mastery

Specify exact star criteria and scoring formulas. Add:
- Personal best.
- Minimum intervention.
- Delay/throughput metric where meaningful.
- Optional advanced objective.
- Best replay.
- Clear explanation of missed criteria.

Accept valid alternative solutions. Avoid scoring based solely on matching one reference intervention list.

### Acceptance criteria

- Every shipped level has a complete design record.
- Every level is valid and solvable.
- Every intended solution is reproducible.
- No accidental trivial solution remains.
- Difficulty curve has a documented rationale.
- All score criteria are visible and deterministic.
- No level requires undocumented engine behaviour.

**Gate:** Campaign quality review passed.

---

## 5. Phase 4 — UI/UX redesign and visual quality

**Priority:** P1  
**Goal:** Transform the functional prototype into a polished, coherent puzzle product.

### 5.1 Design system

Create `docs/DESIGN_SYSTEM.md` and implement:
- Semantic colour tokens.
- Typography scale.
- Spacing system.
- Grid and layout rules.
- Component states.
- Road and junction visual language.
- Vehicle silhouettes.
- Signal states.
- Priority indicators.
- Intervention indicators.
- Icon system.
- Motion and easing rules.
- Contrast rules.

Use a modern urban-systems/minimalist-strategy aesthetic. Avoid generic traffic-dashboard visuals.

### 5.2 Screen inventory

Inspect and redesign every screen/state:
- First launch.
- Home/menu.
- Chapter selection.
- Level selection.
- Locked level.
- Gameplay idle.
- Intervention selection.
- Intervention configuration.
- Intervention summary.
- Simulation running.
- Pause.
- Simulation complete.
- Success.
- Failure.
- Hint.
- Settings.
- Help/rules.
- About/privacy.
- Error/empty/loading states.

For every screen document:
- User goal.
- Primary action.
- Secondary actions.
- Information hierarchy.
- Responsive behaviour.
- Keyboard/focus behaviour.
- Screen-reader description.
- Empty/error states.

### 5.3 Board and interaction

- Make direction, priority, signal, queue, and conflict state visually unambiguous.
- Ensure selected targets have visible focus and selection states.
- Make touch targets large enough.
- Prevent accidental board gestures.
- Provide equivalent accessible list interactions.
- Ensure undo/reset/confirm behaviour is predictable.
- Do not make the player guess what an intervention changes.

### 5.4 Simulation feedback

- Add clear run/pause/step/replay controls where supported by engine.
- Show meaningful events and state changes.
- Avoid excessive tick-by-tick noise.
- Explain the dominant cause of failure.
- Distinguish route, capacity, priority, and timing failures.
- Do not show speculative predictions as facts.
- Allow users to retry and compare outcomes.

### 5.5 Visual regression

Capture approved reference screenshots at a documented viewport matrix. Add automated visual regression where practical. Review diffs rather than blindly accepting them.

### Acceptance criteria

- All screens follow one design system.
- No clipping, overlap, overflow, or broken layout at supported sizes.
- Primary actions are obvious.
- Board states are distinguishable without colour alone.
- Controls are consistently sized and placed.
- Visual regression baselines are reviewed and versioned.
- No placeholder or debug presentation remains in release paths.

**Gate:** UI/UX internal design review passed.

---

## 6. Phase 5 — Accessibility and inclusive interaction

**Priority:** P1  
**Goal:** Make essential gameplay operable and understandable across input and perception needs.

### Tasks

1. Audit semantic structure and accessible names.
2. Make all essential actions keyboard operable.
3. Implement visible, logical focus order.
4. Trap and restore focus correctly in modal/dialog surfaces.
5. Give tutorial overlays appropriate semantics.
6. Announce level/objective changes and results.
7. Provide meaningful board descriptions and equivalent list controls.
8. Ensure colour is never the only signal.
9. Check text scaling and contrast.
10. Review touch target dimensions.
11. Respect `prefers-reduced-motion` in CSS and JS-driven redraws/pulses.
12. Provide audio/haptic controls and non-audio equivalents.
13. Test with at least one screen reader on Android and one desktop environment.

### Acceptance criteria

- WCAG 2.2 AA applicable checks pass.
- No critical/serious automated accessibility issue.
- Manual keyboard and screen-reader review documented.
- Reduced-motion mode removes nonessential motion throughout the app.
- Essential gameplay can be completed without pointer-only interaction.

**Gate:** Accessibility sign-off.

---

## 7. Phase 6 — Replayability, progression, and content operations

**Priority:** P1/P2  
**Goal:** Build a durable single-player loop without premature online complexity.

### Tasks

1. Complete campaign/chapter progression.
2. Add personal best and replay comparison.
3. Add optional mastery challenges.
4. Define deterministic daily puzzle format and reset policy.
5. Implement daily puzzle only after campaign and replay systems are stable.
6. Define weekly challenge content workflow.
7. Define shareable friend challenge format.
8. Design editor/community moderation before implementing public user-generated content.
9. Defer real-time multiplayer and global leaderboards until validated.

### Daily puzzle safeguards

- Shared puzzle seed and rules version.
- Deterministic verification.
- Explicit reset/time-zone policy.
- Offline-safe behaviour.
- No streak punishment.
- No account required for basic play.
- Share result without exposing private data.

### Acceptance criteria

- Campaign progression is reliable and persistent.
- Replay comparison is deterministic.
- Daily puzzle can be reproduced and verified.
- Missed days do not damage progression.
- No backend feature is introduced without threat model, privacy plan, and operating-cost estimate.

**Gate:** Single-player replay loop complete.

---

## 8. Phase 7 — Performance, stability, and data integrity

**Priority:** P1  
**Goal:** Ensure stable performance and safe progress/replay handling.

### Tasks

- Profile simulation at normal and stress vehicle counts.
- Profile render loop and canvas redraw.
- Track memory over long sessions.
- Test repeated level restart and replay.
- Test save corruption and recovery.
- Test storage quota and unavailable storage.
- Test version upgrades and migrations.
- Test interrupted writes.
- Test offline cache and service-worker updates.
- Test browser back/forward and app lifecycle.
- Define performance budgets for startup, frame time, memory, and bundle size based on measured target devices.

### Acceptance criteria

- No reproducible crash, hang, data loss, or runaway memory.
- Performance budgets documented and met on reference devices.
- Corrupt data produces safe recovery, not a crash.
- Upgrade/migration tests preserve valid user progress.
- Service-worker update cannot create mixed-version runtime state.

**Gate:** Stability sign-off.

---

## 9. Phase 8 — PWA and Android production engineering

**Priority:** P0/P1  
**Goal:** Make the product installable and releaseable through supported channels.

### 9.1 PWA

- Resolve manifest orientation.
- Validate icons and metadata.
- Validate offline first launch and repeat launch.
- Validate service-worker update and rollback.
- Validate cache invalidation.
- Validate theme/status-bar metadata.
- Test install and standalone display.
- Ensure no missing assets after offline update.

### 9.2 Android

- Confirm final application ID after title decision.
- Add production app icon and adaptive icon.
- Establish secure release signing.
- Generate signed AAB.
- Document version code/name policy.
- Validate WebView compatibility.
- Test native bridge failure handling.
- Test back button, lifecycle, process death, and storage.
- Verify no unnecessary permissions.
- Add privacy-conscious crash/ANR monitoring if approved.
- Prepare internal/closed testing track.
- Document rollback/hotfix process.

### 9.3 Device matrix

Test:
- Small/low-end device.
- Mid-range device.
- High-end device.
- Older supported Android/WebView.
- Large phone/tablet.
- Portrait/landscape as supported.

### Acceptance criteria

- Clean, reproducible signed AAB.
- No debug credentials or signing secrets in repository.
- Device matrix passes.
- Offline, lifecycle, and persistence tests pass.
- Store package metadata is final and consistent.
- No P0/P1 platform defect remains.

**Gate:** Platform release candidate signed off.

---

## 10. Phase 9 — Privacy, monetisation, and store operations

**Priority:** P1/P2  
**Goal:** Resolve commercial obligations before public release.

### Tasks

1. Inventory all stored/transmitted data and SDK behaviour.
2. Decide whether analytics are necessary; minimise collection.
3. Audit crash reporting and third-party SDKs.
4. Draft accurate privacy policy.
5. Complete Google Play data-safety disclosures truthfully.
6. Define support contact and issue-handling process.
7. Model free intro + one-time premium unlock.
8. Define purchase restore and entitlement handling if monetisation is implemented.
9. Avoid forced interstitials.
10. Prepare store title, short/long description, icon, feature graphic, screenshots, and preview material.
11. Ensure all assets represent the real build.
12. Prepare release notes and staged rollout plan.

### Acceptance criteria

- Data inventory complete.
- Privacy policy and store declarations agree with implementation.
- Monetisation model has documented costs and assumptions.
- Purchases, if implemented, have restore and failure handling.
- Store assets are accurate and final.
- Support and rollback procedures exist.

**Gate:** Commercial and compliance review passed.

---

## 11. Phase 10 — CI, release discipline, and final internal audit

**Priority:** P0  
**Goal:** Make quality repeatable and auditable.

### CI pipeline

On every PR:
- Install pinned dependencies.
- Lint/format.
- Run unit and integration tests.
- Validate all level data.
- Run replay determinism tests.
- Run browser tests.
- Build web/PWA.
- Validate manifest/assets.
- Run accessibility automation.
- Run Android static/build checks where feasible.
- Upload test/build artefacts.

Protect release branch. Require green checks and review.

### Final audit

Re-run all audit criteria in `MARKET_READINESS_AUDIT.md`. For each category record:
- Score.
- Evidence.
- Open defects.
- Reviewer.
- Date.
- Pass/fail.

No score of 9+ without evidence. No critical or high-severity defect may remain. Player-dependent categories must remain “unverified” pending human testing.

### Acceptance criteria

- CI green from clean checkout.
- Release build reproducible.
- All documentation accurate.
- All release gates evidenced.
- No unresolved P0/P1 issues.
- Each auditable category scores 9.0+.
- Human testing is explicitly approved as the next stage, not silently treated as complete.

**Gate:** Pre-playtest internal quality gate passed.

---

## 12. Phase 11 — Human validation (deferred; do not start before Phase 10)

This phase is intentionally blocked until all prior phases pass.

### Initial round

- 10–15 first-time players.
- No coaching.
- Observe silently.
- Record time to understand objective, board interpretation, intervention selection, prediction, result comprehension, retries, and voluntary continuation.
- Separate defects from personal preference.
- Capture qualitative comments and behavioural evidence.

### Success measures

Set thresholds before sessions. Suggested initial targets:
- Most participants understand the primary objective without verbal help.
- Players can identify the effect of each core intervention after its tutorial.
- Players can explain why a failed attempt failed.
- No recurring critical mis-tap or hidden-control issue.
- Players voluntarily attempt another puzzle.
- Difficulty progression has no unexplained cliff.

Do not tune the game to one participant. Cluster findings and prioritise repeated/high-severity friction.

### Iteration

Fix critical usability issues, run a second round, and only then consider a larger quantitative study.

---

## 13. Global definition of done

A task is done only when:
- Its behaviour is implemented.
- Relevant tests exist and pass.
- No regression is introduced.
- UI states are handled.
- Accessibility is considered.
- Documentation is updated.
- Errors are actionable.
- Performance impact is understood.
- The implementation is reviewed.
- Evidence is recorded.

A phase is done only when all its acceptance criteria pass. A build that merely compiles is not a finished phase.

---

## 14. First execution sequence

Claude Code must not attempt the whole plan in one large change. Execute in this order:

1. Phase 0 baseline and traceability.
2. Phase 1 rules contract, naming risk record, Level 1 correction.
3. Phase 2 validator and engine correctness.
4. Re-audit and close all P0 engine findings.
5. Phase 3 existing-level audit, then campaign chapter-by-chapter.
6. Phase 4 design system and UI/UX redesign.
7. Phase 5 accessibility.
8. Phase 7 stability/performance (can overlap only where dependencies permit).
9. Phase 8 PWA/Android.
10. Phase 6 replayability and progression, with online scope deferred.
11. Phase 9 privacy/monetisation/store operations.
12. Phase 10 CI and final internal audit.
13. Only then Phase 11 human validation.

Where dependency order requires it, Phase 7 can begin earlier. Do not postpone engine correctness until after visual polish.

---

## 15. Explicit non-goals before human testing

Do not:
- Launch publicly.
- Spend on paid acquisition.
- Build real-time multiplayer.
- Build a complex backend without a validated need.
- Add randomised levels that compromise deterministic fairness.
- Add artificial currencies or energy systems.
- Add mechanics solely to increase feature count.
- Rewrite the simulation engine without evidence.
- claim “9+ overall” based on internal opinion.
- use human playtesting to discover defects that automated tests and design review should have caught.

**Primary objective:** Deliver a polished, coherent, stable, accessible, deterministic, content-rich product that is genuinely ready to be tested by humans—not a prototype that asks humans to find basic engineering and design mistakes.
