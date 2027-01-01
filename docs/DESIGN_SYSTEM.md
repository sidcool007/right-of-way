# Design system - "Sunny toy city"

**Direction.** A bright, tactile, friendly diorama: a tiny city seen from above, drawn like a toy. The goal is that a stranger understands the picture in seconds
and feels like touching it. (Replaced the earlier dark engineering-tool look, which players described as unappealing.)
Whether it now feels appealing to real players is a human judgement and is **unverified**; see `docs/PLAYER_STUDY.md`.

## Principles
1. **Picture first, codes never.** Vehicles are shown, not named V1..V9: each has a colour, a roof number and a spoken name ("Red bus 2"). Its destination has a flag of the same colour.
2. **Rules look like the real world.** Priority = yellow diamond sign and gold edge paint; one-way = blue arrow sign + red no-entry sign + painted arrows; signals = traffic-light heads (red lamp on top, green below).
3. **Colour is never the only carrier.** Vehicle type = shape (car, long bus with window strip, box truck, white ambulance with cross and flashing bar); identity = colour + number; waiting = brake lights + a red pause badge;
   signal state = lamp position + colour; pass/fail = icon + colour + text.
4. **Tactile.** Chunky rounded buttons with a lip that presses down; pop-in stars and confetti on a win; smooth curved turns through junctions; arrival bursts.
5. **Truthful and calm.** Animation never changes outcomes; reduced-motion users get static frames and no confetti.

## Tokens (CSS variables in `web/template.html`)
| Token | Value | Use |
|---|---|---|
| `--ink` | `#1d2a44` | text, outlines |
| `--ink2` | `#4a5c7d` | secondary text (6:1 on white) |
| `--card` / `--line` / `--lip` | `#fff` / `#c6dbed` / `#afc9e0` | cards, borders, the 3 px "lip" under buttons/cards |
| `--green` (+Edge/Lip) | `#36c56e` | primary action (Run, Play, Next), dark-green text `#06361b` |
| `--gold` (+Edge/Lip) | `#ffc42e` | stars, selection, hints, priority |
| `--bad` / `--ok` | `#c62f36` / `#14683a` | failure / success text (AA on white) |
| page | sky gradient `#b8e2ff -> #dff2ff -> #f5fbff` | background |
Board palette lives in `web/art.js` (`ART`): grass `#b7e58c`, sidewalk `#efe6d0`, asphalt `#4d586d`, paint `#f7f1d6`, gates/stone, roofs pastel.
Vehicle colours (by route group): red, blue, yellow, teal, purple, pink, orange, lime (8). Ambulances are always white/red.

## Type
Display and numbers: **Fredoka** 600/700. Body: **Nunito** 600/800. Both SIL OFL 1.1, bundled as base64 (no network). Canvas text uses Fredoka. Sizes: 13.5-15 body, 18-22 headings, 34 result title, 38 wordmark.

## Spacing, radius, elevation
4/6/8/10/12/16 px spacing; radius 14 (chips), 16-18 (buttons/cards), 22-28 (map frame, sheets). Elevation is a solid "lip" (`0 3px 0`), not blur: **a blurred shadow around an animating canvas costs frame time**.
Touch targets >= 44 px everywhere (enforced by the e2e suite on 320x568, 360x640, 360x740, 412x915 and landscape).

## Components
Primary/secondary/icon buttons, chips (selected = gold), goal chips (grouped by deadline; vehicle silhouette + clock), change-budget chip (pips), cards, bottom sheets with a grab handle (briefing, result, settings, levels),
level tiles (locked / current / starred), star row (SVG, 3 sizes), badge ("New best"), hint box, coach banner. Icons are an inline SVG sprite (`#i-*`), stroke style, no emoji.

## Board visual language (`web/art.js`, `drawScene` in `web/app.js`)
Curbed roads (two 14-unit lanes), zebra crossings and stop lines on the incoming lane, junction box with a letter badge, stone gate pads with letters, scenery (buildings, trees, lawn stripes) placed only where no road is near and cached per size.
Art scale `K` shrinks on crowded maps (down to 0.78) and grows on open ones (up to 1.3). Vehicles stand on their lane, stop behind the stop line, queue with a gap proportional to their lengths and compress on short roads.

## Screens
Home (live animated city running the real engine on level 1, Play/Continue, Levels with star total, How the rules work, Settings, About), Levels (chapters, tiles), Game (goals, map, rule panel, controls), Briefing, Result (stars, cheer, goals, why traffic waited, hint), Settings, Help, About & privacy, welcome overlay, guided tutorial banner.

## Known limits
No automated visual-regression baselines yet (screenshots are reviewed by eye). Vehicle identity relies on colour + number; a dedicated colour-blind simulation review has not been done. No custom logo beyond the wordmark + priority diamond; final branding waits on the name decision (`docs/NAMING.md`).
