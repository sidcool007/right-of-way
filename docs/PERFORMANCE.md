# Performance and stability (Phase 7)

All figures below were **measured in this repository's CI-like container** (software-rendered headless Chromium, Node engine). They are budgets and evidence for regressions,
**not a claim about real devices**: no physical Android phone has been profiled yet (see "Not measured").

## How to reproduce
| What | Command |
|---|---|
| Engine latency, 200-vehicle stress, full search, heap growth | `npm run perf` (`tools/perf-check.mjs`, fails on budget breach) |
| Startup, animation frame times and `draw()` cost at 4x CPU throttle; 150-cycle heap/DOM leak check | `NODE_PATH=$(npm root -g) node tools/stability-check.cjs` |
| Save integrity: junk/legacy saves, migration, personal best, storage-full | `NODE_PATH=$(npm root -g) node tools/persistence-check.cjs` |

## Results (this branch, last run)
| Measurement | Result | Budget |
|---|---|---|
| Single simulation (all 16 levels, baseline + reference, 1280 runs) | p50 0.115 ms, p95 0.312 ms, max 2.2 ms | p95 <= 5 ms |
| 200-vehicle, 4 vehicle types, 6-junction stress scenario | 6.3 ms, 86 steps, 1967 events, completes | <= 400 ms |
| Exhaustive search of the heaviest level (L016, 7807 sets) | 0.9 s (0.12 ms/set) - authoring/CI cost only | <= 15 s |
| Heap growth over 3000 engine runs | ~0 MB | < 25 MB |
| Startup to interactive Home, 4x CPU throttle (verified: the throttle slows a CPU loop 4.1x) | 250 ms | <= 1500 ms |
| Animation frame time at 4x throttle, busiest board (L016), 1720 frames | p50 16.7 ms, p95 16.8 ms, max 16.8 ms (vsync-bound) | p95 <= 34 ms |
| `draw()` cost at 4x throttle, six-junction board, mid-animation | 0.78 ms | <= 8 ms |
| JS heap after 150 restart + run cycles | 3.0 -> 3.3 MB | growth <= 15 MB |
| DOM nodes after the long session | 281 | < 1200 |

## Interpretation
- The simulation is orders of magnitude cheaper than a frame; level logic can never be the bottleneck, and the player-visible work is drawing ~20 shapes per frame on a canvas.
- Frame times are pinned at the display refresh rate even at 4x throttle: there is large headroom. That does **not** prove 60 fps on a low-end phone's GPU/compositor (the container renders in software).
- No leak was found in 150 level loads/runs; event listeners and DOM stay bounded.

## Defects found and fixed while doing this
- The welcome overlay moved focus in a deferred timer (a small window where focus stayed on a hidden control); now synchronous. An existing e2e check was intermittently failing because of it.
- Failed saves (storage full/blocked) were silent; the player is now told and can keep playing. Saves are validated on load (garbage, wrong versions, out-of-range stars and malformed stored solutions are ignored or sanitised, never trusted).

## Not measured (open)
- Any physical Android device: real GPU, thermal throttling, WebView version spread (minSdk 24 devices ship old WebViews), battery, 30-minute sessions on hardware.
- Cold-start time of the installed APK; memory on a 2 GB device; app-switch/low-memory kill and restore on a phone.
- Large system font scale and TalkBack (manual review).

## Memory protocol (revised brief section 12; desktop Chromium only)
Set before measuring: three independent runs, each 5 warm-up retries then 50 measured retries of L016 (retry = run, skip, retry), JS heap sampled after garbage collection following every retry. A run passes when post-warm-up growth is at most 1.5 MB, the least-squares slope is at most 0.02 MB per retry, the mean of the last 10 samples is no more than 0.75 MB above the mean of the first 10, and no page error occurs. Raw samples, date and Chromium version: `docs/evidence/memory-samples.json`, written by `tools/stability-check.cjs`. **This is not the device measurement the brief requires**: on a named Android device the same protocol must be repeated with native memory included. Device performance remains NOT VERIFIED.

