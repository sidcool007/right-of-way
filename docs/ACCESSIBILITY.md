# Accessibility (Phase 5): what is verified, how, and what is still open

Target: WCAG 2.2 AA for the applicable criteria of a game UI. Evidence below is **automated or scripted**; manual assistive-technology review is explicitly still pending.

## Automated and scripted evidence (run in CI)
| Area | Check | Command |
|---|---|---|
| Rule-based audit | axe-core 4.14.1, tags `wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa, best-practice`, on 12 states: idle level, briefing sheet, level picker, settings, signal+priority rule panel, level with the list expanded, simulation running, failure result, success result, first launch/welcome, guided tutorial, landscape. **Result: 0 violations of any severity.** | `node tools/a11y-check.cjs` |
| Names | Visible text is part of every accessible name (label-in-name: voice control) - fixed after the first audit found 2 serious violations | axe + e2e |
| Landmarks and headings | one `main`, one level-one heading, all content inside landmarks | axe + e2e |
| Dialog focus | focus moves into a dialog on open; Tab/Shift+Tab are trapped; Escape closes; focus returns to the opener; page behind is `inert` + `aria-hidden` (level picker, briefing, settings, result, welcome) | `tools/e2e-web.cjs` |
| Announcements | polite live region announces: level loaded (title, goals, budget), selection, every rule change in words, run start, result (stars or failure + hint rung) | e2e |
| Operable without the canvas | every rule can be set from the list of junctions/roads; all controls are real buttons, >= 44 px | e2e (accessible-list path, target sizes) |
| Reflow | no horizontal scroll at 320x568 (400% zoom equivalent) and 7 other sizes, whole game fits one screen | e2e |
| Reduced motion | CSS animations off; the JS-drawn tutorial pulse is a static ring and its redraw timer is not started; runs start paused with Step | e2e |
| Not colour alone | vehicle type = shape + label, signal = colour + glyph (check/cross), waiting = ring + caption text, results = glyphs + text | design + e2e text checks |
| Contrast | axe `color-contrast` passes on all 12 states (text and controls) | axe |
| Audio/haptics | sound and vibration toggles; every audible/haptic cue has a visible equivalent (captions, glyphs, result text) | e2e |

## Still open (do not mark WCAG-conformant until done)
1. **Manual screen-reader review** with TalkBack on a real Android phone and one desktop reader (NVDA/VoiceOver): announcement wording, focus order feel, whether the canvas `img` description plus the lists are sufficient. *Not performed.*
2. **System font scaling** inside the Android WebView (text is px-based in the canvas and several CSS rules). Layout survives zoom/reflow; large *font-size* settings are untested.
3. **Colour-blindness simulation** beyond the shape/glyph redundancy (not simulated).
4. Switch/keyboard-only play on Android was not tested; the desktop keyboard path is scripted.
5. The map itself is a canvas image: its non-visual equivalent is the list + live announcements, not a spatial description of the network. A richer textual board description is a candidate improvement.
