# INTERNAL QUALITY GATE REPORT

Branch `quality-gate` (created from `quality/pre-playtest-9-plus`, not from `main`: `docs/DECISIONS.md` D1). Date of all runs: 2027-01-01 (UTC).

## 1. Executive verdict

**Update for the revised brief (`..._PORTRAIT_UPDATED_1.md`, 0.17.2).** The revised brief moves the vertical-slice gate before the 12-level campaign. The campaign was built first, under the earlier brief; this is a recorded deviation (`docs/DECISIONS.md` D9), not compliance. The missing artefacts now exist: slice record (`docs/VERTICAL_SLICE.md`, L016 City Exam, automated journey), GDD comparison (D10), mechanic dependency matrix (`docs/MECHANIC_MATRIX.md`, generated and freshness-tested), authoritative inventory (`SCREEN_DESIGN_SPEC.md`). The verdict is unchanged: the gate is NOT PASSED.

**The internal gate is NOT PASSED.** The engine, validator, replay, level, save and bundle categories have passing automated evidence. The gate as written cannot pass yet, for three stated reasons:

1. **No reviewer sign-off exists.** The brief requires reviewer sign-off for any score of 9.0 or above. The author of the code produced every score below; no independent reviewer has signed off. Every score is therefore **provisional**.
2. **Android is not verified on a device, and there is no release build.** The APK is debug-signed and was never installed on hardware. The brief lists placeholder release identity and debug-only builds as hard stops.
3. **Performance, screen-reader and 200% text-scale checks lack the required environment** (named device, named screen reader, Android font scaling).

Correction to earlier versions of this report: I stated that CI had never executed on GitHub. That was wrong; I could not see Actions from the build environment and assumed. CI has run on every push and all four jobs concluded `success` on commit `bc2dd6a` (section 11). It is therefore no longer a reason the gate fails.

Fun, intuitiveness, perceived fairness, retention and market appeal are **NOT VALIDATED**. They need human playtests, which the brief defers until the hard stops clear.

No P0 defect from the brief's list was found open on this branch (section 4). One tooling defect was found and fixed during the audit (bundle freshness test; see section 3 of `QUALITY_GATE_EVIDENCE.md`).

## 2. Commit and environment

- Evidence commits on `quality-gate`: `336559d` (replay), `593038a` (validator contract), `564c40d` (conflict matrix, property tests), `842331a` (levels, campaign, decisions), `fd33c42` (portrait UI, browser suites). The final commit containing this report follows them; run `git log quality-gate` for its hash.
- Environment: Linux 6.18 container, node v22.24.0, Python 3.13, OpenJDK 21, Chromium (pre-installed) with Playwright 1.63.0, axe-core 4.14.1. Desktop Chromium only; no physical device.
- Commands and raw results: `docs/TEST_REPORT.md`. Baseline: `QUALITY_GATE_EVIDENCE.md`.

## 3. Scorecard

Scores are out of 10 and are evidence-based but self-assigned. "Sign-off" is the brief's reviewer requirement; it is **missing for every row**, so no row is a confirmed 9.0. A row below 9.0 has a stated gap.

| Category | Score | Status | Evidence (command) | Gap / known limitation |
|---|---|---|---|---|
| Simulation correctness | 9.0 | PROVISIONAL (no sign-off) | `node tools/test-report.mjs`: 375/375; `tests/conflict_matrix.test.js` (264 ordered movement pairs against independent geometry); `tests/property_10k.test.js` (12,010 seeded scenarios: 10,405 completed, 605 deadlock, 1,000 step-limit); golden hashes | Conflict ground truth was written by the same author as the engine |
| Replay integrity | 9.0 | PROVISIONAL | `tests/replay_tamper.test.js`: every persisted field tampered, every one of 18 error codes exercised, verifier never throws | Same-author tests |
| Validator completeness | 9.0 | PROVISIONAL | `tests/validator_contract.test.js` (about 60 malformed fixtures, stable issue codes, signal-group coverage, SOLVED/UNSOLVABLE/INCOMPLETE); `npm run validate:levels` | none found |
| Level correctness | 9.0 | PROVISIONAL | `tests/level_text_consistency.test.js`, `tests/campaign.test.js`; all 12 campaign searches complete; L001/L002 text fixed | Premise text is checked by rules, not read by an outside person |
| Difficulty progression | 7.5 | UNVERIFIED | `docs/CAMPAIGN.md` structural metrics (search space, minimal solutions, alternates) | Player difficulty is not measured; structural metrics are not human difficulty. Next action: human playtests |
| Gameplay clarity | 5.5 | FAIL (player evidence) | Earlier 8.0 was wrong. A real first-time player played two levels and still could not say what the goal was, what the game is, or why they were doing anything (`docs/PLAYER_STUDY.md` section F). Automated checks had verified labels and layout, not whether a stranger understands the premise. 0.18.0 adds an intro, a plain-language briefing, a tutorial that explains why, and a next-step card after the first failure; e2e covers their content and order | The fixes are NOT validated with any person. The score stays below 9 until a new player can state the goal unprompted after Level 1. Next action: watch at least three first-time players |
| UI consistency | 9.0 | PROVISIONAL | `tests/design_tokens.test.js`, `node tools/contrast.mjs`, e2e 466 checks, 8 captures in `docs/mockups/` | Road fill vs ground contrast is 1.91:1 (documented; edge line and lane paint carry it) |
| Mobile usability | 8.0 | UNVERIFIED on device | e2e: 5 portrait + 2 landscape viewports, 44 px targets, no scroll, no overlap, sheet inside viewport, rotation keeps plan | Emulated touch only; no physical device |
| Accessibility | 8.0 | UNVERIFIED in part | axe 21 states 0 serious/critical; keyboard trap/return, inert background, announcements, reduced motion in e2e; text view of board and legal interventions | No screen reader test (NOT VERIFIED); no Android font-scale test (180 px wide layout used as a zoom proxy); focus-ring contrast checked by token arithmetic, not a dedicated test |
| Performance | 8.0 | NOT VERIFIED on device | `tools/stability-check.cjs`: startup 248 ms at 4x CPU throttle, p50/p95 frame 16.7/16.8 ms, draw 1.07 ms, heap +0.3 MB over 150 cycles; `tools/perf-check.mjs` | The brief requires a named mid-range Android device; desktop results are not a substitute |
| Save integrity | 9.0 | PROVISIONAL | `tools/persistence-check.cjs`: 46 checks (corrupt, truncated, wrong types, newer version, partial, unknown fields, v1/v2/v3, idempotence, original kept under `rowProgressBackup`, player told) | none found |
| Build reproducibility | 9.0 | PROVISIONAL | two builds byte-identical; `tests/web_bundle.test.js` compares whole page and service worker and fails on a deliberate mismatch (demonstrated) | Reproduced in a second environment: CI rebuilds the bundle and `git diff --exit-code` shows it equals the committed file |
| Android/PWA engineering | 6.5 | FAIL | PWA: `tools/pwa-check.cjs` passes. Android: debug build self-audit passes; adaptive icon and navy launch theme packaged (`aapt2 dump badging`) | Debug-signed, no release build, no device test, application ID not confirmed by owner |
| Documentation accuracy | 8.5 | UNVERIFIED | `QUALITY_GATE_EVIDENCE.md` section 2 | Historical docs (`BASELINE`, `LEVEL_AUDIT`, `PLAYER_STUDY`, `PERFORMANCE`) still describe earlier states; PERFORMANCE figures are from the 16-level set |
| Privacy/security | 9.0 | PROVISIONAL | APK permissions exactly VIBRATE; e2e: a full journey makes 0 network requests and the page embeds no external URL; no accounts, analytics or ads | No external security review |

Categories scored 9.0 with all evidence attached except sign-off: 8 of 15 (simulation, replay, validator, level correctness, UI consistency, save, build, privacy). **Categories below 9.0 or unverified: 7 of 15** (difficulty progression, gameplay clarity, mobile usability, accessibility, performance, Android/PWA, documentation). Under the brief's rule the gate fails.

## 4. P0 defects and evidence

Found while reconciling with the revised brief (all fixed, with tests):
- Search limits did not say which limit ended a search and had no boundary tests: `findSolutions` now returns `limitReached` (`evaluations` or `time`) and the limits used; `SEARCH_LIMITS` is exported and frozen; tests cover below the limit, exactly at it, one set short (INCOMPLETE, never UNSOLVABLE) and same-input-same-result (`tests/validator_contract.test.js`).
- CI steps of the form `node tool | tee log` could not fail the job (default `bash -e` has no `pipefail`): `defaults.run.shell: bash` now enables it; demonstrated with a one-line experiment.
- Browser suites that reload after writing storage were flaky on `file://` (Chromium loses about 30% of such writes even for keys the app never touches); suites now serve `web/` from a local http origin (D11). Three consecutive runs: 466 of 466.

Each item from brief sections 2 to 7, checked against this branch:

| P0 item | Result | Evidence |
|---|---|---|
| Replay accepts tampering | Not present | `tests/replay_tamper.test.js`; outcome and step count are now re-verified |
| Schema accepts malformed levels / crashes | Not present | `tests/validator_contract.test.js`; malformed fixtures return structured errors |
| Signal groups leave an approach ungrouped (engine treats it as always green) | Fixed | validator rule plus test |
| Incomplete search reported unsolvable | Not present | verdict is INCOMPLETE with timing; test |
| Junction conflicts / invariant failure | Not found | conflict matrix and 12,010 scenarios |
| L001 ambulance contradiction | Not present on this branch (existed on old `main`) | `docs/DECISIONS.md` D3; `tests/level_text_consistency.test.js` |
| L002 premise names vehicles that do not exist | Found and fixed | "vans/cabs" replaced by "seven cars"; D4 |
| Text mentions signals before they are taught | Found and fixed (L004, L010) | text tests |
| Bundle freshness test misses app/art/template edits | Found and fixed during this audit | whole-file comparison; mismatch demonstrated |
| Placeholder release identity / debug build | **Open** | see section 10 |

## 5. Level-by-level verification

Per-level mechanic dependency matrix with prerequisites, teaching method, validator proof and placement reason: `docs/MECHANIC_MATRIX.md` (generated from data and the exhaustive search; the teaching-method and placement text is authored by the same author as the levels, with no independent review).

All twelve campaign levels: schema valid, semantics valid, exhaustive search complete, baseline fails, reference solution passes with 3 stars, built through the real UI in e2e. Source: `docs/CAMPAIGN.md` (generated), `docs/LEVEL_RECORDS.md`, `npm run validate:levels`.

| # | Level | Search | Winning sets (minimal distinct) | Min changes | Alternates |
|---|---|---|---|---|---|
| 1 | L001 First Junction | 5/5 | 2 (2) | 1 | 1 |
| 2 | L002 Detour | 9/9 | 2 (2) | 1 | 1 |
| 3 | L004 Sirens | 9/9 | 2 (2) | 1 | 1 |
| 4 | L011 Wide Map | 25/25 | 2 (2) | 1 | 1 |
| 5 | L012 Two Routes | 15/15 | 2 (2) | 1 | 1 |
| 6 | L013 Domino | 301/301 | 2 (2) | 2 | 1 |
| 7 | L005 Fair Share | 13/13 | 4 (4) | 1 | 3 |
| 8 | L006 Long Green | 33/33 | 2 (2) | 1 | 1 |
| 9 | L014 Green Wave | 529/529 | 4 (4) | 2 | 3 |
| 10 | L010 | 2,325/2,325 | 30 (2 minimal; 27 are no-op supersets) | see `docs/CAMPAIGN.md` | see file |
| 11 | L015 | 466/466 | 3 | see file | see file |
| 12 | L016 | 7,807/7,807 | 76 (4 minimal; 49 no-op supersets, 23 behaviour variants) | see file | see file |

Four further levels (L003, L007, L008, L009) are built and validated but held back from the shipped campaign (D5). Several levels have only two winning sets; that is a design fact recorded here, not a defect found by a player. Whether the difficulty ramp feels right is NOT VALIDATED.

## 6. UI/UX verification

**Player feedback that overturned an earlier score (0.18.0).** After two levels the player reported: "This is very difficult to understand, I played 2 levels still did not understand, what is the goal, or what is this game or what am I doing and why." Cause, found by replaying the first-run flow as a stranger: nothing said that each vehicle is driving to the flag of its colour; goals were icons and jargon ("by step 5", "Changes 0 / 1", "Priority", "Bonus goals (stars)"); the tutorial named controls without saying why; flags were tiny; the first failure did not say what to do next. Changes: four-panel intro shown once before Level 1 (`#intro`); briefing rewritten as Your mission / What is going wrong / To win / What you can change / Optional stars; goal strip reads "Every vehicle reaches its flag"; tutorial steps explain purpose and are labelled "Tutorial n of 5" (the word "step" is now only time); "What to do next" card after the first failed run; each tool's purpose shown when selected; larger flags; "commuter" replaced by "cars". These are untested with people.

Vertical slice on L016 City Exam: `docs/VERTICAL_SLICE.md` maps each required flow item to a named check in the browser suite. Limitation: no existing level needs all three tools in its solution (L016's reference uses two one-way changes), so Signal and Priority are exercised through configuration, preview, cancel and a keyboard-applied Priority.

- Implemented: Home, Campaign, Briefing, Planning, configuration sheet, simulation, Result (SUCCESS or PLAN FAILED), How to play, Settings, About. Captures from the real build: `docs/mockups/01` to `08`. Specification: `SCREEN_DESIGN_SPEC.md`.
- Planning flow verified by real taps (`tools/e2e-web.cjs`, 466 checks): tool, target (list or board tap), sheet with Apply disabled until complete, preview on the board, Apply, plan row with Edit and Remove, budget chip, inline reasons for duplicate and over-budget changes, editing locked during simulation, Result with RETRY, LEVELS and NEXT LEVEL only when unlocked.
- Tutorial: five steps with Back, Next and Skip; unrelated taps and wrong options do not advance it.
- Rejected mockup elements (Daily Puzzle, Challenges, Achievements, 50 levels, invented Progress screen, "better than target"): `docs/DECISIONS.md` D6 and D7.
- "Gameplay Planning approval" in the brief's sense was a self-review: no human approver exists. The approval is therefore **UNVERIFIED**.
- The owner earlier called the previous UI unappealing. Whether this redesign is appealing is NOT VALIDATED.

## 7. Accessibility verification

- Automated: axe-core with WCAG 2.2 AA and best-practice tags over 21 states (including the studio opening screen) (home, campaign, help, settings, about, briefing, planning, targeting, sheet incomplete and complete, applied plan, board as text, simulation, both results, tutorial, landscape, 180 px wide): 0 serious/critical. Command: `tools/a11y-check.cjs`.
- Keyboard and focus (e2e): Enter starts targeting, Tab stays inside an open dialog for 12 presses, Escape closes and returns focus to the tool or the row's Edit button, background is inert, scroll regions are focusable.
- Announcements for apply, remove and result; non-colour state (check mark, `aria-pressed`, words); reduced motion disables pulses and continuous playback.
- **NOT VERIFIED:** any real screen reader on any platform; Android system font scaling; focus-indicator contrast as a dedicated measurement. Next action: TalkBack and NVDA sessions recorded with device and version, then a 200% Android font-scale pass.

## 8. Performance verification

Memory protocol from the revised brief, desktop Chromium only (`tools/stability-check.cjs`, thresholds fixed in advance in `docs/PERFORMANCE.md`): 3 runs x 50 retries, heap after GC following every retry. Growth 0.29, 0.42 and 0.42 MB; slope 0.0048, 0.0035 and 0.0039 MB per retry; all within thresholds (1.5 MB, 0.02 MB per retry). The slope is slightly positive in every run: within the threshold but not zero, so it needs re-measuring on a device with native memory. Raw samples: `docs/evidence/memory-samples.json`. This is not the device measurement the brief requires.

Desktop Chromium, 4x CPU throttle, six-junction level with its reference plan: startup 248 ms; 1,731 frames, p50 16.7 ms, p95 16.8 ms, max 16.8 ms; `draw()` 1.07 ms; heap 3.6 to 3.9 MB over 150 restart-and-run cycles; 437 DOM nodes; 200-vehicle engine run 6.5 ms; exhaustive search of the largest level 1,051 ms. **Device performance is NOT VERIFIED**: the brief requires a named mid-range Android device (cold launch at most 3.0 s, input feedback at most 100 ms, at least 50 FPS). Next action: run `tools/stability-check.cjs`-equivalent measurements on hardware.

## 9. Save and replay verification

- Replay: `tests/replay_tamper.test.js` (per-field tamper, 18 stable error codes, canonical order, outcome and step re-verification, never throws).
- Saves: `tools/persistence-check.cjs`, 46 checks, including ten unreadable-input variants, newer version, partial data, unknown fields, idempotent v1, v2 and v3 loads, best plan reload, and storage failure. Loading never silently resets: the original text is kept under `rowProgressBackup` and the player sees a notice.
- Defect found by this audit: one assertion in that script ended in `|| true` and could never fail. It now asserts the message and that Run stays enabled.

## 10. Web/PWA/Android verification

- Web: single-file bundle is byte-identical across two builds; the browser engine's event hashes equal the Node golden hashes for all 12 levels (e2e).
- PWA: `tools/pwa-check.cjs` passes (offline repeat launch, a level runs offline, update build works offline, cache recovery). Manifest theme and background equal the page meta.
- Android (`docs/ANDROID.md`, status table): debug build OK, version 0.18.0 / 1800, permissions exactly VIBRATE, bundled game identical to the tested page. **Added after this report's first version:** adaptive icon and navy launch theme (packaging verified with `aapt2`; appearance on a real launcher NOT VERIFIED). **Open:** application ID `app.rightofway.game` not confirmed by the owner; APK is debug-signed; signed release NOT AVAILABLE (no keystore supplied); not installed on a device; pause/resume and process recreation NOT VERIFIED on a device. These are the brief's release-identity hard stops.

## 11. CI results

`device-only` job added: it prints **NOT RUN - RUNNER CAPABILITY** (device performance, lifecycle, TalkBack, signed release) to the job summary with a warning annotation, so those checks cannot read as passes. Procedure: `docs/DEVICE_VERIFICATION.md`. `pipefail` is now enabled for all steps (see section 4). 

`.github/workflows/ci.yml` now triggers on pull requests and on pushes to `main`, `quality/**` and `quality-gate`. Jobs: unit and generated-artefact checks (including bundle reproducibility and the contrast check), browser suites (e2e, PWA, persistence, engine performance, stability, axe), Android debug build. **It has executed on GitHub.** Commit `bc2dd6a`, run 53158659714 (push to `quality-gate`) and run https://github.com/sidcool007/right-of-way/actions/runs/53158707444 (push to `main`): jobs `Unit, level validation, determinism, generated artefacts`, `Browser end-to-end + accessibility (Chromium)`, `Device-only checks (NOT RUN - RUNNER CAPABILITY)` and `Android APK build + self-audit` all concluded `success`; the browser job took about 3 minutes. Earlier runs on `42a6991`, `5a9843a`, `4b62440` also succeeded; the run on `5737114` was cancelled by a newer push. Limits: the `device-only` job's green tick means the checks were reported as not run, not that they passed; lint does not exist; a pull-request run is being added to exercise the `pull_request` trigger. Not done: lint (none configured) and install from a lockfile (the project has no dependencies; test tools are installed with pinned versions and `--no-save`).

## 12. Known limitations

- Search `maxMillis` is a wall-clock guard and is not deterministic; it is infinite by default and the deterministic limit is `maxEvaluations`.
- Campaign built before the vertical-slice gate (D9).
- Android evidence levels (a) release-variant compile, (b) signed artifact verification, (c) device run, (d) store readiness are all NOT AVAILABLE, NOT RUN or NOT ASSESSED; see `docs/ANDROID.md`.

- Single-author evidence: the same author wrote the engine, the tests and this scoring.
- Desktop Chromium only; no Gecko or WebKit run; emulated touch.
- Twelve levels ship; four built levels are held back; the GDD's 50 levels are not built (D5).
- Road fill vs ground contrast 1.91:1 (documented exception).
- Several levels have two winning sets, which limits solution variety.
- `docs/PERFORMANCE.md` figures predate the 12-level set.
- Stars are kept as defined by the engine's bonus goals; the result screen shows one labelled line per star (1 star = level completed; stars 2 and 3 = the level's own tiered goals), so each star names what earned it.

## 13. Unverified claims

| Claim | State | Reason | Next action |
|---|---|---|---|
| The game is fun | NOT VALIDATED | no human playtests | playtest sessions |
| Controls and rules are intuitive | NOT VALIDATED, one failure observed | one real player could not understand the goal after two levels (before 0.18.0); the fix has not been seen by a person | watch at least three first-time players on 0.18.0 |
| Difficulty ramp is right | NOT VALIDATED | structural metrics only | playtests with completion and retry data |
| Perceived fairness, retention, market appeal | NOT VALIDATED | same | research after the gate |
| Screen-reader support | NOT VERIFIED | no screen reader here | named TalkBack and NVDA runs |
| Device performance and input latency | NOT VERIFIED | no device | named mid-range Android device |
| Android install, back button, pause/resume, process recreation | NOT VERIFIED | no device | install the debug APK on hardware |
| Signed release build | NOT AVAILABLE | no keystore supplied | owner supplies signing configuration |
| CI passes on GitHub | VERIFIED for the jobs it contains | run on `bc2dd6a` succeeded; device-only checks are NOT RUN by design | none for the jobs that exist; add lint if wanted |
| Gameplay Planning approval | UNVERIFIED | self-review only | reviewer reads `SCREEN_DESIGN_SPEC.md` and the captures |

## 14. Human playtesting entry criteria

Playtesting should start only when all of these hold:
1. A reviewer other than the author signs off each category score of 9.0 or above.
2. Android: a signed release build exists, the application ID is confirmed, the launcher icon and launch screen are seen on the device, and the build is installed and run on a named physical device with back button, pause/resume and process recreation recorded.
3. Device performance meets the brief's budgets on a named mid-range device, or the budgets are revised by the owner in writing.
4. At least one real screen reader pass (named product and version) and an Android 200% font-scale pass are recorded.
5. CI has run green on GitHub for the branch head (met on `bc2dd6a`, section 11).
6. No P0 item in section 4 is open.

## 15. Recommended next action

1. Owner decisions needed: confirm or change the application ID; supply a keystore through the documented command; name a reviewer.
2. Install the current debug APK on a physical Android device and record: cold launch time, back button on every screen, rotate, background and resume, 50 retries.
3. CI is green on GitHub (section 11); keep it green and add a lint job only if a linter is approved.
4. Record TalkBack and NVDA passes against `SCREEN_DESIGN_SPEC.md`.
5. Then run the playtests the brief defers, with the sessions observed and recorded.
