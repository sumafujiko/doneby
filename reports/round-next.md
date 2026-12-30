# Round Next Report — Simpler & Tighter

## Done

1. **Tabs & faster motion (`b36f8ac`)**
   - Main tabs are now **Edit**, **Play**, **Inventory**, and **Stats** (`index.html`, `src/features/screens/screens.ts`, `src/core/state.ts`).
   - **Edit** has sub-tabs **Tree** and **List**; **Play** has sub-tabs **Focus** and **List**. The separate List main tab is gone, while keeping all list features inside those sub-tabs.
   - Screen swipe, `Q`/`E` keyboard shortcuts, and controller `L1`/`R1` still switch the four main screens cleanly.
   - Tightened tab ink, button, and sheet transition timings across the app for a snappier feel.

2. **Play Focus (`17e83a8`, polish in final commit)**
   - Rebuilt **Play → Focus** around the Pomodoro centerpiece in the `done/by` style: current task title, large tappable Doto timer with live progress track, `done/by` time right above, and **one primary button** (`Set done` / `Done` / `Start …`).
   - Moved all secondary controls (Pause/Resume, `+5/+10 min`, full dial, standalone Pomodoro, Skip, Later, Optional/Must-do, I'm behind, next-task tweaks, Notifications, Wake-up time, Edit plan, quick links) behind one **⋯ More** button opening a mobile-first bottom sheet.
   - Added swipe-to-finish on tasks in both **Play → Focus** and **Play → List**, with a quiet first-time hint (`← Swipe task to finish →`) that hides permanently once you complete your first swipe.
   - Left Claude's end-of-timer choice prompts (`.nowc.ended` / `.endActs` / `#endBar`) untouched.

3. **Hero wave & ripple (`89bb3e8`)**
   - Upgraded `#dots` (`src/fx/dots.ts`) behind the `done/by` time with a slow, continuous traveling dot wave.
   - Taps and swipes send an expanding accent ripple across the dot field.
   - Respects doneby's own reduced-motion setting (`S.RM` / `html.calm`, static grid with zero RAF) and automatically pauses whenever `document.hidden` is true or the hero is hidden/scrolled out of view.

4. **Levels 1–50, 20 profile icons, Collection & Play Colours removal (`38f7b75`)**
   - Built a 50-level progression curve (`src/core/xp.ts`) that gives 2–3 levels on a full first day (`Lv 2 = 71 XP`, `Lv 3 = 165 XP`, `Lv 4 = 285 XP`) and reaches **Level 50** at `71,418 XP` (about one year of steady daily use).
   - Every level `1..50` unlocks something original (colour, Play background, tree style/skin, rank title, profile icon, or sprite), with milestone unlocks (`★`) every 5 levels.
   - Never resets earned XP and never locks existing items: all 8 original accent colours and 7 original Play backgrounds remain unlocked at Level 1, and every Lv 2–10 threshold is lower than or equal to the old curve.
   - Upgraded the level-up toast (`src/features/xp/xp.ts`) to show a brief celebratory moment naming what unlocked (extra emphasis on 5-level milestones).
   - Created **20 original 16×16 pixel-art profile icons** (`src/core/avatars.ts`) that fill the circular avatar frame (`#acctFace`) instead of the Google photo (with 4 unlocked at Level 1 and 16 across Levels 4–50, plus `Google / default` always selectable).
   - Expanded **Collection** (`src/features/themes/themes.ts`) to browse and equip profile icons, rank titles, accents, Play backgrounds, tree styles/skins, sprites, and view the full Levels 1–50 unlock roadmap.
   - Removed the **Colours** button (`#coloursBtn`) from Play; tapping the `/` mark in `done/by` still cycles through unlocked accent colours.

5. **Inventory (`fd47274`)**
   - Built the **Inventory** screen (`src/features/inventory/inventory.ts`) with a monthly calendar heat map driven by recorded history (`eventsNow` + `realTime` + `classifyCalendarDay`), month stepping, Today jump, and heat legend.
   - Tapping any day opens its detail card below: tasks actually completed with measured vs planned times and timestamps, planned/skipped items, notes, expandable **Raw records** (event list + raw JSON), **Export day (.json)**, **Export CSV**, **Copy text**, **Open in Edit**, plus **Export everything** and **My data**.

6. **Stats (`377ace2`)**
   - Rebuilt **Stats** (`src/features/stats/stats.ts`) around configurable graphs and trends: **Time per activity**, **Done-by accuracy**, **Streaks** (with a 14-day consistency strip), **Planned vs actual** (`plannedVsActual` in `src/core/stats.ts`), and **Daily time** (with patterns & rankings).
   - Added a **Choose charts** toggle bar persisted in `Settings.statsCards` so you pick which graphs show.
   - Every chart shows **"Not enough data yet"** cleanly inside a framed empty state instead of rendering empty charts.
   - Removed the duplicate calendar from Stats now that **Inventory** owns calendar history (tapping the date header still routes to Inventory).

## Not done

- Physical touch-drag/swipe verification on a real phone (tested in headless Chrome 390×844 with touch emulation and 1280×800 PC, in both English and Japanese, light and dark; 0 console/runtime errors and 0px horizontal overflow).
- Live multi-device Google sign-in photo override test (verified locally with avatar switching to/from `Google / default` and `Red Fox` filling `#acctFace`).

## Choices

- **Play Focus layout on mobile**: Kept the hero `done/by` time visible right above the Focus card and tightened hero padding in Play mode so the `done/by` time, task title, large timer, main button, and `next` line all fit in one 390×844 viewport without scrolling.
- **Play → List gesture priority**: Swiping an open row in Play → List finishes the task (matching the swipe rule), while long-press reordering remains in Edit → List so the two gestures never fight.
- **Profile icon shape**: Rendered `#acctFace` and Collection avatar previews in a clean circular frame (`border-radius: 50%`) filled edge-to-edge by the 16×16 crisp pixel-art SVGs, matching the request to fill the avatar circle while keeping all cards, buttons, and dots square.
- **XP curve & compatibility**: Kept `xpForItem` / `xpForDay` / `streakBonus` identical so earned XP never changes, capped level display at `LV 50/50` while total XP continues counting, and kept all 8 original accents + 7 original Play backgrounds unlocked at Level 1 so nothing already usable is ever locked.
- **Japanese wording**: Translated **Inventory** as `記録`, **Focus** sub-tab as `集中`, **Tree** as `ツリー`, and heat legend endpoints as `少` / `多` (`less` / `high` in English).
