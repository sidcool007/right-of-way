# Canonical gameplay rules

This is the single authoritative description of how the simulation behaves. The code constants live in `src/core/ruleset.js`; `tests/rules_doc.test.js`
fails if the machine-checked markers below disagree with that file. Tutorials, hints, level text and tests must conform to this document.
If a rule here changes: bump `RULES.version`, update this file, the affected level data/tests/tutorial text, and note it in `CHANGELOG.md`.

<!-- rules:version 1.1.0 -->
**Ruleset version:** 1.1.0 (`RULES.version`). Replays record it and are refused by any other version (section 13).

## 1. World model
- The map is a directed graph built from level data only. A **road segment** joins two nodes and yields two directed edges (`<id>:ab`, `<id>:ba`).
- Each edge has an integer **travel duration** (steps, >= 1) and an integer **capacity** (vehicles on the edge at once, >= 1).
- Nodes are **terminals** (vehicles start and end here; never pass-through) or **intersections**.
- An intersection declares explicit **movements** (entry segment -> exit segment) and which movement pairs **conflict**. Only declared movements are legal; U-turns are not declared, so they do not exist.
- `layout` coordinates are presentation only and never influence results.

## 2. Vehicles
<!-- rules:vehicle car 0 --><!-- rules:vehicle bus 1 --><!-- rules:vehicle emergency 2 --><!-- rules:vehicle heavy 0 -->
| Type | priorityClass | Notes |
|---|---|---|
| car | 0 | |
| bus | 1 | beats cars/trucks at a conflict by default |
| emergency (ambulance) | 2 | protected, see section 3 |
| heavy (truck) | 0 | same rank as a car |

- A vehicle has a fixed origin terminal, destination terminal and `spawnStep` (default 1). At its spawn step it joins its origin's queue (first come first served; same-step ties by id).
- Lifecycle: `PENDING -> WAITING -> (MOVING | BLOCKED) -> ARRIVED`, or `FAILED` (no legal route). Illegal transitions throw. A vehicle is on at most one road at a time and moves at most once per step.
- **Despawn:** a vehicle is removed from its road in the step it arrives at its destination. A vehicle at the head of its last road with its travel time complete arrives that step.

## 3. Priority and emergency protection
When several vehicles request conflicting movements at one junction in the same step, safety is checked first (legal movement, road permission, signal, free capacity, no conflict with an already accepted movement). Among requests that pass, they are ranked, and accepted greedily in this order:
<!-- rules:priority emergency vehicle | explicit priority intervention | vehicle priorityClass | longer current wait | vehicle id -->
1. **emergency vehicle**
2. **explicit priority intervention** (the approach the player chose at that junction)
3. **vehicle priorityClass** (higher wins)
4. **longer current wait** (consecutive steps waiting)
5. **vehicle id** (lexicographic; final deterministic tie-break)

**Emergency protection (policy):**
<!-- rules:emergency beatsExplicitPriority=true ignoresSignals=true -->
- An emergency vehicle wins every conflict against a non-emergency vehicle, **even against an explicit priority the player set**. Priority can only reorder ordinary traffic. Among several emergency vehicles, rule 2 onward applies.
- An emergency vehicle **ignores signal phases** (it never waits for red).
- It is **not** exempt from physics: it still waits for a free road (capacity), a conflicting movement of another emergency vehicle, and queue order (roads are first-in-first-out; it cannot overtake). Clearing the road ahead of an ambulance is the player's job (reroute traffic).
- Movements that share an exit road at an intersection conflict implicitly (merge).
- Crossing a junction takes one step; two conflicting movements can never be committed in the same step.

## 4. Step pipeline (fixed order)
1 advance step - 2 travel timers and spawns - 3 collect eligible vehicles (heads of roads with travel complete, heads of origin queues) - 4 intended movements - 5 permissions, signal, capacity - 6 conflicts - 7 rank by section 3 - 8 deterministic tie-break - 9 reserve capacity - 10 commit all accepted moves atomically - 11 waiting/delay counters - 12 arrivals - 13 terminal checks (completed / deadlock / step limit) - 14 record events.
Junctions are processed in sorted id order, roads in sorted id order, vehicles in the ranking above. No wall-clock time, frame rate or randomness is read.

## 5. Routing
- **Static routes:** each vehicle's route is computed **once, before step 1**, after the player's interventions are applied. There is no re-routing during a run (intentional abstraction; dynamic re-routing may become a future mechanic and would be a new ruleset version).
- Cost = sum of edge travel durations (not distance, not congestion). Only legal movements chain; terminals are never pass-through.
- **Ties:** the route whose sequence of directed-edge ids is lexicographically smallest wins. Vehicles never revisit an edge (tested).
- No legal route -> the vehicle is `FAILED` at step 0 with reason `no_route`, and the run continues for the others.

## 6. One-way
- A one-way intervention keeps exactly one direction of a two-way road. It applies to routing **and** movement. It can only be applied to a road that is still two-way; a target may be changed at most once per intervention type.
- Traffic that relied on the closed direction re-routes; if no route remains, that vehicle fails with `no_route`.

## 7. Signals
<!-- rules:signal periods=1,2,3,4 first=0,1 -->
- A junction with `signalGroups` can be given a fixed-time signal: two groups of approach roads alternate. Parameters: `period` in {1,2,3,4} steps per phase; `first` in {0,1} = which group is green during steps 1..period.
- Group `g` is green at step `s` iff `g == (floor((s-1)/period) + first) mod 2`. An approach in no group is never held. Vehicles entering from an origin terminal are never signalled.
- Red denies the movement (wait reason `red`) even if the junction is empty. Emergency vehicles ignore red (section 3).
- Waiting for red is **temporary waiting**, never a deadlock.

## 8. Stop line, occupancy, exit, queues
- Capacity counts every vehicle on a directed edge (moving or queued). A move onto an edge is allowed if `occupancy at the start of the step + reservations made this step < capacity`. A vehicle leaving frees space **next** step.
- There is no overflow: a vehicle that cannot enter waits at the stop line (wait reason `capacity`). Origin queues are unbounded.
- Roads are FIFO: only the head vehicle can request to move.

## 9. Interventions and budget
- Types: `one_way`, `priority`, `signal`. Each level lists which are available, on which targets, and the **budget** (maximum number of changes). Each costs one slot; a type+target may be set once. Invalid sets are rejected whole, with explanations, before any simulation.
- Changes are applied before the run, last for the whole run, and can be undone/reset before running.

## 10. Objectives and scoring
- Primary objectives are mandatory: failing any gives 0 stars. Types: `all_arrive`, `completes_by`, `vehicle_arrives_by`, `max_total_delay`, `max_wait`, `interventions_at_most`, `no_deadlock`.
- Secondary objectives carry a `tier` (2 or 3). 1 star = all primary; 2 stars = also every tier-2 objective; 3 stars = also every tier-3 objective. A tier with no objectives cannot be earned. Any valid solution is accepted; scoring never compares against the reference solution.
- Objectives are evaluated once, on the final result of the run.

## 11. Deadlock, starvation, failure
- **Deadlock:** a step in which nothing was committed, nobody arrived, no vehicle is travelling, no vehicle is held by a red signal and no spawn is pending, while vehicles remain. Outcome `deadlock`, run stops.
- **Step limit:** the level's `maxSteps` (default `RULES.defaultMaxSteps`); outcome `step_limit`. A search or run that hits a limit is reported as such, never as "impossible".
- **Starvation:** if a level sets `starvationLimit`, a `starvation` event is recorded when a vehicle's consecutive wait exceeds it. It does not stop the run.
- **Failure:** a vehicle with no legal route is `FAILED`; `all_arrive` then fails.
- Deadlocks cannot arise from planned routes on a symmetric-cost grid (see KNOWN_ISSUES); the detector is verified on a constructed ring.

## 12. Level validity
A level ships only if:
1. it passes the strict versioned schema (`src/core/schema.js`: required fields, types, ranges, enums, **no unknown fields**) and semantic checks (graph references, signal groups, intervention legality, objective ranges, every destination reachable) - each problem is reported as `{path, value, message}`;
2. its reference solution is a legal intervention set that satisfies the primary objectives;
3. the baseline (no changes) does **not** satisfy them (no trivial solution);
4. an exhaustive search over the canonical legal intervention space (`INTERVENTION_DEFS[*].enumerate`, derived from this document's constants) finds at least one winning set. The search reports `complete` (every set <= budget evaluated; an empty result is then a **proof** of unsolvability) or `budget_exhausted` (inconclusive: never reported as unsolvable).
`npm run validate:levels` enforces all of this.

## 13. Determinism and replay
- Same level + same interventions + same ruleset version => identical events (compared by FNV-1a hash of the canonical event list).
- A replay stores: format version, ruleset version, level id and fingerprint, interventions, outcome, steps, hash, events. Verification refuses: other format, other ruleset version, changed level data, edited events, or an event stream that does not re-simulate to the same hash.

## 14. Intentional abstractions (not real traffic)
Discrete steps - one-step junction crossing - FIFO roads without overtaking - static routing - signals without clearance time - emergency vehicles that ignore signals but obey collisions - no pedestrians, turn lanes, speeds or acceleration. These keep every outcome explainable to the player.
