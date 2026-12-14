# Next phases: plans, breaks, history and languages (Phases 7–10)

All 6 phases of `docs/TREE.md` (core tree, visual system, modules + Coffee module, themes & rarity, and Play mode)
are complete on `main`. This file is the roadmap for the next four feature phases, keeping the same conventions:
additive storage only, pure `src/core/` logic with `node --test` unit tests, zero `!important`, square pixels,
and headless browser verification at 390px and 1280px in light and dark.

---

## Phase 7 — Saved reusable plans & tree groups (done)

- **Saved reusable plans (`Settings.plans[]`):** save today as a named day template (e.g. *Workday*, *Gym day*,
  *Weekend*) with its order, sizes, lengths, reps, rests, breaks and sides. Load (replace today, with safety
  confirm when today has progress) or append any saved plan in one tap, including straight from an empty day.
- **Tree groups (`Settings.groups[]`):** reusable named activity bundles (e.g. *Morning routine* = Breakfast +
  Shower + Morning walk), resolving open question 1 in `docs/TREE.md`. Includes built-in starter groups plus
  building your own groups from today's leaves, one-tap drop onto the spine, and a quiet pixel group tag on
  grouped leaves (`Item.group`).
- Core logic in `src/core/plans.ts`, unit tests in `tests/plans.test.ts`, UI in `src/features/plans/`.

## Phase 8 — Interactive pixel break/recovery nodes & first-time onboarding (done)

- **Feathered wake/finish sky dissolves:** soft horizontal fade masks on `.capS::before` and `.capE::before` so sunrise/sunset pixel dissolves never cut off hard on the left and right.
- **Break & recovery nodes (`core/breaks.ts`, `spine/breaks.css`, tested in `tests/breaks.test.ts`):** pixel icons and recovery types (*Break*, *Stretch*, *Water*, *Fresh air*, *Eyes off*, stored as additive `Item.gbt`), interactive **pixel scissors snip button (`.bsnip`)** with a stepped blade-cut & pixel-spark animation + snip sound (`fx/sound.ts`) to delete any break (`gb: 0`), quiet `+ break` restore seam in Edit mode, and passing recovery prompts directly into Play mode's break countdown.
- **First-time onboarding (`features/onboarding/`):** skippable 3-step square-pixel tour opening once for brand-new empty workspaces (`Settings.onboarded`), with one-tap *Drop Morning routine* or *Start empty*, and replayable anytime via Settings → *Quick tour*.

## Phase 9 — Calendar & historical day viewer + Play swipe-to-complete (done)

- **Monthly pixel calendar heatmap & streaks (`core/history.ts`, `features/stats/`, tested in `tests/history.test.ts`):**
  monthly Mon–Sun pixel grid with 0–4 completion heat shading, month navigation, current & best streaks, and clickable straight from the top-bar date as well as the Stats button.
- **Historical day viewer:** clicking any calendar cell shows a clean read-only snapshot (wake/start/planned times, completed/skipped/not-reached leaves with tracked details, legacy coffee summary, and notes) without mutating past records.
- **Universal detail totals:** sums numeric module details across saved days (e.g. `Coffee · cups`, `Run · distance`, and any user-defined numeric fields) plus legacy `Day.coffee` compatibility.
- **Play-mode green swipe-to-complete (`features/now/swipeDone.ts`, `play.css`):** in Play mode, swiping right on an open item in `// list` (or an unfinished leaf on the spine) sweeps a live emerald-green confirmation gradient (`--confirm`), shows a pixel checkmark `DONE` / `SET DONE` badge past threshold, and plays a green confirmation flash on release.

## Phase 10 — Internationalisation (English, Japanese, German) + Play tree refinements (done)

- **Internationalisation (`core/i18n.ts`, `features/settings/lang.ts`, tested in `tests/i18n.test.ts`):** zero-dependency
  dictionary supporting English (`en`), Japanese (`ja`), and German (`de`), saved in `Settings.lang` with a live
  language switcher in Settings, locale-aware dates & calendar months, and automated key-parity tests across all 3 locales.
- **Play-mode tree green swipe-to-complete (`features/now/swipeDone.ts`):** moved exclusively to open tree leaves in
  Play mode (removed bottom swipe bar from `// list`), supporting horizontal swipe with a live emerald-green
  pixel-stepped confirmation gradient (`--confirm`), `DONE` / `SET DONE` pixel checkmark badge, and pixel-spark burst on release.
- **Pixel-dithered completed leaves & bounded tick box (`spine/tree-look.css`):** replaced solid-fill done cards with
  pixel-dithered green terminal frames and a `28×28` checkmark tile contained cleanly inside every leaf at both 390px and 1280px.
- **Real-time Play-mode current-time root (`#nowRoot`) & 24-hour Edit timeline (`core/timeline.ts`, tested in `tests/timeline.test.ts`):**
  pixel-art tree root marking the live `HH:MM` clock chronologically in 24h Edit mode (with optional 24h `planStart` on Wake + `+ Add earlier` button to plan activities before `now`, styled as subtle dashed past leaves) and anchored at real time in Play mode (completed leaves & wake-up scrollable above), plus real-time synced hero & trunk progress bars.
- **3D physical green flip-to-complete & Auto-Side organization (`features/now/swipeDone.ts`, `Settings.autoSide`):**
  swiping an open tree leaf in Play mode leans and physically 3D-flips the card across the spine with an emerald-green confirmation gradient and pixel sparks; `card sides` (`Alternating`, `Done → Left`, `Done → Right`) in `◈ theme` and Settings organizes completed vs open cards live across the trunk.

## Phase 11 — Pixel-art tree depth, energy flow, finish roots & expressive tree themes (done)

- **3-tone pixel trunk & detailed diamond junctions (`spine/tree-look.css`):** upgraded trunk with bark knots & highlights, 3-layer stepped pixel diamond nodes (outer rim, dark bezel, glowing center gem), and cohesive trunk+branch wood palettes while leaves vary richly per style.
- **Pixelated glowing energy progress bar (`spine/tree-look.css`, `spine/tree.ts`):** stepped pixel energy vein with glowing diamond-spark head flowing down the trunk toward the live current position / root (honoring `html.calm` reduced motion).
- **Theme-colored fading pixel roots at Finish (`core/branch.ts` `finishRootSVG()`, `spine/caps.ts`, `spine/caps.css`):** 2px-grid pixel-art spreading root system dissolving into the finish dusk background on desktop and phone, lighting up its energy vein when the day completes.
- **Movement-reactive pixel branches (`spine/branch.css`, `spine/tree.ts`, `spine/swipe.ts`, `now/swipeDone.ts`):** branches flex and highlight on hover, bend dynamically with vertical drag velocity, and lean with sideways flicks and Play-mode 3D green swipes.
- **7 original tree themes (`core/themes.ts`, `spine/themes.css`, `features/themes/`):** added **Oak** (woodland green leaves on oak bark), **Sakura** (blossom-pink leaves on dark cherry bark), and **Glitch** (wacky cyber cyan/magenta/acid-lime leaves on circuit-violet bark) alongside Terminal, Cedar, Signal, and Nightfall, with an upgraded live mini-tree preview.

## Phase 12 (Pass 1) — 3 Structural Architectures (Default / Organic / Mechanical), Curved Spine, Taller Roots & Detached Drag (done)

- **3 Architectures vs 7 Color Skins (`core/themes.ts`, `features/themes/`, `settings/theme.ts`):** separated structural architecture (`Settings.treeStyle`: **Default** clean straight constellation rail with zero randomness as the base default, **Organic** living curved tree, and **Mechanical** industrial pipes) from the 7 color skins (`Terminal`, `Oak`, `Sakura`, `Glitch`, `Cedar`, `Signal`, `Nightfall`).
- **Straight / Curved / Piped SVG Spine (`core/branch.ts` `spineSVG()`/`spineOffsetAt()`, `spine/tree.ts`, `spine/tree-look.css`):** full-height 2px-grid SVG spine with embedded glowing energy flowing along the exact geometry and `--sox` node/branch alignment.
- **Finish Base Art, Soft 4-Sided Sky Fades, End-of-Plan Divider & Wider Layout (`core/branch.ts` `finishBaseSVG()`, `spine/caps.css`, `tokens.css`, `index.html`):** taller deeply curved organic pixel roots (`144×46`), industrial manifold base, and minimal constellation anchor layered *over* the dusk dissolve (`z-index: 1`); 4-sided intersected fade masks removing hard top/bottom/side gradient cut-offs; generous Wake/Finish padding; clear `end of plan` divider below the tree; and wider desktop container scale (`860px` / `1080px` / `1260px` / `1420px`).
- **Detached-branch drag & nearest-slot highlight (`spine/tree.ts`, `spine/branch.css`, `spine/tree-look.css`):** removed the dashed `.tether` box during vertical drag in favor of an uproot/detach pop with pixel dust and live `.row.near` highlighting on the closest neighboring target slots.

- **Stationary Rep `+ −`, Unified Rep Styling, Branch Snip Scissors, Lower Finish Root & Pre-Wake Earlier Tray (`controls.css`, `breaks.css`, `caps.css`, `tree.ts`, `index.html`):** moved `+ −` rep buttons to the stationary top-outer edge of `.it` (zero shift when adding/removing reps) and styled rep tiles/progress bars to match the leaf's theme and uniform `34–36px` height; added branch-snip pixel scissors (`.lsnip`) with a safe 5-second Undo toast; moved finish roots to the bottom edge of the finish gradient with a quiet sneaky pixel-dotted line continuing down to optional `awake/by`; centered `#nowRoot` cleanly on the spine and placed the live real-time `#preWake` (`+ add earlier`) tray above Wake Up.

## Phase 12 (Pass 2) — 4th Leaf Size (XL / Anchor) & Floaty 4×4 Pixel Grid Resize UX (built on `tree`, browser check pending)

- **4 sizes ↔ 4 rarity tiers (`core/size.ts`, `core/types.ts`, `core/themes.ts`, `core/reps.ts`):** added `Size = 'xl'` (saved/exported as `anchor`), mapping 1-to-1 to the Anchor rarity; sizes are now small 0.54/46px, medium 0.72/68px, big 0.86/88px, anchor 0.98/112px (tested against `spine.css`). Anchor cards can have reps and can't shrink below big while reps exist.
- **Floaty 4×4 pixel grid resize (`core/size.ts` `gridFromPointer`, `spine/resize.ts`, `tree-look.css`):** dragging a corner now floats the leaf under the pointer (±10% fine-tune) with a live 4×4 grid HUD (1–4 squares small, 5–8 medium, 9–12 big, 13–16 anchor) showing cols×rows, tier and rarity name; arrow keys step across all 4 sizes.
- **Anchor everywhere:** Add sheet, Edit sheet, module editor, pips and file format accept `anchor`.
- Still to verify in a browser (390px and 1280px, light and dark): live grid HUD while dragging, anchor leaf at 390px with no overflow, keyboard stepping to anchor.

- Add a 4th leaf size (`xl` / Pillar → **Anchor** rarity) so all 4 rarity tiers map 1-to-1 to card sizes.
- Upgrade corner resizing into a floaty **4×4 pixel grid** (1–4 Small/Routine, 5–8 Medium/Steady, 9–12 Big/Keystone, 13–16 XL/Anchor) with smooth ±10% fine-tuning around the pointer.

## Phase 13 — XP & Unlockable Themes, Leaf Checklists & Nested "Done By What?" Section Goals (done)

- **XP, Levels & Unlockable Themes (`core/xp.ts`, `features/xp/`, `core/themes.ts`, `features/themes/`, `features/stats/`, tested in `tests/xp.test.ts`):** deterministic XP & levels computed from completed leaves (weighted by size/rarity + rep & full-day bonuses), floating square-pixel `+XP` / `LEVEL UP` pop on completion, Level & XP card in Stats, and 3 unlockable bonus colour skins (**Solaris** Lv 2, **Biolum** Lv 4, **Obsidian** Lv 6) alongside an *Unlock all skins* toggle (`dp-xp-unlock`).
- **Checklists on Leaves (`core/checklist.ts`, `features/sheets/sheet.ts`, `features/spine/row.ts`/`bind.ts`/`controls.css`, `features/now/now.ts`, tested in `tests/checklist.test.ts`):** additive `Item.checks` as an alternative to reps, inline step editor in the leaf Edit sheet, and interactive square-pixel checklists tucked under leaves on the spine and inside the Play-mode NOW card (ticking all steps completes the leaf; unticking reopens it).
- **Nested "Done By What?" Section Goals (`core/sections.ts`, `features/head/head.ts`, `features/spine/tree.ts`, `tree-look.css`, tested in `tests/sections.test.ts`):** automatic per-group finish times (`#secGoals` clickable hero pills + `.secEnd` spine milestones) for contiguous named tree-group runs (*Morning routine*, *Focus block*, etc.), leaving ungrouped days unchanged.
- **Zero `!important` across all CSS:** removed the last 3 legacy `!important` rules in `head.css` and `sheets.css`.

---

## UI feedback roadmap (`plans/ui-feedback-roadmap.md`)

- **Phase 1 — toolbar and spine cleanup (done):** removed the EDIT/PLAY badge, the plans/theme buttons in the plan bar (still in Settings, Add and the empty day), the floating scale chip, the `end of plan` divider and the "editing live plan · Back to play" banner. The list button matches the other plan-bar controls; reset today sits far right in the accent colour. The big finish time is compact outside Play mode. The `✂ finish` line in the free-time cut is gone; the finish sprite is hidden until it moves into the sky (Phase 3). Finish and bedtime sit further down the spine; the page is wider on desktop.
- **Phase 2 — time logic, proportional leaves, zoom (done):** a pinned leaf can never start inside the one before it (drops snap to just after it, with a shake); leaves are as tall as their length in Day and 24h; zooming eases in from the pointer; "free until bed" is right after midnight.
- **Phase 3 — living sky (done):** the sky wash is softer, keeps clear of the trunk, and is always on; a sun (day) or your finish sprite (night) sits at NOW and moves with the clock.
- **Phase 4 — NOW and the list (done):** NOW has fixed colours on every theme (black chip, white text, amber time). The list lines up by column (time, name, length) with breaks shown between leaves, icons beside names, and a **view** button: icon + name / name / icon, and which columns show (`Settings.listLabel`, `Settings.listHide`).
- **Phase 5 — starting a day (done):** the empty day's question sits in the middle between two sweeping branches. The starter asks the first start time once (`Day.planStart`); the rest are suggestions that follow from lengths and breaks (07:30 + 30 min → 08:00); changing one pins it. Equal-size activity tiles. Loading a saved plan or group onto an empty day asks the first start once.
- **Phase 6 — fixing the past, per-leaf rarity (done):** a finished leaf has ✎ in the list (also in Play): fix its name, start, finish, length, size or rarity; times stay consistent (`core/retro.ts`). Any leaf can pick its own rarity (`Item.rar`, `rarity` in the file format, optional). Note: fixing a past leaf changes the stats and XP worked out from it.
- **Phase 7 — drag onto a leaf to group (done):** hold a dragged leaf over the middle of another for about 0.3 s: it glows, and letting go groups the two (or joins that leaf's group), with Undo. Quick drags still just reorder. Keyboard: "group with previous / next" in the list editor. Touch on a real phone still to try by hand.
- **Phase 8 — continuous days (done):** scroll past bedtime into the next day, or above the wake-up into the day before, through a night band with a date notch (back to the first saved day, on to tomorrow). Past days are view-only on the tree (fix them in the list); the top shows "Past · date" and when the day really finished. Stats → Calendar → a day → "open this day on the tree". The "earlier today" text is gone. Trackpad and touch feel still to try by hand.

## Remaining future platform work

- Native Windows & mobile port via Tauri (after web app polish).
- Optional further sub-nesting of section goals (>1 level) if needed later.

---

## New-user flow (agreed Dec 2026, being built on `tree`)

1. **Landing page**, first visit only (until Get started is pressed; the logo can reopen it). The done/by slash
   is the main icon, also the browser tab icon. Left: icon, short blurb, Get started.
2. **Intro**: the 3-step box that explains the purpose (as before).
3. **Quick questions**, all skippable, all changeable later in Settings:
   - *What are you using this for?* Pick several (gym, reading, running, work, study, morning routine, …).
     Saved as `Settings.purposes`; for now it only suggests starter tasks in the guided quest. Full presets later.
   - *Where are you?* Pick the nearest city (pre-filled from the browser's time zone). Saved as `Settings.city`.
     Real sunrise and sunset are worked out offline from it (`src/core/sun.ts`) so leaves after dark show as
     night. Toggle: `Settings.sky`. No location permission.
   - *Track your wake-up?* Wake-up is optional, for people who track sleep. Off (`Settings.wake=false`): no wake-up
     header, and Play starts the day directly.
4. **Guided first quest** (not edit or play mode as such): add your first task, add another, snip one off,
   flick one across the spine, drag one up or down, preview the day, then press Play. Every step skippable.
5. **Preview my day**: a button in edit mode that plays the plan like a script (leaves fill, flip, complete),
   then puts everything back. Nothing is saved while it runs.
