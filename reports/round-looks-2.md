# Round Looks 2 — Fixes & Themes (`2026-12-31`)

## Done

1. **The spine is back** (`src/core/fitTree.ts`, `src/features/spine/prog.ts`, `src/features/spine/scale.ts`, `tests/fitTree.test.ts`)
   - Stopped measuring hidden `.capE > i` markers (which had `display: none` and collapsed `#spineTrack` to `0px`, sliding Edit hour marks to the left edge).
   - Added `computeSpineSpan()` and `spineCenterX(list)` to derive the trunk axis from visible diamonds / `#list` and span continuously from the first leaf through every diamond to the lowest visible anchor (`done/`, last leaf, or bedtime), with the filled energy track ending at `now`.
   - Added unit + source-guard regression tests in `tests/fitTree.test.ts` that fail if the spine height is `0` on a day with tasks or if `.capE i` is measured again.

2. **The bottom of the page** (`src/features/spine/scale.ts`, `src/features/spine/fog.css`, `src/features/spine/spine.css`, `src/features/spine/caps.css`, `src/features/now/todayTree.css`, `docs/SPEC.md`)
   - Bound `#nightBand` strictly to `.foot`'s width and top border line so nothing ever renders behind `© sumafujiko`, `privacy`, or `github`.
   - Added a soft horizontal mask fade on both sides of `#nightBand` so night never forms a hard box.
   - Removed excess bottom padding on `.planSec` and `margin-top: auto` on `.foot`, placing bedtime cleanly ~32px above the footer line (short days end naturally earlier).
   - Fixed the night-tint selector in `fog.css` from `[data-look='blueprint']` to `[data-look='draft']`.

3. **Focus panel** (`src/features/now/now.ts`, `src/features/now/stage.css`, `src/features/now/now.css`, `src/features/now/todayTree.css`)
   - Pulled `.focusRail` up to ~24px below the `done by` time (aligned near the first leaf) and kept it sticky near the top of the window while scrolling.
   - Made **Start / Pause** (`#tbtn`) the main full button with pixel symbol and word beside secondary **Done** (`#done`); tapping the clock still toggles play/pause.
   - Moved the app launcher (`Open YouTube`, etc.) onto its own clearly secondary row with icon and full name—zero clipping across English, Japanese, German, and 390px phone.

4. **Motion when things open** (`src/fx/fold.ts`, `src/styles/fold.css`, `src/styles/index.css`, `src/fx/slide.ts`, `src/features/settings/help.ts`, `src/features/settings/settings.css`, `src/features/settings/settings.ts`)
   - Built one universal delegated unfold/fold-back controller (`src/fx/fold.ts` + `src/styles/fold.css`, 210ms open / 195ms close, turning arrow, rapid-tap safe) covering every native `<details>` across the entire app—including unowned screens (`ple-more`, `mdMore`, `stbl`, `invJson`, `iFix`, `lkDays`, `stMore`, `addMore`, `ob-clkDet`) without editing those files.
   - Made `slideIn()` cancel overlapping animations cleanly so rapid Settings page switches, What's new opens, and History day opens stay smooth and never stall.
   - Wired strictly to the app's own motion setting (`S.RM` / `html.calm`), ignoring OS `prefers-reduced-motion`.

5. **Three themes redesigned** (`src/fx/lookArt.ts`, `src/features/themes/looks.css`, `src/core/looks.ts`, `src/core/avatars.ts`, `src/core/texts.ts`, `src/features/spine/fog.css`, plus minimal 2-name unlock sync in `src/core/xp.ts` required by `tests/looks.test.ts`)
   - **Notebook (`stitch`, LV 7)** — replaces *Running Stitch*. Cream A4 ruled paper with subtle squared guides, double red margin, square binder punch holes, and quiet margin doodles (coffee cup, star, arrow, tick, bookmark) that draw and fade in blue ink (light) or chalky ink on dark charcoal paper (dark).
   - **Tree Shade (`draft`, LV 12)** — replaces *Blueprint*. Redone a second time after the first visual pass looked too oval/blobby: now uses handcrafted notched square-pixel leaf clusters with sunlit/moonlit rims, dappled sky-peeks, an organic tapered trunk and forked boughs on the right edge (leaving plenty of open space for the center spine), swaying hanging twigs, drifting leaves, sunbeams by day, and a crisp crescent moon + twinkling stars by night.
   - **First Light (`dawn`, LV 30)** — strengthened with a big glistening pixel sun over a warm orange/pink/gold horizon that tracks real time of day (sunrise → midday → sunset), pixel-dithered radial glow (no harsh concentric bands), horizon reflections, and a deep warm post-sunset sky in dark mode (never plain black).
   - **Bonus fix caught in screenshots:** LightningCSS lowers `light-dark()` on `:root`, which caused light-mode top bars (`.lookHead`) to inherit dark `--ink` across all six themes. Set explicit light ink on `.lookHead` in `looks.css` so every header reads crisply in both light and dark mode.

## Not done / Couldn't test

- **Real-device phone feel & battery draw:** Checked at `390×844` touch emulation in headless Chrome, not on a physical phone screen or over a long battery session.
- **Unowned custom non-`<details>` fold-outs (note for Claude):** Native `<details>` elements everywhere in the app are automatically animated by `src/fx/fold.ts`. A few custom controls in unowned files toggle `aria-expanded` or `hidden` by rebuilding DOM directly and cannot be wrapped cleanly from `src/fx/` alone:
  - `src/features/friends/friends.ts` (`[data-fr="blocked"]` and friend cards)
  - `src/features/data/data.ts` (`.mdRow` / `.mdX` expandable rows)
  - `src/features/infoTip.ts` (`.infoI` inline info popovers)
- **Minimal off-limits touch:** Updated only the two theme display names (`'Running Stitch'` → `'Notebook'`, `'Blueprint'` → `'Tree Shade'`) in `src/core/xp.ts` (`LEVEL_UNLOCKS`) because `tests/looks.test.ts` strictly asserts those strings match `LOOKS[].name`.

## Choices

- **Theme names (kept saved IDs `stitch`, `draft`, `dawn` and unlock levels 7, 12, 30):**
  - `stitch`: **Notebook** (EN) / **ノート** (JA) / **Notizbuch** (DE)
  - `draft`: **Tree Shade** (EN) / **木かげ** (JA) / **Baumschatten** (DE)
  - `dawn`: **First Light** (EN) / **夜明け** (JA) / **Erstes Licht** (DE)
- **Second pass on Tree Shade:** Comparing all six themes side by side showed the first Tree Shade canopy looked like translucent overlapping ovals and the phone crescent moon collided with the tabs. Rebuilt the canopy with solid notched pixel-art leaf clumps + tapered forked branches and moved the crescent moon into unobstructed sky on desktop, phone, and preview cards.
- **Notebook doodle placement:** Placed desktop doodles in the open right margin and lower-left margin so the Focus panel never cuts a doodle in half.
- **Fold timing:** Used 210ms open / 195ms close with `cubic-bezier(0.22, 1, 0.36, 1)`—snappy enough for repeated taps while clearly readable.

## What to test

1. Open **Play** and **Edit** in Activity, Day, 24h, and Hours views (including an empty day and a day without bedtime): confirm the continuous spine runs through every diamond and hour marks stay centred on the trunk.
2. Scroll to the bottom of a day in dark and light mode: confirm bedtime sits just above the footer line and the footer strip (`© sumafujiko`, `privacy`, `github`) is plain with no night tint behind it.
3. Check the **Focus** panel with a YouTube or Anki task in English, Japanese, and German: confirm **Start** and **Done** sit side by side, tapping the clock still works, and the app button shows its full name on its own line.
4. Tap rapidly on **Settings → Help** questions, switch Settings sub-pages, and open a day in **History**—then switch **Motion → Reduced** and confirm everything snaps instantly.
5. Open **Collection → Themes** in light and dark mode, switch through all six themes (especially **Notebook**, **Tree Shade**, and **First Light**), and check them on your phone too.

---

## Before & After

### 1. Spine restored (Play & Edit)

**Before** (`#spineTrack` collapsed to `0px`, Edit hour marks drifted left):

![Before — missing spine](round-looks-2/before-1-spine.png)

**After** (continuous spine from first leaf through every diamond to bedtime):

![After — continuous spine](round-looks-2/after-1-spine.png)

### 2. Bottom of the page (night band & footer)

**Before** (night tint bled behind the footer with a large empty gap under bedtime):

![Before — night behind footer](round-looks-2/before-2-bottom.png)

**After** (bedtime ~32px above the footer line, soft faded night ending cleanly at the footer):

![After — clean footer and bedtime ending](round-looks-2/after-2-bottom.png)

### 3. Focus panel

**Before** (centred low with a big gap under the done-by time, tiny play icon, clipped app label):

![Before — Focus panel](round-looks-2/before-3-focus.png)

**After** (positioned closer under `done by`, clear Start + Done buttons, full secondary app button on its own line):

![After — Focus panel](round-looks-2/after-3-focus.png)

### 5. All six themes side by side (light & dark)

![All six themes side by side in light and dark](round-looks-2/themes-six-all.png)
