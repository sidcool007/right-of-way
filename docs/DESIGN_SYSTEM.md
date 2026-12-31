# Design system

Direction: **modern urban systems meets minimalist strategy puzzle** - calm, precise, tactile. The board is the product; everything else is quiet.
Dark "night city" ground, restrained neutrals, one warm accent (gold = *the rules you control*), green/red reserved for outcome.

## Semantic colour tokens (`web/template.html :root` and the canvas `PAL` object share these values)
| Token | Hex | Meaning (never used for anything else) |
|---|---|---|
| `--bg` / ground | #0e1218 | page and board ground |
| `--panel` | #1a212b | cards, sheets |
| `--line` | #2b3441 | hairlines, borders |
| `--text` / `--dim` | #e8edf4 / #a3afbf | primary / secondary text (>= 4.5:1 on panel; axe-verified) |
| `--gold` | #ffc83d | **player agency**: selections, priority stars, one-way arrows, the Run glow, stars earned |
| `--ok` | #4cd08a | success, green signal, primary action |
| `--bad` | #ff6b6b | failure, red signal, waiting ring |
| asphalt / curb | #2b323d / #1a2029 | roads |
| vehicle hues | car #5aa9ff, bus #ff9f43, ambulance #f4f6f8 + red, truck #b58cff | **always paired with a distinct silhouette and a label** |

## Typography
System UI stack (no font files: offline, zero licensing). Scale (px): 12.5 caption / 14-15 body / 18 title / 22 result headline; letter-spaced caps only for the wordmark. Numerals are tabular where compared.

## Spacing, shape, elevation
4-px base unit; screen padding 10-12; card padding 10-12; radius 10 (controls), 12 (cards), 16 (sheets); no shadows - elevation is shown by lighter fill + hairline; sheets use a scrim.

## Components and states
Buttons >= 44 px tall; states: default, `:active` press (scale .97), `:focus-visible` 3 px gold ring, `.sel` gold border + tinted fill, `:disabled` 45 % opacity (+ lock glyph where it means locked). Chips for rule options. Cards for goals/inspector. Bottom sheets for level picker, briefing, results, settings. Full-screen views: home, chapters, help, about.

## Board visual language (canvas)
- **Road:** curb, asphalt, dashed centre line. **Junction:** rounded plaza with crosswalk bars and a stop line on every approach.
- **Direction (one-way):** repeating gold chevrons along the open direction (shape, not colour).
- **Priority:** gold star on the junction + gold chevrons pointing into the junction along the chosen road.
- **Signal:** a signal head per approach showing a green check / red cross (glyph + colour) and a phase badge `⏱n`.
- **Vehicles:** car = rounded body + windshield; bus = long body with window strip; truck = trailer + cab; ambulance = white body, red cross and light bar. Waiting = dashed red ring (+ caption text). Labels on every vehicle.
- **Terminals:** gate ring with id; blue ▶ = vehicles start here, green ⚑ = destinations.
- **Motion:** vehicles glide and cross junctions smoothly; the only looping motions are the Run glow and the tutorial pulse; both are static under `prefers-reduced-motion`.

## Screen inventory (user goal -> primary action)
| Screen | Goal | Primary action | Also |
|---|---|---|---|
| Home | resume or start | Continue / Play | Levels, How to play, Settings, About |
| Chapters / levels | choose a level, see progress | tap a level tile | back |
| Level briefing (sheet) | understand the goal | Start | tap goals bar to reopen |
| Game (idle / selecting / configuring) | change rules | Run | Undo, Reset, list of junctions/roads |
| Game (running) | watch and learn why | Skip to result | Pause, Step, speed |
| Result (sheet) | learn what happened | Next level / Adjust rules | hint ladder, Why-traffic-waited |
| Help / rules | recall rules | back | rules cheat-sheet |
| Settings (sheet) | sound, vibration, tutorial, reset | Close | |
| About / privacy | trust | back | version, data policy, credits |
| Error: storage unavailable | know progress will not persist | dismiss | |
Each screen: one clear primary action, keyboard/focus order top-to-bottom, Escape/Back returns, screen-reader name and live announcements (see `docs/ACCESSIBILITY.md`).
