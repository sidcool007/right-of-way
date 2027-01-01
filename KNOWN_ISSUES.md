# Known issues and limitations

## Evidence gaps (most important)
- **No human has played this.** The product thesis (rule-changing is more enjoyable than moving cars) is untested.
  Difficulty numbers in docs/TEST_REPORT.md are blind-guess odds, not player data. Star thresholds are authored, not tuned.
- PWA installability was checked only in headless Chromium (service worker + offline), not on a real Android device; no public host has been set up.
- **The APK has never been executed** (no emulator/device here). Build audit + static tests only; see docs/ANDROID.md. Debug-signed, v2-only signature, legacy icon, no AAB for Play, placeholder application id `app.rightofway.game`.
- No Android build, device profiling, audio, tutorial, accessibility audit with real assistive tech, or analytics.
- Engine not chosen (Godot spike outstanding); the core is JavaScript and would need porting.

## Simulation model
- Crossing an intersection takes one step; conflicts exist only between movements committed in the same step.
- Capacity uses start-of-step occupancy: a full road frees space one step after its head departs.
- Routes are planned once before step 1 (least total duration, lexicographic tie-break); no congestion-aware rerouting.
  Tests show no edge is ever revisited (no oscillation), but rerouting itself is not implemented.
- **Deadlocks cannot arise from planned routes on the 2x2 grid** (symmetric costs + consistent tie-break make a 4-cycle of
  routes impossible; 400 random stress runs and 6,000 search levels found none). The detector is verified only on a
  constructed one-way ring, so no shipped level teaches deadlock. A roundabout level would need a new intervention.
- Interventions: `one_way`, `priority`, `signal` (fixed-time, two groups, no lost/clearance time). Because conflicts are already resolved
  dynamically at zero cost, a signal can only hold traffic back: it helps only against starvation or by reshaping downstream arrivals,
  so it is a fairness tool, not a throughput tool. Restriction, routing interventions, pedestrians, crossings and
  road-category restrictions are not implemented.
- Interventions: each type+target may be edited once; "undo/preview" live in the UI, the core validates complete lists.

## Content
- L005 reports 30 solutions because supersets of a 2-change solution also pass; only 2 are minimal.
- L004 traffic was found by seeded search, so its scenario text is thematic rather than a designed story.
- Solution search is exhaustive and will not scale beyond small budgets/levels.

## Prototype UI
- The map can shrink to 220px when a tall rule panel (signal) is open on a short phone (<=640px high); tested for legibility by screenshot only, not by people with real fingers.
- System font-size scaling (accessibility) was not tested: layout uses fixed px text, so very large system fonts inside the Android WebView may wrap or crowd the rule panel (it scrolls, the buttons stay reachable).
- Touch behaviour is verified with emulated touch in Chromium (taps, hit areas), not on a physical screen; gesture feel, haptic strength and sound loudness are unverified.
- Audio is synthesised and was only checked for "does not throw" in headless Chromium; loudness/taste/mixing have never been heard by a person.
- Colour-blind simulation and screen-reader (TalkBack) runs were not performed; accessibility is by construction (shapes + labels, list alternative, aria), not by test with assistive tech.
- Layouts checked in headless Chromium at 320x568, 360x740, 390x844, 768x1024, 844x390 and 1280x720; no real low-end device or browser other than Chromium.
- Replay stores the full event stream (no compaction); no in-app replay export/share.
- A level cannot be shared/linked; progress is per-browser localStorage (schema v3; v1 and v2 saves migrate deterministically and idempotently; unreadable saves are kept under `rowProgressBackup` and the player is told; tested in `tools/persistence-check.cjs`).
