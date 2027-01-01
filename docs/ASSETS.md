# Asset and licence register

| Asset | Source | Licence | Notes |
|---|---|---|---|
| Board, vehicles, signs, scenery, icons (SVG sprite), app icon | Drawn in code for this project (`web/art.js`, `web/app.js`, `web/template.html`, `tools/make-icons.cjs`) | Original work | No third-party art. Real-world sign shapes (priority diamond, one-way, no-entry) are generic traffic-sign conventions drawn from scratch; no national sign artwork is copied. |
| Sound effects | Synthesised at runtime with the Web Audio API (`Sfx` in `web/app.js`) | Original work | No audio files. |
| Inter (display and body) | `@fontsource/inter` 6.0.2 (npm), files `web/fonts/Inter-500.woff2`, `Inter-700.woff2`. Copyright The Inter Project Authors | SIL Open Font License 1.1 (`web/fonts/OFL-Inter.txt`); embedded as base64 |
| Level data | Authored in `tools/build-levels.mjs` | Original work | |

**Policy:** no asset enters the game without a row here. AI-generated imagery is **not** used. Fonts are embedded, so the game makes no network requests (verified by the PWA and bundle checks). The About screen states the font credits.
**Open:** the final product name and any store/trademark clearance are separate (`docs/NAMING.md`).
| Nerd Fox Game Studio mark (fox head with round glasses) and wordmark | Drawn for this project as inline SVG in `web/template.html` (`#foxMark`); wordmark set in Inter. Original artwork; studio name used with the owner's instruction | Project-owned | Android adaptive icon is a separate original vector (`android/app/src/main/res/drawable/`) |
