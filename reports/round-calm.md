# Round Calm Report

## Done

1. **Play on desktop (`cd16ec2`)**
   - On desktop (`>=900px`), Play Focus uses the same wide layout as History (`記録`): sticky Focus on the left, today's real Activity-view tree (view-only, `#pastMore` still expandable) on the right.
   - Phone layout (`<900px`) and its swipe-down `#treePeek` drawer are unchanged.

2. **Calm it down (`050cdd5`)**
   - **Edit tree leaves (`src/features/spine/calm.css`)**: hid purely decorative dot strips (`.dd`) and corner marks (`.it::after`), hid redundant priority text badges (`.rtag:not(.guess)`) while keeping AI-guess badges visible and colored leaf frames intact.
   - On desktop hover/focus only (no layout shift): empty `+ tag`, leaf footer controls (`+ next task`, `- set`/`+ set`/`+ sets`), break scissors (`.bsnip`), drag grips, and corner resize dots stay quiet at rest and reveal immediately on hover or keyboard focus.
   - Moved `Restart clock`, `just this one`, and `+ add earlier` behind the `⋯` menu (both Edit's `planMenu` and Play Focus's `⋯ more`), keeping `just this one` visible on the hero only while it is active. Dropped the redundant `#ebS` line on normal today in Edit and hid the touch-only swipe hint on desktop.

3. **Explanations behind `ⓘ` & prose trim (`a7b60fd`)**
   - Added a reusable square-pixel `ⓘ` helper (`src/features/infoTip.ts`, `src/features/infoTip.css`) that works on hover, keyboard focus, and tap (clamped inside the viewport on 390px phones and desktop, without triggering parent tile clicks).
   - Tucked explanation lines behind `ⓘ` across Stats exports (CSV & `.doneby.json`), My data exports, Settings (`Look`, `Day`, `Plans & AI`, `Account & sync`, `My data`), and the task edit sheet; removed redundant filler lines from Settings section hints, Stats overview, and the brand menu.
   - **Delete-data warnings kept 100% visible**: `Erase everything and start over` warnings, typed confirmation prompts, delete undo banners, `Reset today`, `Load the example day`, and sync error/conflict prompts were never hidden.

4. **Three original characters (`b294fc5`)**
   - Retired the 11 old wake/finish spine sprites (`src/core/sprites.ts`, `src/features/spine/sprites.ts`, `tests/sprites.test.ts`, `#sprS`/`#sprE`).
   - Built three original 16×16 square-pixel companions (`src/core/companions.ts`, `src/fx/companions.css`): **Koma** (Lv 1 pixel cat), **Tomo** (Lv 3 square lantern-bot), and **Pip** (Lv 6 pixel sparrow), each with distinct `idle`, `focus`, `rest`, and `done` poses respecting reduced motion.
   - Companions appear **only** in Play Focus (quietly to the right on desktop at 48px, small at 28px on phone, zero overlap or layout shift) and **quietly once** beside the History header (`// History`).
   - Preserved all earned XP and level curves unchanged; replaced retired sprite level rewards (Lv 2, 3, 4, 5, 6, 8, 10) with original rank titles (`Early Bird`, `Steady Pace`), new pixel profile icons (`Red Lantern`, `Moon Crest`), and companion unlocks (`Tomo`, `Pip`).

## Not done

- Physical phone touch-gesture verification (verified in headless Chrome at `390×844` touch emulation and `1440×900` desktop in English and Japanese, `done/by` theme, light mode; real hardware touch drag/tap feel still benefits from a quick check on your phone).

## Choices

- **Theme styling left untouched**: avoided editing `looks.css`, `lookArt.ts`, `dots.ts`, `backdrop.*`, and `head.css` while Claude updated theme headers and animated backgrounds on `main`.
- **Zero-shift hover reveal**: positioned empty `+ tag` and leaf-footer controls so hovering or tabbing onto a card never shifts vertical leaf spacing.
- **`ⓘ` inside buttons**: rendered `.infoI` as `<span role="button" tabindex="0">` with capture-phase stopPropagation so tapping `ⓘ` inside a tile opens the tip cleanly without nesting `<button>` tags or firing the tile's action.
- **Companion placement**: anchored `.compSlot` to the top-right corner of Play Focus (with horizontal title padding so even long titles stay clear) and `.invComp` once inline beside `// History`, guaranteeing no element is ever covered or shifted.

## Before & After Screenshots (`done/by` theme)

### Edit — Desktop (1440×900)

| Before | After |
| --- | --- |
| ![Edit desktop before](./round-calm/edit-desktop-before.png) | ![Edit desktop after](./round-calm/edit-desktop-after.png) |

### Edit — Phone (390×844)

| Before | After |
| --- | --- |
| ![Edit phone before](./round-calm/edit-phone-before.png) | ![Edit phone after](./round-calm/edit-phone-after.png) |

### Play — Desktop (1440×900)

| Before | After |
| --- | --- |
| ![Play desktop before](./round-calm/play-desktop-before.png) | ![Play desktop after](./round-calm/play-desktop-after.png) |

### Play — Phone (390×844)

| Before | After |
| --- | --- |
| ![Play phone before](./round-calm/play-phone-before.png) | ![Play phone after](./round-calm/play-phone-after.png) |
