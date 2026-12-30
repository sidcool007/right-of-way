# Changelog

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
