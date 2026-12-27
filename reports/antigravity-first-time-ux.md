# `antigravity/first-time-ux` — First-Time UX Polish

## What changed
- **Landing demo badge**: replaced the stop-like solid square in `■ play` with a square-pixel play arrow (`landing.ts`, `landing.css`).
- **Onboarding steps**: split "Track your wake-up time?" into its own step (`05 · WAKE TRACKING`, pip 5 of 6) and shifted Fixed Blocks to `06 · FIXED BLOCKS` (`onboarding.ts`, `onboarding.css`).
- **Skipped onboarding banner**: auto-hides after 4s (down from 6.5s) and dismisses immediately on any outside tap or `Esc` (`quest.ts`).
- **Empty day hero**: shows `done by --:--` with a plain hint (`add a task to see when you’ll be done`, EN/JA/DE) instead of bare `"if you start now"` (`head.ts`, `head.css`, `i18n.ts`).
- **Starter wizard**: labeled `// quick day builder` and added a `Pick one activity instead` button straight to the Add picker (`starter.ts`).
- **Add popover**: keeps clear of the sticky top bar everywhere and clears the desktop hero/`NOW` strip; styled the quick one-off `min` label (`popover.ts`, `sheets.css`).
- **Play-mode Undo**: shows a 5-second `Undo` toast right after completing a task (button, checklist, or swipe), restoring prior reps/checks cleanly (`now/undoDone.ts`, `now.ts`, `swipeDone.ts`, `play.css`).
- Left `src/features/spine/` untouched; no storage keys, file formats, or dependencies changed.

## How it was checked
- `npm test` (242/242 pass), `npm run build` (clean `tsc --noEmit` + Vite build), `npm run format:check` (clean).
- Headless Chrome screenshots & DOM checks at `390×844` and `1280×800`, light and dark: zero horizontal overflow, zero runtime errors.
- Not tested on real phone hardware (touch swipe feel, virtual keyboard, safe areas).

## Needs your decision
- **Two creation flows**: kept both `#emptyAdd` (multi-task Starter wizard) and `#addBtn` (single-activity Add popover) with a cross-link, since `#emptyAdd` lives in `spine/tree.ts`. Let me know if you want them merged into one flow next.
- **Easy-to-undo choices**: pixel play arrow on landing, 6-step onboarding split, and the 5s Play-mode Undo toast (note: broader Play-mode redesign stays deferred).
