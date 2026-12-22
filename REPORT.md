# doneby — Real-User QA Report (`daily-driver`)

## Overview

- **Branch**: `daily-driver`, based on `origin/round2-refinement` (`4a29fb1`).
- **How it was tested**:
  - **Round 1** — four user-style QA passes in headless Chrome across isolated git worktrees, inspecting screenshots in **both light and dark themes**: First-time user (`1280×800`, `390×844`) and Overwhelmed morning (`1280×800`, `390×844`).
  - **Feature round** — implemented the two rep-rest decisions plus live tab title, background-safe alerts with sound, Goodreads Reading link (including saved-task migration), and Restart clock with confirmation; tested in headless Chrome at `1280×800` and `390×844` (dark & light).
  - **Round 2 (phone width)** — two focused `390×844` QA passes in isolated git worktrees covering timeline/scale (`spine`, `ticks`, `head`) and sheets/modals/flows (`sheets`, `stats`, `onboarding`, `themes`, `list`), with `1280×800` sanity checks on shared styles.
- **Safety rules observed**: Generic activities only (no personal data, no real names, no local PC paths). Every fix was committed one at a time on its own branch, verified, then cherry-picked onto `daily-driver`. No storage keys changed.
- **Checks run on `daily-driver`**:
  - `tsc --noEmit` (typecheck): passed
  - `node --test tests/`: **242 / 242 passed**
  - `scripts/check-examples.mjs`: passed
  - `vite build`: passed
  - Privacy/secret & CSS rule audit: zero hits (no personal data, secrets, `!important`, or rounded corners).
  - Headless Chrome checks at `390×844` and `1280×800` (dark & light): no horizontal overflow, no stray rounded corners, no runtime console errors (ignoring expected offline Google Fonts requests).

---

## Fixed on `daily-driver`

### Requested updates & owner decisions (6 commits)
- **`880469d`** — `(+ rests · Xm)` now shows **remaining** rests between undone reps (`restMinutesLeft()` in `src/core/reps.ts`, unit tests in `tests/rest.test.ts`).
- **`12aba6c`** — Play-mode `"time left"` (`barB`) and progress bar now include remaining rep rests, matching `planN`.
- **`90b46b1`** — Live browser tab title shows `"MM:SS · Task · doneby"` while a rep or rest timer runs, and restores `"doneby"` when paused, stopped, or finished.
- **`9c5e0b7`** — Background-safe Web Worker timer/rest notifications and sound (1-min warning, `"Nice, take a break"`, `"Back to it"`), permission prompt once on first Play press, pause suppression, and `±5` / `+1 min rest` / dial re-arming (additive `warned` flag).
- **`86ed233`** — Added `Goodreads` (`https://www.goodreads.com/`) to Reading links beside `ッツ Reader` and `Lo-fi`, with a one-time migration (`ensureGoodreadsLink`, `Settings.goodreadsV`) for existing saved tasks and module overrides.
- **`af0c2f1`** — Added `"Restart clock"` button with confirmation near `"started HH:MM"` (stops timers/rests, keeps tasks & completed reps, resets start time for next Play), plus a defensive guard so missing `plannedEnd` never displays `plan NaN:NaN`.

### Round 1 QA fixes — desktop & phone (19 commits)
- **`27e5949`** — Fixed 24h wake/bed clock ticks (`.clk-tk.h` → `.hr`) and wrapped city + sunrise/sunset inside the ring.
- **`ef1b886`** — Widened landing demo `"Morning setup"` card, showed `20m` duration, used square `■` legend dot.
- **`4b76ae5`** — Put `"ONBOARDING SKIPPED"` farewell banner underneath open modal sheets.
- **`2dbd1a2`** — Removed nested scrollbar in starter loadout sheet and wrapped tile labels.
- **`2e67823`** — Left-aligned chip rows inside anchored popovers (Settings, Add).
- **`792e937`** — Aligned `#quest` dock to phone gutters and paused `#quest` / spotlight scrim while sheets or popovers are open.
- **`22e419e`** — Raised mobile tap targets to `30px` for popover close, quest/onboarding skips, and `+ add earlier`.
- **`1d562cc`** — Moved bedtime sleeping `z z Z` pixels clear of the `bedtime` label on phones.
- **`970b99f`** — Hid phantom break chip above the first spine row and first todo after `#nowRoot`.
- **`0b7c464`** — Showed `XXm before bed` or `on time` instead of `"00m free"` when buffer is under 10 minutes (with unit tests).
- **`3296d5b`** — Layered break chips above clock ticks and previous card branches while keeping `#nowRoot` above breaks.
- **`67fd2fc`** — Centered spine clock tick labels inside the `48px` gutter on desktop.
- **`0428e36`** — Added opaque background mask behind wake-up cap labels so the red spine line doesn't cut through text.
- **`e726d5e`** — Moved Day-scale insert `+` button off the break pill so durations stay visible.
- **`3a2a05c`** — Hid redundant `until bed` label when tight (`< 56px`) before bedtime.
- **`5203f37`** — Used actual activity title in the stop-early sheet instead of hardcoded `"reading"`.
- **`ac8fab1`** — Stacked mobile list rows onto two lines (`<= 520px`) so task names fit and raised row buttons to `28×28`.
- **`0c3843f`** — Hid rarity tags on short (`40–55px`) Day-scale leaves so tags aren't sliced in half.
- **`e91fc17`** — Added spacing above `rest between reps` label in the leaf edit sheet.

### Round 2 QA fixes — phone width (15 commits)
- **`47c6577`** — Hid phantom break chip above the first visible row in Play mode (including after completed tasks).
- **`999c135`** — Improved rep bar label contrast (e.g. `2/11`) across dark, light, and rarity themes.
- **`75f74ff`** — Kept mobile day-edge ticks compact and omitted redundant bedtime/finish ticks (`23:30`, `19:48`).
- **`ea865f4`** — Targeted only cap diamond icons (`.cap > i`) so sleeping `z` marks stay letters instead of grey diamonds.
- **`ca49ff9`** — Added spacing below the scaled bedtime node so labels and roots clear `+ Add something`.
- **`0083e81`** — Kept draft cards readable with `+ new leaf` visible in `24h` scale on phones.
- **`41816ee`** — Compacted mobile `.planSec > .sh` header (`124px` → `82px` empty/Play, `102px` populated Edit, targets `>= 28px`) and improved disabled `activity` zoom button contrast.
- **`1b15074`** — Hid cramped Day-scale break chips (`.tightBrk`) when gap is `< 24px` so they don't overlap nearby cards or `#nowRoot`.
- **`6ff2f8c`** — Kept stats calendar weekday header clear below the sticky bar in `#date`.
- **`9cb7982`** — Kept Add tile chevron compact (`28×28`) and widened `0–6` rep chips (`min-width: 34px`) on phone.
- **`ffd9980`** — Moved onboarding guide dock (`#quest`) above the spotlight (`.q-top`) when the target sits low on `390×844`.
- **`a088794`** — Kept locked Collection (`LV 2+`) and Architecture card descriptions readable in light and dark themes (dimming only preview swatches).
- **`0497917`** — Kept Settings `card sides` chips on one row on phone and desktop.
- **`bd8987c`** — Added spacing below the list quick-add bar above the footer so its bottom border isn't clipped.
- **`13f549f`** — Kept `"Restart clock?"` confirm buttons cleanly on one line on phone (`153×52`).

---

## Remaining Bugs & Open Notes (Not Fixed)

### Layout & phone notes
- **Reading links (`.kit`) are hidden on touch phones**: `src/features/now/now.css` wraps `.kit` inside `@media (hover: hover) and (pointer: fine)`, so `ッツ Reader ↗`, `Lo-fi ↗`, and `Goodreads ↗` show on desktop (`1280px`) but not on touch devices (`390px`). Flagged for owner decision if they should show on phones too.
- **`24:00` major tick** sits over the bottom of the root stem in `24h` scale (readable on its `--bg` pill; kept so the midnight anchor stays visible).
- **Mid-word leaf wrapping on `390px` `24h` Edit spine** (e.g. `Breakfast` → `Breakfas`/`t`) and **2-line title clip on 60m cards in `zoomHour` phone view** (e.g. `Dinner & dishes`).
- **Tapping a 25m leaf in `24h` Edit scale** leaves only a thin ~20px `.hd` strip to open Edit.
- **`.dayEdge .tapAdd` (`+ add`)** is hidden on touch phones (hover-only on desktop).
- **Small Edit-mode micro-controls on `390px`**: resize handles, drag grips, scissors, and rep `+`/`−` remain compact (`18–24px`) to avoid crowding slim scaled cards.
- **Quest Step 3 background blur** observed when jumping straight to `quest: 3` via seeded state — verify through a full fresh-start flow.
- **`#capB` outer container has `height: 0`** in scaled mode (tapping the `#capB > b` label works fine).
- **`Breakfast` hardcoded description** (`"With a full glass of water."`) overrides custom item description text.

### Inherited from `round2-refinement` (`SWARM_HANDOFF.md`)
- **Incomplete CSS split**: `spine/interact.css`, `spine/scale.css`, `spine/reps.css`, and `sheets/starter.css` are still unused copies of rules living inside `spine/spine.css`.
- **5 pre-existing Prettier warnings** on untouched files from `5f68c09`: `src/features/list/editor.ts`, `src/features/settings/settings.ts`, `src/features/spine/edges.ts`, `src/features/spine/scale.css`, `src/features/themes/themes.ts`.
- **Multi-day `.daySeam` fog cutout**: still needs visual verification during multi-day scroll.
- **Japanese / German (`JA` / `DE`) translation pass** for newly added strings.

---

## Confusing Steps & UX Friction

### First-time user
- **Landing demo button says `■ play`**: solid square looks like "stop" next to `"play"`.
- **Onboarding steps 4 & 5 share the kicker `04 · WAKE & BED`**: pip 4 stays active across both screens.
- **`ONBOARDING SKIPPED` banner stays open** until manually dismissed.
- **Empty day hero shows bare `"if you start now"`** with no finish-time placeholder (`--:--`).
- **Two creation flows**: `#emptyAdd` opens the Starter wizard, while `#addBtn` opens the `// add to today` popover.
- **`// add to today` popover overlaps the hero `NOW` bar** on desktop; quick one-off duration input (`30`) has no visible `min` label.
- **No obvious Undo immediately visible** after completing a task in Play mode (completed card scrolls above the fold).

### Overwhelmed morning
- **Inter-card breaks are still excluded** from `planN` and `barB` (rep rests are now included in both).
- **Duplicate wake-up text on `#capS`** (`plan start 11:15` and `woke 11:15` when matching).
- **Hero subtext `"tap wake up in your plan"`** stays visible after `wokeAt` is set (until `startedAt`).
- **`#capS` sits above `00:00` in `24h` zoom** even when `plan start` is later.
- **Switching to Play mode late in the day jumps `done/by` past bedtime/midnight** with no gentle warning.
- **Reloading in Edit mode auto-scrolls to `now`**, bypassing the top `done by` hero.
- **Deferred Play Mode UX items** (per `AGENTS.md`): compact NOW card hides `skip` inside `▾`; expanded Play mode omits `#nowT` collapse; Play-mode `NOW · READY` subtitle sits over bright pink stripe in light mode; CRT scan band briefly lowers contrast in light mode; `+20 XP` briefly overlaps `Start timer`.

---

## What Could Not Be Tested

- **Real phone hardware (iOS Safari / Android Chrome)**: virtual keyboards, notch / home-indicator safe areas, scroll inertia, and touch feel.
- **Real touch gestures**: drag-to-reorder, edge resize, clock-handle dragging, and swipe-to-complete.
- **Real OS notification banner UI & iOS/Android background-tab sleep/throttling**, plus speaker audio playback.
- **Export Day JSON download dialog** inside sandboxed headless Chrome.
- **Live Google Fonts (`Doto`, `Space Grotesk`, `Space Mono`)**: blocked offline in the sandbox.
- **Low-end device performance**, full 9-step onboarding end-to-end, `DE`/`JA` wrapping across every sheet, and multi-day `.daySeam` fog rendering.

---

## Suggested Next Steps

### You can check or decide yourself
1. **Try `daily-driver` on a real phone** (drag/swipe feel, 30px buttons, compact header, Restart clock, notifications).
2. **Decide whether Reading links (`.kit`: `ッツ Reader ↗`, `Lo-fi ↗`, `Goodreads ↗`) should also appear on touch phones** (currently desktop hover-only via CSS media query).
3. **Decide the `■ play` glyph**, the repeated `04 · WAKE & BED` kicker, and whether inter-card breaks should stay excluded from `planN`/`barB`.

### Good next agent tasks
1. Finish the CSS split and 5 pre-existing Prettier warnings from `SWARM_HANDOFF.md`.
2. Fix the remaining `390px` `24h` mid-word leaf wrapping (`Breakfas`/`t`) and `zoomHour` 60m two-line card clip.
3. Add Japanese and German translations for new strings in `src/core/i18n.ts`.
