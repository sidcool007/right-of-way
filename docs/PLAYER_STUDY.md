# Player study (desk research + simulated and scripted play)

**Status: design evidence only. No human has played this game.** Everything below is either (a) me playing through the real mobile UI with a scripted touch browser and reading every screen as a first-time player, or (b) a computational player model. It can find friction and risks; it cannot measure fun, clarity or retention. Phase 11 human playtests remain required.

## A. First-time-player walkthrough (360x740 touch browser, real UI only)
| Moment | Observation | Action |
|---|---|---|
| Home -> Play -> welcome -> tutorial | Clear; tutorial adapts to my mistake ("the buses win at C... Tap junction C") | none |
| Goal bar "V1 <=5 - V4 <=5" | Cryptic: the unit and meaning ("arrives by step 5") only appeared on the failure screen | **Fixed:** chips now read "V1 by 5", "all done by N" |
| Press Run without changing anything | Failure screen says exactly who waited, where and why (names V2), plus Hint 1 | none (good) |
| Welcome banner during a run | Stale "Press Run" text remained while running | open (low) |
| Result sheet | Covers the map I would want to look at while reading | open (design choice: sheet vs. inline) |
| Tap junction -> rule panel | Map shrinks when the panel opens (layout shift); "beats vehicle class" is jargon | open |
| Biggest city on a 320x568 phone | Square map: 45% dead space, edge gates clipped, rule panel squeezed to one row | **Fixed:** map is cropped to the city's own extent, 2x3 layout compacted/inset; map 232 -> 280 px wide on the smallest phone, panel shows 3 rows of vehicles |
| Touch targets / text | All buttons >= 44 px on 320/360/412 wide; smallest text 13 px in UI, 8.5 px in on-map ids (small) | on-map ids still small; open |
| Gate labels | When several vehicles queue at a gate, labels overlap vehicle ids (V9 over its flag) | open (cosmetic) |

## B. Player model (tools/player-model.mjs)
*Guided player*: only tries changes at places named in the baseline "why traffic waited" list, fewest changes first. *Blind player*: expected attempts of random trying = (plans+1)/(winning+1).
| Level | Budget | Possible plans | Winning | Guided-player attempts to first pass | Blind-player expected attempts |
|---|---|---|---|---|---|
| L001 First Junction | 1 | 4 | 2 | 1 | 1.7 |
| L002 Detour | 1 | 8 | 2 | 2 | 3 |
| L003 Crossroads | 1 | 16 | 2 | 1 | 5.7 |
| L004 Sirens | 1 | 8 | 2 | 1 | 3 |
| L005 Fair Share | 1 | 12 | 4 | 1 | 2.6 |
| L006 Long Green | 1 | 32 | 2 | 13 | 11 |
| L007 Two Steps | 2 | 136 | 2 | 33 | 45.7 |
| L008 Commuters and Buses | 2 | 136 | 2 | 69 | 45.7 |
| L009 Rush Hour | 2 | 300 | 2 | 57 | 100.3 |
| L010 Crisis | 3 | 2324 | 30 | 33 | 75 |
| L011 Wide Map | 1 | 24 | 2 | 1 | 8.3 |
| L012 Two Routes | 1 | 14 | 2 | 1 | 5 |
| L013 Domino | 2 | 300 | 2 | 37 | 100.3 |
| L014 Green Wave | 2 | 528 | 4 | 130 | 105.8 |
| L015 Cross-Town Run | 2 | 465 | 3 | 82 | 116.5 |
| L016 City Exam | 3 | 7806 | 76 | 200 | 101.4 |

**Reading.** Levels 1-5 and 11-12 are solved by a guided player on the first or second attempt, which matches "teach one idea at a time". Levels 7, 8, 9, 13, 14, 15, 16 need 33-200 guided attempts (blind: 45-116): on these, the wait list alone does **not** point at the answer, so the player must reason about downstream effects or lean on the hint ladder (hint 3 names the solution, shown after 3 failed attempts). L008's guided cost (69) is higher than blind (46): the reported waiting location is a symptom, not the lever.

**Caveats.** The model is crude (no route-preview reasoning, no learning between attempts); humans are cleverer than both players and also worse (misreading, misclicks). It is a risk detector, not a difficulty rating.

## C. External research (industry sources, weak evidence)
Web search found practice articles, not rigorous studies: test difficulty with real players and watch fail rate/attempts/churn rather than trusting designer intuition (SayGames); controlled tension peaks; understanding *why* you failed matters most and guessing puzzles frustrate (a gamedev.net discussion); one anecdotal benchmark of about 1-3 attempts early and 5-15 later with periodic spikes. Sources: [SayGames on difficulty](https://blog.say.games/posts/how-to-work-with-difficulty-in-hybrid-puzzles-so-players-dont-leave--but-stay-and-pay), [Pocket Gamer: SayGames analytics](https://www.pocketgamer.biz/how-saygames-uses-game-analytics-to-balance-difficulty-in-hybrid-puzzle-games/), [gamedev.net discussion](https://gamedev.net/forums/topic/720143-what-makes-a-puzzle-game-feel-clever-instead-of-frustrating/5475426/), [Game Developer: designing levels for mobile puzzle games](https://gamedeveloper.com/design/the-player-s-progress-designing-levels-for-mobile-puzzle-games). No academic study of hint systems was found.

## D. What this implies (decisions for playtesting, not conclusions)
1. Human playtests should record attempts per level; the hypothesis to test is that L007-L009 and L013-L016 exceed the 5-15 attempt comfort range for most players.
2. Candidate design fix if confirmed: make the post-failure feedback point at the *lever* (for example "the road into C is full: try limiting roads feeding it"), not just the symptom; and show hint 2 earlier on the hardest levels. Not built: changing hint pacing without player data would be guesswork.
3. Keep the 3-failed-attempts unlock, which bounds frustration.

## E. Follow-up: the 0.15.0 redesign (owner feedback)
The owner judged the UI "not at all appealing" and said the moving arrows did not help. I treated that as the most important finding of the project so far and redesigned the presentation end to end (see `docs/DESIGN_SYSTEM.md`, CHANGELOG 0.15.0).
What the walkthrough items became: jargon ("V1 <=5", "beats vehicle class", V-ids) -> removed (names, colours, icons); on-map ids too small -> replaced by colour + large roof numbers and matching flags; gate-label overlaps -> flags and stacked gate queues;
"map shrinks when the panel opens" and "result sheet covers the map" -> still open; stale welcome banner during a run -> still open.
**Not verified:** that players actually find it attractive. That needs real players; suggested first test: show five strangers the Home screen and level 1 for ten seconds and ask what the game is about and whether they would tap Play.

## F. First real-player feedback on 0.17.2 (owner)
Verbatim: "This is very difficult to understand, I played 2 levels still did not understand, what is the goal, or what is this game or what am I doing and why."
**What this is.** One person, one session, no recorded observation. It is the first evidence from a human and it contradicts the internal assessment ("gameplay clarity 8/10"), which rested on automated checks of labels and layout.
**What the replay of the first-run flow showed (by the author, as a stranger).** Home described the mechanism in the abstract ("change the rules at each junction, run the simulation and see why traffic moves or stalls"); nothing said a vehicle is driving to the flag of its colour; deadlines were "by step 5" with "step" undefined; "Changes 0 / 1", "Priority" and "Bonus goals (stars)" were unexplained; tutorial 1 said only "Press Run Simulation to watch what happens"; the tiny flags were the only place the goal was drawn; the first failure ended in "Red car waits at C: its path crosses Blue bus's" with no instruction.
**Response (0.18.0, decision D12).** See `INTERNAL_QUALITY_GATE_REPORT.md` section 6.
**Not established.** That the new version is understood. Procedure for the next round: give a new player the APK with no instructions; do not help; record whether they can say, after Level 1, (1) what the cars are trying to do, (2) what they changed and why, (3) what a "step" is. Three players minimum before any clarity claim.

