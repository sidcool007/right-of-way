# Vertical slice record (revised brief 8.2)

**Selected level:** L016 City Exam (campaign position 12).
**Why this level.** The brief asks for the level that exercises the most already-supported core mechanics without a new one. L016 offers all three intervention types (one-way, priority, signal) with a budget of 3 on the largest board (six junctions, nine vehicles) and introduces nothing (`docs/MECHANIC_MATRIX.md`). Its search completes (7,807 legal sets, 76 winning, 4 minimal).
**Limitation found while writing this record.** The reference solution needs only two one-way changes. Signal and Priority are therefore exercised in the journey through configuration, preview, cancel and a keyboard-applied Priority, not through the reference plan. No existing level needs all three tools in its solution; per the brief this is documented, not fixed by inventing a level.
**Order deviation.** The campaign was built before this gate; see D9.

## Required flow items and the evidence for each
All evidence is the automated journey in `tools/e2e-web.cjs` section 12a unless another source is named. Command: `NODE_PATH=$(npm root -g) node tools/e2e-web.cjs` (serves the page from a local http origin, D11).

| Brief item | Check (name in the suite output) |
|---|---|
| Level selection / entry | "Home offers CONTINUE into the right level"; "selecting the level in the Campaign opens its briefing" |
| Briefing | "briefing shows the exact budget and all three interventions" |
| Gameplay board, legal tools only | "the tray offers exactly the three legal tools" |
| Intervention selection, configuration | partial configuration cannot be applied or run |
| Preview | "a complete choice previews on the board without touching the plan" |
| Cancel | "Cancel leaves the plan unchanged" |
| Apply | "the two reference one-way changes are applied, appear in the plan, and 2 of 3 budget is shown" |
| Undo | "undo (Remove) restores the budget immediately"; "the removed change is re-applied through the same flow" |
| Simulation, pause | "Pause preserves the exact simulation state" |
| Success result | "the reference plan succeeds with 3 stars" |
| Failure result | "an empty plan fails with the first decisive failure and a hint" |
| Retry | "Retry returns to planning with editing enabled" |
| Save / reload | "the best result survives a reload"; "after reload the saved best plan can be loaded"; "loading restores both saved changes" (and `tools/persistence-check.cjs`, 46 checks) |
| Keyboard | "a Priority change is added with the keyboard alone, fills the budget to 3 of 3, and focus returns into the plan or tray" |
| Text / screen-reader representation | "the text representation lists vehicles, legal interventions with the budget, and the plan" (no real screen reader was run: NOT VERIFIED) |
| Portrait 360 x 800 | "no page scroll at 360x800 and no console errors in the whole journey"; layout matrix at 5 portrait and 2 landscape sizes; screenshots in `docs/evidence/viewports/` |
| UI cannot create an engine-rejected intervention | options come from the shared definitions (`def.enumerate`, `RULES.signal.*`); Apply re-validates with the engine; `tests/interventions.test.js` |

## Pass condition review
- Applicable P0 rules: replay, schema, signal-group, enumeration, conflict matrix and level-text checks all pass (`docs/TEST_REPORT.md`).
- Known crash, data loss, desynchronisation, illegal intervention, critical layout defect: none known.
- Journey reproducible: yes, three consecutive full runs of the suite passed (449 of 449).
- Scoring: the applicable categories are scored in `INTERNAL_QUALITY_GATE_REPORT.md`. None is a confirmed 9.0 because reviewer sign-off does not exist; some are below 9.0 for the reasons given there.
- **Not part of this gate and not verified:** Android device stability, screen reader, player behaviour.
