# Level audit of the seven shipped levels (Phase 3, task 4.2)

Generated with `node tools/audit-levels.mjs --md` (below) and then interpreted. The audit uses **only the complete legal intervention space**; the reference
solutions are not consulted. Blind-guess odds are a diagnostic of search-space shape, **not** player difficulty (see `docs/TEST_REPORT.md`).
Regression: `tests/level_audit.test.js` fails if any property below regresses.

## Generated data
| Level | Budget | Legal sets | Winning | Blind odds | Minimal solutions (distinct) | New mechanic(s) | 3★ sets | Clones | Trivial 0-change win |
|---|---|---|---|---|---|---|---|---|---|
| L001 First Junction | 1 | 5 | 2 | 40.0% | 2 (2) | priority | 2 | 0 | no |
| L002 Detour | 1 | 9 | 2 | 22.2% | 2 (2) | one_way | 1 | 0 | no |
| L003 Crossroads | 1 | 17 | 2 | 11.8% | 2 (2) | - | 2 | 0 | no |
| L004 Fair Share | 1 | 13 | 4 | 30.8% | 4 (4) | signal | 2 | 0 | no |
| L005 Commuters and Buses | 2 | 113 | 2 | 1.8% | 2 (2) | - | 1 | 0 | no |
| L006 Rush Hour | 2 | 273 | 2 | 0.7% | 2 (2) | - | 1 | 0 | no |
| L007 Crisis | 3 | 1713 | 30 | 1.8% | 2 (2) | emergency-rule | 2 | 0 | no |

Minimal solutions and threshold slack:

**L001 First Junction**
- priority C←sE
- priority C←sW
- threshold V1≤5: best achievable 5 (slack 0)
- threshold V4≤5: best achievable 5 (slack 0)
- threshold V2≤6: best achievable 5 (slack 1)
- threshold V3≤6: best achievable 5 (slack 1)

**L002 Detour**
- one-way AB ba
- one-way AC ab
- threshold done≤16: best achievable 12 (slack 4)

**L003 Crossroads**
- priority B←AB
- priority B←BD
- threshold V1≤7: best achievable 7 (slack 0)

**L004 Fair Share**
- signal A (1/0)
- signal A (1/1)
- signal A (2/0)
- signal A (2/1)
- threshold wait≤7: best achievable 7 (slack 0)

**L005 Commuters and Buses**
- priority A←tAW + priority B←AB
- priority A←tAW + priority D←CD
- threshold P1≤6: best achievable 5 (slack 1)
- threshold P2≤7: best achievable 7 (slack 0)

**L006 Rush Hour**
- one-way AB ba + priority D←CD
- one-way AC ab + priority B←AB
- threshold done≤11: best achievable 11 (slack 0)

**L007 Crisis**
- one-way AB ab + priority A←tAW
- one-way BD ab + priority A←tAW
- threshold EM≤7: best achievable 7 (slack 0)
- threshold done≤10: best achievable 10 (slack 0)

## What the audit established
1. **No trivial, duplicate or clone solutions.** No level is won with zero changes; every level has >= 2 *distinct* minimal solutions (different event streams); no two minimal solutions are behavioural clones.
2. **Thresholds are tight, not permissive.** Every deadline objective is met exactly by the optimum (slack 0) except where a second valid solution is deliberately admitted: L001 buses (slack 1: allows the bus to wait one step), L002 `done<=16` (slack 4: admits the slower "close AB" solution that finishes at 16 while the best, "close AC", finishes at 12), L005 `P1<=6` (slack 1).
3. **Dominated sets.** L007 has 30 winning sets but only 2 minimal: the other 28 are supersets that add a harmless third change. This is expected under a "budget" rule and is already rewarded correctly by tier 2 (`interventions_at_most 2`).
4. **Search is complete for every level** (`search complete`), so the solution lists above are exhaustive, not sampled.

## Defects and gaps found
| # | Finding | Severity | Resolution (planned) |
|---|---|---|---|
| A1 | **Emergency rule is used in L007 without being taught** (first appearance of an emergency vehicle). The rule is now stated in L007's briefing, but the plan requires "taught and practised before a hard puzzle". | High | Phase 3 campaign: add an emergency-vehicle introduction level in Chapter 1-2 and a practice level before L007 |
| A2 | **Combinatorial cliff at L004 -> L005**: solution depth 1 -> 2, legal sets 13 -> 113, blind odds ~31% -> 1.8%, and a *new kind of reasoning* (a change at one junction shifts arrivals at the next). L005 uses only mechanics already taught (priority), so it is conceptually a combination, but nothing practises the two-change/ripple idea first. | Medium (design) | Insert a bridge level between L004 and L005 with budget 2 where the second change is the visible consequence of the first; keep L005 as the "ripple" exam. Confirm with the human playtest, not odds alone |
| A3 | **L005 -> L006 -> L007 all sit at 0.7-1.8% blind odds**: fine as a plateau *if* each introduces one idea (L006: reroute+priority interaction; L007: three changes + emergency rule). L007 introduces two ideas at once (emergency rule + budget 3). | Medium | Split via A1 |
| A4 | L004's solution set is all signals with period 1-2; periods 3-4 never win. That is a sound lesson ("short phases are fair") but means period 3-4 are never *needed* in the campaign yet. | Low | Phase 3 campaign: add a level where a long phase is the answer (platooning) so all signal parameters matter |
| A5 | Hints: all seven reference a mechanic rather than the answer. L005's hint mentions "vehicle chips" (UI detail). Hint *ladders* (escalating hints) do not exist yet. | Medium | Phase 3: hint ladder per level |
| A6 | Board readability per level was **not** assessed here (needs the Phase 4 visual review). | - | Phase 4 |

## Chapter 1 implication (input to the campaign build)
Foundations (levels 1-10) should read: priority -> one-way -> priority at a chosen junction -> **emergency rule** -> signal -> two-change bridge -> ripple exam -> reroute+priority -> signal period/platooning -> chapter exam. The seven shipped levels cover 1,2,3,5(signal),L005,L006 and L007 of that arc; three new levels (emergency intro, two-change bridge, platooning) are the evidence-backed gaps. **Status: audit done; campaign levels not yet built.**
