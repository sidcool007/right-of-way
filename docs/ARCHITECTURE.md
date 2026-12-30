# RIGHT OF WAY - architecture, assumptions, risks and plan (GDD §20 pre-implementation report)

## Repository state at start
Empty repository (README only). No existing code, engine or tests; nothing was overwritten.
The GDD is stored at `docs/GDD.md`. (Cricket Tactix is a separate repository and is unaffected.)

## Technical assumptions
1. **Engine not chosen.** GDD §16 requires a rendering/input spike on target devices first. Godot 4 is a candidate;
   it was not available in the build environment, so it could not be spiked here.
2. **The core is plain JavaScript (ES modules, zero dependencies)** because it is testable in this environment
   and keeps logic free of any engine. Level data is JSON. If Godot/GDScript (or another engine) is chosen, the core
   must be ported or embedded; the JSON levels, the event schema and the test vectors (event hashes) are the
   porting contract. This is the main architectural risk (see below) and an open decision.
3. Presentation will consume the `events` array; it never feeds back into the simulation.

## Modules (GDD §16 mapping)
| GDD module | File |
|---|---|
| RoadGraph, RoadSegment, Intersection, ConflictZone | `src/core/roadGraph.js` (+ level data) |
| InterventionDefinition, RuleEngine | `src/core/rules.js` |
| RoutePlanner | `src/core/routePlanner.js` |
| Vehicle, VehicleStateMachine, SimulationEngine, PriorityResolver, DeadlockDetector | `src/core/simulation.js` |
| ObjectiveEvaluator, ScoreManager | `src/core/objectives.js` |
| LevelDefinition, LevelValidator | `data/levels/*.json`, `src/core/validator.js` |
| ReplayRecorder / verification | `src/core/replay.js` |
| (test support) state-integrity checker | `src/core/invariants.js` |
| ReplayPlayer, CampaignManager, SaveManager, UIController | not started (Milestone 4) |

## Step pipeline and rules (as implemented)
See header comment of `src/core/simulation.js`. Priority order: safety (permissions, capacity, conflicts) first, then
explicit priority intervention > vehicle priorityClass (emergency 2, bus 1, car/heavy 0) > longer current wait > vehicle id.
Movements sharing an outgoing edge at an intersection conflict implicitly (merge).

## Design ambiguities decided (please confirm or overrule)
1. **Intervention slots:** each intervention costs one slot; a given type+target may be edited once (no stacking).
2. **Explicit priority beats emergency class** (per the §8.4 order). A level can therefore make an ambulance wait; L001 uses this on purpose.
3. **Vehicle `priorityClass`** defaults come from type (`VEHICLE_TYPES`); a level may override per vehicle.
4. **Stars:** 1 = all primary; 2 = also all tier-2 secondaries; 3 = also all tier-3 secondaries; 0 if any primary fails.
5. **Routing cost** = total travel duration; planned once before step 1.
6. **Crossing time** = one step (see KNOWN_ISSUES).

## Risks
- Engine/language split (core in JS vs. a game engine) - decide before Milestone 4; do the spike early.
- Puzzle quality is unproven: L001 is a mechanics demonstration, not evidence of fun (acceptance needs playtests).
- One-step crossing may make conflicts too forgiving for richer levels; may need a multi-step occupancy model.
- Solution search cost grows combinatorially with budget and targets.

## Test plan
Unit: routing, tie-break, interventions, objectives/scoring, validator. Integration: priority resolution, capacity,
no-route, deadlock, step limit, spawn timing, starvation, replay round-trip/tamper. Stress: 300 seeded random junction
scenarios checking determinism and invariants (no conflicting movements, capacity, single location, no moves after arrival).
Tests were mutation-checked (disabling the conflict check or capacity check makes tests fail).
Next: multi-intersection levels (Milestone 2), timing intervention, route-oscillation tests, pedestrian conflicts.

## Milestone status
- **Milestone 1** (one intersection, four vehicles, one priority system, one intervention): implemented and tested at the
  logic level. Acceptance: vehicles move correctly (tests), no overlapping conflict movements (invariant checked on 300+ runs),
  identical inputs identical outcomes (hash equality), terminates reliably (step-limit and deadlock tests). No visual evidence exists.
- Milestones 2-4: not started.
