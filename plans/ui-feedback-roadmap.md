# Plan: done/by UI feedback roadmap (13 annotated screenshots)

Status: **planning only, waiting for the owner's approval.** No application code, schema or dependency has been changed.

Source: `doneby-ui-feedback-annotations.md` (14 Dec 2026, sections 1–13). Section numbers below (§1 to §13) refer to it.
Checked against `main` at `72c4e30`: the working tree is clean, `node --test tests/` passes 175/175, and `tsc --noEmit` passes.
`!important` appears only in comments.

---

## 1. Decisions

Confirmed in the annotation file:

1. All 13 annotations belong to this one roadmap.
2. Vertical navigation includes previous days, not only Today ↔ Tomorrow.
3. Drag-and-drop grouping is in scope.
4. Full list customisation and retrospective editing are in scope.

Answered by the owner during planning:

5. **"Small control beside done/by"** (§1) means the **EDIT/PLAY badge** (`#modeBadge`, `index.html:32`). The `+N min` chip stays.
6. **Past days on the spine** are **view-only on the tree**. The list panel allows light retrospective fixes: name, time, length, size and rarity.
7. **Start times after the first one** are **flowing suggestions**: only the first is pinned, the rest follow length + breaks, and any one can still be pinned by hand.
8. **Rarity** gets an **optional per-leaf override** (additive field). Without it, rarity follows size as it does now.

Defaults chosen in this plan (the owner can change any of them at the start of its phase):

- The icon/name display option (§7) is **one setting for the whole app** (`Settings.listLabel`, default `icon+name`). A small toggle in the list header changes it.
- Forward navigation stops at **tomorrow**, as now. Backward navigation has **no limit**: it stops only at the first day with saved data.
- Drag-to-group rules are in Phase 7.

## 2. What the annotations point at in the code (verified)

| § | Annotation | What it is in the code |
|---|---|---|
| 1 | List button | `#lvB` (`index.html:85`), styled differently from the `.pvBtn` controls |
| 1 | Small control beside done/by | `#modeBadge` (`index.html:32`), set in `spine/mode.ts:21-25` |
| 1 | Plans / Theme in toolbar | `#plnBtn`, `#thmBtn` (`index.html:109-110`, bound in `app.ts:92-93`). **Other ways in already exist:** Settings → plans (`settings.ts:403`) and themes (`settings.ts:409`); Add → groups (`add.ts:384`); empty day → plans (`tree.ts:43`) |
| 1 | Reset Day | `#rstT` (`index.html:111`) |
| 1, 6 | Scale bar / floating size indicator on the right | `#scaleChip`, built by `chip()` in `spine/scale.ts:1008-1042` |
| 1 | Tree width | `--wrap-w` / `--wrap-px` in `styles/tokens.css`, plus the spine column in `spine/spine.css` |
| 2, 11 | Day/night background | `#skyWash`, painted by `renderSkyWash()` (`scale.ts:485`). Colours come from `core/sun.ts` (`SKY_COLORS`, `skyGradientStops`, `syntheticSkyStops`). It is **only repainted after a render or layout** (`measure()` in `applyScale`), never on the 1-second clock tick. That is why it seems to change only when something is completed |
| 3 | Tomorrow panel | `#nextDaySeam` / `#prevDaySeam` button panels (`renderDaySeams()`, `scale.ts:190`), with a 220ms slide in `navigateDay()` |
| 3 | END OF PLAN | `.planEnd` (`index.html:144`) |
| 4 | Large finish display | `.hero` (`index.html:60`), shown in every mode |
| 4 | "editing live plan" banner | `#playBar` / `#backPlay` (`index.html:76-79`, `mode.ts:26-27, 83-84`, `settings/lang.ts:57-59`) |
| 5 | Group indicator | `.gtag` and group rail in `spine/row.ts` and `spine/groups.css`. Rules are in `core/groups.ts` (`reconcileGroups`, `groupConsecutiveItems`, `detachItemFromGroup`). Drag ends in `commit()` (`drag.ts:371`), which already calls `reconcileGroups` |
| 6 | Repeated finish lines | Hero `#fin`, `.capE small`, and the `✂ finish HH:MM` line from `cut()` (`scale.ts:995`) |
| 6 | Finish sprite | `#sprE` in `.capE` (`index.html:138`, `caps.ts:176`) |
| 6 | Bedtime marker | `.capB` (`index.html:140`, `spine/caps.css`) |
| 7 | List panel | `features/list/list.ts` (`renderPlist`) and `list/editor.ts`. **Done leaves can't be edited** (`list.ts:79, 86, 147`; `editor.ts:70`). Breaks don't appear. Icons don't appear. `editor.ts:140` uses `atToday()`, so it pins to the wrong date when viewing tomorrow (existing bug) |
| 7 | Rarity vs size | Size is `Item.w` (4 sizes, `core/size.ts`). Rarity is **derived**: `rarityOf(w, moduleRarity)` (`core/themes.ts:201`). The only per-leaf setting is `Item.skin` (plain/rarity look, `types.ts:26`) |
| 8 | Previous days | `navigateDay()` refuses anything except today and tomorrow (`scale.ts:159`). Past days are only visible as the read-only snapshot in Stats → Calendar (`features/stats`, `core/history.ts`) |
| 8 | "earlier today" control | `#preWake` with its `earlier today · before wake up` text (`index.html:114-119`) |
| 9 | First-task screen | `renderEmpty()` (`spine/tree.ts:27`), `#emptyAdd` with `firstTaskQ`. It opens the starter sheet |
| 10, 13 | Activity selection + start-time inputs | The starter sheet `features/sheets/starter.ts`: a count step, then per task 10 chips + "or type a task" + a start time **defaulting to 1 hour apart** (`starter.ts:71-72`), every one pinned (`starter.ts:139`). Styles are in `sheets/sheets.css` |
| 11 | Scale switching | `setLevel()` / `slide()` (`scale.ts:659, 708`): leaves slide 320ms, with no zoom-into-place feel |
| 12 | Proportional leaves | In Day (`hour`), only the row's `minHeight` follows time. The card keeps its size height (`SIZE_H` 46–106px, `core/size.ts:11`). In 24h, `--dh` compresses it (`scale.ts:395`) |
| 12 | Impossible move around 13:00 | **Likely cause (to reproduce first):** a drop in Day/24h pins `it.at` to the pointer's time (`drag.ts:343-347`), and `project()` uses a pinned start as-is (`plan.ts:241`), even when it is earlier than the previous leaf's end. Two leaves can then overlap, or a leaf can start before the one above it ends |

## 3. Phases

The phases are ordered by priority. Each one is small enough for one branch/PR and leaves the app working.
Every phase also: runs `npm test`, `npm run typecheck`, `npm run format:check` and `npm run check:examples`; checks in the browser at 390px and 1280px, in light and dark, with motion set to reduced (`html.calm`); keeps storage keys and field names unchanged (new fields are additive only); updates `docs/PROJECT_BRIEF.md` / `docs/NEXT.md` for what changed.

The **Type** column says what kind of change each phase is (visual, behaviour, or data).

| # | Phase | Type | Depends on | Model / effort |
|---|---|---|---|---|
| 1 | Toolbar and spine cleanup | Visual | — | Sonnet 5.5 · medium |
| 2 | Time-logic fix, proportional leaves, zoom transitions | Behaviour | 1 | Opus 5.5 · high |
| 3 | Living sky and continuous progression | Visual + behaviour | 1, 2 | Opus 5.5 · medium |
| 4 | NOW colours and list legibility | Visual | 1 | Sonnet 5.5 · medium |
| 5 | Start-time defaults, first-task prompt, activity selector | Behaviour + visual | 1 | Opus 5.5 · medium |
| 6 | List customisation, retrospective editing, per-leaf rarity | Data + behaviour | 4 | Opus 5.5 · high |
| 7 | Drag-onto-leaf grouping | Behaviour | 2 | Opus 5.5 · high |
| 8 | Continuous Tomorrow and previous days | Data + behaviour + visual | 3, 6 | Opus 5.5 · high |

Phases 4 and 5 touch different files from Phases 2 and 3, so they can run in parallel with them (separate branches).
Phases 2, 3 and 8 all change `spine/scale.ts` and must run one after another.

---

### Phase 1 — Toolbar and spine cleanup (§1, §3, §4, §6)

The quick wins: removals and spacing, with no logic change.

- Remove `#modeBadge`. The mode is still shown by the `#modeSw` switch.
- Remove `#plnBtn` and `#thmBtn` from the plan header. They stay reachable from Settings, Add and the empty day (verified above).
- Restyle `#lvB` to match `.pvBtn`. Move `#rstT` to the far right, in the accent colour (`--acc`).
- Remove the `#scaleChip` scale bar (`chip()` and its CSS).
- Remove `.planEnd`, `#playBar` and `#backPlay`. Edit → Play is still done with `#modeSw`.
- Hero: show the big finish time full size only in Play mode. In Edit mode, collapse it to one compact line.
- Remove the `✂ finish HH:MM` top line in `cut()` and keep `free · … until bed`.
- Hide the `#sprE` finish sprite for now. It gets a new place in Phase 3.
- Move bedtime (`.capB`) further down the spine. Keep the finish node on the spine, above the bedtime area.
- Nudge the NOW marker up and the FINISH marker down.
- Widen the tree towards the edges (`--wrap-w` steps, side padding).

**Files:**
- `index.html`
- `src/app.ts` (remove the plnBtn/thmBtn bindings)
- `src/features/spine/mode.ts`
- `src/features/settings/lang.ts` (refs at lines 48-59)
- `src/features/spine/scale.ts`
- `src/features/spine/caps.ts`, `caps.css`
- `src/features/head/head.css`
- `src/features/now/play.css`
- `src/features/spine/spine.css`
- `src/styles/tokens.css`
- `src/features/plans/plans.ts` (`plnBtn` anchor fallback at :680)
- `src/features/onboarding/quest.ts` / `spotlight.ts` (check no step targets a removed element)
- `src/core/i18n.ts`: remove the unused keys from all of en/ja/de, or leave them. Parity is tested.

**Acceptance:**
- None of the removed elements is in the DOM.
- Plans and Theme still open from Settings, and groups from Add.
- Reset is far right, in the accent colour.
- No horizontal overflow at 390px, and the tree is visibly wider at 1280–1920px.
- The hero is compact outside Play.
- The onboarding quest still completes.

**Tests:** existing suite (i18n parity); browser screenshots of before and after.

**Risks:**
- Quest/spotlight steps that point at removed elements could stall onboarding. Grep for every selector.
- `headH()` in `scale.ts` measures the sticky bars, so check the NOW anchoring after the hero shrinks.

### Phase 2 — Time-logic fix, proportional leaves, zoom transitions (§11, §12)

- **Bug first.** Reproduce the 13:00 case in Day/24h, then write a failing test. Fix it in `core/` with one rule: **no open leaf starts before the previous open leaf ends**.
  - A drop or time edit that would overlap snaps to the nearest valid time and shows the existing `nope`/shake cue.
  - A pure `clampPinned(items, id, at)` helper in `core/timeline.ts` is used by `drag.ts`, `list.ts`, `editor.ts` and `project()`.
- **Proportional leaves** in Day and 24h: card height follows duration. One pure function, `leafHeightForSpan(min, ppm, size)`, in `core/size.ts`.
  - It has a readable minimum, about one text line.
  - Width stays size-based, so size and rarity still read.
  - Apply it through `--dh` in both `hour` and `day`.
  - Activity scale keeps the size-based heights and free manipulation.
- **Zoom transition:** switching scale animates as a zoom centred on NOW, or on the pointer for Ctrl+wheel/pinch. The whole spine scales, and leaves then settle (FLIP), replacing today's plain 320ms slide. It is instant with reduced motion.

**Files:**
- `src/core/timeline.ts`
- `src/core/plan.ts` (`project`, `keepChrono`)
- `src/core/size.ts`
- `src/features/spine/drag.ts`
- `src/features/spine/scale.ts` (`applyScale`, `setLevel`, `slide`)
- `src/features/spine/spine.css`
- `src/features/list/list.ts`, `editor.ts` (also fix `atToday` → `atDate(…, viewDate())`)
- `tests/timeline.test.ts`, `tests/size.test.ts` (keep the CSS ↔ `size.ts` check passing)

**Acceptance:**
- In Day/24h, leaves of 1h, 3h and 7h are visibly proportional (about 1:3:7 above the minimum).
- No drag or time edit can produce overlapping or out-of-order open leaves (fuzz test: 300 random moves).
- Scale switching reads as a zoom.
- Saved `it.at` values from before still load. Old overlapping data is resolved on load without losing items.

**Risks:**
- 7h leaves at 390px in Day scale get very tall, so check scrolling.
- Changing pinned times on load must not move `done` items.

### Phase 3 — Living sky and continuous progression (§2, §6 sprite, §11)

- Tone the sky down: lower opacity and saturation, keep the gradient in the **background**, and keep clear areas behind the spine and leaves.
  - Use a mask or vignette around the trunk column.
  - The spine and UI stay dominant.
- **Continuous:** repaint the sky (and the past/now dimming) from the existing 1-second `setInterval` in `app.ts`, throttled to about once a minute or on a visible change. Use a lightweight `refreshSky()`, not `render()`.
- **Alive:** a slow, stepped drift of a sun/moon pixel on the sky's arc, in the style of a natural continuous day cycle. A faint light line at NOW moves with real time.
  - The finish sprite (`#sprE`) moves into the dusk part of the gradient as this element. Proposed; the owner confirms on first screenshots.
  - Everything is static with reduced motion.
- **NOW colours** stay fixed and not themed (shared with Phase 4): one `--now-*` token set in `tokens.css`.

**Files:**
- `src/core/sun.ts` (colours, alpha, pure `skyAt(t)` for the drift)
- `src/features/spine/scale.ts` (`renderSkyWash` → exported `refreshSky`)
- `src/app.ts` (tick hook)
- `src/features/spine/spine.css` (`#skyWash`)
- `src/features/spine/caps.ts`, `caps.css`
- `src/styles/tokens.css`
- `tests/sun.test.ts`

**Acceptance:**
- The sky changes position and tone as real time passes with no user action, which you can see by leaving it open for 2 minutes.
- The trunk and leaves keep their contrast in all 10 colour skins, in light and dark.
- Midnight is seamless, which matters for Phase 8.
- No layout thrash: the tick does no `getBoundingClientRect` storm. Profile it in the browser.

**Risk:** continuous repaint on low-end phones. Cap it at one paint per minute and reuse cached `page` segments.

### Phase 4 — NOW colours and list legibility (§2 NOW, §7 visual)

- NOW marker, pill and running leaf use the fixed `--now-*` tokens, readable on every skin.
- List panel:
  - A grid layout so times, names and lengths line up (tabular figures in Space Mono).
  - The `+ pick` / quick-add row styled like a list row.
  - **Breaks shown** as thin rows between items (`5 min · stretch`, from `Item.gb` / `gbt`).
  - **Icon + name** by default, from the module's `ic` icon.
  - Display toggle `icon+name / name / icon`, saved as additive `Settings.listLabel`.

**Files:**
- `src/styles/tokens.css`
- `src/features/now/now.css`, `play.css`
- `src/features/spine/spine.css` (`#nowRoot`)
- `src/features/list/list.ts`, `list.css`
- `src/core/types.ts` (`Settings.listLabel?`)
- `src/core/breaks.ts` (reuse the label helper)

**Acceptance:**
- At 390px and 1280px the time column is aligned to the pixel.
- Breaks are visible and match the spine.
- The toggle persists after a reload.
- NOW passes WCAG AA contrast on all skins.

**Risk:** `renderPlist` rebuilds with `innerHTML`. That is fine for the list panel (the keyed-reconciliation rule is for spine rows), but keep focus behaviour while typing.

### Phase 5 — Start-time defaults, first-task prompt, activity selector (§9, §10, §13)

- **Start times:**
  - When a new day's plan is first made (starter sheet, a group or plan dropped on an empty day), ask **once** for the first start. Store it as the existing `Day.planStart`. No new field is needed.
  - If `planStart` is already set, don't ask again.
  - Later activities **flow** from the length and breaks of the one before (07:30 + 30m → 08:00 + break) and are **not pinned**.
  - The starter sheet shows those times live as suggestions. Editing one pins only that one.
  - Pure helper: reuse `flowStarts()` in `core/timeline.ts`.
- **First-task prompt:**
  - Centred in the free space between wake and finish.
  - Replace the blocky terminal button with a large prompt that a pixel branch grows towards from the spine in a slow sweeping curve. On hover/press the leaf "unfurls" from the branch.
  - Proposed design; check the first screenshot with the owner before polishing.
- **Activity selector (starter sheet):**
  - Equal-sized preset tiles in a grid (icon on top, name under, same width and height).
  - A full-width custom-task input with the same frame.
  - The time input styled like the tiles (large Doto digits, ± 15 min steppers).
  - Game-menu mood: corner brackets, selection glow, stepped focus sweep. All original art, no copied layouts or assets.

**Files:**
- `src/features/sheets/starter.ts`, `sheets.css`
- `src/features/spine/tree.ts` (`renderEmpty`)
- `src/features/spine/create.ts`, `create.css`
- `src/features/plans/plans.ts` (ask once when a plan/group lands on an empty day)
- `src/core/timeline.ts`
- `src/core/i18n.ts` (en/ja/de)
- New `tests/starter.test.ts`

**Acceptance:**
- First start 07:30 with a 30-min first task gives a suggested second start of 08:00 plus the default break.
- Making a second plan the same day doesn't ask again.
- Only the first item has `at`.
- The tiles are identical in size at 390px and 1280px.
- Keyboard operable.

**Risk:** existing pinned starter items from earlier days are unaffected, because nothing is migrated.

### Phase 6 — List customisation, retrospective editing, per-leaf rarity (§7 data)

- **Retrospective editing** of **done** leaves in the list editor: name, start, length, size, rarity.
  - A pure `core/retro.ts` keeps `startAt` / `doneAt` / `m` consistent (end = start + length; `doneAt` never before `startAt`).
  - Reps that are ticked stay locked through `core/reps.ts`.
- **Per-leaf rarity:** additive optional `Item.rar?: RarityId`.
  - `rarityOf(w, moduleRarity, itemRar)` gives the item's choice priority.
  - Add it to `core/format.ts` and `schema/doneby.schema.json` as optional, keeping `"doneby": 1`.
  - Empty means it follows size, as now.
- **Changes show in the tree straight away** (keyed `renderList` + `morph`, no rebuild).
- **"List customisation":** column visibility (time, length, size pips, icon), using the same additive `Settings.listLabel` object from Phase 4, extended.

**Files:**
- `src/core/types.ts`, `themes.ts`, `format.ts`, `exchange.ts`
- New `src/core/retro.ts`
- `schema/doneby.schema.json`
- `src/features/list/list.ts`, `editor.ts`, `list.css`
- `src/features/spine/row.ts`, `themes.css`
- `examples/*.doneby.json` unchanged (still valid)
- `tests/themes.test.ts`, new `tests/retro.test.ts`

**Acceptance:**
- Editing a done leaf's length updates its time and the finish/stats consistently.
- A rarity override survives reload and export/import.
- Old files without `rar` import unchanged.
- `check:examples` passes.

**Risks:**
- XP and stats are recomputed from saved days, so a retrospective change alters past XP. This is acceptable, but tell the owner.
- History must stay independent of templates: edits touch only that day's item.

### Phase 7 — Drag-onto-leaf grouping (§5)

Proposed rules:
- **Drop zones:** hovering the dragged leaf over the **middle half** of another leaf for about 300ms arms "group". The target glows and a pixel bond starts to form. The gaps between leaves still mean "reorder".
- **Onto an ungrouped leaf:** the dragged leaf moves next to the target (after it) and both join a new group.
  - The name is a default (`Group`) that can be renamed inline.
  - Use `groupConsecutiveItems` in `core/groups.ts`.
- **Onto a grouped leaf:** the dragged leaf joins that group, inserted after the target.
- **Dragging a member out** of its run: `reconcileGroups` already detaches it, and a group left with one member dissolves (`MIN_GROUP_SIZE = 2`). Add a visible "unbind" snap.
- **Undo:** reuse the 5-second snip toast pattern.
- **Animations:** bond forming (stepped pixel links drawn between the two leaves), join pop, unbind sparks. They reuse `groups.css` and `fx/sound.ts`, and are instant with reduced motion.

**Files:**
- `src/core/groups.ts` (new pure `groupByDrop(items, dragId, targetId)`)
- `src/features/spine/drag.ts` (target detection, dwell timer)
- `src/features/spine/groups.css`
- `src/features/spine/row.ts`, `rowfx.ts`
- `src/fx/sound.ts`
- `tests/groups.test.ts`

**Acceptance:**
- Dropping onto a leaf groups the two.
- Dropping onto a member joins its group.
- Dragging out detaches it.
- Reorder drag still works and is never mistaken for grouping in a quick drop.
- The keyboard alternative is "Group with next/previous" in the leaf edit sheet.

**Risks:**
- Gesture conflict with reorder and with the Play-mode swipe-to-complete. Edit mode only.
- Touch is untested on a real phone: the owner checks it.

### Phase 8 — Continuous Tomorrow and previous days (§3, §8)

- Lift the Today/Tomorrow-only limit:
  - `navigateDay()` accepts any date ≤ tomorrow.
  - New `isViewingPast()` in `core/plan.ts`.
  - Past days are view-only on the tree (no drag, add, resize or snip), with retrospective fixes in the list (Phase 6).
  - The play/timer stays locked to `LIVE_DATE`, as now.
- **Natural seams instead of panels:**
  - Replace the `#nextDaySeam` / `#prevDaySeam` button panels with a **night band**: the sky deepens into night, the trunk continues through it, and a quiet pixel date notch on the spine (e.g. `TUE 15 DEC`) marks the day boundary.
  - Scrolling past it (the existing pull logic in `bindWall`) carries on into the next/previous day's dawn, so the sky is continuous (Phase 3 midnight continuity).
  - Buttons stay for keyboard and accessibility, but out of sight.
- **"earlier today":** remove the explanatory text in `#preWake`. Scrolling above NOW reveals the earlier hours, then the previous day's night band.
- **Calendar:** clicking a day in Stats → Calendar opens that day on the spine (`navigateDay`) instead of, or as well as, the snapshot.
- Show loading/empty states for days with no data. Backward scrolling stops at the earliest saved day.

**Files:**
- `src/features/spine/scale.ts` (`navigateDay`, `renderDaySeams`, `bindWall`, `wallAt`)
- `src/core/plan.ts`, `store.ts` (`switchViewDate`, past-day save guard: only list fixes write)
- `src/core/history.ts` (earliest saved day)
- `src/features/spine/mode.ts`, `bind.ts`, `create.ts` (block editing on past days)
- `src/features/head/head.ts` (hero label for a past day)
- `src/features/stats/stats.ts`
- `index.html` (`#preWake`)
- `src/features/spine/spine.css`, `caps.css`
- `src/core/i18n.ts`
- `tests/multiday.test.ts`, `tests/history.test.ts`

**Acceptance:**
- Scrolling up from today passes NOW, the earlier hours, a night band with yesterday's date, and then yesterday's tree, without a hard panel.
- It keeps going back to the first saved day.
- Scrolling down past bedtime reaches tomorrow the same way.
- Past days can't be edited on the tree, but list fixes save to `dp-<date>`.
- Today's timer and rest (`dp-timer`, `dp-rest`) are never touched while viewing other days.
- Zoom level is kept across days.

**Risks (highest of the roadmap):**
- Scroll-gesture complexity (seam pull vs NOW wall vs pinch).
- Performance when many days are loaded. Load one day at a time, as now; no infinite DOM.
- Streak/XP with edited past days.
- The owner must test trackpad and touch feel by hand.

---

## 4. Cross-cutting risks

- **Onboarding/quest coupling:** `quest.ts` and `spotlight.ts` target live selectors. Phases 1, 5 and 8 must re-run the full onboarding walkthrough.
- **`scale.ts` is the hotspot** (1,123 lines, changed in Phases 1, 2, 3 and 8). Consider splitting the sky (`spine/sky.ts`) and seams (`spine/seams.ts`) out at the start of Phase 3, with identical behaviour, as its own small commit.
- **Docs drift:** `PROJECT_BRIEF.md` still says 78 tests (it is 175) and describes the removed elements. Update it per phase.
- **Untestable here:** real-phone touch and pinch, trackpad seam feel, how the sky looks on a real low-end device. The owner checks these.

## 5. What the owner can do

- Approve this plan, or reorder phases.
- At Phases 3, 5 and 8, react to the first screenshots of the proposed visuals (sky drift and sprite, sweeping first-task prompt, night-band seam) before polishing.
- Test touch drag, grouping and scrolling on a real phone after Phases 2, 7 and 8.
