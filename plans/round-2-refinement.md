# Plan: Round 2 refinement (`round2-refinement`)

Status: **Steps 1–8 complete** on branch `round2-refinement`.

> Note: `plans/round-2-refinement.md` was not committed in the earlier session, so this plan was reconstructed from the verified commits on `round2-refinement` (`e30eeec`, `d7beb60`, `4fc9c87`, `5022845`) and the Step 8 brief, then updated with final verification results.

---

## Completed work

### Steps 1–7 (completed in earlier commits on `round2-refinement`)

1. **Rounder shared mascot and interactive landing example** (`e30eeec`) — **done**
   - Extracted shared pixel mascot art (`src/features/onboarding/mascotArt.ts`, `mascot.ts`, `tests/mascot.test.ts`).
   - Built interactive landing preview (`src/core/landingDemo.ts`, `src/features/onboarding/landing.ts`, `landing.css`, `tests/landingDemo.test.ts`).

2. **Onboarding refinements** (`d7beb60`) — **done**
   - Single animated panel, side guide, interactive 24-hour wake/bed clock with sleep arc (`src/core/clockMath.ts`, `src/features/onboarding/clock.ts`, `onboarding.ts`, `onboarding.css`, `tests/clockMath.test.ts`), and simpler fixed blocks.

3. **Timeline, free time, and proportional leaves** (`4fc9c87`) — **done**
   - Finish and bedtime nodes sit directly on their clock times on scaled views (`src/features/spine/caps.ts`, `caps.css`, `scale.ts`).
   - Real free-time windows (`src/core/timeline.ts`, `src/core/plan.ts`, `tests/freeTime.test.ts`) with a `free` toggle button (`#freeSw`, `Settings.freeView`) and hatched `#freeBands` overlay.
   - Leaves sized proportionally by their own duration in Day and 24h scales (`src/core/size.ts`, `tests/size.test.ts`, `spine.css`).

4. **Day switching, ghost-leaf empty day, and quest dock polish** (`5022845`) — **done**
   - Smoother vertical day-switch animation (`src/features/spine/scale.ts`).
   - Ghost-leaf empty day prompt matching the active scale (`src/features/spine/tree.ts`, `spine.css`, `src/core/i18n.ts`).
   - Higher quest panel position with compact text skip buttons (`src/features/onboarding/quest.css`).

### Step 8: Full-width backgrounds, less blur, brighter outlines — **done**

- **Full-width viewport backgrounds & visual effects:**
  - Extended `#skyWash`, `.daySeam .nbSky`, `#freeBands`, `#list > .row.pastWash::before`, `.planSec > .sh::before` (sticky plan toolbar), and desktop `#dayAfter .finCut` across the full viewport width (`left: calc(50% - 50vw); right: calc(50% - 50vw)`) with zero horizontal overflow.
  - Updated `renderSkyWash()` and `renderFreeBands()` in `src/features/spine/scale.ts` to compute `--sx` (trunk clear lane), `--orb-r` (sun/moon position), and `--fb-x` (free-time label alignment) relative to the full-bleed containers so alignment holds at 390px, 1280px, 1440px, and with the side `// list` panel open (`html.lvOn`).
  - Placed `#freeBands .freeBand span` on the right on phone widths (`max-width: 719px`) so it stays clear of the left-aligned spine and hour labels.
- **Reduced blur, especially near the top:**
  - Reduced `.top` (`head.css`) from `blur(14px)` / 85% opacity to `blur(3px)` / 94% opacity.
  - Reduced `.planSec > .sh::before` (`spine.css`) from `blur(10px)` / 88% opacity to `blur(2px)` / 95% opacity.
  - Reduced `.sheet` modal scrim (`sheets.css`) from `blur(8px)` to `blur(3px)`.
  - Fixed `-webkit-backdrop-filter` ordering ahead of standard `backdrop-filter` so Vite's LightningCSS retains both properties in production builds.
  - Tightened `.hero::after` top/bottom fade (`14%` / `82%`) so the top pixel dot field stays sharp, and replaced `#skyWash > .skyNow`'s 24px soft smear with a crisp 2px pixel horizon ray.
- **Brighter, active outlines and highlights:**
  - Restored the square-pixel pointer-tracked leaf border highlight (`.it::before` using `--mx` / `--my` from `src/app.ts`) in `src/features/spine/tree-look.css` (using `inset: 0` so it never clips in `zoomHour`/`zoomDay`, and excluding `.bonding` so drag-to-group links stay intact).
  - Removed the `.row.L > .it` `box-shadow` override in `spine.css` that had been hiding active/hover/drag shadows on left-side leaves.
  - Brightened hover, focus-within, current-leaf (`.row.cur > .it` with subtle stepped pulse honoring `html.calm`), drag/nearest-slot, swipe-landing, done-leaf, rarity-tier (`themes.css` with `--hi-col: var(--tier)`), corner brackets (`.crn`), NOW card (`.nowc`), `#nowRoot .nrPill`, ghost leaf (`.empty .ghost`), and toolbar button hover outlines.

---

## Verification

- `node --test tests/`: 209/209 passed (including `tests/size.test.ts` CSS parity).
- `npm run typecheck` (`tsc --noEmit`): passed.
- `npm run format:check` (Prettier): passed.
- `npm run check:examples`: passed.
- `npm run build` (`tsc --noEmit && vite build`): passed.
- Zero `!important` rules across `src/**/*.css`.
- Headless Chrome screenshots inspected at 390px, 1280px, and 1440px in light and dark modes (Day, 24h, Play + rarity, empty day, list panel open, hovered leaf), verifying `overflow: false` and crisp readability.

## Remaining / manual checks

- Real-phone touch drag, pinch zoom, and trackpad day-seam feel cannot be verified in a headless desktop browser and should be checked by hand on a device.
- Pre-existing minor visual notes observed outside Step 8 scope:
  - In Day scale, an hour label can occasionally sit behind a break chip (e.g. `13:00` behind `15m · water`).
  - When opening the desktop `// list` side panel, `#spineTrack` realigns on window resize rather than the panel transition end.
