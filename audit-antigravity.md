# doneby Audit (Antigravity)

Audit of **doneby** against the target workflow:

> Describe a day loosely to any AI, paste its JSON into doneby, preview, edit, and use it. Import/export only, no backend.

No application code was modified. All checks used test data only (bundled examples plus synthetic test payloads).

## How this was tested

- **Automated checks:** `npm test` (246/248 passed, 2 failed on non-English locale), `npm run check:examples` (passed), `npm run build` (passed).
- **Live headless browser (Chrome CDP):** Ran the built app (`vite preview`) at **Phone (390×844)** and **PC (1280×800)** in both **light** and **dark** modes, capturing and visually inspecting screenshots across onboarding, empty day, edit mode, play mode, import sheet, settings, plans/groups, module creator, and past days.
- **Flows exercised:** Fresh onboarding & landing, valid example imports, Markdown-fenced & multi-block AI replies, 18 bad/partial JSON cases, Export Day / Export Today / Export Everything / Export Activities, full round trips, re-importing an unstarted and started today, importing while viewing a past day and while in draft mode, block library & module creator, and responsive layout checks.
- **Not tested:** Real-phone touch drag/swipe physics, native mobile OS time-picker wheels, OS drag-and-drop from desktop file explorer, and real microphone/dictation.

---

## Ranked Bugs & Design Problems

Issues are ranked from highest to lowest impact on data safety and the AI JSON import/preview/edit/use workflow.

### Critical

#### 1. Two incompatible JSON export formats — "Export day" cannot be re-imported, and "Export everything" cannot be restored
- **Area:** Export / Import / Round trip (`src/core/dayPlan.ts`, `src/core/exchange.ts`, `src/core/format.ts`, `src/features/io/io.ts`)
- **Problem:** The app exposes two primary exports that its own importer cannot load:
  1. Edit mode's `↓ export day` writes `{"format": "doneby.dayPlan", "version": 1, "dayWindow": {...}, "tasks": [...]}`. Pasting it back into **Import a plan** fails with `"doneby": 1 is missing` and `Nothing to import`.
  2. `Settings → Data & help → Export everything` writes `{"doneby": 1, "kind": "all", "settings": {...}, "modules": [...], "days": [...], "log": [...]}` with no `plan`. Pasting it into **Import a plan** either fails (`There is no plan in this file to put into today`) or, if `modules` is non-empty, **silently imports only `modules` and ignores all `days` and `settings`**.
- **Steps to reproduce:**
  1. Add any task on Today, switch to **Edit mode**, click `↓ export day` → **Copy JSON**.
  2. Open `Settings → Plans → Import a plan` and paste it. Observe the validation errors and disabled import buttons.
  3. Open `Settings → Data & help → Export everything`, then open that file in **Import a plan**. Observe that `days` and `settings` cannot be restored.

#### 2. Importing a plan while viewing a past day overwrites that past day while claiming "Replace today"; importing in "Plan without a date" (draft mode) vanishes
- **Area:** Import / Past days / Draft mode (`src/features/io/io.ts`, `src/core/exchange.ts`)
- **Problem:** The import modal always labels its buttons **Replace today** and **Add to the end of today**, and warns `written for YYYY-MM-DD, goes into today`. However, `importFile()` targets `viewDate()`, not `LIVE_DATE`:
  - **On a past day** (which is presented as view-only history): clicking **Replace today** silently overwrites the historical day's saved tasks and leaves Today unchanged.
  - **On a future day (e.g. tomorrow):** clicking **Replace today** overwrites tomorrow instead of today.
  - **In "Plan without a date" (`S.drafting`):** `importFile()` writes into `S.day` (at `draftDate()`) instead of `S.draft`, and `save()` then persists the unchanged empty `S.draft`. The imported plan disappears completely.
- **Steps to reproduce:**
  1. Have at least one saved past day (yesterday) and navigate to it with `<`.
  2. Open `Settings → Plans → Import a plan`, paste `{"doneby":1,"plan":{"items":[{"name":"Test Overwrite","minutes":40}]}}`, and click **Replace today** (tap again if armed).
  3. Observe yesterday is replaced with `Test Overwrite` while Today is untouched.
  4. Return to Today (Edit mode), click `+ plan without a date`, open **Import a plan**, paste a valid plan, and click **Replace today**. Observe the draft screen remains empty and `dp-draft` in storage has `items: []`.

#### 3. "Reset today" in Settings wipes a past day AND empties Today in memory when viewing another day
- **Area:** Past days / Settings (`src/features/settings/settings.ts:35-48`, `src/core/plan.ts:144-150`, `src/core/store.ts:165-172`)
- **Problem:** `replaceToday()` creates a fresh empty day with `{ date: DATE }` in `S.day`, calls `D()` (which caches `S.day` into `S.days.set(DATE, S.day)`), and calls `save()` (which writes `S.day` to `dp-<viewDate>`). When viewing yesterday, one **Reset today** confirmation wipes yesterday in `localStorage` **and** replaces today in `S.days` in memory, so returning to today shows an empty plan that overwrites today on the next save.
- **Steps to reproduce:**
  1. Have tasks on Today and Yesterday. Navigate to Yesterday (`<`).
  2. Open `Settings → Plans → Reset today` and tap twice to confirm.
  3. Observe Yesterday now has 0 items in `localStorage`.
  4. Click `↑ Back to today` and perform any action that triggers a save. Observe Today's items are gone.

#### 4. Round-tripping "Export today" or "Export activities" loses planning data AND corrupts built-in activities
- **Area:** Round trip / Export / Block library (`src/core/exchange.ts`, `src/core/modules.ts`, `src/features/modules/modules.ts`)
- **Problem:**
  1. **Data loss on Export Today → Re-import:** `dayToPlan()` and `itemToPlan()` omit `planStart`, `wokeAt`, pinned start times (`at`), inline `tag` and `tagUrl`, break recovery kind (`gbt`), and custom card descriptions (`d`). Re-importing an exported day silently drops all of these.
  2. **Built-in library pollution:** `dayFile()` includes full definitions of every built-in module used that day (`modulesUsed(d)`), and `modulesFile()` includes all 13 built-ins. On import, `importFile()` blindly calls `saveUserModules(f.modules)`, copying every unchanged built-in into `Settings.mods`. All built-ins then show as **"changed"** overrides in `My activities` and stop receiving future built-in updates.
- **Steps to reproduce:**
  1. On Today, set a plan start time, wake-up time, pinned task start time, inline `+ tag` with a link, a stretch break, and a custom note.
  2. Run `Settings → Data & help → Export today`, then re-import that exact JSON via **Import a plan → Replace today**.
  3. Observe `planStart`, `wokeAt`, `at`, `tag`, `tagUrl`, `gbt`, and custom `d` are all gone, and every built-in activity used that day is now stored in `Settings.mods` as `changed`.
  4. Similarly, open `Settings → Plans → My activities`, click **Export activities (.doneby.json)**, then click **Import activities** and paste it back. Observe `changed` count jumps from `0` to `13`.

#### 5. Module creator breaks on non-ASCII names/labels and permanently bricks the form until reopened
- **Area:** Module creator / i18n (`src/core/modules.ts:18-23`, `src/features/modules/modules.ts:271-293,341-347`, `src/core/format.ts:124,140`)
- **Problem:** The app supports English, Japanese, and German, yet:
  1. `slug()` preserves Unicode letters (`\p{L}`), producing IDs like `"読書"`, while `checkFile()` requires ASCII `/^[a-z0-9][a-z0-9-]*$/`. Saving any non-ASCII activity name fails with `id must be lowercase letters, numbers and dashes` — and there is no ID input in the UI.
  2. `collect()` checks `if (!m.id) m.id = uniqueId(slug(...))`. Once `m.id` is populated with the invalid slug on the first failed Save, changing the name to English (e.g. `"Stretch Sets"`) never recalculates `m.id`, permanently bricking the form until closed and reopened.
  3. Detail field labels use `keyOf(label)`, which falls back to `label.trim()` for non-ASCII labels (e.g. `"本"`), failing `fields[0].key` validation with no way to edit the key.
- **Steps to reproduce:**
  1. Open `Settings → Plans → My activities → + New activity`.
  2. Enter name `読書`, add a detail with label `本`, and click **Save**.
  3. Observe errors: `id must be lowercase letters, numbers and dashes` and `fields[0].key must be a short name like "book"`.
  4. Delete the detail row, change the name to `Stretch Sets`, and click **Save** again. Observe the same ID error persists and Save still fails.

---

### High

#### 6. Two disconnected per-task detail systems (`Item.tag` vs `Item.values`) split AI imports from inline editing and exports
- **Area:** Data model / Import / Export / Edit mode (`src/core/types.ts`, `src/core/exchange.ts`, `src/core/dayPlan.ts`, `src/features/spine/leafEdit.ts`)
- **Problem:** AI-generated plans put task details (such as a book title or gym focus) in `Item.values`, while inline editing on a card (`+ tag` chip) writes `Item.tag` and `Item.tagUrl`.
  - Cards imported from AI show `Test Book` at the bottom **and** an empty `+ tag` chip above it.
  - `↓ export day` (`dayPlanExport`) exports `tag` / `tagUrl` and drops `values` completely (`tag: null` for a Reading card with `values.book`).
  - `Export today` (`dayFile`) and `Copy today for an AI` export `values` and drop `tag` / `tagUrl` completely.
- **Steps to reproduce:**
  1. Import `examples/reading-day.doneby.json` (which sets `values.book = "To Kill a Mockingbird"`).
  2. On the spine in Edit mode, observe the Reading card displays both `+ tag` and `To Kill a Mockingbird`.
  3. Click `↓ export day` → **Copy JSON**. Observe the Reading task has `"tag": null` and no book name anywhere.
  4. Add an inline tag `"Park loop"` on Morning walk, then run `Settings → Data & help → Export today`. Observe `"Park loop"` is missing from the exported JSON.

#### 7. Loose AI output parser (`parseLoose`) fails on common AI reply patterns and brittle JSON formatting
- **Area:** Import / AI workflow (`src/core/format.ts:213-232`)
- **Problem:** Real AI responses frequently fail to parse even when they contain a valid doneby plan:
  1. **Multiple code fences:** `parseLoose()` checks only the **first** ```` ```json ... ``` ```` block. If an AI explains a field with a small example block before giving the full plan block, import parses the wrong block and fails.
  2. **Braces in prose before unfenced JSON:** If prose mentions `{book}` or `{key: value}` before an unfenced JSON plan, `indexOf('{')` to `lastIndexOf('}')` grabs the prose and fails with a raw `JSON.parse` error.
  3. **Common LLM syntax quirks:** Trailing commas (`[1, 2,]`), `bed: "1:30"` without a leading zero, or `values: { "book": null }` / boolean values cause hard rejections with raw JS parser errors instead of clean recovery.
- **Steps to reproduce:**
  1. Open **Import a plan** and paste:
     ```
     Example field:
     ```json
     {"example": true}
     ```
     Full plan:
     ```json
     {"doneby": 1, "plan": {"items": [{"name": "Walk", "minutes": 20}]}}
     ```
     ```
  2. Observe it fails with `"doneby": 1 is missing`.
  3. Paste `Note: use {key: value}.\n\n{"doneby": 1, "plan": {"items": [{"name": "Walk", "minutes": 20}]}}`. Observe raw `Expected property name or '}' in JSON at position 1`.

#### 8. Global paste handler fires during Landing (hidden behind it) and during Onboarding (overwriting the setup modal)
- **Area:** Onboarding / Import (`src/features/io/io.ts:305-313`, `src/features/onboarding/landing.ts`, `src/features/onboarding/onboarding.ts`)
- **Problem:** `initImportDrop()` listens for `paste` globally without checking whether `#landing` or onboarding is open:
  - **On Landing:** Pasting a doneby JSON opens `#sheet` (`z-index: 9`) underneath `#landing` (`z-index: 90`), swallowing the paste with zero visual feedback.
  - **During Onboarding:** Pasting a doneby JSON overwrites `#box.innerHTML` with the Import UI while leaving `obBox` class, the onboarding clock listeners, mascot, and `MutationObserver` active.
- **Steps to reproduce:**
  1. Clear `localStorage` and reload so the Landing page is visible. Press `Ctrl+V` with `{"doneby":1,"plan":{"items":[{"name":"Walk","minutes":20}]}}` on the clipboard. Observe nothing appears (`#sheet` is open behind `#landing`).
  2. Click **Get started** to open the wake/bed clock modal, then press `Ctrl+V` with the same JSON. Observe the import UI overwrites the onboarding modal while keeping the `obBox` styling.

#### 9. Re-importing today lacks undo/confirmation for unstarted plans, discards completed tasks on started days, and overwrites bedtime on append
- **Area:** Re-importing today (`src/features/io/io.ts:170-181`, `src/core/exchange.ts:71-108`)
- **Problem:**
  1. If today has tasks but has not started yet, **Replace today** wipes all existing tasks on a single click with no confirmation and no Undo.
  2. If today has started with finished tasks, **Replace today** deletes every `done` task, `startedAt`, and `wokeAt` (in contrast to `openApply()` in `src/features/spine/draft.ts`, which explicitly keeps finished tasks).
  3. Clicking **Add to the end of today** still overwrites today's `bed` (bedtime) if `plan.bed` is present, while ignoring `plan.gap`, and the preview always computes finish time `"if you start now"` rather than after today's existing tasks.
- **Steps to reproduce:**
  1. Add 3 tasks to an unstarted Today (Edit mode), open **Import a plan**, paste a 1-task plan, and click **Replace today** once. Observe all 3 tasks are immediately wiped with no prompt or undo.
  2. Start Today, mark 1 task done, then import with **Replace today** (double tap). Observe the completed task and `startedAt` are deleted.
  3. Set Today's bedtime to `22:00`, then import `{"doneby":1,"plan":{"bed":"23:45","gap":15,"items":[{"name":"Extra","minutes":20}]}}` using **Add to the end of today**. Observe bedtime silently changed to `23:45`.

#### 10. Import workflow has no visual preview/edit staging and no discoverable entry point for new or empty-day users
- **Area:** UX / Onboarding / Core goal (`src/features/io/io.ts`, `src/features/onboarding/landing.ts`, `src/features/spine/tree.ts`)
- **Problem:**
  1. The import preview is a small static text list inside a modal — users cannot adjust start time, reorder tasks, tweak durations, or inspect how the plan fits against bedtime on the tree before replacing today.
  2. Neither the Landing page, Onboarding setup, Quest hints, nor the Empty Day spine mentions or links to AI JSON import. A user opening an empty day must discover it buried inside `Settings → Plans → Import a plan` or `+ add → General → Paste a plan from an AI`.
- **Steps to reproduce:**
  1. Complete first-time onboarding on a fresh browser profile and inspect the Landing page, Setup screen, Quest guide, and Empty Day screen. Observe zero mention of pasting or importing a plan.
  2. Open **Import a plan** and paste `examples/reading-day.doneby.json`. Observe the preview list is non-editable and cannot be adjusted before clicking **Replace today**.

#### 11. Format specification (`doneby.schema.json`), agent docs (`FOR-AGENTS.md`), and runtime validator (`format.ts`) contradict each other and miss key fields
- **Area:** JSON schema & validation (`schema/doneby.schema.json`, `docs/FOR-AGENTS.md`, `src/core/format.ts`, `src/core/exchange.ts`, `src/core/plan.ts`)
- **Problem:**
  1. **No start times in the format:** Neither `Plan` (wake/plan start) nor `PlanItem` (pinned `HH:MM` start time) exists in the JSON format, so an AI cannot place fixed appointments ("Meeting at 14:00") or a morning start time ("Start at 08:30").
  2. **`reps` limit mismatch:** `doneby.schema.json` allows `maximum: 50`, `format.ts` & `FOR-AGENTS.md` cap at `20`, and the Module Editor UI caps chips at `12`. Importing `reps: 25` (valid per schema) fails.
  3. **Silent/contradictory item rules:**
     - `{"name":"Quick","size":"small","minutes":10,"reps":4}` is accepted even though the app's own rule forbids sets on small tasks.
     - `{"module":"read","reps":0,"minutes":30}` is silently forced back to `3×30m` because `planTemplates()` drops `0` and `mkFrom()` defaults `k === 'read'` to `3` sets.
     - `{"module":"read","checks":["Ch 1","Ch 2"]}` silently discards `checks` with no warning.
     - Unknown `module` IDs (e.g. `{"module":"pottery-class"}`) are silently turned into 30-minute cards named `pottery class` without warning the user of a typo.
  4. **Unchecked fields in `checkFile()`:** Accepts fractional minutes (`12.5`, violating "Whole minutes" in docs), impossible calendar dates (`"2026-99-99"`), and skips validating `module.smaller` (accepts negative minutes / empty name) and `module.links` (accepts non-objects and `javascript:` URLs).
- **Steps to reproduce:**
  1. Paste each payload above into **Import a plan** and observe the preview/error output.

---

### Medium

#### 12. Block library splits custom activities across two disconnected stores (`Settings.mods` vs `Settings.lib`) and prevents adding the same activity twice
- **Area:** Block library / Plans & groups (`src/features/sheets/add.ts`, `src/features/modules/modules.ts`, `src/features/plans/plans.ts`)
- **Problem:**
  1. Creating a task via `+ add → Create your own → quick one-off activity` saves it to `Settings.lib`, not `Settings.mods`. It appears in `+ add`, but **never** in `My activities`, cannot be edited or deleted, and is excluded from `Export activities` and `Copy a planning prompt`.
  2. Conversely, `Plans and groups → Groups → Edit → quick add activity` builds its chips from `DEF`, `EXTRAS`, and `Settings.lib` (capped at 14) and **completely omits `Settings.mods`** (activities created in the Module Creator or imported from AI).
  3. `addChoices()` excludes every activity already on today's plan (`!have.has(...)`). Users cannot add a second Walk, Coffee, or Study block from the library UI (even though imported AI JSON allows duplicate activities).
- **Steps to reproduce:**
  1. Add `Morning walk` to Today, then click `+ add`. Observe `Morning walk` is gone from General.
  2. Switch to **Create your own**, add `Quick Errand` (20m) via the quick one-off form. Open `Settings → Plans → My activities` and observe `Quick Errand` is absent and cannot be deleted.
  3. Create a new module `Small With Reps` in `My activities`, then open `Settings → Plans → Saved plans and groups → Groups`, create an empty group, and check the `quick add activity` chips. Observe `Small With Reps` is missing.

#### 13. Module creator rough edges: allows invalid small+sets, opens blank for one-off cards, truncates compound emojis, and overlaps labels
- **Area:** Module creator (`src/features/modules/modules.ts`, `src/features/list/editor.ts`, `src/features/sheets/sheet.ts`)
- **Problem:**
  1. The Module Editor allows saving `size: "small"` with `reps: 4` (no validation or hint, contradicting the app's size/reps rule).
  2. Clicking `+ add activity` (List editor) or **Edit activity** (card sheet) on a custom one-off card calls `openModule(undefined)`, opening a completely blank **New activity** form instead of pre-filling the card's name, icon, length, and size.
  3. The icon `<input id="mdI" maxlength="4">` truncates multi-code-unit emojis (e.g. `🏋️‍♂️` is 5 UTF-16 units and gets cut into broken `🏋️‍`).
  4. Visually (verified at 390px and 1280px), the `<p>` labels `rarity tier · auto follows task size` and `length` sit directly on top of the bottom edge of the chip row above them.
- **Steps to reproduce:**
  1. Open `My activities → + New activity`, enter `Small With Reps`, pick `small` and `4` sets, and click **Save** — it saves without warning.
  2. Add a custom card via `+ add → quick one-off`, open `≡ list → ⋯ → + add activity`. Observe the modal opens blank.
  3. Paste `🏋️‍♂️` into the icon input and observe truncation. Inspect spacing between `small/medium/big/anchor` chips and `rarity tier · auto follows task size`.

#### 14. Exporting from a past day stamps today's date in filenames and Markdown headers; Wake-up remains editable on past days
- **Area:** Past days / Export (`src/features/io/io.ts:53-54`, `src/features/settings/settings.ts:554-562`, `src/features/spine/caps.ts:248-250`)
- **Problem:**
  1. While viewing a past day (e.g. `2026-12-27`), `Settings → Data & help → Export today` downloads a file named `doneby 2026-12-28.doneby.json` (today's date) containing yesterday's plan, and `Copy today as text` / `Copy today for an AI` outputs `# 2026-12-28 doneby` as the heading for yesterday's tasks.
  2. Tapping the **wake up** node on a past day opens the editable Wake-up sheet (letting the user save changes directly), contradicting the banner `"This day is over. To correct it, open ≡ list."`
- **Steps to reproduce:**
  1. Navigate to Yesterday (`<`).
  2. Open `Settings → Data & help` and click **Export today** and **Copy today as text**. Compare the downloaded filename and Markdown `# YYYY-MM-DD` heading against Yesterday's date.
  3. Tap the `wake up` node on Yesterday's spine. Observe the editable `That morning` sheet opens.

#### 15. Import modal UI bugs: stale button label, unreset confirmation state, pluralization glitches, and cramped layout
- **Area:** Import sheet UI (`src/features/io/io.ts:170-181,247,261,265-268`)
- **Problem:**
  1. Pasting a modules-only file sets `#iApp` text to `Save the activities`. If the user then replaces the textarea with a plan file without closing the sheet, `#iApp` remains labeled `Save the activities` instead of `Add to the end of today`.
  2. After arming **Replace today** (first tap on a started day), changing the textarea text does not reset `armed` or restore the original button label.
  3. Summary strings do not singularize (`1 tasks`, `Also saves 1 activities`).
  4. On both 1280×800 PC and 390×844 phone, the 140px+ raw JSON textarea remains full size after a valid paste, pushing **Add to the end of today** and **Cancel** off-screen below the modal fold.
- **Steps to reproduce:**
  1. Open **Import a plan**, paste `{"doneby":1,"modules":[{"id":"piano","name":"Piano","minutes":30}]}`, wait 300ms (observe button says `Save the activities`).
  2. Replace textarea with `{"doneby":1,"plan":{"items":[{"name":"Walk","minutes":20}]}}`, wait 300ms. Observe the second button still says `Save the activities` and the summary says `1 tasks`.

#### 16. Unescaped HTML in "Play a plan" picker (`openPlayPick`)
- **Area:** Security / Saved plans (`src/features/spine/draft.ts:132-133`)
- **Problem:** `openPlayPick()` inserts `p.icon` and `p.name` directly into `box.innerHTML` without `esc()`. A saved plan name containing HTML (e.g. `<b>BoldPlan</b>` or an `<img>` tag) renders as live DOM/HTML.
- **Steps to reproduce:**
  1. Save a reusable plan named `<b>BoldPlan</b>` via `Saved plans and groups`.
  2. Enter `+ plan without a date`, then click **play mode** to open `Play a plan`.
  3. Inspect the button `#ppS0` — `<b>BoldPlan</b>` renders as bold HTML rather than literal text.

---

### Low

#### 17. Desktop (1280px) layout polish: horizontal overflow from `#freeBands`, clipped Settings popover border, and truncated Group Editor select
- **Area:** Responsive layout (`src/features/spine/edges.ts`, `src/features/settings/settings.ts`, `src/features/plans/plans.ts`)
- **Problem:**
  1. At 1280×800 (light and dark), `#freeBands` extends to `right: 1273px` on a `1265px` client width (`scrollWidth > clientWidth`), creating an 8px horizontal scrollbar on Edit, Play, and Settings views.
  2. At 1280×800, the Settings popover (`tpop-settings`) clips its right red border against the right edge of the viewport.
  3. In `Saved plans and groups → Groups → Edit`, the 5-column `add custom activity` row truncates the `<select>` label `"medium"` to `"mediu"`.
- **Steps to reproduce:**
  1. Open the app at 1280×800 with 4 tasks on Today; check `document.documentElement.scrollWidth > document.documentElement.clientWidth` (1273 vs 1265).
  2. Click **Settings** and look at the right border of the popover.
  3. Open **Saved plans and groups → Groups**, create a group, and look at the `medium` dropdown in `add custom activity`.

#### 18. Spine readability on Phone (390px) & PC (1280px): small cards hide duration, tick labels overlap nodes, duplicate NOW time
- **Area:** Spine UI (Phone 390px & PC 1280px, light & dark)
- **Problem:**
  1. On `minor` (small) cards (e.g. Breakfast 15m, Lunch 30m), `.ln` has `display: none`, hiding the card's duration on the spine so users cannot see or inline-click to edit the length of small tasks directly on the tree.
  2. Hour ticks (e.g. `15:00`) render directly over the spine node diamond/connector beside cards on both 390px and 1280px.
  3. Directly under the gold `now HH:MM` badge, a red tick repeats the exact same `HH:MM` timestamp a few pixels below.
- **Steps to reproduce:**
  1. Load Today with Breakfast (small, 15m), Morning walk (medium, 30m), Reading (big, 3×25m), and Lunch (small, 30m) at 390×844 and 1280×800.
  2. Inspect Breakfast and Lunch cards (no `15m`/`30m` shown), the `now` pill + red timestamp below it, and the hour tick next to Reading.

#### 19. Two unit tests in `tests/multiday.test.ts` fail on non-English system locales
- **Area:** Automated tests (`tests/multiday.test.ts:529,736`)
- **Problem:** On systems where Node's `navigator.language` defaults to a supported non-English language (e.g. `ja-JP`), `resolveDayCapState` and `formatDayBannerMeta` return localized strings (`'空き 4h 30m'`, `'今日'`) while the tests assert English literals (`'4h 30m free'`, `'today'`), causing `npm test` to fail (246/248).
- **Steps to reproduce:**
  1. Run `npm test` on a Windows/Node environment with Japanese locale (`ja-JP`). Observe 2 failures in `tests/multiday.test.ts`.

---

## Feature Ideas (For the Loose AI → Paste JSON → Preview → Edit → Use Goal)

All ideas below stay strictly **import/export only, with no backend**.

1. **Unify on one lossless, round-trip JSON format (with backup restore)**
   - Make `↓ export day` emit valid `doneby: 1` JSON (keeping computed finish/buffer summary inside an informational `summary` block if helpful for AI coaching) so **every** file doneby exports can be pasted right back in.
   - Support restoring `kind: "all"` backups in **Import** (with a clear summary: `"Restores N days, settings, and M activities"` and confirmation before overwriting).
   - Add optional `plan.start` (`"HH:MM"` for wake/plan start), `planItem.start` (`"HH:MM"` for pinned appointments), and `planItem.tag` / `planItem.tagUrl` so loosely described days ("wake up at 8, standup at 10:30, read Dune") survive full round trips.

2. **Preview & edit imported AI plans directly on the spine before committing**
   - Instead of only a static text list inside a modal, add a **"Preview on tree"** (or stage directly into the dateless draft / preview sandbox) step when pasting JSON.
   - Users see the real visual tree, finish time, and bedtime buffer immediately, can drag/resize/edit times or tags right on the leaves, and then click **Use this plan today** (preserving already-finished tasks by default) or **Discard**.

3. **Make "Paste AI plan" a first-class entry point**
   - Put a prominent **Paste AI plan** button on the Empty Day screen, in the Edit mode action bar, and as an optional shortcut on the Onboarding / Quest prompt ("Already planned with an AI? Paste JSON here").
   - In the Import sheet, collapse the raw JSON textarea into a small `"Edit raw JSON"` toggle once valid JSON is parsed, so the preview and action buttons fit comfortably on phone and laptop screens without scrolling.

4. **Make the AI JSON parser forgiving and self-healing**
   - Scan **all** Markdown code fences in a pasted AI reply and pick the one containing `"doneby"` or `"plan"` / `"items"` (falling back to balanced `{...}` scanning).
   - Auto-clean harmless LLM mistakes with a gentle note instead of hard failure: trailing commas, `//` comments, single-digit hours (`"8:30"` → `"08:30"`), fractional minutes (round to nearest minute), `null` values (ignore), and missing `"doneby": 1` when `plan.items` is clearly present.
   - Surface **non-blocking warnings** in the preview for probable typos (e.g. `"Unknown activity 'pottery-class' — imported as a 30m custom task"` or `"Reading had checks, which were ignored because it uses sets"`), plus a one-click **"Copy error list for AI"** button when fixing is genuinely needed.

5. **Pick which day an import goes to (and protect past days)**
   - Add an explicit target selector in the Import modal: **Today** (default), **Tomorrow**, **Date from file (`YYYY-MM-DD`)**, or **Plan without a date (draft)** — and never silently target a viewed past day.
   - When re-importing onto a Today that already has tasks, offer **Replace remaining tasks (keep done)** as the default safe option, plus a 10-second **Undo** toast after replacing.

6. **Iterative "Tweak with AI" loop**
   - Add a **"Copy plan + prompt to tweak with AI"** button in Edit mode so the user can hand their current plan back to any AI ("move gym to after lunch and trim 30 minutes") and paste the updated JSON straight back in.
   - On export, only include **user-created or user-modified** modules in `modules` (or skip saving unmodified built-ins on import) so round-tripping never turns built-in activities into `"changed"` overrides.

7. **Unify the block library and allow duplicate tasks**
   - Merge `Settings.lib` quick one-offs into `Settings.mods` (or provide a clear Manage/Delete UI and include them in `Copy a planning prompt` and the Group editor) so the AI always knows the user's real vocabulary of activities.
   - Allow adding an activity from the library more than once in a day (e.g. show a subtle `on today` badge instead of hiding it completely).
   - Unify `Item.tag` and `Item.values` (or map a module's primary field like `book` / `focus` cleanly to the inline tag chip) so details set by AI are editable inline and exported consistently.
