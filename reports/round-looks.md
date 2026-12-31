# Round: Looks, Clarity & Bundles (2026-12-31)

Short report for the Antigravity looks round (`main`, commits `d28cf08` through final report commit), carried out alongside Claude Code's parallel work on editing, data, and trackers.

## Done

- **0. Patch notes format (`changes/README.md`)** — Defined the one-file-per-round format (YAML header + `en`, `ja`, `de` with `New` / `Better` / `Fixed`) and pushed first for Claude.
- **1 + Add-on A. Focus tree & cleaned-up look**
  - Audited every shadow, gradient, hatch, glow, and tint in `src/features/spine/*.css` so every effect maps to one of five meanings (**now**, **done**, **free time**, **night**, **lifted**) and wrote the rule list into `docs/SPEC.md`.
  - Gave gap-filling tasks (like YouTube) real, lighter dashed leaves in every view (`spine/free.css`) and suppressed redundant free-time strips underneath them (`spine/scale.ts`).
  - Capped free time and filling leaves in Activity view (`core/fitTree.ts`, `spine/scale.ts`) while keeping Hours view strictly to scale.
  - Turned `done/` into a floating, lifted marker (`spine/caps.css`, `spine/tree-look.css`) with breathing room that never covers a leaf.
  - Rebuilt the end of the tree as one clean sequence: last must-do → floating `done/` → free time / filling leaves → unified `☾ bedtime` with calm monochrome roots → seamless edge-to-edge night (`#nightBand`) strictly at and below bedtime. Merged `plan ends` into bedtime when within 15 minutes (or past bedtime).
  - Checked against all edge cases (no bedtime, bedtime past midnight, everything done, empty day, very long day) and all 6 themes in light and dark.
- **2. Focus panel**
  - Centred the desktop timer panel vertically beside the scrolling tree (`now/todayTree.css`, `justify-content: safe center`) so it never covers a leaf and stays reachable in low 600px windows.
  - Trimmed clutter (`now/now.ts`): removed `> NOW` and `Tap timer to start/pause`, added a crisp square-pixel play/pause icon on the timer button, and turned `Update my day` and `more` into compact icon buttons with screen-reader labels.
  - Added `<div id="quickLog"></div>` directly under `#now` in `index.html` (takes zero space while empty, ready for Claude's quick trackers).
  - Redrew the radar sweep (`now/now.css`) in subtle 4px square pixels in the theme colour reaching all four borders in every active state, sitting behind text, and stopping under `html.calm`.
- **3. History, one day**
  - Opening a day in History (`features/inventory/inventory.ts`, `inventory.css`) now shows a read-only Play-like view: left to-scale timeline list with hatched gap rows, right read-only Activity tree (`fitTree()`), stacked list-then-tree on phones, keeping the existing summary and `Open in Edit`.
- **4. Settings → Look**
  - Regrouped into two independent vertical columns (`settings.ts`, `settings.css`) that end level with no dead space underneath Themes, Collection, or colour groups, keeping every option intact.
- **5. Account & Sync**
  - Removed the big `Sync now` button (`sync/sync.ts` UI only; sync logic untouched).
  - The profile icon (`#menuBtn`) shows a small square state mark only while syncing, offline, or failed — nothing when synced.
  - In Account, one plain tappable line reads `Saved to your account · 2 min ago` (tapping it syncs now), `Sign out` is a quiet link further down, and errors plus the keep/clear device choice remain prominent.
- **6. What's new & Help in Settings**
  - Built **What's new** (`settings/changelog.ts`, `whatsNew.ts`) from `changes/*.md` with version and build number, newest first, backfilled Dec 30 and Dec 31, with an unread red pixel dot cleared on open. Added the `changes/` rule to `AGENTS.md`.
  - Built **Help** (`settings/help.ts`): a short 7-question everyday FAQ linking straight to the relevant places in the app without repeating `ⓘ` texts.
- **Add-on B. Bundles (`Item.parent`)**
  - Styled bundle leaves purely in `src/features/spine/inside.css` (zero edits to Claude's `row.ts`, `insideRows.ts`, `drag.ts`, or `core/inside.ts`): the outer activity forms one seamless square-pixel frame around compact inset blocks with icon and name.
  - 1 or 2 inside items show in full; 3+ fold cleanly to `+2` (etc.) via CSS counter; narrow phone leaves fold icon-bearing blocks to crisp icon tiles.
  - Finished bundles stay calm: the second row of child ticks is hidden completely.
  - Styled both drag targets Claude will wire: `.dropInside` opens a dashed `+` pocket inside the target leaf; `.dropBetween` opens a clean horizontal cut and square trunk socket between closed leaves.

## Before and after — end of the tree

### Before

![Tree end before cleanup](round-looks/before-tree-end.png)

### After

![Tree end after cleanup](round-looks/after-tree-end.png)

## Not done / couldn't test

- **Real-device phone touch drag** — verified phone layout, icon folding, and `.dropInside`/`.dropBetween` styling at 390×844 in headless Chrome with touch emulation, but physical finger drag feel and Claude's live drag-into-bundle wiring need a real phone once Claude hooks up the `.dropInside`/`.dropBetween` classes.
- **Live cloud sign-in flow** — verified the Account/Sync UI states (synced, syncing, error, keep/clear) against a local mock sync endpoint in headless Chrome; real Google/Firebase sign-in wasn't run from the sandbox.

## Choices made

- **Minimal glue outside owned files:** only added the `<div class="focusRail">` + empty `<div id="quickLog"></div>` wrapper in `index.html` (requested in item 2), added `tx()` rows in shared `src/core/texts.ts`, and documented the five-effect rule in `docs/SPEC.md` + `changes/` rule in `AGENTS.md`. Touched zero off-limits files in `src/core/` or `src/features/` (including keeping Add-on B 100% inside `spine/inside.css`).
- **Merging `plan ends` into bedtime:** threshold set to 15 minutes (or past bedtime) so two nearly-identical timestamps never stack at the bottom of the tree.
- **`.dropInside` and `.dropBetween` flexibility:** styled `.dropInside` on both `.row.dropInside` (empty or already holding kids) and `.it.dropInside`, and `.dropBetween` on `.slot.dropBetween`, standalone `.dropBetween`, and `.row.dropBetween` (plus `.after`), so whichever element Claude attaches them to works out of the box.
- **Phone bundle folding:** tied to `@container (max-width: 240px)` on `.row > .subs`, so two-sided phone leaves fold cleanly to icons (`[☕] [🎧] [+2]`), single-column phone leaves stay full text when wide enough, and items without an icon never collapse to a blank box.

## What to test

1. **End of the tree on a real day** (Activity and Hours views, light and dark, with and without bedtime / filling tasks like YouTube).
2. **Focus panel** while scrolling a long day on desktop and in a shorter browser window, with the timer running and with Animations set to Reduced.
3. **History → click a past day** on desktop and phone, plus `Open in Edit`.
4. **Settings → Look, What's new (unread dot clears after opening), and Help links**.
5. **Account & Sync** while online, offline (airplane mode), and tapping the status line to force a sync.
6. **Bundles** on desktop and phone once Claude wires `.dropInside` / `.dropBetween` drag gestures.
