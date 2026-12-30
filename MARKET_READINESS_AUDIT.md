# Market Readiness Audit — Right of Way

**Repository:** https://github.com/sidcool007/right-of-way  
**Branch reviewed:** `main`  
**Purpose:** Define the quality standard and work required before external human playtesting and eventual commercial release.  
**Scope note:** This is a product, gameplay, UX, engineering, content, accessibility, platform, and commercial-readiness audit. It is not a claim that the game has passed these gates. Findings below distinguish observed repository facts from proposed acceptance criteria.

---

## 1. Executive verdict

**Current status: prototype with a promising deterministic puzzle engine; not market-ready.**

The strongest asset is the underlying systems-puzzle concept: players intervene in a road network through a limited set of rule changes rather than merely steering cars. The deterministic simulation, graph-based routing, conflict handling, objectives, replay verification, and separation between simulation and rendering are good foundations.

The largest weaknesses are not simply missing content. They are:
1. The game's identity and store discoverability are compromised by an existing game using the exact name **Right of Way** in the traffic-puzzle category.
2. The current seven-level campaign is too small to demonstrate a complete, well-paced product.
3. Some scenario language, tutorial guidance, and objective logic contradict one another.
4. The current intervention validator does not explore the complete legal intervention space (signal periods 1–4 are supported by the game, while candidate generation searches only 1–3).
5. The visual and interaction layer still reads more like a functional prototype than a distinctive premium puzzle product.
6. Accessibility, Android release engineering, QA automation, privacy/store readiness, retention, and monetisation need substantial work.
7. Existing test counts are repository-reported evidence, not independently reproduced results in this audit.

**Recommendation:** Do not publish the current build. Do not begin external human playtesting yet. First complete the pre-playtest quality programme in `CLAUDE_EXECUTION_PLAN.md`. Only then run structured human validation.

---

## 2. Quality policy: what “9+ in all aspects” means

The requested 9+/10 target is adopted as the internal release-preparation standard, but scores must be evidence-based.

### 2.1 Two separate gates

**Gate A — Pre-playtest internal quality (must pass first):**
- All source-inspectable gameplay rules and edge cases are specified and tested.
- All shipped levels are valid, solvable, fair by design, and independently verified.
- UI/UX flows are complete, coherent, responsive, accessible, and visually polished against documented criteria.
- No known P0/P1 defects; no unresolved data-loss, crash, progression-blocking, or rules-integrity defects.
- Automated tests, static checks, build checks, and device-matrix checks pass.
- Store identity, naming, platform packaging, privacy, analytics policy, and monetisation decisions are resolved.
- Documentation and implementation agree.

**Gate B — Human validation (later):**
- New players understand the core loop and intervention model without developer coaching.
- Players can predict consequences, understand failures, and voluntarily continue.
- Difficulty, satisfaction, perceived fairness, replay intent, and retention hypotheses are supported by observed behaviour.
- Qualitative findings are converted into fixes and retested.

A product cannot honestly receive a final 9+ for intuitiveness, fun, perceived fairness, or market appeal before Gate B. These dimensions must be labelled **unverified**, not given artificial high scores. The goal is to make the product internally excellent before spending human-test sessions on avoidable defects.

### 2.2 Rating rubric

| Score | Meaning |
|---|---|
| 0–3 | Broken, absent, or fundamentally unsuitable |
| 4–5 | Prototype-level; major gaps |
| 6–7 | Functional; meaningful quality or completeness gaps |
| 8 | Strong; limited known weaknesses remain |
| 9 | Excellent; objective evidence and edge-case coverage support the rating |
| 10 | Exceptional; no material weakness known and evidence is unusually strong |

A 9+ score requires:
- Explicit acceptance criteria.
- Traceable evidence (tests, screenshots, build logs, level metrics, accessibility checks, or documented review).
- No open critical/high-severity defect in that area.
- A named reviewer and date.
- No score based solely on developer confidence.

### 2.3 Baseline scorecard from repository review

These are provisional audit ratings, not player research.

| Dimension | Baseline | Pre-playtest target |
|---|---:|---:|
| Core concept / differentiation | 8.5 | 9.0+ |
| Gameplay rules and strategic depth | 7.0 | 9.0+ |
| Simulation architecture | 8.5 | 9.0+ |
| Level design | 5.5 | 9.0+ |
| Difficulty progression | 6.5 | 9.0+ |
| Functional UI | 7.5 | 9.0+ |
| Visual identity | 5.5 | 9.0+ |
| Mobile interaction quality | 7.5 | 9.0+ |
| Accessibility | 5.5 | 9.0+ |
| Replayability systems | 3.5 | 9.0+ |
| Retention systems | 2.5 | 9.0+ |
| Monetisation design | 1.5 | 9.0+ |
| Android/release engineering | 3.5 | 9.0+ |
| Launch readiness | 2.0 | 9.0+ |
| Fun, intuitiveness, fairness with real players | Unverified | Human gate |

These scores are directional. Re-score only after each workstream has produced evidence.

---

## 3. Market and positioning

### 3.1 Naming is a launch blocker

A Google Play game named **Right of Way: Arrow Puzzle** already exists in the traffic-puzzle space. It advertises a substantial puzzle catalogue and community/social features. The exact-name collision creates:
- Search and discovery confusion.
- Difficulty owning the brand and store keywords.
- Risk of users downloading the wrong game.
- Potential trademark/brand confusion that must be assessed before investment in marketing assets.

**Required action:** Select a distinctive working title before visual identity, store assets, domain, social handles, or production package IDs are finalised. Conduct app-store, web, domain, social-handle, and trademark screening in intended markets. Do not assume a name is legally clear from a web search alone. Obtain appropriate legal review before commercial use.

### 3.2 Positioning

Avoid positioning the product as another traffic simulator or car-unblocking game.

Recommended product promise:

> **A strategy puzzle where you change the rules of the road to solve impossible traffic systems.**

The distinctive hook is intervention-based systems reasoning:
- Change priority.
- Change direction.
- Change signal timing.
- Predict knock-on effects.
- Balance competing objectives.
- Find the smallest or most elegant intervention set.

The game should make the player's intellectual agency visible: “I understood the system and changed its behaviour.”

### 3.3 Competitive frame

The product will be compared, implicitly or explicitly, with traffic and systems puzzle games such as Mini Motorways, Traffix, Traffic Escape, and existing traffic-flow puzzle titles.

Do not copy their art direction or mechanics. Compete through:
- Deeper rule manipulation.
- Compact, readable puzzle boards.
- Deterministic cause-and-effect.
- Multiple viable solutions.
- Explainable outcomes.
- Elegant challenge design.

Category-level puzzle-market growth is not proof of demand for this specific title. Do not use market-size statistics as a substitute for player validation.

---

## 4. Gameplay and rules audit

### 4.1 Existing strengths to preserve

- Deterministic fixed-step simulation.
- Directed road graph and route planning.
- Capacity management and intersection conflict resolution.
- Priority hierarchy and signal timing.
- Objective evaluation.
- Deadlock detection and starvation tracking.
- Replay recording/verification.
- Separation of simulation logic from rendering.

**Do not rewrite the engine wholesale.** Improve it through targeted, tested changes while preserving deterministic behaviour and replay compatibility.

### 4.2 Critical scenario inconsistency: Level 1

The Level 1 scenario describes keeping a bus on time without delaying an ambulance. The inspected test evidence indicates:
- Ambulance V1 baseline arrival: step 5.
- With the reference priority intervention: step 6.
- Bus V2 baseline arrival: step 6.
- With the reference intervention: step 5.

The tutorial directs the player to give north priority, even ahead of the ambulance. The primary objective permits the ambulance to arrive by step 6, so the level can pass while delaying the emergency vehicle.

This is a design/narrative/objective contradiction.

**Required resolution:** If ambulances appear in the fiction, emergency priority must be an explicit, consistent rule and the level must not reward delaying one. Otherwise rewrite the scenario and vehicle labels so the trade-off is ethically and mechanically clear. Preferred direction: emergency vehicles receive protected priority unless a level explicitly teaches an exceptional, clearly justified rule.

Add regression tests for the selected policy.

### 4.3 Rule contract

Create a canonical gameplay-rules document and make implementation, tutorials, tooltips, tests, and level data conform to it. It must specify:
- Vehicle classes and priority ordering.
- Whether emergency priority is absolute or conditional.
- Route selection and tie-breaking.
- Whether routes are static after spawn or dynamically recalculated.
- Road direction and one-way semantics.
- Junction conflict rules.
- Stop-line and occupancy rules.
- Signal phase timing, transition, and cycle semantics.
- Queue capacity and overflow behaviour.
- Vehicle spawn and despawn rules.
- Objective evaluation timing.
- Timeout, failure, deadlock, and starvation definitions.
- Determinism guarantees and replay versioning.
- What is intentionally abstracted from real-world traffic.

The current route planner computes a route before simulation. This is a valid simplification if it is documented and consistently taught. Dynamic rerouting can be a future mechanic; do not silently change the rule.

### 4.4 Intervention-space completeness

The signal system accepts periods up to 4, but `candidateInterventions()` in `validator.js` searches only periods 1, 2, and 3.

Required:
- Generate candidates from the same canonical legal-intervention definition used by the UI and engine.
- Ensure all supported signal periods are searched.
- Prevent UI/engine/validator rule drift.
- Test that every legal intervention is either enumerated or explicitly excluded with a reason.
- Add exhaustive small-state tests and property-based tests for larger spaces.
- Ensure search bounds, pruning, and timeout behaviour are transparent; never label a level “unsolvable” merely because the search budget was exhausted.

### 4.5 Level-data validation

Build strict schema validation plus semantic validation. Reject, with actionable errors:
- Missing required fields.
- Empty or malformed vehicle definitions where prohibited.
- Unknown intervention types.
- Invalid intervention targets.
- Invalid signal groups or phase structures.
- Duplicate or overlapping signal approaches where unsupported.
- Invalid objective thresholds or impossible ranges.
- Unknown vehicle/priority classes.
- Broken graph references and unreachable required destinations.
- Duplicate IDs.
- Invalid coordinates, dimensions, or out-of-bounds entities.
- Unsupported mechanic combinations.
- Contradictory objective definitions.

Validation must fail before runtime and identify file, field, and reason. Add negative fixtures for every rejected class.

### 4.6 Junction and traffic correctness

Current conflict generation derives conflicts from geometric crossings/shared exits. Preserve the model only after systematic coverage.

Test:
- Four-way junctions.
- T-junctions.
- Asymmetric junctions.
- Multiple approaches merging into one exit.
- One-way approaches.
- Adjacent junctions.
- Closely spaced junctions.
- Simultaneous arrivals.
- Equal-priority arrivals.
- Priority ties.
- Signal transitions during queueing.
- Blocked exits and downstream congestion.
- Queue capacity boundaries.
- Emergency vehicles.
- Bus and ordinary-vehicle interactions.
- Starvation and deadlock edge cases.

Add invariant/property tests:
- No two conflicting vehicles occupy a conflict zone simultaneously.
- No vehicle teleports, duplicates, or disappears without a defined terminal event.
- Vehicle progress is monotonic where the rules require it.
- Deterministic replay yields identical event/state hashes.
- No illegal movement occurs under any valid intervention.
- Every terminal state is classified correctly.

### 4.7 Strategic depth

The current intervention types (priority, one-way, signal timing) are a sound core. Do not add mechanics merely to increase feature count.

Each mechanic must:
1. Create a new strategic decision.
2. Be teachable through a small controlled puzzle.
3. Interact meaningfully with at least one existing mechanic.
4. Be visually legible.
5. Have a testable rules contract.
6. Avoid making earlier mechanics obsolete.

Potential future mechanics to evaluate, not automatically implement:
- Temporary closures.
- Turn restrictions.
- Reversible lanes.
- Vehicle-specific access restrictions.
- Time-window controls.
- Limited-use intervention budgets.
- Multi-stage objectives.
- Dynamic incidents.

Do not add these until the existing three mechanics have sufficient depth and level coverage.

---

## 5. Level design and campaign

### 5.1 Current content

Seven handcrafted levels are present:
1. First Junction
2. Detour
3. Crossroads
4. Fair Share
5. Commuters and Buses
6. Rush Hour
7. Crisis

Seven levels are not a complete commercial campaign.

### 5.2 Difficulty evidence

Repository-reported blind-guessing success ratios:
- L001: 40%
- L002: 22.2%
- L003: 11.8%
- L004: 36.4%
- L005: 1.8%
- L006: 0.7%
- L007: 1.8%

These are not player success rates or direct difficulty measurements. They are a rough measure of how many legal intervention combinations satisfy the primary objective. They suggest a possible difficulty jump around L005. Confirm through design analysis, not by treating these percentages as human data.

L007 reportedly has 30 winning sets but only 2 minimal solutions. This may be a useful mastery puzzle if the intended lesson and hinting support it.

### 5.3 Campaign target

Build a deliberately authored first campaign of approximately 50 levels, subject to quality over quantity. Do not generate filler puzzles to hit the number.

Suggested chapter architecture:
- **Chapter 1 (1–10): Foundations** — read the network, priority, basic one-way, basic signals.
- **Chapter 2 (11–20): Network thinking** — downstream effects, route trade-offs, multiple junctions.
- **Chapter 3 (21–30): Control mastery** — combine interventions, limited resources, timing.
- **Chapter 4 (31–40): Traffic crises** — congestion, blocked exits, conflicting objectives, recovery.
- **Chapter 5 (41–50): Mastery** — compact, elegant, multi-solution and constraint-heavy puzzles.

Each chapter must introduce, reinforce, combine, and test concepts. No mechanic should appear in a hard puzzle before it has been taught and practised.

### 5.4 Level acceptance specification

Every level must have a design record containing:
- Learning goal.
- Player-facing premise.
- Starting state and network diagram.
- Legal intervention set.
- Primary objective.
- Secondary and mastery objectives.
- Reference solution(s).
- At least one alternative solution where intended.
- Minimal intervention count.
- Expected causal chain.
- Common plausible wrong moves and why they fail.
- Difficulty estimate with evidence.
- Hint ladder.
- Tutorial dependency.
- Accessibility description.
- Automated validation output.
- Regression-test ID.

For every level:
- Prove at least one intended solution.
- Search for unintended trivial solutions.
- Check that objective thresholds are not accidentally permissive.
- Check that all solutions are not equivalent clones.
- Check that no solution relies on an undocumented engine quirk.
- Verify that the level is completable with the actual player-facing controls.
- Verify that solution and replay remain deterministic.

### 5.5 Scoring and mastery

The current three-star model (primary, efficiency, mastery) can be retained but must be transparent.

Define exact scoring rules. Players must know:
- What earns completion.
- What earns each star.
- Whether a star can be earned independently.
- Whether replay can improve a result.
- Whether optional goals affect progression.

Add:
- Minimum-intervention score.
- Delay/throughput score where meaningful.
- Personal best.
- Best solution/replay.
- Optional advanced objectives.
- Clear explanation of which criterion was missed.

Do not penalise a valid alternative solution simply because it differs from the developer's reference solution.

---

## 6. UI/UX and visual identity

### 6.1 Design direction

The current interface is functional but needs a distinctive, premium visual system.

Recommended direction: **modern urban systems meets minimalist strategy puzzle**. It should feel intelligent, calm, precise, and tactile—not like a traffic-management dashboard and not like a generic mobile hypercasual game.

Establish a design system:
- Colour tokens with semantic meaning.
- Typography scale and hierarchy.
- Spacing and layout grid.
- Road, lane, junction, vehicle, signal, and intervention tokens.
- Iconography rules.
- Motion principles.
- Surface/elevation rules.
- Light/dark contrast rules if both themes are supported.
- State colours that remain distinguishable without colour alone.

### 6.2 Board readability

The board is the product's primary interface. Prioritise:
- Immediate road hierarchy.
- Unambiguous direction arrows.
- Readable vehicle classes.
- Clear stop lines and conflict zones.
- Strong distinction between active/inactive signals.
- Explicit priority direction.
- Visible queues and blocked exits.
- Legible routes without excessive visual clutter.
- Clear selected/hovered/focused states.
- Stable layout while simulation runs.

Never rely on colour alone to communicate vehicle class, priority, signal state, or objective success. Pair colour with shape, icon, pattern, label, or position.

### 6.3 Interaction model

Audit the complete lifecycle:
1. Select level.
2. Understand goal.
3. Inspect network.
4. Select intervention.
5. Select target.
6. Configure intervention.
7. Review planned changes.
8. Run simulation.
9. Pause/step/inspect if supported.
10. Understand result.
11. Undo, retry, or continue.

Every action must have:
- Visible affordance.
- Clear selected state.
- Predictable outcome.
- Safe cancellation.
- Feedback.
- Keyboard/focus equivalent where applicable.

Add confirmation only for destructive or expensive actions. Avoid unnecessary modal friction.

### 6.4 Prediction and explanation

Before running, show a concise intervention summary. Do not promise exact predicted outcomes unless the prediction uses the same verified simulation rules.

During simulation:
- Provide readable playback controls.
- Make state changes understandable.
- Avoid motion that obscures the board.
- Allow pause and replay.
- Communicate meaningful events, not every low-value tick.

After simulation:
- Show which objectives passed/failed.
- Identify the bottleneck or causal reason.
- Explain the most important delay/conflict.
- Show whether the failure was due to an intervention, route choice, capacity, or timing.
- Offer retry/undo and comparison with personal best.

Do not reveal the full solution by default. Hints should teach the relevant principle in escalating steps.

### 6.5 Mobile ergonomics

- Maintain comfortable touch targets; target 44–48 CSS px for primary controls where practical.
- Ensure map interactions work with real fingers, not only a mouse.
- Prevent accidental pan/zoom while tapping controls.
- Keep key controls reachable in portrait mode.
- Ensure small-screen layouts do not hide objective text or result actions.
- Test landscape and tablet layouts.
- Avoid relying on tiny hit regions on the canvas.
- Keep the accessible list alternative fully equivalent to canvas interactions.

### 6.6 Visual polish checklist

- No placeholder icons, generic glyphs, or inconsistent illustration styles.
- No clipped, overlapping, or truncated text at supported viewport sizes.
- Consistent alignment, padding, radii, shadows, and typography.
- Distinctive app icon and wordmark after renaming.
- Polished loading, empty, locked, success, failure, pause, and error states.
- Consistent animation speed and easing.
- No unnecessary flashing or distracting effects.
- Every screen has one clear primary action.
- Screenshots and store assets must reflect the actual shipped build.

---

## 7. Accessibility

Current implementation includes an accessible list alternative to the canvas, which is valuable. The following gaps need explicit resolution:
- Results sheet focus management.
- Dialog focus trapping and focus restoration.
- Tutorial overlay semantics and keyboard behaviour.
- Reduced-motion behaviour for JS-driven redraw/pulse effects.
- Consistent accessible names and state announcements.
- Keyboard operation for all essential interactions.
- Screen-reader description of the board and intervention state.
- Non-colour-only communication.
- Text scaling and contrast.
- Touch target sizes.
- Haptics/audio controls and non-audio equivalents.

Acceptance:
- All core flows can be completed without a pointer.
- Focus order is logical and visible.
- Dialog open/close returns focus correctly.
- Screen readers announce level, objective, selected intervention, simulation result, and errors.
- Reduced-motion setting disables or materially reduces all nonessential motion, including JS-driven effects.
- Contrast meets WCAG 2.2 AA for applicable text and controls.
- No critical or serious automated accessibility findings remain.
- Manual accessibility review is documented.

---

## 8. Replayability, retention, and progression

Current fixed levels, sequential unlocking, stars, and local progress are useful foundations but do not yet create a durable product loop.

### 8.1 Build in this order

1. Strong campaign and chapter progression.
2. Personal bests and replay comparison.
3. Optional mastery constraints.
4. Daily puzzle with deterministic shared seed.
5. Weekly curated challenge.
6. Friend challenge via shareable puzzle/seed and result.
7. Puzzle editor and community sharing only after content moderation and abuse controls are designed.
8. Leaderboards only after anti-cheat, privacy, and backend costs are understood.

Do not build real-time multiplayer before the single-player game is compelling. It adds infrastructure, moderation, cheating, matchmaking, and support burdens without proving the core product.

### 8.2 Daily puzzle specification

A daily puzzle should:
- Be identical for all players on the same day and rules version.
- Be deterministic and independently verifiable.
- Have a clear reset/time-zone policy.
- Avoid penalising players for missing days.
- Offer a shareable result without exposing private data.
- Support offline play with safe reconciliation if a backend is later introduced.
- Not require an account for basic play.

### 8.3 Progression

Use chapters, skill mastery, puzzle completion, records, and achievements. Avoid:
- Energy timers.
- Artificial wait gates.
- Pay-to-win.
- Currency grind.
- Excessive notifications.
- Streak punishment.
- Randomised difficulty that undermines puzzle fairness.

---

## 9. Monetisation and business model

Monetisation is not currently sufficiently defined.

Recommended hypothesis to test after product quality:
- Free introduction (for example, first 10 levels).
- One-time premium unlock for the full campaign and future core puzzle content, subject to pricing research.
- Optional rewarded hint only if it does not undermine puzzle integrity.
- No forced interstitial ads between attempts or during reasoning.
- No pay-to-win or paid competitive advantage.

Before implementation, model:
- Platform fees and taxes.
- Price localisation.
- Refund implications.
- Ongoing content/support costs.
- Backend costs if daily/social features are introduced.
- Whether offline play remains fully available.
- Purchase restore and entitlement handling.

Monetisation must not compromise trust or make the core puzzle loop feel interrupted.

---

## 10. Technical, QA, and platform readiness

### 10.1 Evidence currently reported by repository

The checked-in test report states:
- 50/50 unit tests passing.
- 152 browser checks.
- 700 stress scenarios (300 junction + 400 grid).
- All seven levels validated.

These are reported repository results, not independently executed results in this audit. Confirm commands, environment, and reproducibility before treating them as release evidence.

### 10.2 Required automated QA

- Unit tests for every rules subsystem.
- Property-based and fuzz tests for graph, vehicle, signal, and intervention data.
- Exhaustive small-state intervention enumeration.
- Level schema and semantic validation.
- Deterministic replay and event/state hash checks.
- Junction conflict matrix coverage.
- Save/load and migration tests.
- Long-session memory and performance tests.
- Browser compatibility tests.
- Visual regression tests at supported viewports.
- Accessibility automation.
- Android build and lifecycle tests.
- PWA offline/cache/update tests.

### 10.3 CI

Add GitHub Actions or equivalent:
- Install pinned dependencies.
- Lint and format checks.
- Unit/integration tests.
- Level validation.
- Replay determinism tests.
- Web build.
- Bundle parity checks where relevant.
- PWA asset/manifest validation.
- Android static/build verification where the runner supports it.
- Artifact retention and clear failure logs.

Every pull request must pass CI. Protect the release branch and document how to reproduce failures locally.

### 10.4 PWA

The manifest currently specifies portrait orientation despite responsive landscape support. Resolve orientation policy deliberately and verify:
- Install prompt and icons.
- Offline first launch.
- Offline return launch.
- Cache versioning.
- Safe service-worker update.
- Rollback/recovery from a bad cache.
- No stale mixed-version assets.
- Correct theme/status-bar colours.
- Correct display mode and orientation behaviour.

### 10.5 Android

Positive foundations include restricted WebView access, no internet permission, local storage, native vibration bridge, and back-button handling.

Release blockers:
- APK not verified on a physical device in the reviewed documentation.
- Production AAB and signing process not established.
- Placeholder application ID.
- Debug signing in current development flow.
- Adaptive launcher icon and production branding.
- No documented staged rollout or crash monitoring.
- Privacy policy and store disclosures not complete.

Required:
- Production application ID after name decision.
- Secure release keystore process; never commit secrets.
- AAB build.
- Versioning and upgrade policy.
- Adaptive icon, splash, screenshots, feature graphic, store text.
- Physical-device testing across low/mid/high Android tiers.
- WebView compatibility and lifecycle validation.
- Crash/ANR monitoring with privacy-conscious configuration.
- Internal/closed testing track before public rollout.
- Rollback and hotfix plan.

### 10.6 Device matrix

At minimum:
- Small Android phone.
- Typical mid-range Android phone.
- High-end Android phone.
- Older supported Android/WebView combination.
- Large phone/tablet.
- Portrait and landscape if supported.

Test first launch, returning launch, offline, interrupted simulation, app background/foreground, process death, rotation, back navigation, storage persistence, app update, and low-memory behaviour.

### 10.7 Privacy and security

Even an offline-first game needs a clear data inventory:
- Local progress.
- Settings.
- Analytics, if any.
- Crash logs.
- Purchases.
- Daily challenge identity or timestamps.
- Any future account/social data.

Collect the minimum necessary. Publish a truthful privacy policy and complete platform data-safety declarations. Do not claim “no data collected” until every SDK, platform service, analytics and crash tool has been audited.

---

## 11. Documentation and operational integrity

Known documentation drift includes:
- README references six handcrafted levels while seven are present.
- README and test report state differing test totals.

Required:
- One authoritative source for current level count.
- One canonical test command and report-generation process.
- Rule documentation synced with code.
- Build/release instructions tested from a clean checkout.
- Version/changelog discipline.
- Known-issues list tied to tracked issues.
- Screenshots kept current.
- No unsupported claims in README or store copy.

A release candidate must be reproducible by someone other than the original developer using documented steps.

---

## 12. Risk register

| ID | Risk | Severity | Required mitigation |
|---|---|---|---|
| R01 | Exact-name market collision | Critical | Rename and perform brand/legal screening |
| R02 | Emergency-priority narrative contradiction | High | Align rule, objective, tutorial, and regression tests |
| R03 | Incomplete validator intervention search | High | Canonical candidate generation and exhaustive coverage |
| R04 | Malformed level data can escape validation | High | Strict schema and semantic validation |
| R05 | Campaign too short / weak progression | High | Build curated campaign with level acceptance specs |
| R06 | UI looks prototype-like | High | Design system and full-screen polish pass |
| R07 | Accessibility defects | High | WCAG-aligned audit and manual review |
| R08 | Android production readiness unknown | Critical | AAB, signing, device matrix, release pipeline |
| R09 | No demonstrated retention loop | High | Campaign mastery, daily/weekly challenge design |
| R10 | Monetisation not validated | Medium | Model and test a non-intrusive premium hypothesis |
| R11 | Test report not reproducible | High | Canonical scripts and CI evidence |
| R12 | PWA orientation/cache mismatch | Medium | Manifest and offline/update validation |
| R13 | Save/replay compatibility regression | High | Versioned formats and migration tests |
| R14 | Premature online feature scope | Medium | Defer multiplayer/backend until core loop validated |

---

## 13. Pre-playtest release gate

Human playtesting is deliberately deferred until all of the following are true:

### Product and gameplay
- [ ] Name collision resolved; working title selected and screened.
- [ ] Canonical rules specification approved.
- [ ] Level 1 emergency-priority contradiction resolved.
- [ ] Validator covers every legal intervention.
- [ ] Strict level schema and semantic validation in place.
- [ ] Junction/conflict invariants covered by automated tests.
- [ ] Every shipped level has a design record, verified solution, and regression test.
- [ ] Campaign content is sufficient for the intended test build and progression is coherent.
- [ ] Scoring and mastery criteria are transparent.

### UX and accessibility
- [ ] Design system documented and implemented.
- [ ] Every screen and state polished.
- [ ] Core flows keyboard operable.
- [ ] Screen-reader semantics and announcements complete.
- [ ] Reduced-motion support covers CSS and JS motion.
- [ ] Contrast and touch-target checks pass.
- [ ] Responsive layout passes the viewport matrix.

### Engineering and platform
- [ ] CI is green and reproducible.
- [ ] Deterministic replay and save migration tests pass.
- [ ] PWA offline/update tests pass.
- [ ] Android AAB builds from documented clean process.
- [ ] Production signing is secure.
- [ ] Physical-device smoke tests pass.
- [ ] No P0/P1 defects remain.
- [ ] Crash/ANR and privacy approach is documented.

### Commercial and operations
- [ ] Product positioning and naming are coherent.
- [ ] Monetisation hypothesis and cost model documented.
- [ ] Privacy policy and store disclosures are truthful.
- [ ] Store assets match actual product.
- [ ] Support, issue triage, rollback, and release process documented.

### Scoring rule
Each auditable workstream must score **9.0/10 or higher** with evidence. A single failed critical gate blocks external playtesting. Player-dependent dimensions remain “unverified” until Gate B; they must not be represented as 9+.

---

## 14. Later human playtesting plan (not to be executed yet)

Only after the pre-playtest gate passes:
- Recruit 10–15 first-time players for an initial qualitative round.
- Do not coach them through the game.
- Observe objective comprehension, board reading, intervention selection, prediction, failure interpretation, retry behaviour, and desire to continue.
- Record time-to-understand, completion, hint usage, mis-taps, confusion points, and voluntary replay.
- Separate usability defects from difficulty/design preferences.
- Fix severe friction and run a second round.
- Use a larger quantitative cohort only when the game is stable enough to measure retention and monetisation.

Human playtesting is not a substitute for automated correctness or a reason to defer internal quality work. It is the only credible way to validate player experience.

---

## 15. Final recommendation

Treat this as a product-development programme, not a checklist of cosmetic tweaks. Preserve the deterministic engine, close correctness and content gaps, rebuild the presentation to a coherent standard, complete platform and accessibility work, and make every quality claim traceable to evidence.

**No public launch and no external playtest until the pre-playtest 9+ gate is passed.**
