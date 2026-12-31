# Naming and brand-risk record (R01)

**Status: BLOCKED pending store/trademark screening and professional legal review. No rename has been applied.**
Do not finalise the Android application ID, icon, store art, domain or social handles until a name is approved. Changing the display name later is a
small, separate change (`android/app/src/main/res/values/strings.xml`, `web/template.html` title/manifest, README); the repository name can stay.

## The claim (from MARKET_READINESS_AUDIT.md)
An existing Google Play title "Right of Way: Arrow Puzzle" occupies the same category. **Not independently verified here:** this environment has no
app-store or trademark-database access. A general web search on 2026-12-31 for `"Right of Way" traffic puzzle game Google Play Android` returned many traffic-puzzle
games (Don't Crash, Traffic Tap Puzzle, Traffic: No Way Out!, City Gridlock, ...) but did not surface that listing - which neither confirms nor refutes it. Treat the audit's claim as true until checked directly in the Play Store and App Store.

## Screening performed so far (general web search only, 2026-12-31) - NOT legal clearance
| Candidate | Query | Result | Verdict |
|---|---|---|---|
| Right of Way | `"Right of Way" traffic puzzle game Google Play Android` | crowded category; claimed exact-name listing not surfaced | **avoid** (generic phrase + audit-reported collision) |
| Yieldwise | `"Yieldwise" game OR app` | no product of that name found; near-misses are finance/crypto apps ("Yield App", "Yieldz") | candidate, **unscreened in stores/trademarks** |
| Stopline | `"Stopline" puzzle game traffic rules mobile` | no game of that name found; category dominated by "Traffic ..." titles | candidate, unscreened |
| Junction Logic | `"Junction Logic" game traffic puzzle app` | no exact match; an untitled Steam listing in the same niche (light cycles, gridlock rule, level editor) appeared | candidate, but **close niche neighbour** |

## Shortlist rationale
The game's hook is *changing the rules of the road*. Prefer a coined/compound name that signals rules or control rather than traffic: Yieldwise, Stopline, Rulewise, Signal Sense, Give & Take. Generic traffic words ("Traffic", "Jam", "Escape") are saturated and should be avoided.

## Required before approval
1. Google Play and Apple App Store search (exact + phonetic variants), noting same-category hits.
2. Web, domain (.com/.app/.game) and social-handle availability.
3. Trademark database search in intended markets (at least US/EU/UK/IN), classes 9 and 41.
4. Professional legal review; record date, queries, results and unresolved risk here.
5. Only then: pick the application ID, produce icon/store art/wordmark.
