# Scoring and mastery (exact rules, as implemented)

- **Completion (1 star):** every primary objective of the level holds on the final result of the run. Any other outcome = 0 stars regardless of anything else (no compensation).
- **Efficiency (2 stars):** completion **and** every objective tagged tier 2 holds.
- **Mastery (3 stars):** completion, all tier-2 **and** all tier-3 objectives hold. A tier with no objectives cannot be earned (validator rejects such levels).
- Stars are independent of *which* solution was used. The reference solution is never compared against; any intervention set that satisfies the objectives scores identically.
- Objective types and exact meaning: `all_arrive`; `completes_by N` (last arrival step <= N and everyone arrived); `vehicle_arrives_by V,N`; `max_total_delay N` (sum over vehicles of steps spent not travelling <= N); `max_wait N` (longest unbroken wait of any vehicle <= N); `interventions_at_most N`; `no_deadlock`.
- **Personal best (per level, stored locally):** highest stars; ties broken by fewer changes. A replay of the same level can only improve it. Missing criteria are explained after each run (the failed objective is listed with its measured value).
- **Minimum-intervention score:** the mastery tier usually includes `interventions_at_most`/`max_total_delay`; the level record lists the minimal count found by exhaustive search.
- **Not yet implemented (Phase 6):** best-replay storage and side-by-side replay comparison, optional advanced challenges, daily puzzle.
- Rules for progression: solving a level unlocks the next; three failed attempts on a level also unlock the next (nobody is hard-blocked); stars never gate progression.
