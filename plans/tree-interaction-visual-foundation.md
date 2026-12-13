# Plan: tree interaction and visual foundations (Phase 1)

Status: **draft, waiting for review.** Nothing in `src/` has been changed for this plan.

## 0. What is there today (checked in the repo, 13 Dec 2026)

Branch `tree`, with a large **uncommitted** change on top of `68a465b` (27 files, about +2,700 / −460 lines,
plus new `spine/mode.ts`, `spine/resize.ts`, `spine/swipe.ts`). Baseline on that working tree:
`npm test` 28/28 pass, `tsc --noEmit` clean, `npm run format:check` clean.

Much of what the task asks for already exists in some form. This plan builds on it rather than replacing it.

| Requirement | What exists now | Where |
|---|---|---|
| 1 Connectors | A straight, horizontal dashed `.lnk` (24px; 14px on phones) from leaf to node. Pixel diamond nodes. A pixel elbow tether while dragging. No diagonal positioning. | `tree.ts rowHTML`, `spine.css` ~791, ~2660, ~1210 |
| 2 Flip / drag | Flick in the inner 30% of a leaf turns it over the spine (3D hinge, mirrored grab point, pixel wind `gust`). The rest of the leaf drags it up/down (stream chevrons, `dust`, landing burst). Long-press (320ms) for touch. Flip is desktop-only (≥720px). | `swipe.ts`, `tree.ts bindRows/startDrag` |
| 3 Rep controls | `.rctl` with dashed `+` and `−` inside `.lfoot` under the leaf (and under the reps when there are any). `−` is invisible until hover/focus. `.rctl` is `left:0` on both sides, so it sits at the **outer** edge for left leaves and the **inner** (spine) edge for right leaves. | `tree.ts` ~329, `spine.css` ~2364 |
| 4 Resizing | Done: drag either outer corner (`.rsz rt/rb`), ±10% fine-tune saved as `Item.dim`, pops into the next size, flashes the size name, resists when reps block it, arrow keys. | `resize.ts`, `core/reps.ts resizeBlock/resize` |
| 5 Creation | The `+` under a leaf opens a "shell" in the tree containing the **whole** Add sheet (size chips, all tiles, details, custom name, import). ✕/Esc cancels. Empty day uses the Add sheet. | `tree.ts openShell`, `sheets/add.ts openAdd` |
| 6 Reps/rest | Rules and maths in `core/reps.ts` (rest only between reps, `MAX_REPS` 20, `canRemoveRep` down to standalone). Chain-link rests; 10+ reps as one segmented bar. 28 tests. | `core/reps.ts`, `tests/` |
| 7 NOW scan | `::before` scanlines (1px lines, 3px gaps) + `::after` band: full-colour 8px leading edge, 7 uneven trail steps (16/24/…/16px, alpha .08→1), "ragged" columns at 55–85% alpha, moves in `steps(110)` regardless of card height. | `now.css` ~291–375 |
| 8 Wake/finish | Two pixel diamonds (`.capS i`, `.capE i`) with labels. `capS` opens the wake sheet; `capE` has no click. `progBar()` measures both diamonds. | `index.html` ~99, `caps.ts`, `tree.ts progBar` |
| List mode | Shows size pips only; size is changed with the chips in the edit sheet (`openDur`). | `list.ts`, `sheet.ts` ~143 |

**Problems found while reading** (fix as part of the step that touches them):

- **Size widths are out of step.** `resize.ts` uses `CW = 0.60 / 0.78 / 0.92`, the CSS uses `--cw: 0.56 / 0.74 / 0.91`
  (the brief says 56/74/91). The resize maths picks sizes against the wrong widths, so a leaf can jump a little
  on release.
- **Rep controls are mirrored wrongly** (see table): they change corner depending on the side. Likely the main
  cause of "controls jumping".
- `spine.css` is 3,094 lines with the same selectors redefined several times in the `look` layer (`.subs`,
  `.sgrid`, `.cap i`, `.slot`…). Later rules silently win. New work goes in new, small CSS files instead of
  growing it further; no clean-up of old rules beyond what a step replaces (unrelated refactoring is out of scope).
- Old leftovers: a base-layer `.radd` rule (~215) for a button that no longer looks like that, and `.press` uses
  `!important` (against AGENTS.md). Only touched if a step needs to.

## 1. Before starting: decisions for the owner

These change what gets built. A recommended default is given for each; I go with the default unless you say
otherwise.

1. **Commit the current work first?** The 2,700-line uncommitted change is the base for everything here.
   *Default:* commit it as one checkpoint on `tree` before step 1, so each step below is its own small, reviewable
   commit and can be undone on its own.
2. **What "diagonal" looks like.** *Default:* the node stays on the spine at the leaf's start time; the leaf sits
   a little **higher** than its node (about 16px on desktop), and the branch climbs from the node up and out to
   the leaf's inner edge, like a real branch. Phones (one column, spine on the left) use the hook shape only.
3. **"Glow above, dashed box underneath" (rep controls).** *My reading:* the dashed `+ −` box tucks under the
   leaf's bottom edge (the leaf's border overlaps it), and the hover/focus glow is drawn on top of the leaf so it
   is never cut off. Correct me if you meant something else (for example the NOW/current-leaf glow).
4. **Categories in the module picker.** Modules have no category field today. *Default:* a small fixed map for
   built-ins in `core/content.ts` (for example **Body**: walk, run, gym, shower · **Mind**: read, meditate, fun
   reading · **Food**: breakfast, lunch, dinner, coffee, cooking · **Free time**: games). Personal modules are
   grouped as **Your modules** and **Your cards** (`Settings.lib`). Nothing new is saved; categories for your own
   modules come in Phase 2 with the module architecture.
5. **Empty day.** *Default:* "WHAT'S YOUR FIRST TASK?" opens the new compact leaf right under the wake node
   (same flow everywhere). The full Add sheet stays reachable from a "more…" link in the bubble (custom name,
   details, paste a plan).
6. **Sprites and the nodes.** *Default:* the pixel diamond stays as the spine anchor (the progress bar and drag
   limits measure it); the sprite (about 24×24 px, drawn on a 12×12 or 16×16 pixel grid) sits beside the label.
   Clicking wake still opens the wake sheet and also plays the animation; clicking finish only plays the animation.
7. **NOW scan, "first shading layer".** *My reading:* the bright leading rows of the sweep. The static scanlines
   behind are what make the gaps, so they go (or become solid).

## 2. Things to keep working (regression list)

Check these after every step, not only at the end.

- Keyed rows: `renderList` + `rowCache` + `morph`; never rebuild rows with `innerHTML` (no refresh flash).
- Flip: inner-30% flick, 40px commit, lean, mirrored grab, wind streaks, reps fold/unfold, ← → on the grip.
- Vertical drag: grip and body, 4px mouse threshold, 320ms touch long-press, live side change, dust, stream,
  slot, tether, clamp between wake and awake/by, auto-scroll, Esc and the bottom cancel zone, untick-by-drag
  sheet for done leaves, click-eating after release.
- Resize: both outer corners, ±10%, size pops, refuse with reason, arrow keys, `dim` saved/cleared.
- Reps: rest only between reps; `MAX_REPS`; ticked reps locked (shake); `−` down to a standalone card; Reading
  never below 1 rep; big with reps can't shrink; small has no reps.
- Play mode locks all of the above; edit mode shows the controls.
- The app's own motion setting (`S.RM`); **do not** follow the OS reduced-motion setting.
- Sheet actions that change the day set `pendingRender = true` before `closeSheet()`.
- Storage keys, field names, card keys and the doneby file format do not change. No new saved fields are planned
  in this phase (if one turns out to be needed, it is additive and I ask first).
- Tree and list show the same data; list keeps its grip reorder and the edit sheet keeps its size chips.

## 3. Implementation order

Each step is one commit, can be tested on its own, and leaves the app working. Low-risk, self-contained steps
come first; the steps that change the leaf's geometry come later so they are done once, on settled layout.

### Step 1 — NOW card scan (req. 7)

Files: `now/now.css`, `now/now.ts` (one CSS variable).

- Remove the gapped `::before` scanlines (or make them a solid, very faint tint).
- Rebuild the band on a strict 4px pixel grid: leading row(s) at reduced strength (about 55% instead of 100%),
  then 6 equal trail rows with an even alpha ramp (for example 45, 36, 27, 18, 10, 4%), each exactly 4px.
- No transparent gaps: ragged columns stay only as small brightness differences, all opaque within the band,
  aligned to 4px.
- Movement in whole 4px steps: `now.ts` sets `--scan-steps` from the card's height (ResizeObserver), so the
  `steps()` count matches the distance and rows never land between pixels.
- Same 12s rhythm, sweep, fade, rest. Off with reduced motion (as now). Timer code untouched.

Test: screenshot frames mid-sweep at 390 and 1280, light and dark; zoom to check for gaps; timer still counts.

### Step 2 — Wake and finish sprites (req. 8)

New files: `src/fx/sprite.ts` (draws a sprite from ASCII art, plays frames), `src/features/spine/sprites.ts`
(the two characters), `src/features/spine/caps.css`. Small edits: `index.html` (a `<span class="spr">` in each
cap), `caps.ts`, `app.ts` (click on `capE`), `styles/index.css`.

- Sprites are written as ASCII grids in the code (one character per pixel, `.` empty, letters = palette slots),
  which is where the terminal look comes from, and drawn as SVG `<rect>`s with `crispEdges`. Palette slots map to
  tokens (`--ink`, `--mut`, `--acc`, plus two warm/cool tints mixed from tokens), so light and dark both work.
- Wake: a small original rooster with a half sun behind it. Animation (about 0.9s, 5–6 frames): the sun rises a
  few pixels, the rooster lifts its head and crows (a tiny ASCII `*` or `~` burst), back to rest.
- Finish: a sleepy crescent moon with a nightcap above a setting sun line and 2–3 stars. Animation: the moon
  yawns, stars blink in turn, a `z` floats up one pixel at a time, back to rest.
- Static frame by default. One play per interaction (click/tap, Enter/Space on focus); a second click while it
  plays is ignored. Ends on the static frame. No loops, no timers left running. Reduced motion: no animation.
- No wake-time tracking or play-mode behaviour is added.

Test: click each node at 390 and 1280, light and dark; the wake sheet still opens; progress bar and drag limits
unchanged (they measure the diamonds); no console errors.

### Step 3 — Reps and rest presentation (req. 6)

Files: `core/reps.ts` (only if a rule bug turns up), `tests/rest.test.ts`, `tests/reps.test.ts`, `spine.css`
rep rules (replace, don't add another override), maybe `tree.ts rowHTML`.

- Tests first (no DOM): 1 rep has no rest; n reps have exactly n−1 rests; `−` from 1 rep returns a standalone
  card with its minutes intact; `−` never removes a ticked rep; rest changes never change `repsDone`; total
  minutes = `n·m + (n−1)·rest`, and `minutesLeft`/`repStartOffset` agree with it.
- Visual: one consistent container (rep blocks joined to the leaf, same border weight, same gap), chain links
  centred on every join, never after the last block; the rest total stays in the length line. Compact heights
  per leaf size. 10+ reps keep the segmented bar.

Test: `npm test`; screenshots of 1, 2, 3, 4, 7, 9, 10, 20 reps, with rest 0 and 5, done and current states.

### Step 4 — Rep controls: fixed place, layering (req. 3)

Files: `tree.ts` (`rowHTML` foot), new `src/features/spine/controls.css` (replaces the `.rctl/.radd/.rrem`
rules in `spine.css`).

- One fixed slot per leaf: the **outer bottom corner**, mirrored for left leaves (right leaves: bottom-right;
  left leaves: bottom-left), directly under the leaf when it has no reps and under the last rep row when it has.
  On phones always bottom-right.
- Both buttons always take their space: `+` then `−`. `−` is shown dimmed when it can't be used, instead of
  appearing on hover, so nothing shifts. Same dashed look and faint red as now.
- Layering: the dashed box sits under the leaf's bottom border (lower `z-index`, overlapping by 1px); the
  hover/focus glow is a separate layer drawn above the leaf.
- The new-leaf `+` stays centred under the leaf; it must not collide with the rep controls (checked on the
  smallest leaf at 390px).
- Behaviour unchanged: same `addRep` / `setReps(2)` / `removeRep`, same refusals and shakes.

Test: hover, keyboard focus and tap on left and right leaves, with 0, 1, 3, 20 reps, ticked reps, play mode
(hidden), 390 and 1280.

### Step 5 — Resizing refinement (req. 4)

Files: new `src/core/size.ts` (pure size maths, moved out of `resize.ts`), `resize.ts`, `spine.css` size tokens,
new `tests/size.test.ts`.

- One source for the size table (width share and height per size), used by both the maths and the CSS
  (`resize.ts` writes nothing new; the CSS values stay, the TS values are corrected to 0.56 / 0.74 / 0.91).
- Pure, tested functions: nearest allowed size for a pointer position, clamp to 0.9–1.1, "reps block this size"
  (already `resizeBlock`), dim cleared when within 1.5% of 1.
- Refine the feel: a clear corner grip on hover, the inner (spine) edge never moves, the branch (step 6) follows
  live while sizing, contents reflow with container queries so text never overflows a small leaf.
- Bounded custom sizes stay ±10% (investigated: wider ranges would let a medium look like a big and blur the
  three categories; I recommend keeping it). Small / medium / big stay separate.
- List mode unchanged: size chips in the edit sheet, no drag.
- Phones: decide after a screenshot whether the corners stay (one column has room only for height).

Test: `npm test`; drag each corner across all sizes, with and without reps (refusal), arrow keys, release just
inside a size; 390 and 1280.

### Step 6 — Diagonal branches (req. 1)

Files: new `src/core/branch.ts` (pure geometry: which shape, and the pixel path), new
`src/features/spine/branch.ts` (draws and updates them), new `src/features/spine/branch.css`; edits in
`tree.ts` (row markup, drag, shell), `swipe.ts` (turn), `resize.ts` (live update), `spine.css` (leaf offset,
remove the old `.lnk`).

- Each row gets its own small SVG for its branch, so it moves with the row during every row animation (FLIP,
  boop, drag, turn) instead of lagging behind like a shared overlay would.
- Geometry from the node centre to the leaf's inner edge at a fixed anchor height. Three shapes, picked by
  `core/branch.ts`:
  - **organic:** a gentle curve, rasterised to 2px square pixels (no smooth vector line);
  - **hook:** straight out, a 45° pixel stair, then straight in (used when the curve would be too short, too
    steep, or cross a neighbour's foot/reps, and always on phones);
  - **straight:** when the offset is under one pixel step.
- Redrawn on render, on leaf size change (ResizeObserver on `.it`), during resize (each pointer move) and after a
  turn. Hidden while a leaf is lifted (the tether stands in for it), folded in with the reps during a turn and
  drawn fresh on the new side.
- The leaf offset (decision 2) is a CSS variable so it can be tuned in one place. Breaks, nodes and the progress
  bar keep their positions; drag hit-testing (`offsetTop`, slot height) is re-checked because the leaf moves
  inside its row.
- Colours: muted, accent on the current and done leaves (as the `.lnk` today).
- Tests (no DOM): shape choice for given gaps and offsets; every path stays inside its box; path points are on
  the 2px grid; left and right mirror exactly.

Test: `npm test`; screenshots of a mixed day (all sizes, both sides, reps) at 390 and 1280, light and dark; drag
a leaf through the list, flip it, resize it, add and remove leaves, and watch for gaps or overlaps.

### Step 7 — Compact leaf creation with the bubble picker (req. 5)

Files: new `src/features/spine/create.ts` and `create.css` (provisional leaf + bubble); `tree.ts` (replace
`openShell` internals, empty state); `sheets/add.ts` (export the template list and `add` so both use the same
code; the sheet stays for "more…"); `core/content.ts` (category map, decision 4).

- The `+` under a leaf (and under the last one, and the empty day) grows a **provisional leaf**: small-leaf size,
  dashed outline, its own branch, one central pixel `+`. Nothing is saved yet.
- Clicking it pops a **speech-bubble** anchored to the leaf (pixel tail pointing at it, flips above/below and
  left/right to stay on screen, also at 390px). Two tabs: **General** (built-ins by category) and **Personal**
  (your modules, your cards). Compact tiles: icon, name, length.
- Choosing a tile: the bubble closes, the provisional leaf becomes the real leaf in place (the existing `boop`),
  at the module's own size. No size selector.
- Cancel cleanly: ✕ on the provisional leaf, Esc, or a click outside closes the bubble first; a second Esc/✕
  removes the provisional leaf. Nothing is left behind, focus returns to the `+`.
- Pop-out feel (original, not copied): the bubble scales from the `+` with a squash-and-overshoot in a few
  stepped frames, tail first; tiles drop in one after another. A short "pop" from `fx/sound.ts` only if sounds are
  on. Reduced motion: appears at once.
- The Add sheet keeps everything else (custom name, details, paste a plan), reachable from "more…".

Test: open/close in every way (click, Esc, outside, ✕, choosing), near the top, the bottom and both edges at 390
and 1280, keyboard only (Tab, arrows, Enter, Esc), empty day and full day, light and dark; reloading in the middle
leaves nothing saved.

### Step 8 — Interaction pass (req. 2)

Files: only where a check fails (`swipe.ts`, `tree.ts`, CSS).

- With branches and new controls in place: flip and vertical drag still distinct (wind vs dust/stream),
  mirrored grab point, live side change, no branch glitches mid-gesture.
- Touch: simulated touch pointer events (long-press drag, no scroll fights, buttons still tappable); real-phone
  touch can't be tested here and will be listed.

### Step 9 — Full check and docs (req. 9)

- `npm test`, `npm run build`, `npm run format`, console clean.
- Screenshots: 390 and 1280, light and dark, empty day and a full day, edit and play mode, list panel open.
- Update `docs/PROJECT_BRIEF.md`, `docs/TREE.md` and `CLAUDE.md`/`AGENTS.md` only where features or terms
  changed (branches, provisional leaf, sprites, `core/size.ts`, `core/branch.ts`).

## 4. Dependencies

```
1 scan ─────────────── independent
2 sprites ──────────── independent
3 reps/rest ─────┐
4 rep controls ──┤ (leaf foot layout)
5 resize ────────┴──► 6 branches ──► 7 creation (provisional leaf needs a branch) ──► 8 pass ──► 9 check
```

Steps 1, 2 and 3 can be done in any order. Steps 4 and 5 settle the leaf's shape before 6 draws to it.

## 5. Risks

| Risk | What could happen | How it is handled |
|---|---|---|
| Leaf offset breaks drag | `startDrag` uses `offsetTop`, slot height and `--cy`; moving the leaf inside its row could misplace the slot or tether. | Offset done with a variable that drag reads; drag re-tested in step 6. |
| Branches lag or flicker | A redraw per frame during resize/drag could be slow or jumpy. | Per-row SVG moves with the row; redraw only on size change, throttled to animation frames. |
| `spine.css` overrides | A new rule loses to a later duplicate in the 3,000-line file. | New CSS in new files loaded after `spine.css`; old rules a step replaces are deleted, not overridden. |
| Bubble off screen | At 390px or near the page bottom the bubble could be cut off. | Measure and flip; max height with scrolling inside. |
| Picker loses features | The current shell has details, custom, import. | All kept in the Add sheet behind "more…". |
| Size table drift | TS and CSS get out of step again. | One table; a test checks the TS values against the CSS values. |
| Real touch | Only simulated here. | Listed as untested at the end. |
| Private artifact copy | These changes are UI and would need porting by hand. | Not ported in this phase; I'll ask after it lands. |

## 6. Out of scope (from the task)

Play mode, the new module/activity data architecture, saved plans and groups, nested lists, user statuses, the
rarity/style editor, analytics, a mobile redesign, an animation engine, integrations, unrelated refactoring
(including the wider `spine.css` clean-up), wake-time tracking.

## 7. Effort

Roughly: steps 1–2 small, 3–5 medium, 6–7 large, 8–9 medium. Steps 6 and 7 carry most of the risk; if time runs
short they are the ones to split into their own sessions.
