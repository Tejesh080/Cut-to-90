# Porcelain Glass theme

Superseded on 9 December 2026 by the Warm Paper theme (`2026-12-09-warm-paper-theme-design.md`).

Status: approved by the owner on 26 November 2026 (Today and Quick Add mockups on the design canvas, then "keep building the app whole theme like this").

## Intent

Make the app feel calm, premium and new before launch, without changing what it does. Porcelain: a warm off-white ground with white cards. Glass: frosted, see-through surfaces only where something floats (header, tab bar, pills, sheets). Colour is kept for data.

## Decisions

- Tokens in `src/styles.css`, light and dark, via `light-dark()` with a fallback for older WebViews. The old token names (`--blue`, `--red`, `--band` and so on) still work and point at the new values.
- Colours: ground #F2F1ED, cards white, ink #111214, secondary text #5B5F66. Data: protein #2F5BEA, carbs #D9680F, fat #0E9F84, fibre #2F8F5B, over target #D93B3B. Dark mode has its own lighter steps of the same hues.
- Font: Host Grotesk from `@fontsource/host-grotesk`, bundled so it works offline. Weight 300 for big numbers, 600 for titles.
- Buttons are ink, not colour. Chips and switches turn ink when on.
- Shell: the screen title moves into the sticky header with a small line above it (date, sessions, and so on), the settings button is a round ink button on the right. The five tabs sit in a floating glass bar with a sliding indicator. A round + button beside it opens Quick Add on every main screen.
- Quick Add is a bottom sheet with a 2 x 3 grid: Search food, Scan barcode, Snap a meal (Pro), Describe meal (Pro), Log weight, Start workout. AI logging is not built yet, so the Pro tiles say it is coming.
- Every bottom sheet slides up, has a grabber and close button, and closes on swipe down past 80 px (or a quick flick), backdrop tap, Escape or the Android back button.
- Today: last-seven-days strip with a calorie ring per day (tap for a tooltip), one calorie card (calories ring outside, protein inside, rolling digits), one macro card (protein, carbs, fat, then vitamins and minerals folded away), a single-column meal list, a "Log both" nudge for the last plan meals, then training and habits. Everything Today did before is still there: several foods per meal, plan swap, Not today, Same as yesterday, editing an entry, steps, weigh-in, Sunday prep.
- Motion: spring curves written as `linear()`. Screens are re-rendered from strings, so `src/motion.ts` renders a value where it was last time and moves it on the next frame (rings fill, digits roll). Screens rise in once when you arrive, not on every tap. Everything is off with reduced motion.

## Not in this change

- App icon and Android splash colour (store assets, later).
- AI logging and the Pro tier behind the two Pro tiles.
