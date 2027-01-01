# Asset and licence register

| Asset | Source | Licence | Notes |
|---|---|---|---|
| Board, vehicles, signs, scenery, confetti, icons (SVG sprite), app icon | Drawn in code for this project (`web/art.js`, `web/app.js`, `web/template.html`, `tools/make-icons.cjs`) | Original work | No third-party art. Real-world sign shapes (priority diamond, one-way, no-entry) are generic traffic-sign conventions drawn from scratch; no national sign artwork is copied. |
| Sound effects | Synthesised at runtime with the Web Audio API (`Sfx` in `web/app.js`) | Original work | No audio files. |
| Fredoka (display) | `@fontsource/fredoka` 6.0.1 (npm), files `web/fonts/Fredoka-600.woff2`, `-700.woff2`. Copyright 2016 The Fredoka Project Authors | SIL Open Font License 1.1 (`web/fonts/OFL-Fredoka.txt`) | Latin subset, embedded as base64 in `web/index.html`. Bundling and embedding are permitted by the OFL; the font is not sold by itself and keeps its name and licence. |
| Nunito (body) | `@fontsource/nunito` 6.0.2 (npm), files `web/fonts/Nunito-600.woff2`, `-800.woff2`. Copyright The Nunito Project Authors | SIL Open Font License 1.1 (`web/fonts/OFL-Nunito.txt`) | As above. |
| Level data | Authored in `tools/build-levels.mjs` | Original work | |

**Policy:** no asset enters the game without a row here. AI-generated imagery is **not** used. Fonts are embedded, so the game makes no network requests (verified by the PWA and bundle checks). The About screen states the font credits.
**Open:** the final product name and any store/trademark clearance are separate (`docs/NAMING.md`).
