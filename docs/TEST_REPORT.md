# Test report and acceptance evidence (as of 0.6.0)

All results below were produced by running the commands shown; nothing is claimed beyond that.

## Automated: `npm run test:report` (counts are printed by that command, not copied here)
| Area | Coverage |
|---|---|
| Determinism | identical hash on repeat runs; bundle (vm) vs module hash parity on all 7 levels x {baseline, reference} |
| Safety invariants | `checkInvariants` over event streams: no conflicting/merging movements in one step, capacity never exceeded, single location, no move after arrival, no terminal vehicle on a road |
| Stress | 300 random junction runs + 400 random 2x2-grid runs (random capacities/durations, 4-15 vehicles, 0-3 interventions): all terminate, invariants hold, rerun hash equal. Exercised ~1,900 capacity waits, ~865 conflict waits, 14 no-route vehicles, 24 rejected intervention sets |
| Routing | min-duration, stable tie-break, one-way reroute, blocked-all -> explicit no-route, no illegal U-turns, no edge revisited (100 grid runs) |
| Engine rules | priority hierarchy, tie-breaks, capacity reasons, no-route failure, constructed deadlock, step limit, late spawn not mistaken for deadlock, starvation event |
| Levels | each: validates, baseline fails, reference passes, >= 2 minimal solutions, 3-star path (L003: 1 solution reaches 3*) |
| Signals | phase maths, red wait reasons, no false deadlock, validation, 200 random grid runs with signals (no move on red, deterministic, terminate, >100 red waits observed) |
| Scoring | mandatory failure = 0*, tiers, empty tier cannot be earned |
| Replay | JSON round-trip, tamper/version/level-change detection |
| Mutation sensitivity | disabling the conflict check -> 7 tests fail; disabling capacity -> 3 fail (checked manually, Milestone 1) |

Also: `npm run validate:levels` passes for all seven levels.

## Manual / browser (headless Chromium, 390x844, touch)
Scripted run: load -> tap junction -> choose priority -> Run -> animate -> Skip -> results -> progress saved in localStorage ->
switch to L4 -> failing run shows objective detail and "why traffic waited". No console errors. Two defects found by
inspecting screenshots and fixed: overlapping bonus-star labels; waiting vehicles overlapping at junction centre (now stop lines).

## Phase 2 evidence (engine and validator correctness)
- **Schema:** 54 negative fixtures (one per rejected class in the plan: missing/unknown fields, bad enums, ranges, coordinates, duplicate ids, broken graph references, U-turns, signal-group faults, illegal intervention targets, objective range/contradiction faults, unreachable destination) each assert the JSON **path** and an actionable message; a 600-mutation seeded fuzz proves the validator never throws and that anything it accepts runs in the engine.
- **Intervention space:** for every shipped level, the candidate list equals (complete **and** sound) the set of interventions the engine accepts, checked against a wide independent superset; exhaustive search equals an independent brute-force over all subsets (no pruning can lose a solution). Signal periods 1-4 verified across engine, validator and UI from one constant. Audit R03 impact: L004 still has exactly its 4 winning sets with period 4 included.
- **Search honesty:** `complete` vs `budget_exhausted` is returned and surfaced; exhaustion is never reported as unsolvable.
- **Invariants:** `checkInvariants` + `checkConsistency` (conservation of vehicles, path integrity, monotonic progress, route stability by recomputation, no move on red except emergency, outcome classification) run over every scenario below.
- **Junction matrix:** 7 layouts (four-way, T, asymmetric, one-way approaches, adjacent, closely spaced, downstream bottleneck) x 80 seeded scenarios with random traffic and random legal interventions, plus targeted tests (simultaneous arrivals, priority ties, multi-merge, signal release of a queue, blocked exit/back-pressure, deadlock vs red vs step-limit classification, starvation).
- **Replay:** 19 malformed/truncated/old/unsupported/edited replay cases return `ok:false` and never throw; golden event hashes (`tests/golden/hashes.json`) make any behaviour change without a `RULES.version` bump a test failure; Chromium reproduces Node's hashes exactly (e2e).
- **Mutation sensitivity (7 injected engine bugs, all caught):** conflict check removed (31 failures), capacity check removed (26), signals never hold (17), emergency no longer beats priority (3), reversed id tie-break (7), reversed route tie-break (2), deadlock detector ignoring red waits (12).

## Browser end-to-end (`tools/e2e-web.cjs`, headless Chromium; strict pass/fail; run `npm run test:report -- --e2e` for the current count)
Mobile-first: at 320x568 / 360x640 / 360x740 / 412x915 / 768x1024 / 844x390 / 1280x720 on three levels each: whole game fits one screen (no page scroll), Run fully on screen, whole map visible, buttons >= 44px; sheets fit the viewport; signal panel fully visible at 360x640.
Also covers: tutorial via real taps, locking and 3-try unlock, settings persistence, two-tap reset, corrupt save tolerance, accessible-list path, reduced motion, and layout at 320x568 / 360x740 / 768x1024 / 844x390 / 1280x720 (no horizontal scroll, full map visible in landscape, all buttons >= 44px).
Older summary (390x844):
All seven levels: a failing run shows the hint; applying the reference solution gives "Solved" with 3 stars; progress persists.
Touch taps on junction/road/empty space resolve to the right inspector (verified with fresh bounding boxes; an earlier mismatch was a stale-coordinate bug in the test script, not the app).
Over-budget change shows "No slots left"; reduced-motion starts paused (t stays 0). No console errors.

## Difficulty proxy (`node tools/difficulty.mjs`) - blind guessing, NOT player data
| Level | Budget | Legal sets | Winning | Blind odds |
|---|---|---|---|---|
| L001 First Junction | 1 | 5 | 2 | 40.0% |
| L002 Detour | 1 | 9 | 2 | 22.2% |
| L003 Crossroads | 1 | 17 | 2 | 11.8% |
| L004 Fair Share | 1 | 11 | 4 (all signals) | 36.4% |
| L005 Commuters and Buses | 2 | 113 | 2 | 1.8% |
| L006 Rush Hour | 2 | 273 | 2 | 0.7% |
| L007 Crisis | 3 | 1713 | 30 (2 minimal) | 1.8% |
Reading: L003 was added after the first version showed a 22% -> 2% cliff. Whether the ramp feels right still needs human playtests.

## Milestone acceptance
| Gate | Status | Evidence / gap |
|---|---|---|
| M1 vehicles move correctly, no overlapping conflicts, deterministic, terminates | Met (logic) | invariants + hash tests + step-limit/deadlock tests |
| M2 one intervention affects multiple vehicles | Met | L003 test: priority at A changes >= 3 vehicles incl. ones that never touch A |
| M2 player can understand consequence | Partly | UI shows step captions and wait reasons; **unverified with real players** |
| M2 no deadlocks / oscillation in test cases | Met | 0 deadlocks in 700 stress runs; no edge revisits |
| M3 seven levels, verified solutions, clear objectives | Met | validator + level tests |
| M3 some levels with alternative solutions | Met | all 7 levels have >= 2 minimal solutions |
| M3 testers voluntarily replay | **Not tested** | needs humans |
| M4 vertical slice (polish, audio, replay, save, Android stability) | Not started | prototype has replay-in-session + local save only |

## Recommended next steps
1. Playtest the prototype with 5+ people who have not seen it (GDD §17): note hesitation, predictions, voluntary restarts.
2. Godot/other engine spike on a mid-range Android device; decide port vs embed.
3. Deadlock puzzles are still unreachable (see KNOWN_ISSUES); a roundabout topology plus a fixing intervention would be needed.
