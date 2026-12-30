# Mobile pass (Antigravity)

30 December 2026. Phone-first polish (`< 720px`) across header, hero, plan bar, bottom sheets, list, settings, Anki default, and fixes; PC (`>= 720px`) stays unchanged.

## What changed

1. **Big `done/by` hero (`< 720px`)**
   - Placed the **`done/by`** logo wording (deliberately kept as `done/by` in English, Japanese, and German) and the huge finish time front and centre in both Edit and Play modes.
   - Dropped the extra lines and controls around the hero time on phones (`plan start`, `just this one`, `Restart clock`, block lines, progress bar, section pills); PC keeps its existing layout.
   - Tapping the hero `done/by` opens the same brand menu as the header logo.
2. **Always-on-top header + unified scroll morph**
   - Raised `.top` to `z-index: 35` so nothing scrolls over it, and positioned the pull-to-previous-day banner (`.dayNavBanner.top`) strictly below `--toph` (`z-index: 20`). Raised modal layers (`.pscrim`/`.plist`, `.sheet`, `.tpop`) above `.top`.
   - Replaced the binary phone scroll snap (`display: none` on `LV 1` and abrupt caption cutoff) with a single continuous scroll progress `--sp` (`0 -> 1`) so the hero, header `done/by` + time, compact `LV 1` badge, and icon captions all animate smoothly together into the compact header.
3. **Longer ± flicker (~4s) in both hero and compact header**
   - Extended `softTime` to hold the `+off` and `-off` shifted times for ~4 seconds total (2s `+off`, 2s `-off`) before reverting, and mirrored `.fuzzy` / `data-g` onto the compact header's `#miniT` time as well.
   - Compared displayed `HH:MM` rather than raw milliseconds so the 1-second tick loop never cancels an active flicker hold early.
4. **Less clutter on phones (`⋯` menu)**
   - Moved `今から始める`, `プレビュー`, `日付なしのプラン`, `今日をリセット`, `この日を書き出す`, and `過去に追加` into one `⋯` button (`#planMoreBtn`) on the right of `#planDayBar`, opening a bottom-sheet menu. Nothing is removed; PC keeps all buttons inline.
   - Tuned `#planDayBar` spacing so `< 12月30日(水) >`, `ツリー | コンパクト`, and `⋯` all sit cleanly on one row at 390px in Japanese and English.
5. **Mobile-first bottom sheets & touch targets**
   - Turned `.tpop` (Activity picker, Settings, Account, `⋯` menu, Brand menu, Reset) and `.sheet` (Task details, Break, Skip, Module editor) and slide-in `.plist` into full-width bottom sheets on `< 720px` with backdrop scrim, grab bar, swipe-down close, safe-area padding, and `44px` close buttons.
   - Activity picker uses single-column rows on phones with `44×58px` favourite and details buttons (no tiny `28px` icons or wrapped badges).
   - List keeps both the `Tree / List` toggle (`#lvB`) and `Tree / Compact` switch (`#sideSw`), with bigger checkboxes (`36px`), icons (`28px`), and row action buttons (`40px`), plus `16px` inputs to avoid iOS zoom.
   - Settings 4-tab bar fits `見た目 | 1日 | プラン | データとヘルプ` on one line with `46px` tabs and large controls.
6. **Anki without default `0/50` counter**
   - Removed default `type: 'counter'`, `goal: 50`, `unit: 'cards'` from the built-in `anki` entry in `src/core/content.ts`.
   - Adding a counter stays one tap away when customising an activity or task; existing saved days with counters keep working untouched.
7. **Fixes**
   - **Free time wording:** list free-time rows now use `tx('free time')` (`空き時間` in Japanese, `Freie Zeit` in German) instead of `tx('free')` (`無料` / `gratis`, kept for free home coffee). Updated `i18n.ts` `freeTime` to `空き時間` (JA) and `Freie Zeit` (DE).
   - **Single banner after paste + translated setup offer:** `src/features/setup/hook.ts` now waits until `#snipToast` clears before showing `#suOffer` (and dismisses `#suOffer` if another toast opens), and translates every string in the setup banner and card notice via `tx(...)`.
   - **Part-of-day `done by` time input:** widened `.plBy` from `62px` to `min-width: 112px` (and phone `input.plTi` to `min-width: 108px`) so `18:00` plus the mobile clock icon never clips.

## Choices made while you were away

- **Hero in Edit and Play modes:** kept the huge `done/by` + time look identical in both Edit and Play modes on phones so the top of the app feels consistent instead of shrinking to 34px in Edit mode.
- **Level badge in compact header:** kept `LV 1` (with its mini bar) smoothly compacting inside the scrolled header instead of hiding it, since it fits cleanly alongside `done/by 12:25` and the 3 icon buttons at 390px with 0px overflow.
- **± flicker hold:** split the ~4s hold into 2s `+off` then 2s `-off` after a quick glitch-in so both sides of the estimate are clearly visible before reverting.
- **`⋯` menu placement:** placed `⋯` on the right of `#planDayBar` (hidden in Play mode, matching `.planActs`) and kept `#aplT` ("use this plan today") directly visible when building a dateless plan.
- **Single-column activity picker on phones:** switched `.tiles` from 2 columns to 1 column under 720px so Japanese titles + "on day" badges never collide with `44px` star and chevron buttons.

## Before & after (390×844 touch phone)

### Top & plan bar (Japanese light)

| Before | After |
|---|---|
| ![Before: Japanese light top and list](mobile-antigravity/before/ja-light-list.png) | ![After: Japanese light top](mobile-antigravity/after/ja-light-top.png) |

### Scrolled compact header & `⋯` actions menu

| Before (scrolled) | After (scrolled) | After (`⋯` menu) |
|---|---|---|
| ![Before: scrolled header](mobile-antigravity/before/ja-light-top.png) | ![After: compact header](mobile-antigravity/after/ja-light-scrolled.png) | ![After: more actions bottom sheet](mobile-antigravity/after/ja-light-more.png) |

### List view & part-of-day `done by` time field

| Before (`18:0` cut off) | After (`18:00` full, big controls) |
|---|---|
| ![Before: list with cut-off time](mobile-antigravity/before/ja-light-list.png) | ![After: mobile list view](mobile-antigravity/after/ja-light-list.png) |

### Activity picker & Anki (no default `0/50`)

| Before (floating popover, `50 枚`, tiny icons) | After (bottom sheet, 44px icons, no counter) |
|---|---|
| ![Before: activity picker](mobile-antigravity/before/ja-light-add.png) | ![After: activity picker bottom sheet](mobile-antigravity/after/ja-light-add.png) |

### Settings & task details bottom sheets

| Before (floating popover) | After (Settings bottom sheet) | After (Task details bottom sheet) |
|---|---|---|
| ![Before: settings popover](mobile-antigravity/before/ja-light-settings.png) | ![After: settings bottom sheet](mobile-antigravity/after/ja-light-settings.png) | ![After: task details bottom sheet](mobile-antigravity/after/ja-light-details.png) |

### Play mode (Japanese dark) & English dark

| Japanese dark (Play) | English dark (Edit) |
|---|---|
| ![After: Japanese dark play mode](mobile-antigravity/after/ja-dark-play.png) | ![After: English dark edit mode](mobile-antigravity/after/en-dark-top.png) |

### PC check (1280×800 light — unchanged)

![After: PC 1280x800 light](mobile-antigravity/after/pc-light.png)

## How it was checked

- **Automated checks:** `npm test` (408/408 passing, including new Anki default/optional-counter test), `npm run build`, and `npm run format:check`.
- **Headless Chrome (`390×844`, touch emulation enabled) & PC (`1280×800`):** verified in Japanese and English, light and dark modes, with 0 runtime errors and 0px horizontal overflow across all phone states (`sp=0`, `sp=0.52`, `sp=1`, list, add, details, settings, `⋯` menu, play).
- **Verified behaviours:** smooth `--sp` header morph with `.top` `z-index: 35 > 6`; ± flicker holding on both `#fin` and `#miniT`; paste import showing `#snipToast` first and Japanese `#suOffer` only after the toast clears; `plBy` width `112px` with full `18:00`; `Anki` showing `20分` without `0/50`.
- **Not tested:** physical iOS/Android phone touch scrolling, swipe-to-dismiss inertia, and native mobile virtual keyboard resizing.
