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
