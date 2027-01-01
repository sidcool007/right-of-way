# SCREEN_DESIGN_SPEC - portrait-first strategy-game interface

Status: written **before** implementation (brief 9.12). Approval of Gameplay Planning and Intervention Configuration is a **self-review** against the acceptance checks below (no human reviewer was available); it is not a substitute for human judgement. All examples use real repository data (level L005 *Fair Share*, L001 *First Junction*, and the campaign in `docs/CAMPAIGN.md`). Mockup PNGs are produced from the implemented screens (`docs/mockups/`), so they cannot disagree with game rules; any illustrative element is labelled.

Tokens are in `docs/design-tokens.json` (single source of truth). `tests/design_tokens.test.js` verifies every contrast pair below and that the CSS and canvas art use these exact values. Contrast is recomputed by `node tools/contrast.mjs`.

## 1. Direction
A calm, precise **logic/strategy** interface: near-black navy foundation, clear surface layers, **one amber accent** for the primary action, selection and important highlights. Green and red appear only with an icon and a label. The **traffic board is the visual hero**: top-down orthographic, strongest contrast on roads, lanes, junctions, vehicles and direction. No photographs, no isometric gameplay, no glow, no glass, no decorative particles. Not a racing game, not a dashboard.

## 2. Design tokens (exact)
### 2.1 Colour
| Token | Value | Use |
|---|---|---|
| bg | `#0b1220` | page |
| surface1 | `#111a2e` | cards, strips |
| surface2 | `#1a2742` | raised: sheets, selected rows, inputs |
| line | `#2b3b5e` | decorative dividers only |
| lineStrong | `#6b80ad` | control borders, board road edge (needs 3:1) |
| text / text2 | `#eaf0fa` / `#a9b8d4` | primary / secondary text |
| accent / onAccent | `#ffb020` / `#1b1200` | primary action, selection, focus ring, priority |
| ok / bad | `#4be0a0` / `#ff7a7a` | success / failure, always with icon + text |
| boardGround / boardBlock | `#0f1c30` / `#172944` | board surround (subtle decoration only) |
| road / roadEdge / lanePaint / stopLine | `#3a4a66` / `#6b80ad` / `#e6edf8` / `#ffffff` | road surface, edge, markings |
Vehicle identity colours (by route group): Red `#ff6b6b`, Blue `#6d9cff`, Teal `#2dd4bf`, Violet `#a78bfa`, Pink `#f472b6`, Lime `#a3e635`, Sky `#7dd3fc`, Orange `#fb923c`. Ambulance: white `#ffffff` with red cross `#e5484d`.
### 2.2 Contrast (computed, WCAG 2.x)
| Pair | Ratio | Required |
|---|---|---|
| text on bg / surface1 / surface2 | 16.35 / 15.15 / 12.98 | 4.5 |
| text2 on bg / surface1 / surface2 | 9.36 / 8.67 / 7.43 | 4.5 |
| onAccent on accent | 10.13 | 4.5 |
| accent on bg / surface1 / surface2 | 10.24 / 9.48 / 8.13 | 4.5 |
| ok on surface1 / surface2 | 10.30 / 8.83 | 4.5 |
| bad on surface1 / surface2 | 6.87 / 5.89 | 4.5 |
| lineStrong on surface1 / bg | 4.39 / 4.74 | 3.0 (controls) |
| accent on road / boardGround | 4.88 / 9.34 | 3.0 (selection on board) |
| lanePaint, stopLine on road | 7.58, 8.93 | 3.0 |
| roadEdge on boardGround | 4.33 | 3.0 |
| each vehicle colour on road | 3.22 (Red) 3.34 (Blue) 4.80 (Teal) 3.28 (Violet) 3.37 (Pink) 5.92 (Lime) 5.36 (Sky) 3.95 (Orange) | 3.0 |
Known weakness: road vs boardGround is only 1.91:1; the road is carried by its 4.33:1 edge line and lane paint, not by fill contrast.
### 2.3 Type
One family, **Inter**, weights **500 and 700 only**, tabular numerals (`font-variant-numeric: tabular-nums`) on every counter, step number, budget and deadline (verified: `1111` and `0000` render equal width). Scale (px): 12 caption, 14 body-small, 16 body, 20 heading, 28 title, 32 display. Title caps only for action labels and the wordmark. Glyphs `→` and `≤` are not used (may be missing from the font subset): write "from CW to BN", "at most 7".
### 2.4 Space, radius, elevation, icons
Spacing scale 4 / 8 / 12 / 16 / 24 / 32 / 48 (8-point system with a 4 half-step). Radius 8 / 12 / 16. Elevation: **none**; layers are separated by surface colour and a 1 px `line` border; sheets sit on a 60 % scrim. Icons: one inline SVG sprite, 24 px grid, 2 px round stroke, no emoji, no text glyphs used as icons. Touch targets >= 44 x 44 CSS px.

## 3. Viewport assumptions and responsive rules
Primary 360 x 800 (minimum). Verified matrix 360x800, 375x812, 390x844, 412x915, 430x932; secondary landscape 667x375 and 844x390. Page padding 16; board width = viewport - 32 (max 480); board height follows the level's aspect (crop to the city, ratio 0.6-1.0). Vertical budget at 360 x 800 (CSS px): header 48 + gap 8 + goals strip 56 + gap 8 + board <= 328 + gap 8 + tray 56 + gap 8 + plan summary <= 88 + gap 8 + Run 56 = <= 672, leaving >= 128 px slack for the system inset and a taller goals strip. At widths >= 390 the tray keeps three columns; at 360 tray labels stay visible (no icon-only critical controls). In landscape the board is left, controls right (as today), sheets are centred dialogs. Page scroll is disabled during gameplay; only the plan list and sheets scroll. Orientation change preserves level and plan (state lives in memory and is not rebuilt).

## 4. Screens (hierarchy, content, states)
### 4.1 Home
1. Mark + wordmark `RIGHT OF WAY` (one line, 28 px, 700, letter-spacing 0.08em). 2. One sentence: "Change the rules at each junction, run the simulation and see why traffic moves or stalls." 3. Cropped live board (level 1, real engine, decorative; pauses under reduced motion). 4. **CONTINUE** (or PLAY) - amber, 56 px. 5. LEVELS (secondary). 6. HOW TO PLAY and SETTINGS (two half-width). 7. Progress summary line only when persisted progress exists: "3 of 12 levels completed". Primary action visible without scrolling at 360 x 800 (checked by test).
### 4.2 Campaign
Back, heading "Campaign". Chapters as in the data (`campaign.chapterName`), three levels each, **one-column list** (titles such as "Commuters and Buses" stay legible at 360). Row: number, title, state (Completed / Available / Locked), best result if persisted ("Best: 3 stars, 1 change"). Locked rows say why: "Locked: complete level 6 first." The continue level has `aria-current` and an amber left bar plus the word "Next". No winding path, no invented chapters/stars/rewards.
### 4.3 Level briefing (screen, not a sheet)
Back, "Level 7 - Fair Share". Premise (<= 45 words, from data). "Goals" as an exact checklist from the objectives (e.g. "Every vehicle reaches its destination", "Nobody waits more than 7 steps in a row"). "Bonus goals (stars)" listing the engine-evaluated tier objectives. "Your controls": names of available interventions and "You may apply up to 1 change." **START LEVEL** (amber). Goals and budget are visible without scrolling at 360 x 800.
### 4.4 Gameplay planning (highest priority)
Top row: back, "Level 7 - Fair Share", help. Goals strip (<= 2 lines) + budget pill "Changes 0 / 1" (tabular). Board. **Tray**: one button per legal intervention type of this level ("Priority", "Signal", "One-way"), icon + text label, >= 44 px, only types the level offers. **Plan summary**: "Plan (0 changes)" with an empty message, or one row per applied change ("Signal at junction A: 1-step phases, vertical roads first" + **Edit** + **Remove**, each >= 44 px). **RUN SIMULATION** (amber, 56 px). When a saved best plan exists for this level and differs from the current plan, a ghost button "Load my best plan" appears in the plan header (existing personal-best feature; it only loads a plan, it never runs it). A "Board as text" disclosure lists junctions, roads, vehicles with routes and legal interventions (non-visual representation).
### 4.5 Intervention configuration (bottom sheet from planning)
Title = canonical name + target ("Signal at junction A"). Small diagram of the target (junction with labelled arms; selected option highlighted). One sentence of effect. Options from the canonical definitions only (`INTERVENTION_DEFS`): Priority = one of the approaches; Signal = phase length 1-4 and which group is green first; One-way = two-way / one direction / the other. Selected option is a radio with a check icon. Inline reason when invalid (from `applyInterventions`). **Cancel** and **Apply** (>= 44 px); **Remove** only when editing an applied change. Apply is disabled until an option differs from the applied state and is legal.
### 4.6 Simulation
Board dominant. Compact plan line ("Plan: Signal at A, 1-step phases"). Step readout "Step 4 of 16" (the engine knows the total). Controls: Pause/Resume, Speed 1x/2x/4x, Step, Skip to result. Plan editing disabled (tray and Edit/Remove removed). Waiting = brake lights + pause badge; signal state = lamp position + colour; reduced motion = static frames and Step.
### 4.7 Result
Heading **SUCCESS** or **PLAN FAILED** with icon. Objective checklist (met / not met, icon + text + the measured value: "Longest single wait 7 (limit 7)"). Explanation grounded in the run: for failures the **first decisive failure** with vehicle, junction and step from the event trace ("Red car waited at A in steps 3-4: red signal"); for success the objectives satisfied. "Steps: 16. Changes: 1 of 1." "Bonus goals met: 2 of 2 (3 stars)". Buttons RETRY, LEVELS; **NEXT LEVEL** only if the next level is unlocked. No auto-advance, no percentages.
### 4.8 Progress
**Not implemented** (decision D7): the persisted data (best stars and changes per level) is already shown on Home and in the Campaign list. The mockup `docs/mockups/08-progress.png` is provided as a *rejected* design with only real data, labelled accordingly.
### 4.9 Tutorial (guided level 1)
A persistent banner (never a toast) names the exact control and target and has **Back**, **Next**, **Skip** (>= 44 px). Steps and completion conditions: (1) "Press RUN SIMULATION" - done when a run finishes; (2) "Press the Priority tool in the tray" - done when targeting starts; (3) "Tap junction C on the board" - done when the sheet opens for C; (4) "Choose From E or From W, then press Apply" - done when the plan holds priority at C from sE or sW; (5) "Press RUN SIMULATION" - done when the run succeeds. Unrelated taps never advance it. Under reduced motion there is no pulsing.

## 5. Components
Buttons (primary amber, secondary surface2 + lineStrong border, ghost), tool tile (tray), goal chip, budget pill, plan row, option row (radio), bottom sheet, banner (tutorial/notice), board, board text disclosure, level row, stat line, icon set (home, back, help, settings, play, pause, step, fast-forward, undo, trash, check, x, lock, priority, signal, one-way, flag, clock).

## 6. Interaction model (state diagram)
```
PLAN  --tap tool T (legal, budget left)-->  TARGETING(T)
TARGETING --Cancel / Escape / tap tool again--> PLAN          (plan unchanged)
TARGETING --tap legal target--> CONFIGURING(T, target, draft)  (board previews the draft)
CONFIGURING --Cancel / Escape / scrim--> PLAN                  (plan unchanged; draft discarded)
CONFIGURING --Apply (legal, changed)--> PLAN                   (plan += change; budget updates; announced)
CONFIGURING --Remove (editing only)--> PLAN                    (change removed; announced)
PLAN --Edit row / tap applied target--> CONFIGURING(existing)
PLAN --Remove row--> PLAN
PLAN --RUN--> RUNNING --Pause--> PAUSED --Resume--> RUNNING
RUNNING|PAUSED --Skip / end--> RESULT(success|failed)
RESULT --RETRY--> PLAN (plan kept)   --LEVELS--> CAMPAIGN   --NEXT (if unlocked)--> BRIEFING(next)
```
Rules: a partially configured change can never exist in the plan (drafts live only in the sheet); budget = remaining slots, shown as "Changes used / allowed"; when budget is 0 the tray buttons are disabled with the text "No changes left"; one target per intervention type (a second apply to the same target is an edit); while RUNNING/PAUSED the tray, Edit, Remove and board taps are disabled; Android Back and Escape: sheet > targeting > running (stop) > tutorial > screen > Home, deterministic and tested.

## 7. States
Loading: none (synchronous, offline); a static frame is drawn before fonts load. Empty: "No changes yet - choose a tool." Disabled: 0.5 opacity plus the reason in text. Selected: amber border + check icon + `aria-checked` / `aria-pressed`. Error: inline red text with icon and the engine's own message. Completed: check icon + "Completed" text, never colour alone.

## 8. Example (real data, L005 *Fair Share*)
Goals: "Every vehicle reaches its destination"; "Nobody waits more than 7 steps in a row". Bonus: "Everyone has arrived by step 16" (2 stars); "Bus 6 arrives by step 15" (3 stars). Controls: Signal at A, Priority at A; budget 1. Baseline fails with "Longest single wait 10 (limit 7)". Reference: Signal at A, 1-step phases, green first = the second group. Result: "SUCCESS - longest wait 7 (limit 7); last arrival step 16; bonus goals 2 of 2."

## 9. Accessibility annotations
Landmarks: `header`, `main`, `nav` (controls), dialogs `role=dialog aria-modal`. One `h1` per screen. Sheets trap focus, restore focus to the invoking control, close on Escape. Focus ring 3 px `accent` (9:1 on bg). Board is `role=img` with a full `aria-label` plus the text disclosure; every board action has a non-board equivalent (tray + list of targets). Announcements (`aria-live=polite`): tool armed, target chosen, applied/removed with remaining changes, run started, SUCCESS/PLAN FAILED with the first decisive failure. 200 % text scale: layout uses `min-height` and wraps; verified at 200 % zoom in the test matrix. Reduced motion stops pulses, confetti-like effects (none in this direction), arrival bursts, flashing lights and the Home animation.

## 10. Rejected mockup elements (not supported by the game)
Daily Puzzle (and its notification dot), Challenges, Achievements, Profile and Stats icons, bottom navigation with Daily/Challenges/Progress, Chapter art with a city photograph, "15 / 18" stars and "Chapter 1 Traffic Basics" (real chapter is "Foundations"), winding level path, "Level 6 - Rush Hour Priority" content (not a campaign level), Secondary/Mastery objective labels with invented thresholds, **Turn Rule** intervention, Priority options "North/South/East/West" (real options are the approach roads of each junction), the 4 intervention tray with Turn, "Better than target! 25% less waiting", 3 large stars with rays, Progress ring "30 %", "Levels 6 / 50", "Stars 15 / 150", "Challenges 1 / 10", "Skills Unlocked" including Roundabout, photographic vehicles on the briefing, tab bar on Progress, a Replay button on the result (RETRY returns to planning with the plan kept, which is the supported way to run again).

## Studio opening screen (added after the eight-screen set)
Nerd Fox Game Studio mark (original fox-with-glasses vector) and wordmark on the navy background, centred; a 44 px+ Skip control at the bottom. Shown once per launch (session flag `rowSplash`), holds 2.6 s (1.4 s and no animation under reduced motion), skipped by tap, Skip, Escape or Android Back, then Home. Capture: `docs/mockups/00-studio-splash.png`. The logo has a text alternative; the visible wordmark is the page's h1.

## Element classification (every screen element belongs to exactly one class)
| Class | Meaning | Elements |
|---|---|---|
| **Existing functionality** (preserved) | Was in the game before the redesign and is evaluated by the engine or stored by the app | Tool tray of legal interventions and budget; plan summary; Run, Pause/Resume, speed, Step, Skip; goal checklist and failure explanation; Retry, Levels, Next (only when unlocked); three-step hint ladder; personal best and "Load my best plan"; Continue; campaign lock/unlock including the three-failures unlock; Settings (sound, vibration, replay guided level, reset saved progress); How to play; About and privacy |
| **Approved enhancement** (implemented) | New behaviour or presentation that uses only real game data | Explicit target-selection state; bottom-sheet configuration with an accurate target diagram; preview of the draft on the board; Edit and Remove per plan row; inline rejection reasons; "Board as text"; per-star result lines (tiers come from level data); tutorial Back/Next/Skip; studio opening screen; per-level briefing screen; adaptive Android icon |
| **Visual-only concept** (must not be implemented) | Appeared in the supplied mockup but has no game behind it | Daily Puzzle and its dot, Challenges, Achievements, Profile and Stats icons, bottom navigation to those, city photograph behind chapters, currency and reward badges, invented star totals such as "15 / 18", "better than target" claims |
| **Deferred feature** (excluded from this release) | Possible later, needs a separate product decision | A 50-level campaign; a Progress screen (D7: the persisted data is already shown on Home and Campaign); daily/weekly infrastructure; accounts, cloud sync, leaderboards; sharing; ads and purchases; analytics; level editor; the four built but held-back levels (D5) |

## Measurable acceptance evidence for Planning and Configuration
| Criterion | How it is measured | Where the evidence is |
|---|---|---|
| Whole board visible, at least 220 px wide in portrait (150 px in landscape), inside the viewport | geometry assertion on `#map` at 7 viewports and 4 levels | `tools/e2e-web.cjs` section 11 |
| No overlapping regions, no page scroll during play | pairwise bounding-box overlap test; document scroll size | same |
| RUN SIMULATION fully on screen | bounding box inside viewport | same |
| Every control at least 44x44 CSS px | measured for every visible button, radio and summary on each screen | same, plus one check per screen |
| Configuration sheet inside the viewport, Apply and Cancel visible without scrolling | bounding boxes after opening the tallest sheet (signal) | same |
| Plan, preview, apply, cancel, edit, remove, budget, rejection | real taps through the UI | e2e sections 4 and 7 |
| State is not colour alone | selected = check mark plus amber outline plus `aria-checked`; pass/fail = icon plus word | e2e and axe |
| Screenshots at each required size | `tools/capture-evidence.cjs` writes Planning (level 12) and the signal sheet at 360x800, 375x812, 390x844, 412x915, 430x932, 667x375, 844x390 | `docs/evidence/viewports/` (14 images) |
| Approval | no independent reviewer exists: this spec and these measurements are a self-review and stay UNVERIFIED until a person signs them off | `INTERNAL_QUALITY_GATE_REPORT.md` section 6 |

## Authoritative screen and flow inventory (brief 9.3)
Every design artefact, implementation task and navigation destination comes from this list; nothing is added to match a mockup.

| Item | Kind | Implementation | Mockup / capture |
|---|---|---|---|
| Home | core screen | `#home` | `docs/mockups/01-home.png` |
| Campaign / level selection | core screen | `#campaign` | `02-campaign.png` |
| Level briefing | core screen | `#briefing` | `03-briefing.png` |
| Gameplay planning | core screen (highest priority) | `#app`, phase `plan` / `targeting` | `04-gameplay-planning.png`; `docs/evidence/viewports/*-planning-L12.png` |
| Simulation | core screen (same `#app`, phase `running`; plan editing disabled) | `#app`, `#playback` | `06-simulation-running.png` |
| Result | core screen | `#resultView` | `07-result-success.png`, `08-result-failed.png` |
| Intervention configuration | contextual panel (bottom sheet inside Gameplay planning) | `#cfg` | `05-intervention-configuration.png`; `docs/evidence/viewports/*-sheet-signal.png` |
| Pause | state inside Simulation, not a screen | `#pause` | shown by the control in `06` |
| Tutorial / how to play | audited: the guided first level is a five-step banner flow (`#banner`, Back/Next/Skip) and there is a dedicated How to play screen (`#help`) | specified and tested as a flow (e2e section 9), How to play is a dedicated screen | no separate mockup: banner states are documented in section "Tutorial" above; How to play is text |
| Settings | audited: a modal panel (`#settings`: sound, vibration, replay guided level, reset saved progress, About), not a screen | contextual panel | documented here, no standalone mockup |
| About and privacy | dedicated screen reached from Settings | `#about` | text only |
| Studio opening screen | approved enhancement, once per launch | `#splash` | `00-studio-splash.png` |
| How this game works (intro) | approved enhancement, once before Level 1 for players with no progress; reopenable from How to play | `#intro` | `docs/mockups/00b-intro.png` |
| Progress | conditional; **omitted** (D7): the persisted data (best stars and changes) is already shown on Home and Campaign and no separate destination is approved | none | none (a concept mockup, if ever requested, must be labelled `NON-SHIPPING CONCEPT — NOT IN APPROVED SCOPE`) |

## First-time comprehension (0.18.0, decision D12)
Briefing order: Your mission, What is going wrong, To win, What you can change, Optional stars. Game screen: goal sentence chip, deadline chips, budget chip "Changes used n / b". Tutorial stages are labelled "Tutorial n of 5"; "step" always means game time. The intro is four panels (flag, crossing, priority, run) that fit 360x800 without scrolling.
