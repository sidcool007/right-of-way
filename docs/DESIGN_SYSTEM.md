# Design system - "Navy and amber"

Supersedes the 0.15 "sunny toy city" direction (see CHANGELOG). Source of truth: `docs/design-tokens.json`, checked by `tools/contrast.mjs` and `tests/design_tokens.test.js`.
Whether the result feels appealing to real players is a human judgement and is **unverified** (`docs/PLAYER_STUDY.md`).

## Principles
1. **The board is the hero.** A top-down orthographic diagram; controls sit below it in the thumb zone. No photographs.
2. **One accent.** Near-black navy foundation, one amber accent for the single primary action and for selection. Green and red appear only as success/failure, always with an icon and text.
3. **State is never colour alone.** Selected = amber outline plus check mark; pressed tool = `aria-pressed`; vehicle identity = colour + roof number + spoken name; pass/fail = icon + word.
4. **Rules look like rules.** Priority = amber diamond and amber edge line; one-way = white-disc arrow sign and red no-entry sign; signals = lamp heads.
5. **Calm and truthful.** Animation never changes outcomes; reduced motion removes pulses and continuous playback (Step advances manually).

## Tokens (CSS variables, values from `docs/design-tokens.json`)
bg `#0b1220`, surface1 `#111a2e`, surface2 `#1a2742`, line `#2b3b5e`, lineStrong `#6b80ad`, text `#eaf0fa`, text2 `#a9b8d4`, accent `#ffb020` (text on it `#1b1200`), ok `#4be0a0`, bad `#ff7a7a`.
Board: ground `#0f1c30`, block `#172944`, road `#3a4a66`, road edge `#6b80ad`, lane paint `#e6edf8`. Eight vehicle colours: `#ff6b6b #6d9cff #2dd4bf #a78bfa #f472b6 #a3e635 #7dd3fc #fb923c`.
Known limit: road vs ground is only 1.91:1, so roads are identified by their edge line and lane paint (3:1 or better), not by fill contrast.

## Type, spacing, icons
One family, **Inter** 500 and 700 (SIL OFL, embedded as base64, no network), tabular numerals on. 8-point spacing. One icon family (inline SVG sprite). Touch targets at least 44 px (enforced in the e2e suite on every screen and every viewport).

## Layout
Portrait first: goals row, board, tool tray, plan summary, RUN SIMULATION. Landscape (667x375, 844x390) puts the board on the left and controls in a right column. Bottom sheets stay inside the viewport and scroll internally when needed.
