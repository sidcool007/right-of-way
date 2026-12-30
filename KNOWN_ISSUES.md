# Known issues and limitations (Milestone 1)

- No UI/engine/Android build exists; nothing here has been run on a device.
- Crossing an intersection takes one step, so a conflict only exists between movements committed in the same step.
  Real "occupancy" time inside a junction is not modelled.
- Capacity uses start-of-step occupancy, so a full edge frees space one step after its head departs (can make
  cyclic queues deadlock sooner than intuition suggests; that is the documented rule, not a bug).
- Routes are planned once before step 1. No mid-run rerouting or oscillation handling is needed yet (and is not tested).
- Only `one_way` and `priority` interventions exist. Timing/restriction/routing interventions, pedestrians,
  crossings and per-category road restrictions are not implemented (out of Milestone 1).
- "Undo before run" and "preview before commit" are UI concerns; the core only validates a full intervention list.
- Solution search is exhaustive up to the budget and will not scale to large levels/budgets.
- Star thresholds in L001 are authored but not playtested. L001 has only two valid solutions (sN, sS).
- Replay stores the full event stream; compaction is not done.
