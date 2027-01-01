# Phase 0 baseline and audit traceability

**Branch:** `quality/pre-playtest-9-plus` · **Base commit:** `814b4b05f0895e5f50f50c1cb6cb37f87be5c38e` (main, 2026-12-31)
**Runtimes:** Node v22.24.0 · Python 3.13.18 · OpenJDK 21.0.13.1 · Chromium (Playwright, headless) · no npm dependencies (devDependencies: none).
**Reproduce:** `npm run test:report -- --e2e` (unit/integration + browser) · `npm run validate:levels` · `npm run build:web` · `npm run build:apk`.

## Reconciled evidence (all numbers produced by the command shown)
| Claim in audit | Actual at baseline | Command |
|---|---|---|
| 50 unit tests | **54** (audit and `docs/TEST_REPORT.md` were stale) | `npm run test:report` |
| 152 browser checks | 152 pass, 0 fail | `npm run test:report -- --e2e` |
| 700 stress scenarios | **1,000** seeded random scenarios: 300 junction (`simulation.test.js`) + 400 grid (`grid.test.js`) + 100 route-stability (`grid.test.js`) + 200 signal (`signal.test.js`) | seeds in those tests |
| 7 validated levels | 7 levels, all validate | `npm run validate:levels` |
| Artifacts | `web/index.html` 115,146 B; `android/build/right-of-way-debug.apk` 60,152 B (debug-signed, v2) | `npm run build:apk` |
| Android application ID | `app.rightofway.game` (**placeholder**), minSdk 24, targetSdk 34 | `android/app/src/main/AndroidManifest.xml` |

Smoke-only (not behavioural) checks identified: the `Sfx`/audio path is only exercised for "does not throw"; PWA offline check is manual (not in CI); `android_static.test.js` is source-text inspection, not a runtime test.
Duplicated rule constants found: signal period range lives in three places (`rules.js` validate 1-4, `validator.js` candidates `[1,2,3]`, `web/app.js` UI 0-4); vehicle priority classes in `simulation.js` only but described again in UI text; `DEFAULT_MAX_STEPS` vs per-level `maxSteps`; visual `CROSS` is presentation-only (OK).

## Audit findings verified against the code (before any fix)
| ID | Finding | Verified? | Evidence |
|---|---|---|---|
| R01 | Exact-name market collision | **Cannot verify here** (no store access); treat as true | Phase 1 record |
| R02 | Level 1 contradicts emergency narrative | **True** | baseline V1(emergency)@5, with reference @6; scenario says "without delaying the ambulance"; tutorial tells player to out-prioritise the ambulance |
| R03 | Validator searches signal periods 1-3 only | **True** | `validator.js` `[1,2,3]` vs `rules.js` 1-4 and UI 0-4. Impact today: no shipped level has a winning period-4 solution (L004 period 4 fails), so no current solution set is wrong - the *guarantee* was missing |
| R04 | Malformed level data escapes validation | **True** | unknown fields, layout `[5,-2]`, objective `step: -3` all produced zero errors |
| R05 | Campaign too short | True (7 levels) | `data/levels` |
| R06 | UI prototype-like | Judgement; Phase 4 | - |
| R07 | Accessibility gaps | Partly verified: no focus trap/restore in sheets, `pulse` loop ignores reduced motion | `web/app.js` (`setInterval` pulse, no trap) |
| R08 | Android production unknown | True | placeholder ID, debug key, APK only, never on a device |
| R11 | Test report not reproducible | **True** (and now fixed) | stale counts; fixed by `tools/test-report.mjs` |
| R12 | PWA orientation mismatch | **True** | manifest `"orientation": "portrait"` while landscape layout exists |
| - | README said six levels | **True** (fixed in this phase) | README line 9, `docs/ARCHITECTURE.md` |

## Traceability: audit finding -> work item
| Finding | Location | Fix | Test / acceptance | Phase |
|---|---|---|---|---|
| R02 | `data/levels/level-001.json`, `tools/build-levels.mjs`, `web/app.js` TUT, `simulation.js` priority | Emergency policy decided + canonical rules doc; Level 1 redesigned | regression: ambulance never delayed by priority intervention; L001 solutions re-verified | 1 |
| R03 | `validator.js`, `rules.js`, `web/app.js` | Single canonical intervention definition (`SIGNAL_PERIODS`) used by engine, validator and UI | enumeration test proves every legal intervention is generated; no level solution changes unexplained | 2 |
| R04 | `validator.js` | Strict versioned schema + semantic validation with path/value/message | negative fixture per rejected class | 2 |
| search honesty | `validator.js` `findSolutions` | Report `complete` / `budget_exhausted`; never call exhaustion "unsolvable" | test with tiny budget | 2 |
| Replay | `replay.js` | Shape validation, truncated/corrupt/old/unsupported files return `ok:false` | replay negative tests | 2 |
| Invariants/matrix | `tests/` | Property tests + junction fixture matrix | all invariants pass | 2 |
| R05/Level design | `docs/LEVEL_DESIGN_STANDARD.md` (new) | Design records, audit of 7 levels, chapter-by-chapter campaign | per-level regression IDs | 3 |
| R06 | `web/` | Design system + screen inventory | visual-regression baselines | 4 |
| R07 | `web/app.js` | Focus trap/restore, announcements, reduced-motion in JS | automated a11y + manual review | 5 |
| R12/R08 | `web/manifest`, `android/` | Orientation policy, production ID, AAB, release signing | clean-checkout build | 8 |
| R11 | CI | GitHub Actions | green from clean checkout | 10 |
| R01 | docs | Name shortlist + screening record (blocked on legal review) | decision record | 1 |

## Status after Phase 2 (this branch)
| Finding | Status | Evidence |
|---|---|---|
| R02 Level 1 contradiction | **Fixed** (Phase 1) | emergency protection rule + Level 1 redesign; `tests/emergency.test.js`, `tests/rules_doc.test.js` |
| R03 validator signal periods | **Fixed** | single `RULES.signal.periods`; `tests/interventions.test.js` completeness/soundness + brute-force equivalence |
| R04 malformed data escapes validation | **Fixed** | `src/core/schema.js`, 54 negative fixtures, fuzz; all 7 levels carry `schemaVersion: 1` |
| Search honesty | **Fixed** | `findSolutions` status; tests |
| Replay robustness | **Fixed** | `tests/replay_robust.test.js`, golden hashes |
| R11 test report reproducibility | **Fixed** | `npm run test:report` |
| R01 name | **Blocked** (needs store/trademark/legal) | `docs/NAMING.md` |
| R05-R08, R12 | Open (Phases 3-8) | - |

## Phase 3 progress (Chapter 1 complete; gate NOT yet passed)
- Done: independent audit (`docs/LEVEL_AUDIT.md`), `docs/LEVEL_DESIGN_STANDARD.md`, generated per-level design records (`docs/LEVEL_RECORDS.md`, freshness-tested), `docs/SCORING.md`,
  three-rung hint ladders, three new levels closing audit gaps A1/A2/A4 -> **Chapter 1 'Foundations' = 10 levels**, all with complete searches, >= 2 distinct minimal solutions and reference = 3-star path.
- Bugs found and fixed by the new checks: double-counted attempts (finish ran twice), Sirens text/hint describing the wrong mechanism, search-tool bug (printed vehicles differed from simulated ones).
- Not done: Chapters 2-5 (levels 11-50; quality-gated, may ship fewer), personal-best replay storage and replay comparison (Phase 6), board-readability review (Phase 4).
- Phases 4-11 not started.

## Status after Phases 5, 8 (PWA part) and 10 (CI) - this branch
| Item | Status | Evidence |
|---|---|---|
| Accessibility: serious axe violations (label-in-name x2), landmarks, h1 | **Fixed** | `node tools/a11y-check.cjs`: 0 violations of any severity on 12 states |
| Dialog focus trap/restore, inert background, announcements, JS reduced motion | **Fixed** | `tools/e2e-web.cjs` accessibility section (focus, Tab trap, Escape, live region, static pulse) |
| Manual screen-reader review (TalkBack + desktop), font scaling, colour-blind simulation | **Open** | `docs/ACCESSIBILITY.md` |
| R12 PWA orientation mismatch | **Fixed** (policy: `any`); icons no longer claim maskable | manifest + `tests/web_bundle.test.js` |
| PWA offline / update / recovery | **Verified in Chromium** (scripted, real HTTP server) | `tools/pwa-check.cjs` |
| CI pipeline | Written, every command run locally. (Superseded: it has since run on GitHub, see `docs/TEST_REPORT.md`.) | `.github/workflows/ci.yml` |
| R08 Android production (AAB, release signing, real device, adaptive icon, final application id) | **Open** | blocked on name decision and a device |

## Status after Phase 4 (this branch)
| Item | Status | Evidence |
|---|---|---|
| R06 UI looks prototype-like | **Substantially addressed** (distinct board art, silhouettes, branded Home, design system). Whether it reads as *premium* to players is a human judgement | screenshots reviewed in-session; `docs/DESIGN_SYSTEM.md` |
| Screen inventory (home, chapters, help, about, storage error) | **Done**; "pause" exists in playback; empty/loading states n/a (offline, synchronous) | e2e "new screens" section |
| Visual regression baselines | **Open**: screenshots were reviewed by eye, no automated pixel baselines are stored yet | - |
| Custom wordmark/store art/final icon | **Open**: blocked on the name decision (`docs/NAMING.md`) | - |

## Status after Chapter 2 (this branch)
- Campaign: **16 levels** (Chapter 1 Foundations x10, Chapter 2 Network thinking x6), all machine-validated with complete searches; records in `docs/LEVEL_RECORDS.md`.
- R05 (campaign too short): **partially addressed** (16 of the ~50 planned; quality-gated, not a quota). Chapters 3-5 open.
- Still unverified by humans: difficulty ramp across the C1 -> C2 boundary (L010 difficulty 6 -> L011 difficulty 4 is deliberate: a new, larger map resets complexity).

## Status after Phase 7 work (this branch)
- Performance/stability: **measured in-container** (docs/PERFORMANCE.md) with failing budgets in CI. Real-device profiling still open.
- Phase 6 (replayability): personal-best storage + load/replay **done**; replay comparison against a reference, daily puzzle and sharing are **not** done.
- Save/recovery: validated loading + v3 migration + storage-failure messaging **done**; interrupted-write atomicity is browser-localStorage-level only (single key write is atomic per spec; not tested on Android WebView).

## Status after the toy-city redesign (0.15.0)
- R06 (UI looks prototype-like / unappealing): **redesigned end to end** (board art, vehicle identity, real signs, light theme, rounded fonts, icons, celebration moments, live Home city, new icon). Owner-reported as the top problem; whether it now reads as premium and attractive is a human judgement and stays **unverified** until real players see it.
- New invariants under test: vehicle identity for every level, no engine ids in player text, manifest/page theme colour agreement, axe clean on the light theme, frame-time and leak budgets on the heavier renderer.
