# Test report and acceptance evidence (0.18.0, branch quality-gate)

Run on 2027-01-01 (UTC) in the build container: Linux 6.18, node v22.24.0, Python 3.13, Chromium (pre-installed) with Playwright 1.63.0, axe-core 4.14.1. Every line below is the output of the command beside it; counts are not copied from memory. The authoritative per-run count comes from the command itself.

| Area | Command | Result |
|---|---|---|
| Unit, integration, property, tamper, conflict matrix, golden hashes, design tokens, campaign, text consistency | `node tools/test-report.mjs` | 375 tests, 375 pass, 0 fail, 0 skipped (23 files) |
| Level validation (schema, semantics, exhaustive search) | `npm run validate:levels` | 16 level files valid; every search complete (largest: L016, 7,807 sets, 76 winning); 12 are in the shipped campaign |
| Generated docs are current | `node tools/gen-level-records.mjs --check`; `tests/campaign.test.js` | up to date |
| Browser end-to-end (real taps, touch Chromium, 7 viewports) | `NODE_PATH=$(npm root -g) node tools/e2e-web.cjs` | 466 PASS, 0 FAIL |
| Accessibility, automated (WCAG 2.2 AA + best-practice) | `NODE_PATH=<axe path>:$(npm root -g) node tools/a11y-check.cjs` | 0 serious/critical across 21 states |
| Save and migration | `NODE_PATH=$(npm root -g) node tools/persistence-check.cjs` | 46 passed, 0 failed |
| PWA offline, update, recovery | `node tools/pwa-check.cjs` | ALL PWA CHECKS PASSED |
| Memory protocol, 3 runs x 50 retries (desktop Chromium) | `node tools/stability-check.cjs` | growth 0.29 / 0.42 / 0.42 MB, slope about 0.004 MB per retry, all within the preset thresholds; raw samples in `docs/evidence/memory-samples.json` |
| Throttled-CPU frame time, startup, heap | `node tools/stability-check.cjs` | startup 248 ms (4x throttle); p50/p95 16.7/16.8 ms over 1,731 frames; draw 1.07 ms; heap +0.3 MB over 150 cycles; 437 DOM nodes |
| Engine performance | `node --expose-gc tools/perf-check.mjs` | all budgets pass (200-vehicle run 6.5 ms; full search of L016 1,051 ms; no heap growth over 3,000 runs) |
| Bundle | `node tools/build-web.mjs` twice, sha256 compare | byte-identical; `tests/web_bundle.test.js` compares the whole committed page and service worker with a fresh canonical build and fails on a deliberate mismatch (demonstrated) |
| Design contrast | `node tools/contrast.mjs` | all declared pairs pass (road vs ground 1.91:1 is a documented exception) |
| Android debug build | `python3 -I android/build_apk.py` | OK, self-audit passes (permissions exactly VIBRATE, version 0.18.0 / code 1800, bundled game identical to tested page) |

## Not run, and why
- Device-only checks (procedure in `docs/DEVICE_VERIFICATION.md`), physical Android device, real screen readers, human playtests: no hardware or people in this environment.
- Signed release build: no signing configuration supplied; keys must never be committed.
- Device-only CI checks: the `device-only` job reports them as NOT RUN - RUNNER CAPABILITY; its green tick in GitHub means "reported", not "passed".
- Linting: no linter is configured in the repository.

## GitHub Actions (second environment)
Commit `bc2dd6a` (version 0.17.2): run 53158659714 (push to `quality-gate`) and run https://github.com/sidcool007/right-of-way/actions/runs/53158707444 (push to `main`): all four jobs concluded `success` on a hosted Ubuntu runner with Playwright 1.63.0 and axe-core 4.14.1 installed by the workflow. Steps that ran there: `npm test`, the canonical test report, level validation, regeneration of level data and the web bundle with `git diff --exit-code` (the committed files equal what the runner builds, so the bundle is reproduced in a second environment), two-build byte comparison, contrast check, level-record freshness, the browser e2e suite, PWA, persistence, engine performance, stability and axe checks, Android source guards and the debug APK build with its self-audit. Not covered by CI: lint (none configured), device-only checks, signed release.
Earlier runs on `42a6991`, `5a9843a` and `4b62440` also concluded `success`; the run on `5737114` was cancelled by a newer push (the workflow cancels superseded runs). Query: `gh api repos/sidcool007/right-of-way/actions/runs`.

