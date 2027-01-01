# Changelog

## 0.18.0 - first-time clarity (player feedback)
- **Why:** the first real player played two levels and could not say what the goal was or what the game is. The earlier internal clarity score (8/10) was wrong; it is now 5.5 and marked FAIL until people confirm otherwise.
- **Intro:** four-panel "How this game works" once before Level 1 (and from How to play). **Briefing:** mission first, plain words, what each tool does. **Goal strip:** "Every vehicle reaches its flag". **Tutorial:** explains why, labelled "Tutorial n of 5". **After the first failure:** a "What to do next" card. **Tools:** purpose shown when selected. **Board:** larger destination flags. **Text:** "commuter" replaced by "cars"; waits read "Blue bus goes first".
- **Layout:** compact goal chips in short landscape so the plan keeps room.
- **Tests:** 466 browser checks (new: intro, first-failure guidance, plain goal text); fixed an accessibility-script bug that had been auditing screens with the tutorial banner on.
- **Not validated:** any of this with a person.

## 0.17.2 follow-up - CI evidence
- Correction: earlier documents said CI had never run on GitHub. It had, successfully, on every push; documents and the workflow header now cite the runs.

## 0.17.2 (branch quality-gate) - reconciliation with the revised execution brief
- **Validator:** search reports which limit ended it (`limitReached`), exports `SEARCH_LIMITS`, boundary tests (below, exact, one short).
- **Vertical slice:** L016 journey in the browser suite; `docs/VERTICAL_SLICE.md`, decisions D9 (order deviation), D10 (GDD comparison), D11 (http origin for suites), `docs/MECHANIC_MATRIX.md` (generated), authoritative inventory in the spec.
- **Memory protocol:** 3 x 50 retries with per-retry samples and preset thresholds (`docs/evidence/memory-samples.json`).
- **CI:** `pipefail` for all steps (a `| tee` could hide a failing tool), `device-only` job reporting NOT RUN - RUNNER CAPABILITY; `docs/DEVICE_VERIFICATION.md`; Android evidence levels (a) to (d) in `docs/ANDROID.md`.
- **Tests:** browser suites served from a local http origin because Chromium drops some localStorage writes followed by a reload on `file://`; 375 unit tests, 449 browser checks.

## 0.17.1 (branch quality-gate) - review follow-up
- **Configuration sheet:** header and Apply/Cancel are pinned; only the option list scrolls, so Apply is never below the fold on short landscape screens (found from the new per-viewport screenshots; the test now requires Apply and Cancel visible without scrolling).
- **Evidence:** `docs/evidence/viewports/` (Planning and the signal sheet at all seven required sizes, `tools/capture-evidence.cjs`); `SCREEN_DESIGN_SPEC.md` gains the four-way element classification and a measurable acceptance table.

## 0.17.0 (branch quality-gate) - studio opening screen and release pass
- **Studio opening screen:** Nerd Fox Game Studio (original fox-with-glasses mark and wordmark), shown once per launch, auto-advances after 2.6 s (1.4 s and static under reduced motion), skipped by tap, Skip button, Escape or Android Back; axe-checked in its settled state.
- Result screen: separate Goals and Stars cards with one line per star; Android adaptive icon and navy launch theme (see 0.16.0 notes below, which were written before these landed).
- e2e 427 checks, axe 21 states.

## 0.16.0 (branch quality-gate) - internal quality gate
- **Engine/contracts:** replay verification re-checks format, simVersion, level, fingerprint, interventions, events hash, outcome and steps and never throws (18 stable error codes); strict versioned level schema with stable issue codes; signal groups must cover every approach; exhaustive intervention search returns SOLVED / UNSOLVABLE / INCOMPLETE; independent geometric conflict matrix (264 ordered movement pairs); 12,010 seeded property scenarios including deadlock and step-limit paths.
- **Content:** 12-level campaign in four chapters (`docs/CAMPAIGN.md`), level text consistency tests, L001/L002 text corrected, four levels held back (`docs/DECISIONS.md`).
- **UI:** portrait-first navy/amber redesign with the tray, target, sheet, plan-summary flow; separate Campaign, Briefing and Result screens; Inter replaces Fredoka/Nunito; design tokens with contrast checks; confetti removed.
- **Saves:** loading never discards silently: the original is kept under `rowProgressBackup`, only bad entries are skipped, the player is told.
- **Tooling:** e2e 410 checks, axe 19 states, persistence 46 checks, stability and PWA suites rewritten for the new UI.
- **Result screen:** main goals and stars are separate cards; each star has its own line naming the condition that earned it (previously bonus goals were mixed into the goal list and summarised as "n of m bonus goals (k of 3 stars)"); "1 interventions" grammar fixed.
- **Android:** adaptive launcher icon (navy, road crossing, amber priority diamond) and a navy launch theme with matching system bars; legacy PNG icons kept for API 24-25.
- **Not done:** human playtests, physical-device tests, CI run on GitHub.

## 0.15.0 (branch quality/pre-playtest-9-plus) - full visual overhaul: "sunny toy city"
Owner feedback: the dark, flat UI was "not at all appealing" and the moving arrows did not help. Everything the player sees was redesigned; the engine, levels and rules are unchanged.
- **Board:** bright diorama (lawn, buildings, trees), curbed two-lane roads, zebra crossings, stop lines, real signs (yellow priority diamond + gold edge paint; blue one-way + red no-entry + painted arrows), traffic-light heads, stone gate pads.
  **Vehicles** are chunky sprites with shadows, windows, head/brake lights (car, long bus, box truck, white ambulance with flashing bar), each with a **colour + roof number**; matching **destination flags**. Vehicles wait stacked at their gate before the run.
  Smooth curved turns through junctions, spawn pop-in, arrival bursts, red pause badge on waiting vehicles. The old ▶/⚑/chevron symbols and "V3"-style codes are gone: captions and results say "Red bus 2 waits at A: its path crosses Blue car's".
- **UI:** playful light theme, Fredoka + Nunito (OFL, embedded), chunky pressable buttons, SVG icon set, goal chips with vehicle silhouettes grouped by deadline, compact vehicle chips, priority-diamond option buttons, bottom sheets with grab handle.
- **Moments of joy:** live animated city on Home (the real engine running level 1), animated star pop + confetti + "New best" badge on a win, friendlier failure screen.
- **New app icon** in the same style; manifest theme colours aligned with the page (test now checks they match).
- **Quality:** e2e 253 checks (new: vehicle identity for all 16 levels, no raw engine ids in player text), axe 0 serious/critical on 17 states (found and fixed: illegal aria-label on a span, label/visible-text mismatches), persistence and PWA checks pass, 228 unit tests.
- **Performance (4x CPU throttle, six-junction board):** p95 frame 16.7 ms, draw 1.1 ms. Found by instrumenting slow frames: full-screen 2x confetti overlapping the next run. Fixed (1x, stopped on close, removed when idle). Blurred canvas shadows removed.
- **Layout:** art scale adapts to crowded maps; short-phone compaction keeps every tap target >= 44 px and the rule panel >= 100 px at 320x568.
- Docs: `docs/DESIGN_SYSTEM.md` rewritten, new `docs/ASSETS.md` (fonts' OFL licences), accessibility notes.

## 0.14.0 (branch quality/pre-playtest-9-plus) - player study + legibility
- **Player study** (`docs/PLAYER_STUDY.md`, `tools/player-model.mjs`): scripted first-time-player walkthrough, guided/blind player model over all 16 levels, external research. Finding: L007-L009 and L013-L016 need 33-200 guided attempts, i.e. the wait list alone does not lead to the answer; flagged for human playtests.
- **Map legibility:** the canvas is cropped to each city's own extent (no more dead space on the six-junction map), the 2x3 layout is compacted and inset so edge gates are no longer clipped; the rule panel gets the reclaimed room.
- **Goal wording:** "V1 <=5" -> "V1 by 5", "done <=N" -> "all done by N".

## 0.13.0 (branch quality/pre-playtest-9-plus) - Phase 7 stability/performance + personal best
- **Measured performance** (docs/PERFORMANCE.md): engine p95 0.31 ms per run; 200-vehicle stress 6 ms; 4x-CPU-throttled browser: startup 250 ms, p95 frame 16.8 ms, draw() 0.78 ms; no heap/DOM growth over 150 cycles. New tools: `perf-check.mjs`, `stability-check.cjs`; both added to CI with failing budgets.
- **Personal best:** the best solution per level is stored (progress schema v3, migrates v1/v2); briefing and result show it; "Load my best solution" restores it for replay/improvement.
- **Save integrity:** progress is validated on load (junk, wrong version, out-of-range stars, malformed solutions); a failed save (storage full/blocked) is reported to the player. `tools/persistence-check.cjs` covers all of it.
- Fix: welcome overlay now takes focus synchronously (was a deferred timer; an intermittent e2e failure exposed it).

## 0.12.0 (branch quality/pre-playtest-9-plus) - Chapter 2 "Network thinking" (levels 11-16)
- **New topology:** a 2x3 grid of six junctions (`grid2x3` in `tools/lib.mjs`) and a generic design search (`tools/search-chapter.mjs`, profiles: wide, routes, domino, wave, crosstown, exam).
- **Six levels:** Wide Map (priority), Two Routes (one-way), Domino (two coordinated priorities), Green Wave (two signals, long + short phase), Cross-Town Run (ambulance + two reroutes), City Exam (all three levers, budget 3, mastery = the cleanest pair).
  Each has a complete exhaustive search, >= 2 distinct minimal solutions, tight deadlines, a three-rung hint ladder, tiers from measured data and a reference solution on the 3-star path. Mechanisms were verified from recorded routes/waits before the text was written.
- **Audit improvement:** a deadline is now judged against the best run that also meets the level's *other* primary goals (the unconstrained optimum can break another goal, e.g. an ambulance deadline).
- **UI:** Chapters screen groups levels by chapter with per-chapter stars; Home shows stars out of all levels. Browser/e2e/axe/PWA suites updated for 16 levels.
- Campaign is now 16 levels. Chapters 3-5 (levels 17-50) are not built.

## 0.11.0 (branch quality/pre-playtest-9-plus) - Phase 4: visual identity, full screen inventory, presentation
- **Board redesign:** curbed asphalt roads with centre lines, zebra crossings and stop lines on every approach, gold chevrons for one-way direction and for the priority road flowing into its junction,
  signal heads with glyph + colour at each approach, gate rings for terminals, faint city-block ground. **Vehicle silhouettes:** car (body + windscreen), bus (long, window strip), truck (trailer + cab),
  ambulance (white, red cross, light bar). Waiting = dashed red ring + caption text. Stacked vehicles at a start gate no longer print overlapping ids.
- **New screens (from the plan's screen inventory):** Home (Continue/Play, Levels, How the rules work, Settings, About & privacy), Chapters/level select with progress, Help (rules cheat-sheet, version-marked),
  About & privacy (truthful data policy), explicit storage-blocked notice. Android Back: game -> Home -> exit; Escape leaves Help/About/Chapters.
- **Design system documented** (`docs/DESIGN_SYSTEM.md`: tokens, type, spacing, components, board visual language, screen inventory).
- Fixes found by the tests: duplicate `id="about"` (Settings vs About screen); focus ring on programmatically focused headings; "Skip" label wrapping.
- Verification: 17-state axe audit clean (Home/Chapters/Help/About added), e2e covers every new screen (195 checks), PWA check updated for Home.
- App version injected into the bundle from `package.json` (shown in About); Android versionCode 1100.

## 0.10.0 (branch quality/pre-playtest-9-plus) - Phase 5 accessibility, PWA verification, CI
- **Accessibility (axe-core 4.14.1, WCAG 2.2 AA tags, 12 states): 2 serious + moderate violations found -> 0 of any severity.** Visible text is now part of the accessible name of the level selector and goals bar
  (voice control); one `main` landmark and one level-one heading.
- **Dialog behaviour:** focus moves into sheets, Tab/Shift+Tab are trapped, Escape closes (result sheet = "Adjust rules"), focus returns to the opener, the page behind is `inert`/`aria-hidden`; the welcome overlay is a modal too.
- **Announcements:** a polite live region announces level load, selection, each rule change in words, run start and the result (stars, or the failed goals and the hint rung).
- **Reduced motion:** the JS-drawn tutorial pulse is a static ring and its redraw timer is not started.
- **PWA:** manifest `orientation: "any"` (audit R12); icons declared `any` (the art is not maskable-safe); `tools/pwa-check.cjs` verifies install caching, offline first/repeat launch, update handover (old cache deleted, no mixed versions) and recovery from a wiped cache.
- **CI:** `.github/workflows/ci.yml` (unit, level validation, reproducible generated artefacts, browser e2e, axe audit, PWA check, Android build + audit). Not yet run on GitHub.
- New tooling: `tools/a11y-check.cjs`, `tools/pwa-check.cjs`; docs: `docs/ACCESSIBILITY.md`.

## 0.9.0 (branch quality/pre-playtest-9-plus) - Phase 3: Chapter 1 complete (10 levels), hint ladders, design records
- **Three new levels** closing audit gaps: *Sirens* (emergency rule, queues), *Long Green* (signal phase length; only periods 3-4 win), *Two Steps* (two coordinated changes, bridge to the ripple exam). Campaign is now 10 levels in teaching order.
- **Hint ladders:** every level has three escalating hints (schema field `hints`); one rung is revealed per failed attempt (UI + browser check).
- **Docs generated from data:** `docs/LEVEL_RECORDS.md` (design record per level, freshness-tested), `docs/LEVEL_AUDIT.md`, `docs/LEVEL_DESIGN_STANDARD.md`, `docs/SCORING.md`.
- **Fixes:** a run could be "finished" twice (Skip racing the animation frame), double-counting failed attempts (skipped a hint rung, unlocked levels early); Sirens text/hint corrected after the generated record showed the ambulance itself re-routes;
  search tool bug (evaluated levels differed from printed ones). Long Green's reference solution is now the 3-star path.
- Tests/e2e updated for the reordered campaign; mutation set unchanged. Run `npm run test:report -- --e2e` for counts.

## 0.8.1 (branch quality/pre-playtest-9-plus) - Phase 3 started: level audit
- `docs/LEVEL_AUDIT.md` + `tools/audit-levels.mjs` + `tests/level_audit.test.js`: independent audit using the full legal intervention space (no trivial wins, no clone solutions,
  >= 2 distinct minimal solutions, tight thresholds, complete searches). Gaps recorded: emergency rule untaught before L007; L004 -> L005 combinatorial cliff; signal periods 3-4 never needed.

## 0.8.0 (branch quality/pre-playtest-9-plus) - Phase 2: engine and validator correctness
- **Strict versioned level schema** (`src/core/schema.js`, `schemaVersion: 1`): unknown fields, bad enums, out-of-range values, bad coordinates and
  contradictory objectives are rejected with `{path, value, message}`; semantic checks for graph references, signal groups, intervention legality and reachability.
- **Canonical legal-intervention space:** each intervention definition has `enumerate()`; the validator no longer keeps its own list (fixes the missing signal period 4).
- **Honest search:** `findSolutions` returns `complete` / `budget_exhausted`; "unsolvable" is only claimed when proven. `minimalSolutions()` exported.
- **Replay verification hardened** (never throws; truncated/old/unsupported/edited files refused) and **golden event hashes** guard against silent behaviour change.
- **New suites:** schema (60), interventions (completeness/soundness + brute-force equivalence), replay robustness, junction matrix (7 layouts x 80 seeded scenarios + targeted cases),
  whole-run consistency checker. Seven injected engine bugs are all caught (see `docs/TEST_REPORT.md`).
- Run `npm run test:report -- --e2e` for current counts.

## 0.7.0 (branch quality/pre-playtest-9-plus) - Phases 0-1 of CLAUDE_EXECUTION_PLAN.md
- **Rules contract:** `docs/GAMEPLAY_RULES.md` is now the canonical rules document, machine-checked against the new single-source `src/core/ruleset.js`
  (`tests/rules_doc.test.js`). Ruleset/simulation version **1.1.0** (old replays are refused).
- **Emergency protection (behaviour change):** an ambulance wins every conflict against ordinary traffic even over an explicit priority, and ignores red signals;
  it still obeys capacity, queue order and conflicts with other emergency vehicles. Fixes the Level 1 contradiction (audit R02).
- **Level 1 redesigned** around ordinary traffic (buses beat commuter cars by default; priority overrides). Tutorial, hints, objectives, reference solution and tests updated.
  Level 7 states the ambulance rule in its briefing. All seven levels re-validated.
- Signal period constants now come from one place (`RULES.signal.periods`, 1-4) for engine, validator and UI (audit R03 groundwork).
- `docs/BASELINE.md` (reproducible baseline + audit traceability), `docs/NAMING.md` (name collision record; decision BLOCKED on screening/legal review),
  `npm run test:report` as the only authoritative source of test counts; doc drift fixed.

## 0.6.0 - Mobile-first redesign
Designed for one hand on a phone (checked at 320x568, 360x640, 360x740, 412x915; tablet/landscape also supported).
- **The whole game is one screen in portrait** - no page scrolling. Goals in a one-line bar, map, a rule panel directly above the thumb-zone bar
  (Undo / Reset / big Run; swaps to Pause / Step / speed / Skip during playback). Previously you had to scroll between choosing a rule and pressing Run.
- Level picker, **level briefing**, results and settings are bottom sheets (Android Back closes them first). Tap the goals bar to re-open the briefing.
- The map sizes itself to the screen *and* to the open rule panel (never below 220px). Found by screenshot: the signal panel was half hidden below the fold;
  it is now compact (phase length in one row, green-first in one row) and a gold edge-glow hints when a panel scrolls.
- Bigger hit areas on the map (junction 30px, road 24px at 360px), tap a start circle to preview that vehicle's route, a "Done" button leaves a panel,
  press feedback, no text selection / long-press callouts / pull-to-refresh, safe-area insets, pixel-ratio capped at 2.5 for low-end GPUs.
- E2E suite is now 152 checks (adds: one-screen fit and Run-on-screen at 7 sizes x 3 levels, sheets fit the viewport, real-touch map taps, signal panel fully visible at 360x640).

## 0.5.0 - Game polish pass (UI rebuilt after a multi-size audit)
- **Layout:** landscape/tablet/desktop two-column layout (map fully visible next to the controls); map labels and hit targets scale
  with map size; every button >= 44px; level strip scrolls the current level into view. Found by audit: landscape previously pushed the map off-screen.
- **Guided first level:** interactive coach (pulse on the junction, glowing Run button, step-by-step text, skippable, replayable from Settings).
- **Progression:** levels unlock in order; solving unlocks the next, and three failed tries unlock it too (no one is hard-blocked).
  "Next level" and "Try for more stars" buttons after a solve; new-best marker.
- **Audio + haptics:** synthesised (no assets, no licensing): UI clicks, change placed, vehicle ticks, red-light cue, arrival chimes, win/fail jingles, vibration. Settings toggles, persisted.
- **Settings:** sound, vibration, replay tutorial, two-tap erase progress, about line.
- **Feel:** vehicles now cross junctions smoothly and face their direction of travel; visual-only (engine unchanged).
- **Accessibility:** accessible list of every changeable junction/road (no precision tapping or canvas needed), aria labels/pressed states,
  focus rings, Escape closes dialogs, playback pauses when the tab is hidden.
- **Robustness:** progress schema v2 with migration from v1 and tolerance of corrupt/garbage saved data.
- **Fix:** bonus-star ticks were shown after a failed run (implying partial success); now judged only once the main goals are met.
- **Android APK** (`npm run build:apk`, `docs/ANDROID.md`): native shell with a locked-down WebView (no network permission, file access off, navigation pinned, bridge limited to vibrate/exit),
  native haptics, Back-button handling, SDK-free reproducible build from checksum-verified Maven Central artifacts with a built-in post-build audit. Static tests added (`tests/android_static.test.js`).
- `tools/e2e-web.cjs` is now a strict pass/fail suite (55+ checks: tutorial via real taps, locking/unlocking, settings, persistence, corrupt saves,
  every level's failing run + reference solution, accessible-list path, reduced motion, five screen sizes).

## 0.4.1 - Installable offline app (PWA)
- Web manifest, original icons (`tools/make-icons.cjs`), content-versioned service worker (`web/sw.js`, generated by `npm run build:web`).
- Verified in headless Chromium over http: service worker registers, caches, page reloads and a level runs with the network off.
- New test keeps manifest, icon sizes and cache version in sync with `index.html`.

## 0.4.0 - Signal timing intervention, seven levels
- New intervention `signal` (GDD §7.1 timing): two approach groups alternate every 1-4 steps; red holds traffic with an explicit
  "red" wait reason. A vehicle held by red is temporary waiting, never a deadlock. Signal groups are level data (`signalGroups`).
- New level L004 "Fair Share": a nobody-waits-too-long objective that only a signal can meet (priority just moves the starvation).
  Levels reordered into teaching order (new mechanic early, Crisis last): L001 priority, L002 one-way, L003 bridge, L004 signal,
  L005 two priorities, L006 reroute+priority, L007 crisis.
- UI: signal panel (phase length, which roads go first), phase badge, live green/red lights on approaches during playback.
- Tests 43 -> 50 (signal phases, red reasons, no-false-deadlock, validation, 200-run signal stress checking no move on red).

## 0.3.0 - Bridge level and onboarding
- New L003 "Crossroads" (single priority change on the grid) fills the difficulty cliff found by the blind-odds proxy
  (L002 22% -> L003 2%). Levels are now L001-L006; blind odds 40 / 22 / 12 / 1.8 / 0.7 / 1.8 %.
- Per-level hints (shown after a failed run, mechanic-level only; validator requires one), dismissible first-run how-to card,
  reduced-motion support (starts paused, step-through).
- `tools/e2e-web.cjs`: optional Playwright check that solves every level through the UI, checks hints, tap targets, budget message, reduced motion.

## 0.2.0 - Milestones 2-3 + browser prototype
- Levels L002-L005 on a 2x2 junction grid (one-way detour, priority ripple across junctions, combined reroute + priority,
  3-slot crisis). Every level: baseline fails, >= 2 distinct minimal solutions, three-star path exists.
- New objective `completes_by`. **Fix:** an empty star tier no longer awards a free star; validator requires tier-2 and tier-3 objectives.
- Validator: spawnStep, self-destination and layout-coverage checks.
- Junction/grid generators (`tools/lib.mjs`), explorer, level search, difficulty proxy tools.
- Browser prototype `web/index.html`: tap-to-change, run/pause/step/speed/skip, route preview, step caption,
  post-run "why traffic waited", stars saved locally. Bundle parity test guarantees it runs the tested engine.
- Tests: 25 -> 42 (grid stress with random capacities/traffic/interventions, route-oscillation check, junction geometry, level suite).

## 0.1.0 - Milestone 1: core movement (simulation core)
- Road graph from level data; directed edges with capacity and travel duration.
- Deterministic route planner (least total duration, lexicographic tie-break, legal movements only).
- Interventions: `one_way`, `priority`, with budget/eligibility validation and explanatory messages.
- Fixed-step simulation engine following the GDD §8.3 pipeline; documented priority hierarchy;
  deadlock detection, step-limit guard, starvation tracking.
- Objectives and star scoring (validity separate from efficiency/mastery).
- Level validator with bounded exhaustive solution search and trivial-solution rejection.
- Versioned replay record/verify.
- Level L001 "First Junction"; 25 tests.
