# Changelog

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
