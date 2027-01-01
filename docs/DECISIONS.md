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
