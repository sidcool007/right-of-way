# Level audit of the sixteen built levels (twelve are in the shipped campaign; see docs/CAMPAIGN.md) (Phase 3, task 4.2)

Generated with `node tools/audit-levels.mjs --md` (below) and then interpreted. The audit uses **only the complete legal intervention space**; the reference
solutions are not consulted. Blind-guess odds are a diagnostic of search-space shape, **not** player difficulty. Regression: `tests/level_audit.test.js`.

## Generated data
| Level | Budget | Legal sets | Winning | Blind odds | Minimal solutions (distinct) | New mechanic(s) | 3★ sets | Clones | Trivial 0-change win |
|---|---|---|---|---|---|---|---|---|---|
| L001 First Junction | 1 | 5 | 2 | 40.0% | 2 (2) | priority | 2 | 0 | no |
| L002 Detour | 1 | 9 | 2 | 22.2% | 2 (2) | one_way | 1 | 0 | no |
| L003 Crossroads | 1 | 17 | 2 | 11.8% | 2 (2) | - | 2 | 0 | no |
| L004 Sirens | 1 | 9 | 2 | 22.2% | 2 (2) | emergency-rule | 2 | 0 | no |
| L005 Fair Share | 1 | 13 | 4 | 30.8% | 4 (4) | signal | 2 | 0 | no |
| L006 Long Green | 1 | 33 | 2 | 6.1% | 2 (2) | - | 1 | 0 | no |
| L007 Two Steps | 2 | 113 | 2 | 1.8% | 2 (2) | - | 1 | 0 | no |
| L008 Commuters and Buses | 2 | 113 | 2 | 1.8% | 2 (2) | - | 1 | 0 | no |
| L009 Rush Hour | 2 | 273 | 2 | 0.7% | 2 (2) | - | 1 | 0 | no |
| L010 Crisis | 3 | 1713 | 30 | 1.8% | 2 (2) | - | 2 | 0 | no |
| L011 Wide Map | 1 | 25 | 2 | 8.0% | 2 (2) | - | 1 | 0 | no |
| L012 Two Routes | 1 | 15 | 2 | 13.3% | 2 (2) | - | 2 | 0 | no |
| L013 Domino | 2 | 265 | 2 | 0.8% | 2 (2) | - | 1 | 0 | no |
| L014 Green Wave | 2 | 417 | 4 | 1.0% | 4 (4) | - | 1 | 0 | no |
| L015 Cross-Town Run | 2 | 435 | 3 | 0.7% | 3 (3) | - | 1 | 0 | no |
| L016 City Exam | 3 | 5325 | 76 | 1.4% | 4 (4) | - | 15 | 0 | no |

Minimal solutions and threshold slack:

**L001 First Junction**
- priority C←sE
- priority C←sW
- threshold V1≤5: best achievable 5 (slack 0)
- threshold V4≤5: best achievable 5 (slack 0)
- threshold V2≤6: best achievable 6 (slack 0)
- threshold V3≤6: best achievable 6 (slack 0)

**L002 Detour**
- one-way AB ba
- one-way AC ab
- threshold done≤16: best achievable 12 (slack 4)

**L003 Crossroads**
- priority B←AB
- priority B←BD
- threshold V1≤7: best achievable 7 (slack 0)

**L004 Sirens**
- one-way AB ab
- one-way BD ab
- threshold V1≤9: best achievable 9 (slack 0)

**L005 Fair Share**
- signal A (1/0)
- signal A (1/1)
- signal A (2/0)
- signal A (2/1)
- threshold wait≤7: best achievable 7 (slack 0)

**L006 Long Green**
- signal D (3/0)
- signal D (4/0)
- threshold done≤8: best achievable 8 (slack 0)

**L007 Two Steps**
- priority A←tAN + priority D←tDE
- priority B←BD + priority D←tDE
- threshold done≤8: best achievable 8 (slack 0)

**L008 Commuters and Buses**
- priority A←tAW + priority B←AB
- priority A←tAW + priority D←CD
- threshold P1≤6: best achievable 5 (slack 1)
- threshold P2≤7: best achievable 7 (slack 0)

**L009 Rush Hour**
- one-way AB ba + priority D←CD
- one-way AC ab + priority B←AB
- threshold done≤11: best achievable 11 (slack 0)

**L010 Crisis**
- one-way AB ab + priority A←tAW
- one-way BD ab + priority A←tAW
- threshold EM≤7: best achievable 7 (slack 0)
- threshold done≤10: best achievable 10 (slack 0)

**L011 Wide Map**
- priority A←AB
- priority D←DE
- threshold done≤9: best achievable 9 (slack 0)

**L012 Two Routes**
- one-way AB ab
- one-way BE ab
- threshold done≤7: best achievable 7 (slack 0)

**L013 Domino**
- priority B←BC + priority C←CF
- priority C←CF + priority D←tDW
- threshold done≤9: best achievable 9 (slack 0)

**L014 Green Wave**
- signal B (3/0) + signal F (1/0)
- signal B (3/0) + signal F (2/0)
- signal E (3/1) + signal F (1/0)
- signal E (3/1) + signal F (2/0)
- threshold done≤10: best achievable 10 (slack 0)

**L015 Cross-Town Run**
- one-way AB ba + one-way BC ba
- one-way BC ba + one-way AD ab
- one-way BC ba + one-way BE ba
- threshold V1≤8: best achievable 8 (slack 0)
- threshold done≤13: best achievable 13 (slack 0)

**L016 City Exam**
- one-way BE ab + one-way AD ba
- one-way BE ba + one-way AD ba
- one-way AD ba + priority B←BC
- one-way AD ba + signal B (2/0)
- threshold V1≤10: best achievable 10 (slack 0)
- threshold done≤13: best achievable 13 (slack 0)

## What the audit established
1. **No trivial, duplicate or clone solutions.** No level is won with zero changes; every level has >= 2 distinct minimal solutions (different event streams).
2. **Thresholds are tight, not permissive.** Each deadline is compared with the best run that also meets every *other* primary goal (an unconstrained optimum can break another goal: L015's fastest finish, 11, leaves the ambulance late; the real optimum is 13). All Chapter 2 deadlines have slack 0; Chapter 1 exceptions that deliberately admit a second valid solution (L001 buses, L002 `done<=16`, L008 P1) are listed in the test.
3. **Dominated sets.** L010 has 30 winning sets but 2 minimal; supersets are expected under a budget rule and the mastery tier rewards using fewer.
4. **Every search is complete**, so the lists are exhaustive.

## Findings and status
| # | Finding (first audit, 7 levels) | Status |
|---|---|---|
| A1 | Emergency rule used in the finale without being taught | **Closed:** new L004 *Sirens* introduces it (and, importantly, that ambulances still queue); `tests/level_audit.test.js` pins first use to L004. A correction was made when the generated record showed the ambulance itself re-routes in both solutions (text and hint fixed) |
| A2 | Combinatorial cliff L004 -> L005 (depth 1 -> 2) | **Mitigated:** new L007 *Two Steps* (budget 2, two coordinated priorities) now precedes the ripple exam L008. Whether the ramp *feels* right is a human-playtest question |
| A3 | L010 introduced two ideas at once (emergency rule + budget 3) | **Closed** via A1 |
| A4 | Signal periods 3-4 never needed | **Closed:** new L006 *Long Green*: only periods 3 and 4 win, and only period 4 earns 3 stars |
| A5 | No hint ladders | **Closed:** three-rung ladder per level, shown one rung per failed attempt; e2e verifies the escalation (1,2,3,3) |
| A6 | Board readability not assessed | Open (Phase 4) |
| A7 | (found while building) failed attempts were double-counted when Skip raced the animation, skipping a hint rung and unlocking early | **Fixed**, guarded by the e2e ladder check |

## Chapter 2 - Network thinking (L011-L016, added after the first audit)
Built on a new 2x3 grid (six junctions) from `tools/lib.mjs`, found with `tools/search-chapter.mjs` (random traffic accepted only if the baseline fails, no solution uses fewer changes than the profile's depth, and 2-4 distinct minimal solutions exist), then audited like Chapter 1. Mechanisms were **verified from recorded routes and waits** before text was written (L015/L016: the ambulance itself re-routes; L011/L013: no re-routing at all).
| Level | Lever(s) | Idea |
|---|---|---|
| L011 Wide Map | priority | on a bigger map only a few junctions matter |
| L012 Two Routes | one-way | pick the closure whose detour is empty |
| L013 Domino | 2 x priority | a fix moves the fight downstream |
| L014 Green Wave | 2 x signal | long phase + short phase across neighbouring junctions |
| L015 Cross-Town Run | one-way x2 + emergency rule | clear the ambulance's road, network-wide |
| L016 City Exam | all three levers, budget 3 | reroute, then choose the right second lever; mastery = the cleanest pair |
Open: no human has played these; the L012 solutions are behaviourally identical on metrics (both 3 stars), as with L004.
