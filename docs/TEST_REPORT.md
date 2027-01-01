# Test report and acceptance evidence (0.17.2, branch quality-gate)

Run on 2027-01-01 (UTC) in the build container: Linux 6.18, node v22.24.0, Python 3.13, Chromium (pre-installed) with Playwright 1.63.0, axe-core 4.14.1. Every line below is the output of the command beside it; counts are not copied from memory. The authoritative per-run count comes from the command itself.

| Area | Command | Result |
|---|---|---|
| Unit, integration, property, tamper, conflict matrix, golden hashes, design tokens, campaign, text consistency | `node tools/test-report.mjs` | 375 tests, 375 pass, 0 fail, 0 skipped (23 files) |
| Level validation (schema, semantics, exhaustive search) | `npm run validate:levels` | 16 level files valid; every search complete (largest: L016, 7,807 sets, 76 winning); 12 are in the shipped campaign |
| Generated docs are current | `node tools/gen-level-records.mjs --check`; `tests/campaign.test.js` | up to date |
| Browser end-to-end (real taps, touch Chromium, 7 viewports) | `NODE_PATH=$(npm root -g) node tools/e2e-web.cjs` | 449 PASS, 0 FAIL |
| Accessibility, automated (WCAG 2.2 AA + best-practice) | `NODE_PATH=<axe path>:$(npm root -g) node tools/a11y-check.cjs` | 0 serious/critical across 20 states |
| Save and migration | `NODE_PATH=$(npm root -g) node tools/persistence-check.cjs` | 46 passed, 0 failed |
| PWA offline, update, recovery | `node tools/pwa-check.cjs` | ALL PWA CHECKS PASSED |
| Memory protocol, 3 runs x 50 retries (desktop Chromium) | `node tools/stability-check.cjs` | growth 0.29 / 0.42 / 0.42 MB, slope about 0.004 MB per retry, all within the preset thresholds; raw samples in `docs/evidence/memory-samples.json` |
| Throttled-CPU frame time, startup, heap | `node tools/stability-check.cjs` | startup 248 ms (4x throttle); p50/p95 16.7/16.8 ms over 1,731 frames; draw 1.07 ms; heap +0.3 MB over 150 cycles; 437 DOM nodes |
| Engine performance | `node --expose-gc tools/perf-check.mjs` | all budgets pass (200-vehicle run 6.5 ms; full search of L016 1,051 ms; no heap growth over 3,000 runs) |
| Bundle | `node tools/build-web.mjs` twice, sha256 compare | byte-identical; `tests/web_bundle.test.js` compares the whole committed page and service worker with a fresh canonical build and fails on a deliberate mismatch (demonstrated) |
| Design contrast | `node tools/contrast.mjs` | all declared pairs pass (road vs ground 1.91:1 is a documented exception) |
| Android debug build | `python3 -I android/build_apk.py` | OK, self-audit passes (permissions exactly VIBRATE, version 0.17.2 / code 1702, bundled game identical to tested page) |

## Not run, and why
- Device-only checks (procedure in `docs/DEVICE_VERIFICATION.md`), physical Android device, real screen readers, human playtests: no hardware or people in this environment.
- Signed release build: no signing configuration supplied; keys must never be committed.
- GitHub Actions: `.github/workflows/ci.yml` is valid YAML and each step was run locally, but it has not executed on GitHub.
- Linting: no linter is configured in the repository.
