# The tree: plan spine, leaves, look and modules (roadmap M)

The brief (Dec 2026): fix rep and clock bugs, make the spine easier to use, turn it into an original
pixel-art tree with leaves, let people make their own modules and themes, and prepare for play mode.
This file is the assessment, the plan and the decisions. It is updated as each phase lands.

Words used here: **spine** = the vertical line of the day (becomes the trunk). **Leaf** = one card on it.
**Module** = the template a leaf is made from. **Tree group** = not in the app yet (see open questions).

## 1. Assessment (what is there now)

| Area | Where | State |
|---|---|---|
| Reps | `core/reps.ts` (new), `features/spine/actions.ts`, `tree.ts`, `now/now.ts`, `sheets/sheet.ts` | Rep changes were spread over six places with different rules. Fixed in phase 1 (below). |
| Header clock | `features/head/head.ts`, `fx/text.ts` | Redrawn every second; a stale value came from animations finishing late. Fixed in phase 1. |
| Break markers | `tree.ts` (`.brk`), `spine.css` | Dashed line drawn on both sides. Fixed in phase 1. |
| Drag on the spine | `tree.ts` (`startDrag`, about 300 lines) | Works; the drop zones follow the cards, not the free space beside the spine. |
| List panel | `features/list/list.ts` | Reorder with ↑ ↓ buttons only. |
| Sizes | `Item.w` = `minor` / `mid` / `major` (small / medium / big) | Three sizes exist; heights are fixed per size. |
| Modules | `core/modules.ts`, `features/modules/` | Built-in + your own, editor in Settings, export/import. "Add" lists both; no "create" entry in Add yet. |
| Reading links | the NOW card's quick links come from the module (`now.ts linksOf`) | Editable in Settings → Edit modules, not from the Reading leaf itself. |
| Coffee | `features/coffee/`, `Day.coffee`, `settings.widgets.coffee` | A built-in widget, not a module. |
| Themes | `features/settings/theme.ts`, `styles/tokens.css` | One accent colour + light/dark. No tree theme, no rarity theme. |
| Modes | SPEC §2 | Only edit mode exists; play mode is designed, not built. Plan structure and live state share one `Item`. |
| Tests | `tests/` (new), `npm test` | Node's own test runner; no extra dependency. |

## 2. Decisions

- **Rep rules live in one place:** `src/core/reps.ts`. A rep card has at least 1 rep and `0 ≤ repsDone ≤ reps`. A done card has every rep ticked; a card that isn't done has a rep left. So the progress bar (`repsDone / reps`) is full only when the card is done. Old saved days that break the rules are repaired when they load (`migrate.ts`).
- **Progress bars show progress; buttons act.** The NOW card's rep bar is a `progressbar`, not buttons. Ticking is the **Rep done** button, or a rep block on the spine. The spine's 10+ rep bar stays a button on purpose: it is labelled "Tick rep n of m".
- **No new dependencies for tests.** `node --test` runs the TypeScript tests directly; `tests/node.d.ts` gives them just enough types.
- **Storage stays compatible.** Keys (`dp-YYYY-MM-DD`, `dp-settings`, `dp-timer`), field names and card keys don't change. New data is added beside the old.
- **Edit vs play:** keep one plan. Split later into plan (which leaves, order, sides, sizes, lengths) and run state (status, reps done, times), only when play mode needs it. Nothing is duplicated now.
- **Themes are layered tokens:** app theme (page colours) → tree theme (trunk, branches, leaf frame) → leaf state (now, done, skipped) → rarity (an optional tier that changes a leaf's frame and accent). Each is a set of CSS custom properties, so a new theme is data, not code.
- **All art is drawn for doneby.** Pixel shapes are made in CSS/SVG/canvas in this repo. No sprites, icons or textures from games or other apps. The rarity tiers get their own names and colours (not any game's). Third-party assets are listed in `docs/ASSETS.md`.

## 3. Plan (phases, each one a small PR)

**Phase 1 — correctness (done in this change)**
- Rep tracking through `core/reps.ts`. Fixes: − at 7 of 8 left the card at 7/7 but not done (the "full bar" bug); changing reps in the edit sheet on a done card left it done at 7/8; Reading could get 0 reps.
- NOW card: the 1…8 rep buttons became one segmented progress bar.
- Header clock: a running digit scramble could finish late and put the old time back; the small top-bar clock could do the same with its flip. Both now stop when a newer time arrives.
- Break markers: the dashed line only runs toward the card's side.
- 14 tests for the rep rules, including 300 random tick/untick/+/− sequences.

**Phase 2 — interaction (done)**
- Spine drop zones: on wide screens the pointer picks the side, not the card's centre, so anywhere in the left or right half works (a 24px dead zone at the spine stops flicker). That half lights up with a faint pixel field, and a dashed outline shows where the leaf will land. Keyboard: ← and → on a leaf's grip move it to that side; ↑ ↓ still reorder.
- List panel: the ↑ ↓ buttons became a grip. Drag it to reorder (the dotted slot shows the new place; Esc cancels), or focus it and use ↑ ↓.
- Esc during a drag (spine or list) only cancels the drag; before, it also closed the list panel.
- Rep selector: reps are three joined strips (1–3, 4–6, 7–9) with a small gap between them; + and − are joined to the right end of the block (side by side for one row, stacked for more).
- A leaf that changes size grows or shrinks to the new height instead of jumping (off with reduced motion). New leaves already slide in.
- The grip icon is square pixels now (it was round dots).
- ~~The + on each leaf's corner (menu: +5 min, +1 rep, add after; Settings "the + on a leaf")~~ removed: adding is the `+` under each leaf, reps the dashed `+` under a big leaf. The old `leafPlus` setting is ignored.

**Phase 2b — desktop refinement (done)**
- Drag: the leaf flips side live as the pointer crosses the spine (the pointer offset is corrected by the column shift, so it doesn't jump); the leaf is clamped between the wake-up and awake/by nodes and auto-scroll stops once they're in view.
- Unrelated leaves no longer "refresh" after a reorder: `renderList` used to replace any row whose HTML changed (often only its start time); rows are now updated in place (`spine/morph.ts`), keeping elements, animations and focus.
- Rep blocks: a 6-column grid (`repRows` in `core/reps.ts`), so 1, 2, 4, 5, 7 reps fill the width with no orphan cells or floating +/−.
- Rest between reps (`Item.rest`, `Settings.rest`, maths in `core/reps.ts`): counted in each leaf's length and the finish time, never after the last rep; drawn as dotted joins between rep blocks. Also in the doneby file format (`rest` on a plan item).
- Completion: ticking moved to the NOW card; plan and list only untick (developer setting brings plan ticks back). Ticked reps are locked; trying to change them shakes the leaf.
- NOW card: one compact line while planning, ▾ for the full card. The leaf + sits inside the card, top corner on its outer side.

**Phase 2c — sizes, modes, page-turn drag (done)**
- Sizes with meaning (small: no reps; big: reps; medium unchanged); resize on the leaf, blocked with a reason while reps are in the way.
- Add sheet: size first; a details chevron per tile (length, reps, rest, break before).
- Drag: the side change is a 3D page turn, not an instant swap.
- Rests: tiny pixel chain links between reps.
- NOW card scan: a solid band (no gaps between pixels) sweeps down the whole card in steps (12 s cycle): the leading rows strongest, a trail fading in hard pixel steps behind, then it fades and rests.
- Interactions: a flick near the spine turns a leaf over the spine by itself (hinged page turn); the rest of the leaf drags it up or down (grip on the outer edge); normal cursor. Resize from either outer corner, pops and flashes the size at each step, wobbles while held. `+` under each leaf on the spine. Quiet time hover with a note. No play mode without a plan. Rep blocks a little smaller.
- Vertical drag with its own cue (chevrons at the grip, pixel stream, dust, landing burst). Sizes differ in width and height, fine-tuned ±10% (saved as `dim`), contents follow the leaf's width. `+ reps` on big leaves. The leaf + menu is gone; a floating `+` on the spine between leaves adds there and the new leaf boops out.
- Wind streaks on the sideways swipe; reps fold like a book while a leaf moves. `+` under each leaf (and the last), dashed reps `+` at a big leaf's bottom-left. Empty day: WHAT'S YOUR FIRST TASK? (no Breakfast, reset starts empty). Compact reps with ± on hover/focus and chain-link rests. Icon-centred header opens settings. Optional rarity look per leaf (first step towards themes).
- Pixel wind (3px blocks, stepped) and a pixel spine (stepped diamonds, cube slot, elbow tether). Reps joined to their leaf; ± on the reps removed, `−` beside the reps `+` under the leaf. The `+` floats under its leaf and grows a new-leaf shell in the tree with the Add choices inside (✕/Esc cancels).
- Follow-up: resize by dragging the corner (snaps, resists while reps are in the way, confirms); − removes the last rep; at most 20 reps; size corner cues; mirrored grab point on the flip; bigger rep blocks with a small centred hourglass and a rest total; segmented rep bars with hover; + between leaves; reset today in the header; Done By flips like the plan's times.
- Edit / play mode switch beside the plan title; play locks the plan.

**Phase 2d — tree interaction and visual foundations (done; plan: `plans/tree-interaction-visual-foundation.md`)**
- Branches: each leaf sits above its node and a pixel branch climbs to it (curve on wide screens, hook on phones), drawn inside the leaf (`core/branch.ts`, tested).
- Rep `+ −` fixed at the leaf's outer bottom corner; `−` always shown (dimmed when unusable); glow above, box under the leaf.
- Sizes: one table (`core/size.ts`) tested against the CSS (fixes resize using old widths); names wrap between words, times stay on one line.
- New leaf: a small provisional leaf with a pixel `+`; a speech bubble picker (General by category, Personal); more… opens the Add sheet. Also for the empty day.
- Rests look the same between rows as within one; more rep and rest tests.
- NOW scan: solid band in whole 4px steps, softer lead row, even fade.
- Wake/finish characters: pixel rooster and sleepy moon from ASCII art, one animation per press.

**Phase 3 — visual system (done)**
- Tokens for the tree (`styles/tokens.css`): trunk, bark texture, stems, leaf frames per size, sky dissolves.
- Spine → pixel-art trunk with stepped 2px bark texture (`spine/tree-look.css`); card frames → size-tiered leaf frames; connectors → stems using tree tokens.
- Pixel check mark (`PX_CHECK` in `fx/icons.ts`, square-pixel SVG with `crispEdges`) everywhere a ✓ is used (spine ticks, rep blocks, list panel, export/save confirmations).
- Wake up: slow stepped pixel dissolve from night to day behind the wake node (`spine/caps.css`); finish: day to dusk behind the finish node (static in reduced motion).
- Clock: recessed pixel digital readout for the NOW timer (`now/now.css`) in full and compact modes.
- Desktop spacing: unified `--wrap-w` / `--wrap-px` container scale across 390px through 1024–1920px (checked at 390, 1280, 1440, 1920), plus live resize realignment for the trunk progress bar and `data-theme` light/dark fix.

**Phase 4 — modules (done)**
- Add sheet (`sheets/add.ts`): two clear tabs — **General** and **Create your own** (launches the existing module editor, lists your modules & cards, plus quick one-off entry).
- Edit a leaf's module directly from its Edit sheet (`sheets/sheet.ts` → *Edit module*), including Reading's links and detail fields.
- Coffee is now a built-in module with `cups`, `where`, and `spend` tracking details (`core/coffee.ts`, tested in `tests/coffee.test.ts`). Legacy `Day.coffee` data stays readable and intact on disk; the old standalone `#cofSec` widget is hidden by default unless today has legacy cups or *Legacy coffee counter* is turned on in Settings; CSV and Markdown exports read both.

**Phase 5 — themes (done)**
- Theme editor in edit mode (`◈ theme` in the plan header, plus Settings → *Theme & tree editor*, `features/themes/`): live mini-tree preview, 4 original tree themes (**Terminal**, **Cedar**, **Signal**, **Nightfall**), global rarity frames on/off, app accent colours, and light/dark appearance.
- First set of original rarity tiers (`core/themes.ts`, `spine/themes.css`, tested in `tests/themes.test.ts`): **Routine** (small), **Steady** (medium), **Keystone** (big), and **Anchor** (gold pillar), defaulting by leaf size with an optional per-module override in the module editor (`Module.rarity` in `core/format.ts` & `schema/doneby.schema.json`).

**Phase 6 — modes (done)**
- Top-bar `EDIT` / `PLAY` badge (`#modeBadge`) beside `done/by`, plus an **"editing live plan · ▶ Back to play"** banner (`#playBar`) whenever you switch to Edit mode from a live day.
- Full Play-mode NOW stage (`features/now/play.css`, `features/now/now.ts`, `core/play.ts`, tested in `tests/play.test.ts`): expanded focus layout, big Doto `SET x/y` gym-style rep readout with `Set done`, live rest countdown (`dp-rest`) for both rep rests and card breaks with `+1 min rest`, `Skip rest`, and manual `▶ Go` (soft chime at 00:00, never auto-starts).
- Spontaneous `+ Add next` in Play mode inserts the new card right after the active NOW activity (`spontaneousAfterId`), and `edit plan` unlocks editing until you tap `▶ Back to play`.

## 4. Open questions for the owner

1. **Tree groups:** the app has no groups yet. Is a group a set of leaves you put together (for example "morning": breakfast, shower, walk) shown as one branch, which you can then size small/medium/large?
2. **Leaf "+" button:** built as a menu with all three, plus a setting; the owner decides the default after using it.
3. ~~**Coffee as a module:**~~ decided and built in Phase 4 (Coffee is a module with `cups`/`where`/`spend` details; legacy `Day.coffee` stays readable and the old counter widget is optional under Settings → Widgets).
4. ~~**Rarity:**~~ decided and built in Phase 5 (defaults by leaf size — Routine / Steady / Keystone — with an optional per-module override including Anchor).

## 5. Not tested yet

A real phone, real touch drag, the clock on a slow device. Drag was tested with simulated mouse pointer events in a desktop browser (1280px and 390px), not by hand.
