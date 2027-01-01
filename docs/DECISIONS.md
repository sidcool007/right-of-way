# Decision records (quality gate)

Each record: the situation, the options, the decision, why, and how it is enforced. Dates are UTC.

## D1 - Branch base: `quality-gate` starts from the working branch, not from `main` (2027-01-01)
**Situation.** The brief says to create `quality-gate` from latest `main`. `origin/main` (`814b4b0`) is 12 commits behind `quality/pre-playtest-9-plus` and lacks all hardening work (strict schema, replay robustness, conflict matrix, 16 levels, redesigned UI, PWA, Android, CI). Its README still says "54 tests / six levels", i.e. the brief was written against that older state.
**Decision.** `quality-gate` was created from the working branch head (`eb8c559`), a strict superset of `main` (`git rev-list origin/main..HEAD` = 12 commits, 93 files). Branching from `main` would have discarded the work the brief asks me to verify.
**Enforced by.** Nothing is merged to `main`; the decision is visible in `git log`. Owner may rebase or cherry-pick as they prefer.

## D2 - Orientation: portrait-first (brief 9.1 supersedes earlier landscape-first text)
Portrait phones are the primary design target (minimum 360x800 CSS px, verified at 360/375/390/412/430). Landscape remains a secondary responsive layout and is tested at 667x375 and 844x390. Gameplay never forces an orientation.

## D3 - L001 (brief section 7): decision record
- **Current premise (this branch):** "Two buses win every crossing against the commuter cars, so the commuters always arrive late. Give the commuters the way through - the buses can spare a step."
- **Actual baseline timings (engine, no changes):** V1 (car) arrives step 6, V4 (car) 6, V2 (bus) 5, V3 (bus) 5. Objectives: cars by 5, buses by 6.
- **Actual reference-solution timings (priority at C from sE):** V1 5, V4 5, V2 6, V3 6: cars on time, buses one step later, still within their limit.
- **The contradiction in the brief:** it describes an ambulance in L001 (premise/tutorial vs objective vs reference). **That contradiction does not exist on this branch**: L001 has no ambulance, and the ambulance rule is introduced by L004 *Sirens* (an earlier audit finding, A1, moved it there). The contradiction existed on the older `main`.
- **Selected interpretation:** L001 teaches "priority overrides the default vehicle-class ranking"; the lesson is traffic-flow balancing between commuter cars and buses. The ambulance is **not** protected or mentioned in L001.
- **Why it matches the canonical rules:** `docs/GAMEPLAY_RULES.md` ranking is emergency > explicit priority > vehicle class > wait > id. Without an emergency vehicle the priority intervention decides the crossing, exactly as the reference shows.
- **Enforced by:** `tests/level_text_consistency.test.js` "L001 First Junction ..." ties premise, objective deadlines, baseline failure, reference solution, the hard-coded tutorial acceptance rule and the tutorial text to the same interpretation, and fails if any of the six locations drifts.

## D4 - L002 (brief section 7): decision record
**Situation (real defect on this branch).** The premise said "four vans and three cabs" and the hints mentioned "vans" and "taxis", but all seven vehicles are `car`. **Options:** (a) implement van/cab types with different behaviour; (b) rewrite the text. **Decision:** (b). No mechanic distinguishes vans from cabs, so implementing them would invent rules. The premise is now "Seven cars squeeze onto one narrow road: four start at gate CW, three at gate AW...". The hints name the two start groups.
**Also fixed by the same generic rule:** L004 and L010 told players that ambulances "ignore signals" in levels with no active signals (teaching a rule before signals exist). **Enforced by:** `tests/level_text_consistency.test.js` (no nonexistent vehicle words; vehicle classes and controls may be named only if the level contains them).

## D5 - 12-level representative campaign vs the GDD (brief section 8)
**GDD statements.** Milestone 3 builds five handcrafted levels; Milestone 4 (vertical slice) adds polish, audio, replay, chapter progression, local save, and requires stability on target Android devices and tutorial/replay thresholds from testing; "Do not expand to a 100-level campaign until the vertical slice passes" (section 18). The GDD's long-term chapter list (10.2) has eight chapters including pedestrian crossings and public transport.
**Decision.** The game ships a **12-level representative campaign in four chapters** (Foundations, Network thinking, Control mastery, Traffic crisis; 3 levels each) and **holds back** four already-validated levels (L003, L007, L008, L009; chapter X, position null). Rationale: the brief forbids expanding beyond 12 until the internal gate passes, and the GDD forbids a large campaign before the vertical slice passes. Held-back levels are not deleted: they remain in `data/levels/` and in every validator/audit run.
**What is not overridden.** The GDD chapter list is a long-term plan; pedestrian and public-transport mechanics do not exist in the engine, so no chapter is named for them. The vertical-slice acceptance items that need hardware or people (Android stability, tutorial-completion thresholds, replay behaviour) remain **unverified**.
**Enforced by:** `tests/campaign.test.js` (structure, taught-before-used, validator, alternates, doc freshness) and the bundle test (only the 12 campaign levels ship).

## D6 - Features in the supplied mockup that are rejected (brief 9.1/9.10)
Daily Puzzle, Challenges, Achievements, a Profile/Stats destination, "Skills unlocked" (including Roundabout), a 50-level denominator, "150 stars", "Better than target / 25% less waiting", "Turn Rule" intervention, photographic city backgrounds on Home and Briefing, notification dot, Daily/Challenges/Progress bottom navigation. None exists in the engine or data. See `SCREEN_DESIGN_SPEC.md` for the complete list and the supported replacements.

## D7 - No separate Progress screen (brief 9.10)
The brief allows Progress only if meaningful data exists. Persisted data is per-level best stars and change count plus attempt counts. That fits a one-line summary on Home and per-level best in the Campaign list; a dedicated screen would repeat them. Decision: **no Progress destination**. Revisit when there is data worth a screen.

## D8 - Stars are kept
The brief says not to invent stars. Stars here are not invented: the engine defines 1/2/3 tiers per level (`docs/SCORING.md`), evaluates them (`evaluateObjectives`) and tests them. They are shown as "Bonus goals met" in the result and as best result in the Campaign list, never as percentages or "better than target".

## D9 - Order deviation: the 12-level campaign was built before the vertical-slice gate (revised brief 8.2 and section 20)
**What the revised brief says.** Complete one end-to-end vertical slice on an existing level and pass its gate before building the campaign; then write the GDD decision record and the mechanic dependency matrix; "Do not treat a written decision record as a substitute for completing the vertical slice."
**What actually happened.** The campaign (D5) and the portrait UI were built before the slice record existed, because the first version of the brief ordered the work that way. This is a deviation from the revised order and is recorded as such; it is not presented as compliance.
**Remediation.** The slice journey now exists as an automated test on L016 (`tools/e2e-web.cjs`, section 12a), the slice record is `docs/VERTICAL_SLICE.md`, the matrix is `docs/MECHANIC_MATRIX.md` (generated, freshness-tested), and D10 below is the GDD comparison. The risk the order protects against (multiplying balancing problems across many levels before the core loop is proven) is reduced by the exhaustive search on every level and by the hold-back of four levels, but it was not removed: player difficulty is unmeasured.

## D10 - GDD requirement versus campaign scope (revised brief 8.2)
**Exact GDD requirement (`docs/GDD.md`, Milestone 4).** "Add: Polished UI. Audio feedback. Replay. Chapter progression. Local save. Basic analytics plan. Acceptance: Stable on target Android devices. No critical gameplay bugs. Tutorial completion and replay behaviour meet the team's initial test thresholds. Do not expand to a 100-level campaign until the vertical slice passes."
**Evidence from the slice (`docs/VERTICAL_SLICE.md`).** Every flow item the brief lists passes in the browser journey on L016; no known crash, data-loss, desynchronisation, illegal-intervention or critical-layout defect remains. Android stability on devices, tutorial-completion thresholds and replay thresholds are NOT VERIFIED (no device, no players).
**Campaign rationale.** 12 levels, not 100 and not 50; every one searched exhaustively; four more held back. The GDD's own limit is 100, so 12 is inside it, but its condition ("until the vertical slice passes") is only partly met: the slice passes its internal, automated conditions and fails its device and player conditions.
**Trade-offs.** A small campaign cannot prove long-term progression; the chapter names are provisional and come from campaign data, not from the GDD's chapter list (which needs mechanics the engine lacks).
**Approval decision.** No independent approver exists. The only authority is the owner's standing instruction to decide everything; the decision is therefore: keep 12 levels, expand no further, and revisit after device and player evidence. This is not an independent approval.

## D11 - Browser suites run from a local http origin
Chromium drops a localStorage write that is followed at once by a reload on `file://` pages (measured with a key the app never touches: 6 of 20 immediate reloads, 2 of 20 after a 250 ms wait; 0 of 40 over `http://127.0.0.1`). The app was not at fault. Suites that reload after writing (`tools/e2e-web.cjs`, `tools/persistence-check.cjs`) therefore use `tools/static-server.cjs`. This is a test-infrastructure change only: assertions were not relaxed.

## D12 - First-time comprehension is a product defect, not polish (player feedback on 0.17.2)
**Situation.** The first human player could not say what the game is, what the goal is or why they were acting, after two levels. My earlier "gameplay clarity 8/10" was wrong because it measured layout and labels, not understanding.
**Decision.** Treat it as a release-blocking defect and fix the premise first, before any further polish: (1) a four-panel intro once before Level 1, reopenable from How to play, skipped for players with progress; (2) plain-language briefing with the mission stated first; (3) goal strip as a sentence; (4) tutorial that says why, labelled "Tutorial n of 5" so "step" means only time; (5) a coaching card after the first failed run; (6) each tool's purpose shown when it is picked; (7) larger destination flags; (8) "commuter" replaced by "cars".
**Deliberately not done.** Renaming "step" to "turn" (it is now defined where first used and in the intro; a rename would touch level text and many tests); adding a voice-over or video; changing the engine.
**Risk.** These changes are untested with people. The next evidence must be observed first-time players (see `docs/PLAYER_STUDY.md` section F).

