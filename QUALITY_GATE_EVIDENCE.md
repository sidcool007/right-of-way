# Quality gate evidence

Started 2027-01-01 (UTC). Every claim here cites a command that was actually run in this environment. Status words: PASS, FAIL, NOT AVAILABLE (reason), NOT VERIFIED (needs hardware or people).

## 1. Baseline (before any quality-gate change)
- Branch `quality-gate` created from `quality/pre-playtest-9-plus` at `eb8c55917356c6d7b34c5a187ee72a5757f0a355` (deviation from the brief: docs/DECISIONS.md D1). `origin/main` is `814b4b0`.
- Environment: Linux 6.18 container; node v22.24.0; npm 10.9.9; OpenJDK 21.0.13.1; Chromium + Playwright 1.63.0 (pre-installed); axe-core 4.14.1 (scratchpad install).
- `git status --short --branch` at start: clean.

| Check | Command | Exit | Result | Time |
|---|---|---|---|---|
| Unit/integration | `node tools/test-report.mjs` | 0 | 228 tests, 228 pass, 0 fail, 0 skipped (16 files) | 4 s |
| Level validation | `node tools/validate-levels.mjs` | 0 | 16 levels valid, every search complete | 2 s |
| Browser E2E | `NODE_PATH=$(npm root -g) node tools/e2e-web.cjs` | 0 | 254 PASS, 0 FAIL | 38 s |
| PWA | `node tools/pwa-check.cjs` | 0 | ALL PWA CHECKS PASSED | 5 s |
| Accessibility (axe) | `node tools/a11y-check.cjs` | 0 | 0 serious/critical on 17 states | 12 s |
| Persistence | `node tools/persistence-check.cjs` | 0 | all pass | 3 s |
| Stability/perf (browser, 4x throttle) | `node tools/stability-check.cjs` | 0 | all budgets pass | 56 s |
| Engine perf | `node --expose-gc tools/perf-check.mjs` | 0 | all pass | 1 s |
| Bundle reproducibility | `node tools/build-web.mjs` twice, sha256 | 0 | byte-identical (index.html `3abc693c...`, sw.js `988f2bfd...`) | - |
| Android debug build | `python3 -I android/build_apk.py` | 0 | OK, self-audit passes | - |
| Android release build | - | NOT AVAILABLE | no signing configuration supplied; keys must never be committed | - |
| Lint / static analysis | - | NOT AVAILABLE | no linter configured in the repository (no ESLint config, no Gradle project: the APK is built by a custom SDK-free script) | - |

Notes found while recording: `tools/update-golden.mjs` ignores `--check` (it rewrites the file; here the rewrite was byte-identical). Golden hashes are verified by the unit tests, not by that flag.

## 2. Documentation drift (brief section 16), re-checked 2027-01-01
| Drift item in the brief | Finding on this branch | Action |
|---|---|---|
| README 54 tests vs report 50 | README no longer states a count; counts come from `node tools/test-report.mjs` (373 today) | none needed |
| README six levels vs seven files | Superseded: 16 level files, 12 in the shipped campaign (`docs/CAMPAIGN.md`) | README and changelog updated |
| Architecture milestone refers to six levels | No such statement remains (grep) | none needed |
| `KNOWN_ISSUES.md` says migration is absent | True drift: migration v1 to v3 exists | corrected; covered by `tools/persistence-check.cjs` |
| Additional drift found | `docs/TEST_REPORT.md` said "as of 0.6.0, seven levels"; `docs/DESIGN_SYSTEM.md`, `docs/ASSETS.md` described the old toy-city fonts | rewritten / updated |
| Historical documents | `docs/BASELINE.md`, `docs/LEVEL_AUDIT.md`, `docs/PLAYER_STUDY.md`, `docs/PERFORMANCE.md` describe earlier states (16 levels, toy-city) | kept as dated history; PERFORMANCE.md figures were measured on the 16-level set and are not re-measured here |

## 3. After the quality-gate changes (2027-01-01)
See `docs/TEST_REPORT.md` for commands and results. Tool defect found and fixed while recording: the bundle freshness test compared only the embedded core, so an edit to `web/app.js` without a rebuild passed; it now compares the whole page and service worker byte for byte.
