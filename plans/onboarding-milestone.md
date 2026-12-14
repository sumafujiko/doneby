# Plan: doneby Onboarding & First-Use Milestone

Status: **planning deliverable — awaiting owner approval. No application code or existing files have been modified.**

> Brand wordmark: `done/by` · Repository & package name: `doneby` · Primary message: **Get your day done.**

---

## 1. Executive summary

**Goal:** Turn `done/by` into an immediately understandable, Play-first daily planner where a brand-new user goes from landing page to a logically consistent real plan (today + tomorrow) and an active timer in one cohesive, mascot-led first-use journey—while preserving every feature merged through PR #7 (`4808134`).

**Core finding from repository inspection:** PR #7 already merged substantial foundations for landing (`landing.ts`), modal intro + quick questions (`onboarding.ts`), a 12-step guided quest (`quest.ts`), 3 zoom levels (`scale.ts`), offline sunrise/sunset sky wash (`sun.ts`), saved plans & tree groups (`plans.ts`, `sections.ts`), Play Mode (`now.ts`, `play.ts`, `swipeDone.ts`), XP/levels (`xp.ts`), and an ASCII pixel sprite engine (`fx/sprite.ts`). However, five structural gaps separate the live codebase from the milestone's target experience:

1. **Single-day hardcoding (`DATE` constant):** `src/core/plan.ts` pins the entire app to one immutable `DATE`, preventing vertical navigation down the spine to **tomorrow** and causing `atToday()` pins to target today's clock.
2. **Edit-first default vs Play-first hierarchy:** Unstarted days open in Edit Mode (`isPlay()` requires `d.startedAt`), whereas returning users should land directly in Play Mode positioned at real-world `NOW`, with Plan Editor as a dedicated creation/group-editing workspace.
3. **Three-scale alignment & mobile gesture conflicts:** `scale.ts` has 3 levels (`fit` / `hour` / `day`) and desktop wheel zoom, but `hour` is not framed as Wake→Bed (Day scale), there is **no mobile 2-finger pinch zoom**, and `scale.ts`'s `touchmove` handler does not guard `e.touches.length === 1` (guaranteed conflict with pinch zoom).
4. **Groups lack empty creation, consecutive enforcement, split/separate rules, and pixel-art links:** `Item.group` is a flat label with a text tag and bottom `.secEnd` pill; inserting between members does not cleanly detach isolated singletons or manage group instances, and there is no visual pixel-art connector between consecutive members.
5. **Onboarding & landing gaps:** The landing right column is static and hidden on mobile (`<720px`); onboarding lacks a pixel mascot, dimmed spotlight overlay, game-like wake/bed interactive clock, simulated setup-activity timer (complete vs skip lifecycle), vertical transition to tomorrow, and a **non-mutating replay sandbox** (currently replaying from Settings overwrites live `S.set`).

**Recommended strategy:** Additive, sequential phases built directly on existing `src/core/` pure modules, keyed spine reconciliation (`renderList` + `rowCache` + `morph`), `@layer base, look` CSS (zero `!important`, square pixels, no rounded corners), and `node --test`.

**Smallest useful first implementation phase:** **Phase 1 (Multi-Day Spine Context & Play-First Hierarchy)** — unlocks viewing/editing tomorrow cleanly and makes Play Mode the primary reopen experience without breaking any existing storage key or test.

---

## 2. Verified current-state findings

Verified directly against `main` at commit `4808134` (`Merge pull request #7 from sumafujiko/tree`). Working tree is clean.

- **Build & test baseline:**
  - `node --test tests/`: **130 / 130 passing** across 21 test files (~487 ms).
  - `tsc --noEmit`: **clean (0 errors)** on TypeScript 7.0.2 strict mode.
  - `node scripts/check-examples.mjs`: **passing** (validates `examples/gym-day.doneby.json`, `examples/reading-day.doneby.json`, and broken-file rejection).
- **Documentation drift noticed:** `docs/PROJECT_BRIEF.md` is behind `main` (reports 78 tests instead of 130 and predates PR #7's `landing.ts`, `quest.ts`, `scale.ts`, `sun.ts`, `lens.ts`, `dayroll.ts`, `sections.ts`, `checklist.ts`, `xp.ts`, `sprites.ts`, `preview.ts`, `starter.ts`, `Item.draft`, `Item.at`, `Item.grid`, and 4th size `xl`/anchor). `schema/doneby.schema.json` also lags `src/core/format.ts` (`size` enum omits `"anchor"`, `planItem` omits `checks` and `group`).

### Current subsystem inventory

| Area | Current live implementation | Verified gaps vs milestone target |
|---|---|---|
| **Landing page** | `src/features/onboarding/landing.ts`, `landing.css`. Shown when `!S.set.landed`; reopened via `done/by` brand menu (`features/head/head.ts`). Left: `SLASH_SVG`, `done/by`, old question copy, `Get started →`. Right: static 4-item mock list (`18:45`), hidden at `max-width: 719px`. | Copy does not lead with **"Get your day done."**; right showcase is static and hidden on phones; no switchable example plans or interactive finish-time mini-demo. |
| **Onboarding & quest** | `onboarding.ts` (3 static cards + 4 plain form steps: purposes, city `<select>`, bedtime `<input type="time">`, wake yes/no). `quest.ts` (floating `#quest` box, `LV 1..12`, `.qaim` dashed outline, 500ms poll + `questSignal`, `openStarter()` multi-task sheet, shaking `"delete me"` leaf). | No pixel mascot; no dimmed spotlight overlay; no game-like interactive clock or fixed-commitments step; does not create a real setup activity via `+` with a simulated timer; does not mark setup complete/skipped; no tomorrow step; **Settings replay mutates live `S.set`**. |
| **Play vs Edit mode** | `core/plan.ts` `isPlay()` (`!!d.startedAt && hasPlan() && (d.mode ?? 'play') === 'play'`). `features/spine/mode.ts` (`#modeSw` switch, `#modeBadge`, `#playBar`). `features/now/now.ts` (compact 1-line mini NOW by default unless `S.set.nowOpen`, full 60-tick scrubbable dial, gym-style `SET x/y`, live `dp-rest` countdown, `+ Add next`, `edit plan`). | Unstarted days default to Edit Mode; Play Mode and Plan Editor share the same toolbar chrome rather than Play being the clean primary surface and Plan Editor a dedicated day/group creation space. |
| **Tree, scales & sky** | `features/spine/scale.ts` (`LEVELS = ['fit', 'hour', 'day']`, `S.set.zoom`), `core/timeline.ts` (`computeOverviewLayout`, `timelineAnchor`, `chronoOrder`), `core/lens.ts` (quarter/zoom lens math — largely unused by current 3-level switcher), `core/sun.ts` (`CITIES`, `guessCity`, `skyGradientStops`), `#skyWash`, `slide()` FLIP animation, `wallAt()` + `#pastVeil`. | Hardcoded single-day `DATE` blocks vertical transition to tomorrow; `hour` scale is fixed 96px/hr rather than Wake→Bed Day scale; no mobile pinch zoom; `touchmove` conflicts with multi-touch; desktop plain wheel in ±36px spine band can hijack normal scrolling; `#skyWash` disappears without a city. |
| **Timer & live state** | `src/app.ts` 1s `setInterval` updates `#clock`, `setTicks`, `tickRest`, `renderHead`, `progBar`, `repTick`, `renderPlist`; `render.ts` `autoTimer()`; `actions.ts` `toggleTimer()`, `markDone()`, `repDone()`, `dismissRest()`. Persisted in `dp-timer` and `dp-rest`. | Coupled to `DATE` constant; no simulated/previewable onboarding timer mode that leaves real user stats untouched when skipped or replayed. |
| **Reusable groups** | `core/plans.ts` (`TreeGroup`, `STARTER_GROUPS`, `snapshotGroupFromItems`, `expandGroupTemplates`), `core/sections.ts` (`computeSections` contiguous runs), `features/plans/plans.ts` (popover), `row.ts` `.gtag` badge, `tree.ts` `.secEnd` milestone, `head.ts` `#secGoals` pills. | Cannot create empty groups; group picker allows non-consecutive checkboxes; no instance `groupId` or auto-split/detach-singleton logic on insert/reorder; no manual separate/ungroup action; no pixel-art visual connector/animation linking consecutive members. |
| **Existing tests** | `tests/` (21 files, 130 tests): `branch`, `breaks`, `checklist`, `coffee`, `dayroll`, `draft`, `history`, `i18n`, `lens`, `plans`, `play`, `quick`, `reps`, `rest`, `sections`, `size`, `sprites`, `sun`, `themes`, `timeline`, `xp`. | Missing unit coverage for: multi-day date resolution (`viewDate` / tomorrow), onboarding state machine & replay isolation, setup-activity timer/skip lifecycle, group split/detach/empty-group invariants, pinch/scale gesture state, and Play-first default resolution. |

---

## 3. Existing merged functionality to preserve

All merged work through PR #7 MUST remain intact and working without regressions:

- **Keyed spine reconciliation (`features/spine/tree.ts`, `morph.ts`, `S.rowCache`):** Never replace `renderList()` with `innerHTML` rebuilds.
- **Core rule engines & invariants:**
  - `core/reps.ts` (all rep edits go through `reps.ts`; ticked reps locked; `MAX_REPS = 20`; rest only between reps).
  - `core/size.ts` (4 sizes `minor`/`mid`/`major`/`xl` + 4×4 grid resize matching `spine.css`, tested in `tests/size.test.ts`).
  - `core/branch.ts` (3 structural architectures: `default`, `organic`, `mechanical`; `spineSVG`, `finishBaseSVG`).
  - `core/checklist.ts`, `core/breaks.ts` (5 recovery kinds + scissors snip + 5s Undo toast), `core/coffee.ts`, `core/xp.ts`, `core/themes.ts` (10 colour skins + 4 rarity tiers), `core/sprites.ts` + `fx/sprite.ts` (11 unlockable ASCII pixel sprites).
  - `core/dayroll.ts` (late-night 12-hour carry-over past midnight).
  - `core/sun.ts` (offline solar calculation, 51 cities, zero network/permission).
  - `core/sections.ts` (`computeSections` contiguous-run milestones + `#secGoals` hero pills).
  - `core/i18n.ts` (`en`, `ja`, `de` key-parity tested in `tests/i18n.test.ts`).
- **Interaction & styling conventions:**
  - `features/now/preview.ts` (`S.preview` non-saving day preview) and `features/now/swipeDone.ts` (3D physical green swipe-to-complete + `Settings.autoSide`).
  - `features/spine/create.ts` (`Item.draft` saved draft leaf + speech-bubble picker).
  - `features/list/` (`// list` sidebar with inline editing, wheel dial, drag reorder).
  - Two CSS cascade layers (`@layer base, look`), zero `!important`, square pixels only, no rounded corners.
  - App-owned motion setting (`S.RM` / `Settings.motion`) that intentionally ignores OS `prefers-reduced-motion`.
  - `pendingRender = true` before `closeSheet()` whenever a sheet mutates the day.
  - Existing `claude.use(...)` calls stay wrapped in `try/catch`; local-only `localStorage` remains the default.
  - Existing storage keys (`dp-YYYY-MM-DD`, `dp-settings`, `dp-timer`, `dp-rest`), card keys (`brk`, `shower`, `read`, …), and field names remain backwards-compatible.

---

## 4. Proposed architecture and interaction approach

Prefer **additive core modules + incremental UI upgrades** rather than rewrites.

### 4.1 Multi-day spine model & Play-first hierarchy
- **Separate `LIVE_DATE` from `S.viewDate`:**
  - Keep `LIVE_DATE` (currently `DATE` in `core/plan.ts`, re-exported as `DATE` for full backwards compatibility) as today's active day (including `carryOver()` past midnight).
  - Add `S.viewDate: string` (initialized to `LIVE_DATE`) and an in-memory day cache `S.days: Map<string, Day>` (or reload via `loadDay(S.viewDate)`), with `D()` returning the viewed day and `liveDay()` returning today's live day.
  - Add `atDate(hhmm: string, dateStr: string)` in `src/core/time.ts` so pinned items (`Item.at`), `bed`, and `planStart` on tomorrow resolve to tomorrow's calendar date—never today's.
  - Lock live timer (`S.timer` / `dp-timer`), rest countdown (`S.rest` / `dp-rest`), and Play Mode execution strictly to `LIVE_DATE`. Viewing tomorrow automatically presents tomorrow's Plan/Preview view (with a clear `"Tomorrow · <date>"` indicator and one-tap `"↑ Back to today"` + natural upward scroll back across the day seam).
- **Play-first product hierarchy:**
  - Introduce a clear presentation mode resolver in `src/core/plan.ts`:
    - Returning users (`S.set.onboarded === true` and `hasPlan()`) open directly in **Play Mode** anchored at `#nowRoot` (current real-world time), even if `d.startedAt` is not yet stamped for today (showing a prominent **Start now / Start `<first task>`** action right inside the live NOW card, and recording `startedAt` on first timer start/tick/swipe or tap).
    - **Plan Editor** (`mode === 'edit'`) becomes a focused planning workspace (triggered via `Edit plan`, empty-day state, or navigating to a future day like tomorrow) housing creation (`+`), drag/flip/resize/snip, `// list`, `▶ preview`, `◈ theme`, and **Reusable Groups / Saved Plans**. Exiting Plan Editor (`Done editing` / `▶ Play`) returns cleanly to Play Mode on today.

### 4.2 Three-scale tree navigation, continuous day/night loop & gestures
- **Three scales mapped onto existing `Settings.zoom` (`'fit' | 'hour' | 'day'`)** so saved preferences never break:
  1. **Activity scale (`fit`, default):** NOW anchored at top, active/upcoming leaves spaced through the centre, FINISH anchored at bottom. Reuses `computeOverviewLayout()` in `core/timeline.ts`, refined to keep NOW top-anchored and FINISH clearly framed at the bottom.
  2. **Day scale (`hour`):** Wake-up through bedtime. Uses usual wake/bed window (`d.wokeAt` or `S.set.wakeTime` fallback `07:00` → `bedOf(d)` or `23:00`) at readable proportional scale, showing all planned + free daylight/evening hours between wake and bed.
  3. **Full-day scale (`day`):** Complete 24-hour timeline (`00:00`–`24:00`) fitted cleanly to viewport with compact single-line leaves and continuous hour ticks.
- **Animated transitions & zoom persistence:** Reuse `slide()` FLIP animation in `scale.ts` (respecting `S.RM`) when switching scales, and keep `S.set.zoom` unchanged when crossing vertical day seams between today and tomorrow.
- **Continuous looping day/night sky:** Extend `core/sun.ts` + `renderSkyWash()` in `scale.ts`:
  - When a city is set, use real `skyGradientStops(t0, t1, city)`. When unset (or skipped), provide a gentle default solar curve derived from wake/bed (e.g., dawn near wake, dusk ~2h before bed) unless `S.set.sky === false`.
  - Ensure `00:00` and `24:00` both resolve to identical `--sky-night` tokens so Day N's bottom seam visually loops seamlessly into Day N+1's top pre-dawn seam.
- **Vertical day-to-day navigation seam:**
  - Add a `#nextDaySeam` footer zone below `#capB` (bedtime) on the spine. Scrolling/pulling past the bottom threshold (mirroring `#pastVeil` at the top, or tapping `"↓ Tomorrow"` / `"↑ Today"`) animates a vertical spine slide into `shiftDate(S.viewDate, +1)` (or `-1` back to today) while preserving `S.set.zoom`.
- **Desktop & mobile gesture arbitration (conflict matrix):**
  - **Desktop:** `Ctrl/Cmd + wheel` (including trackpad pinch, which browsers emit as `wheel` with `ctrlKey: true`) zooms scales anywhere over the tree; plain scroll wheel always scrolls vertically normally (removing or gating the accidental ±36px spine-band hijack behind a dedicated zoom rail or explicit toggle, or keeping an intentional hover indicator so vertical day-scrolling is never trapped). Scale buttons (`Activity` · `Day` · `24h`) remain one-click accessible.
  - **Mobile:**
    - **2-finger pinch** on `#list` / `.planSec`: tracked via `touchstart`/`touchmove` when `e.touches.length === 2` (distance ratio > 1.25 zooms in one scale, < 0.80 zooms out one scale, debounced 400ms, calls `e.preventDefault()`).
    - **1-finger vertical scroll/swipe:** strictly requires `e.touches.length === 1`; `#pastVeil` (top) and `#nextDaySeam` (bottom) only engage at scroll extremes (`scrollY <= wall + 2` or at bottom edge).
    - **Horizontal leaf swipe-to-complete (`swipeDone.ts`):** only locks when `|dx| > 14 && |dx| > |dy| * 1.4` on 1-finger pointer; never triggers during pinch or vertical scroll.
    - **Long-press drag (320ms, `bind.ts`):** cancelled immediately if `e.touches.length > 1` or pointer moves > 8px.

### 4.3 Reusable groups (consecutive membership, split/separate & pixel-art bond)
- **Pure core engine (`src/core/groups.ts`):**
  - Additive optional `Item.groupId?: string` alongside existing `Item.group?: string` (backwards-compatible: existing items with `group` and no `groupId` are grouped by contiguous `group` name just as `computeSections()` does today).
  - **Create empty group:** Allow saving a `TreeGroup` with `items: []` in `Settings.groups[]`, editable in Plan Editor (add/remove/reorder activity templates inside it—activities only, rejecting nested groups in v1).
  - **Group consecutive leaves:** Given selected item indices on a day, validate they form a single contiguous run of ≥2 non-dropped, non-draft activities; assign a shared `groupId` + `group` name on those items and optionally save the template to `Settings.groups[]`.
  - **Normalize on insert / reorder (`reconcileGroups(items)`):** Runs after any insert, drag-reorder, drop, or `keepChrono()` pass:
    - If a non-member is inserted between members of a group instance, the group splits into separate contiguous sub-runs.
    - Each sub-run of length ≥ 2 gets a distinct `groupId` (remaining a valid smaller group with its own `.secEnd` milestone).
    - Any isolated single member (run length === 1) automatically detaches (`delete it.group; delete it.groupId`) into an independent activity—preserving its title, duration, reps, checklist, values, and status untouched.
  - **Manual separation (`detachFromGroup` / `ungroupRun`):** Users can detach a single member or dissolve a group from the leaf's Edit sheet or a quiet unbind control on the group rail; all activities stay intact.
  - **Future nesting extensibility:** Keep `TreeGroup.items: CardTpl[]` flat in v1, and reserve an additive optional `parentGroupId?: string` / `version?: number` contract in `core/groups.ts` comments & types without changing storage keys.
- **Distinctive original pixel-art visual connection & animation (`features/spine/groups.css`):**
  - Tag each grouped `.row` with `data-gpos="start" | "mid" | "end"` (and `data-gid`).
  - Render an original square-pixel vertical bond rail (stepped pixel nodes + accent bracket bars running along the spine/inner edge from `start` through `end`, styled per theme tokens in `@layer look`, zero `!important`).
  - Animate binding (stepped pixel lock-in pulse) when a group forms or drops, and a crisp pixel unbind/snap spark when a member separates or splits (instant when `S.RM`).

### 4.4 Landing page showcase & interactive demo
- Upgrade `src/features/onboarding/landing.ts` + `landing.css`:
  - **Left column:** Pixel `SLASH_SVG`, `done/by` Doto wordmark, headline **"Get your day done."**, crisp subcopy explaining map → projected finish time → act, primary CTA (`Get started →`), and cheeky pixel mascot peek.
  - **Right column (and stacked cleanly below on `<720px` instead of hidden):**
    - Switchable example plans (e.g., *Focus day*, *Gym & reading*, *Light reset*) rendered with real `done/by` square-pixel leaf styling and a live Doto `done by HH:MM` readout.
    - **Interactive zero-backend mini-demo:** Visitors can click `+15m / −15m`, toggle/add a sample leaf, or tick the first demo task and immediately watch the projected `done by` time split-flap (`flipTo()`), the progress bar advance, and pixel sparks fire—zero writes to `localStorage`.

### 4.5 Mascot-led JRPG/Balatro onboarding, interactive clock, setup task & safe replay
- **Original pixel mascot (`features/onboarding/mascot.ts`):** Built with existing `fx/sprite.ts` (`Sprite` ASCII layers, 22×16 or 24×24 pixel grid using theme palette slots)—e.g., a cheeky pixel timepiece/spark-owl companion with resting, talking, cheering, and shrugging frames (static resting frame in `S.RM`).
- **Spotlight overlay (`features/onboarding/spotlight.ts` + `spotlight.css`):**
  - Renders a dimmed backdrop (`rgba(0,0,0,0.62)`) with a live-measured cutout (`clip-path` or 4-pane scrim around target `getBoundingClientRect()` + glowing square-pixel border) so the real target button/leaf remains 100% clickable and visually illuminated while everything else is dimmed.
  - Recalculates cleanly via `ResizeObserver` + `scroll` listener; auto-scrolls offscreen targets into view before highlighting; sits cleanly in z-index coordination with `#sheet` and `.tpop` popovers.
- **Game-like interactive 24h wake/bed clock (`features/onboarding/clock.ts`):**
  - Pure SVG/Canvas-free square-pixel 24-hour ring (reusing `bindRing()` polar math from `features/now/now.ts`) with draggable/tappable **Wake** and **Bed** markers, live daylight/dusk/night arc computed from `core/sun.ts`, duration readout (`16h awake`), and accessible `<input type="time">` / keyboard arrow fallbacks. Fully skippable.
- **Optional fixed commitments step:** Quick chip + time-pin picker (e.g., *Work 09:00–17:00*, *Class*, *Meeting*, or custom) that saves as pinned `Item` templates (`Item.at`) dropped onto today's plan in Step 5. Fully skippable.
- **First setup activity & simulated timer:**
  - In Step 3, spotlight points to the real `+` button (`#emptyAdd` / `#addBtn` / leaf `+`). Clicking it guides creating the first real activity—e.g., `"Set up done/by"` (`k: 'onboard'`, `m: 5`, `w: 'minor'`, `ic: '✦'`).
  - While onboarding Steps 4–8 run, a **simulated onboarding timer** ticks smoothly on this setup leaf (shown in a compact onboarding NOW preview bar or the live NOW card, advancing visibly without locking the user out of editing).
  - **On onboarding completion (Step 9):** Marks the setup leaf `status: 'done'` (`doneAt: Date.now()`), triggers a celebratory `+XP` / mascot cheer, ensures today's next real activity is queued and ready/active in Play Mode, and sets `S.set.onboarded = true; S.set.quest = 'done'`.
  - **On skip (at any step):** If the setup leaf exists and isn't done, marks it skipped (`status: 'dropped'`, `reason: 'Skipped onboarding'`), stops the simulated timer, sets `S.set.onboarded = true; S.set.quest = 'done'`, and shows a short mascot farewell banner explaining where to replay onboarding anytime (`Settings → Replay onboarding` or `done/by` logo menu).
- **Safe Replay sandbox (`S.onboardingReplay`):**
  - Launching onboarding from Settings (`#mTour`) or the `done/by` logo menu activates `S.onboardingReplay = true`:
    - Snapshots `S.day`, `S.set`, `S.timer`, `S.rest`, `S.viewDate`, and any tomorrow day into an in-memory backup.
    - Suppresses all storage writes in `store.ts` (`save()`, `saveSet()`, `writeDay()`, `writeTimer()`, `writeRest()`, `clearTimer()`, `clearRest()`)—extending the exact pattern already proven by `S.preview`.
    - Restores the exact snapshot and re-renders on replay completion or exit; if the user refreshes mid-replay, `localStorage` was never touched so user data is 100% preserved.

---

## 5. Phased implementation sequence

> **Essential core vs polish split:** **Phases 1–6** deliver the complete required milestone (Play-first + tomorrow spine, 3 scales + gestures, reusable groups, landing showcase, mascot onboarding + interactive clock + safe replay, and the 9-step first-use journey). **Phase 7** covers optional visual juice, full 3-locale i18n copy parity, and performance/accessibility hardening.
>
> **Ordering note:** Phase 3 (Reusable Groups) has no runtime dependency on Phases 4–6; it is placed at Phase 3 so Plan Editor is feature-complete before onboarding introduces editing, though it can be moved after Phase 6 if you want the first-use onboarding flow demoable even earlier.

### Phase 1 — Multi-Day Spine Context & Play-First Hierarchy *(Smallest Useful First Phase)*
- **Goal & deliverable:** Decouple viewed day (`S.viewDate`) from live day (`LIVE_DATE` / `DATE`), fix date-anchored timestamps (`atDate`), add vertical day transition between Today and Tomorrow (preserving `S.set.zoom`), and establish Play Mode as the default reopen surface with Plan Editor as a distinct day-editing mode.
- **Verified affected files/subsystems:**
  - `src/core/time.ts` (add `atDate(hhmm, dateStr)`), `src/core/state.ts` (add `viewDate`, `days` cache, `onboardingReplay` flag stub), `src/core/plan.ts` (`LIVE_DATE`, `DATE` alias, `D()`/`liveDay()`, `isViewingToday()`, Play-first default check), `src/core/store.ts` (save/load by `S.viewDate` while keeping `dp-timer`/`dp-rest` locked to `LIVE_DATE`), `src/core/timeline.ts` (multi-day anchor safety).
  - `src/features/spine/mode.ts`, `src/features/spine/caps.ts`, `src/features/spine/scale.ts` (`#nextDaySeam` / `#prevDaySeam` vertical transition preserving zoom), `src/features/now/now.ts` (Play-first ready state when unstarted), `src/features/head/head.ts` (viewed-day date pill + `"Back to today"` cue), `src/features/sheets/sheet.ts`, `src/features/sheets/add.ts`, `src/features/list/list.ts` (use `atDate(..., S.viewDate)` instead of `atToday()`).
- **Dependencies:** None (builds directly on `4808134`).
- **Acceptance criteria:**
  - Reopening an onboarded workspace with today's plan opens directly in Play Mode positioned at `#nowRoot`.
  - Scrolling/pulling past tonight's bottom seam (or tapping the day seam control) transitions vertically down the spine to tomorrow (`dp-<tomorrow>`) while keeping `S.set.zoom` unchanged; scrolling/tapping up returns to today.
  - Adding and pinning an activity on tomorrow saves under `dp-<tomorrow>` with tomorrow's timestamp, leaving today's active timer (`dp-timer`) and `dp-<today>` untouched.
  - Entering Plan Editor edits the viewed day and returns cleanly to Play Mode.
- **Tests & manual verification:**
  - New `tests/multiday.test.ts` (`atDate`, `viewDate` switching, timer isolation to `LIVE_DATE`, zoom persistence, Play-first resolution); all 130 existing tests stay green.
  - Headless browser check + screenshots at `390px` and `1280px` in light & dark: reopen in Play Mode, transition to tomorrow, add a task at `09:00`, reload and verify persistence on tomorrow + today intact.
- **Risks & decisions requiring approval:** See Decision #1 (Play-first auto-start vs ready-to-start on unstarted day) and Decision #2 (day transition gesture feel & range limit).
- **Recommended model & effort:** High-reasoning model (e.g., Claude Opus / Gemini Pro, Medium-High effort) — touches core `plan.ts`/`store.ts` date invariants.

### Phase 2 — Three-Scale Tree Navigation, Looping Day/Night Sky & Mobile/Desktop Gestures
- **Goal & deliverable:** Align the three zoom scales (**Activity**, **Day** [wake→bed], **Full-day** [24h]) with smooth FLIP transitions, continuous looping day/night sky across day boundaries (with no-city fallback), desktop wheel/pinch zoom without accidental scroll hijacking, and mobile 2-finger pinch zoom + non-conflicting swipe gestures.
- **Verified affected files/subsystems:**
  - `src/core/timeline.ts` (add `computeDayScaleLayout` for wake→bed framing; refine `computeOverviewLayout` for Activity scale), `src/core/sun.ts` (add fallback synthetic solar stops from wake/bed when no city is chosen; verify midnight continuity).
  - `src/features/spine/scale.ts` (3 scale modes, `touchstart`/`touchmove` 2-finger pinch handler + `e.touches.length === 1` guard on `#pastVeil` & `#nextDaySeam`, refined desktop `onWheel` policy, seamless `#skyWash` looping), `src/features/spine/spine.css`, `src/features/spine/caps.css`, `index.html` (`#zoomSw` labels).
  - `src/features/spine/bind.ts`, `src/features/now/swipeDone.ts` (cancel long-press/swipe cleanly if multi-touch begins).
- **Dependencies:** Phase 1 (multi-day vertical spine & zoom preservation).
- **Acceptance criteria:**
  - Activity scale frames NOW at top, activities in centre, FINISH at bottom; Day scale frames wake-up through bedtime; Full-day scale shows complete 00:00–24:00 timeline.
  - Switching scales animates leaf positions smoothly (instant in `S.RM`) and preserves zoom level across today ↔ tomorrow transitions.
  - Day/night sky wash loops smoothly across midnight without hard edges or vanishing when city is unset (unless `Settings.sky === false`).
  - Desktop `Ctrl/Cmd + wheel` / trackpad pinch zooms scales cleanly without breaking vertical page scroll; mobile 2-finger pinch switches scales without triggering `#pastVeil`, leaf drag, or swipe-to-complete.
- **Tests & manual verification:**
  - Extend `tests/timeline.test.ts` and `tests/sun.test.ts` for Day-scale wake→bed bounds, Activity-scale bounds, and midnight sky continuity.
  - Headless browser check at `390px` & `1280px` light/dark across all 3 scales + simulated wheel/pinch transitions. *Manual on-device check needed by owner:* real phone pinch-zoom vs scroll feel.
- **Risks & decisions requiring approval:** See Decision #3 (desktop plain-wheel spine band vs `Ctrl+wheel` only) and Decision #4 (Day scale wake-time source when wake tracking is off).
- **Recommended model & effort:** Mid/High-reasoning model (e.g., Claude Sonnet / Gemini Pro, Medium effort).

### Phase 3 — Reusable Groups: Consecutive Rules, Split/Separate & Pixel-Art Visual Connection
- **Goal & deliverable:** Upgrade reusable groups so users can create empty groups or save consecutive existing activities as a group, maintain consecutiveness automatically (inserting between members splits into smaller groups or detaches singletons into independent activities), manually separate members without harming activities, and see an original pixel-art visual bond + join/split animation on the spine.
- **Verified affected files/subsystems:**
  - New `src/core/groups.ts` (pure logic: `createEmptyGroup`, `groupConsecutiveItems`, `reconcileGroups`, `detachItemFromGroup`, `splitGroupAt`, `ungroupRun`, flat-activities validation with future nesting hook).
  - `src/core/types.ts` (additive `Item.groupId?: string`), `src/core/plans.ts` (allow empty `TreeGroup.items`, stamp unique `groupId` in `expandGroupTemplates`), `src/core/sections.ts` (respect `groupId` alongside `group`), `src/core/plan.ts` / `src/features/spine/drag.ts` / `src/features/sheets/add.ts` (call `reconcileGroups` after order/insert mutations).
  - `src/features/plans/plans.ts` + `plans.css` (empty-group creation, group template activity editor, consecutive selection enforcement in Plan Editor), `src/features/spine/row.ts` + `src/features/spine/tree.ts` (`data-gpos` start/mid/end, pixel-art bond rail), new `src/features/spine/groups.css` (imported in `src/styles/index.css`), `src/features/sheets/sheet.ts` (manual "Remove from group" / "Ungroup" action).
- **Dependencies:** Phase 1 (Plan Editor context & multi-day editing).
- **Acceptance criteria:**
  - Users can create an empty named group in Plan Editor and add activities to it (no nested groups allowed).
  - Selecting consecutive activities on the plan saves/tags them as a group; non-consecutive selection is prevented with clear inline explanation.
  - Dragging or inserting an ungrouped activity between members splits the group into sub-groups (for runs ≥ 2) and detaches any isolated single member into an independent activity, keeping every activity's data intact.
  - Manually separating a member or ungrouping leaves all activities intact and plays a crisp pixel unbind animation (instant in `S.RM`).
  - Consecutive group members display an original square-pixel visual connector along the spine (readable at 390px and 1280px, light & dark).
- **Tests & manual verification:**
  - New `tests/groups.test.ts` (empty group, consecutive validation, split into 2+2, split into 2+1 singleton detach, reorder break, manual detach, existing `sections.test.ts` & `plans.test.ts` remain green).
  - Headless browser check at `390px` & `1280px` light/dark showing pixel group connector, split-on-insert, and manual separate.
- **Risks & decisions requiring approval:** See Decision #5 (minimum group run size of 2 vs allowing 1-item groups after split).
- **Recommended model & effort:** Mid-tier model (e.g., Claude Sonnet / Gemini Flash-Pro, Medium effort) — clear pure rules + contained UI/CSS.

### Phase 4 — Landing Page Product Showcase & Interactive Zero-Backend Demo
- **Goal & deliverable:** Redesign `#landing` into a product-forward showcase ("Get your day done.") with `done/by` wordmark + cheeky pixel personality on the left and switchable real-style example plans + an interactive zero-backend finish-time mini-demo on the right (responsive on mobile too).
- **Verified affected files/subsystems:**
  - `src/features/onboarding/landing.ts`, `src/features/onboarding/landing.css`, `src/features/head/head.ts` (revisit wiring).
  - Reuse `src/fx/text.ts` (`flipTo`), `src/core/plan.ts` / `src/core/timeline.ts` (`flowStarts`), and `src/fx/sprite.ts` for original pixel flair—no new runtime dependencies.
- **Dependencies:** None strictly (can be verified independently; flows into Phase 5).
- **Acceptance criteria:**
  - Displays **"Get your day done."** prominently alongside the `done/by` wordmark.
  - Right-side showcase offers ≥ 2 switchable example plans rendered in authentic square-pixel leaf style, plus an interactive control (adjust duration / toggle or tick a demo task) that live-updates the Doto `done by` finish time with split-flap animation.
  - Showcase remains visible and usable on `390px` mobile (stacked cleanly below hero CTA, no horizontal overflow).
  - Interacting with the demo writes **zero** keys to `localStorage`.
- **Tests & manual verification:**
  - Pure demo-projection helper test (or verify reuse of `flowStarts`), plus headless browser check at `390px` & `1280px` light/dark verifying zero `localStorage` mutation before clicking `Get started`.
- **Risks & decisions requiring approval:** Minimal; copy tone & example plan presets (all generic, zero personal data per `AGENTS.md`).
- **Recommended model & effort:** Mid-tier model (e.g., Claude Sonnet / Gemini Flash, Low-Medium effort).

### Phase 5 — Mascot-Led Onboarding Core: Preferences, Interactive Clock, Spotlight & Safe Replay
- **Goal & deliverable:** Build the reusable JRPG/Balatro-inspired mascot dialogue UI, dimmed-backdrop spotlight overlay, skippable preferences (time zone/city, game-like 24h wake/bed clock, optional fixed commitments), and non-mutating **Replay Sandbox** from Settings.
- **Verified affected files/subsystems:**
  - New `src/features/onboarding/mascot.ts` (original pixel-art mascot sprite via `fx/sprite.ts`, expressive states, stepped dialogue reveal honoring `S.RM`).
  - New `src/features/onboarding/spotlight.ts` + `src/features/onboarding/spotlight.css` (dimmed 4-pane/cutout overlay with glowing pixel frame around live target selectors, scroll/resize tracking).
  - New `src/features/onboarding/clock.ts` (interactive 24h pixel wake/bed ring with `core/sun.ts` daylight/night arc + accessible time inputs).
  - `src/features/onboarding/onboarding.ts`, `src/features/onboarding/onboarding.css` (wire mascot + preferences + fixed commitments + skip controls).
  - `src/core/state.ts`, `src/core/store.ts` (`S.onboardingReplay` write-guard + snapshot/restore helpers).
  - `src/features/settings/settings.ts`, `src/features/head/head.ts` (`Replay onboarding` launches safely in replay sandbox mode).
  - `src/styles/index.css` (import `spotlight.css`).
- **Dependencies:** Phase 1 (`S.viewDate` + `S.onboardingReplay` store guard) and Phase 4 (landing hand-off).
- **Acceptance criteria:**
  - Mascot appears with original square-pixel art and cheeky, readable JRPG/Balatro-styled dialogue box; respects `S.RM`.
  - Spotlight cleanly dims surroundings and highlights real interactive elements without blocking clicks on the target at `390px` and `1280px`.
  - Preferences collect time zone/city (auto-guessed), approximate wake/bed via interactive 24h clock, and optional fixed commitments (`Item.at`); every step is skippable.
  - Replaying onboarding from Settings or brand menu leaves `localStorage` (`dp-settings`, `dp-YYYY-MM-DD`, `dp-timer`, `dp-rest`) completely identical before and after replay (including if exited early or refreshed mid-replay).
- **Tests & manual verification:**
  - Unit tests for interactive clock angle↔time math and `store.ts` replay write-suppression + snapshot restore (`tests/onboarding.test.ts`).
  - Headless browser check at `390px` & `1280px` light/dark: complete & skip preferences; snapshot `localStorage` before/after Settings replay and assert byte-for-byte equality.
- **Risks & decisions requiring approval:** See Decision #6 (mascot character concept) and Decision #7 (fixed commitments storage: day-only pinned items vs reusable default commitments).
- **Recommended model & effort:** High-reasoning model (e.g., Claude Opus / Gemini Pro, High effort) — overlay geometry, z-index layering, clock interaction, and sandbox safety invariants.

### Phase 6 — First-Use 9-Step Guided Journey, Setup Activity & Simulated Timer
- **Goal & deliverable:** Wire the end-to-end 9-step first-use journey using Phase 5's mascot + spotlight engine: create the real first setup activity via `+`, run its simulated onboarding timer through editing/planning/finish-time/tomorrow steps, and finish in normal Play Mode (or skip cleanly with guidance on revisiting help).
- **Verified affected files/subsystems:**
  - New `src/core/onboarding.ts` (pure 9-step state machine: step definitions, completion/skip transitions, setup-activity helpers, simulated timer clock offset, outcome consistency check).
  - `src/features/onboarding/quest.ts` + `quest.css` (evolve into the 9-step journey runner wired to `mascot.ts`, `spotlight.ts`, `create.ts`, `mode.ts`, `scale.ts` tomorrow transition, and `now.ts` simulated timer display).
  - `src/features/spine/create.ts`, `src/features/spine/bind.ts`, `src/features/spine/mode.ts`, `src/features/now/now.ts`, `src/features/head/head.ts` (emit clean journey signals; render simulated timer indicator on setup leaf during onboarding; support setup completion/skip transitions).
  - `src/app.ts` (resume interrupted onboarding cleanly without breaking `markOldUsersSeen()`).
- **Dependencies:** Phases 1, 2, 4, and 5 (and optionally Phase 3 if groups are surfaced in editor intro).
- **Acceptance criteria:**
  - New user completes the exact 9-step journey:
    1. Landing page → 2. Mascot preferences (TZ, wake/bed clock, optional fixed commitments) → 3. Tap real `+` button to create first setup activity (simulated timer starts) → 4. Guided editing intro on real leaves → 5. Build today's plan → 6. Spotlight projected `done by` finish time → 7. Transition vertically down the spine to tomorrow → 8. Add ≥ 1 activity to tomorrow → 9. Return to today in normal Play Mode.
  - Completing Step 9 marks the setup activity `done`, leaves a logically consistent plan on today + ≥1 task on tomorrow, and activates the user's real next task/timer in Play Mode.
  - Skipping onboarding marks the setup activity skipped (`dropped` with reason), stops the simulated timer, and explains how to reopen onboarding/help from Settings.
  - Existing users (`markOldUsersSeen()`) never get forced into onboarding on load.
- **Tests & manual verification:**
  - Expand `tests/onboarding.test.ts` to test every state transition (1→9), skip at step 2/3/5/7, setup-task completion vs skip invariant, and `markOldUsersSeen()` backwards compatibility.
  - End-to-end Playwright/headless walkthrough at `390px` & `1280px` (light & dark): full happy path + early-skip path + Settings replay path.
- **Risks & decisions requiring approval:** See Decision #8 (whether Step 9 auto-starts the next real task's timer or opens it ready-to-tap in Play Mode).
- **Recommended model & effort:** High-reasoning model (e.g., Claude Opus / Gemini Pro, High effort) — multi-subsystem event orchestration across spine, sheets, tomorrow view, and Play Mode.

### Phase 7 *(Optional Polish & Hardening — Post-Core)* — i18n Parity, Juice, Accessibility & Perf Audit
- **Goal & deliverable:** Localize all new landing/onboarding/group/scale strings across `en`, `ja`, `de` (`core/i18n.ts`), add subtle Balatro-inspired micro-animations & sound cues (`fx/sound.ts`), audit keyboard/ARIA navigation across spotlight + interactive clock + day seam, and profile animation smoothness.
- **Verified affected files/subsystems:** `src/core/i18n.ts`, `src/features/settings/lang.ts`, `src/fx/sound.ts`, `src/features/onboarding/*`, `src/features/spine/groups.css`, `schema/doneby.schema.json` (bring `anchor`, `checks`, `group`, `groupId` into schema parity).
- **Dependencies:** Phases 1–6.
- **Acceptance criteria:** `tests/i18n.test.ts` passes with 100% key parity across `en`/`ja`/`de`; zero `!important` across all CSS; `npm run format:check` clean; keyboard-only walkthrough of landing → onboarding → Play Mode succeeds; reduced-motion (`S.RM`) eliminates all continuous animations cleanly.
- **Tests & manual verification:** Full `node --test tests/`, `tsc --noEmit`, `check-examples.mjs`, `prettier --check`, plus 390px/1280px light/dark visual regression pass.
- **Recommended model & effort:** Mid-tier model (e.g., Claude Sonnet / Gemini Flash, Medium effort).

---

## 6. Verified likely affected files

### Existing files likely modified (by phase)
- **Core (`src/core/`):**
  - `types.ts` (Phases 1, 3, 5 — additive optional fields only)
  - `state.ts` (Phases 1, 5 — `viewDate`, `onboardingReplay`)
  - `time.ts` (Phase 1 — `atDate`)
  - `plan.ts` (Phases 1, 3 — `LIVE_DATE`, `D()`/`liveDay()`, Play-first default)
  - `store.ts` (Phases 1, 5 — viewed-day save/load, replay write guard)
  - `timeline.ts` (Phases 1, 2 — Day-scale wake→bed layout, Activity-scale refinement)
  - `sun.ts` (Phase 2 — fallback solar curve & midnight loop continuity)
  - `plans.ts`, `sections.ts` (Phase 3 — empty groups, `groupId` awareness)
  - `i18n.ts` (Phase 7 — `en`/`ja`/`de` keys)
- **Features (`src/features/`):**
  - `render.ts`, `head/head.ts`, `now/now.ts`, `now/swipeDone.ts` (Phases 1, 2, 5, 6)
  - `spine/mode.ts`, `spine/scale.ts`, `spine/caps.ts`, `spine/tree.ts`, `spine/row.ts`, `spine/bind.ts`, `spine/drag.ts`, `spine/create.ts`, `spine/spine.css`, `spine/caps.css` (Phases 1, 2, 3, 6)
  - `plans/plans.ts`, `plans/plans.css` (Phase 3)
  - `sheets/add.ts`, `sheets/sheet.ts`, `list/list.ts` (Phases 1, 3)
  - `onboarding/landing.ts`, `landing.css`, `onboarding.ts`, `onboarding.css`, `quest.ts`, `quest.css` (Phases 4, 5, 6)
  - `settings/settings.ts` (Phase 5 — safe replay entry + wake time pref)
- **Entry, styles & schema:** `index.html`, `src/app.ts`, `src/styles/index.css`, `schema/doneby.schema.json` (Phase 7).

### New files planned (additive)
- `src/core/groups.ts` + `tests/groups.test.ts` (Phase 3)
- `src/core/onboarding.ts` + `tests/onboarding.test.ts` (Phases 5–6)
- `tests/multiday.test.ts` (Phase 1)
- `src/features/spine/groups.css` (Phase 3)
- `src/features/onboarding/mascot.ts`, `spotlight.ts`, `spotlight.css`, `clock.ts` (Phase 5)

---

## 7. Data, storage and migration implications

All changes MUST remain **strictly additive** per `AGENTS.md` and `docs/SPEC.md §5`:

- **Storage keys unchanged:** `dp-YYYY-MM-DD`, `dp-settings`, `dp-timer`, `dp-rest`. Tomorrow simply stores under its natural key `dp-<YYYY-MM-DD>` via existing `writeDay(date, day)` / `loadDay(date)`!
- **Additive `Item` fields:**
  - `groupId?: string` — identifies a specific group instance on a day so splitting/separating works cleanly even when two separate runs share a template name. Existing items with `group` and no `groupId` continue working seamlessly.
  - `onboard?: boolean` (or `k: 'onboard'`) — marks the first-use setup activity so onboarding completion/skip can locate it deterministically without colliding with user custom cards.
- **Additive `Settings` fields:**
  - `tz?: string` — optional explicit IANA time zone string (supplements `city?: string` in `core/sun.ts`).
  - `wakeTime?: string` — approximate usual wake time (`"HH:MM"`), pairing with existing `bedtime?: string` to anchor the Day scale (wake→bed) and interactive clock.
  - `commitments?: CardTpl[]` *(only if Decision #7 chooses reusable commitments; otherwise fixed commitments are plain pinned `Item`s with `Item.at` on today).*
  - Existing `Settings.zoom` (`'fit' | 'hour' | 'day'`), `Settings.landed`, `Settings.onboarded`, `Settings.quest` stay valid—no breaking enum rename.
- **Backwards-compatibility & migration risks:**
  1. **Existing users (`markOldUsersSeen()`):** Anyone with existing `dp-YYYY-MM-DD` items, `startedAt`, `plans`, or `day` must remain marked onboarded and must NEVER have onboarding auto-launch or alter their day.
  2. **Legacy `Settings.quest` numbers:** Old workspaces that paused mid-old-quest (`quest: 3`) need safe clamping or graceful reset/completion in `core/onboarding.ts` so they don't crash on step-index mismatch.
  3. **Calendar & stats interaction with tomorrow's `dp-<tomorrow>`:** Verified `core/history.ts` `computeStreaks()` already filters `dt <= today`, so future planned days do NOT corrupt streaks! However, `core/xp.ts` `totalXP()` and `listDays()` iterate all `dp-*` keys—verify that uncompleted future plans (`status: 'todo'`) yield 0 XP (already true in `xpForItem`, which checks `status === 'done'`) and check `features/stats/stats.ts` calendar cells so future planned days display cleanly rather than as missed past days.
  4. **Doneby file format (`schema/doneby.schema.json` & `core/format.ts`):** Keep `"doneby": 1`; optional `group` / `groupId` / `checks` / `anchor` fields remain backwards-compatible for existing imports/exports.
  5. **Replay isolation:** `S.onboardingReplay` must block `save()`, `saveSet()`, `writeDay()`, `writeTimer()`, `writeRest()`, `clearTimer()`, `clearRest()`, and Claude `db` mirrors so replaying onboarding from Settings is 100% read-only on persisted storage.

---

## 8. Acceptance criteria and verification

### Milestone-wide Definition of Done
- **First-time user:** Opens `done/by` → sees "Get your day done." showcase with working interactive demo → completes (or skips) mascot-led preferences & interactive wake/bed clock → taps real `+` to create setup activity with simulated timer → learns editing → builds today's plan → sees projected finish time → transitions vertically down spine to tomorrow → adds ≥1 tomorrow activity → lands in normal Play Mode on today with setup activity marked `done` (or `dropped` if skipped + clear Settings replay hint) and next real task ready/active.
- **Returning user:** Opens directly into live Play Mode on today, positioned at real-world `NOW`, with Plan Editor clearly separated for editing today/tomorrow and managing reusable groups.
- **Navigation:** All 3 scales (Activity, Day, Full-day) animate smoothly, preserve zoom across day changes, loop day/night sky cleanly, and work with desktop wheel/ctrl-wheel and mobile pinch/swipe without gesture fights.
- **Groups:** Empty creation, consecutive-only grouping, automatic split/singleton-detach on insert/reorder, manual separation leaving activities intact, and original pixel-art connector + animations.
- **Replay safety:** Replaying onboarding from Settings produces zero diff in `localStorage`.

### Verification matrix (per phase)
- **Automated unit tests:** `node --test tests/` (existing 130 tests + new `multiday.test.ts`, `groups.test.ts`, `onboarding.test.ts`).
- **Static checks:** `node .\node_modules\typescript\bin\tsc --noEmit`, `node scripts/check-examples.mjs`, Prettier check (`format:check`), grep check confirming zero `!important` in `src/`.
- **Headless browser visual & interaction checks:** Screenshots and click-throughs at **390px (phone)** and **1280px (desktop)** in **both light and dark** themes, plus `Settings.motion = 'reduced'` (`html.calm`) check.
- **Owner manual verification (cannot be fully proved in headless desktop browser):** Real-phone 2-finger pinch zoom vs vertical scroll vs horizontal swipe-to-complete vs 320ms long-press drag, and subjective feel of mascot pacing/copy.

### What the owner can do vs what needs an agent
- **Owner can do by hand:** Approve the open product decisions below; test touch pinch/swipe/drag on a real phone; review/tweak cheeky mascot & landing copy wording; run `start-doneby.bat` locally to try each phase before merging.
- **Agent handles:** Core TypeScript modules, multi-day date/store plumbing, CSS layers & pixel SVG art, unit tests, and headless 390px/1280px light/dark screenshot verification.

---

## 9. Risks and unresolved decisions

### Technical & UX risks
1. **Mobile gesture collision (High):** `scale.ts` currently binds `document` `touchmove` (`passive: false`) for `#pastVeil` without checking `e.touches.length === 1`. Adding pinch zoom and bottom day-seam pull without strict gesture arbitration will cause jittery scrolls or accidental leaf swipes. *Mitigation:* Single touch-arbitration table in Phase 2 + early multi-touch cancellation in `bind.ts` and `swipeDone.ts`.
2. **Spotlight z-index & scroll drift (Medium):** `done/by` has sticky `.top` + `.sh`, fixed `#sheet` (modal), `.tpop` (anchored popovers), `#plist` (drawer), and `#quest`. A naive `z-index` spotlight can either cover an open popover or leave a misaligned cutout during FLIP scale animations. *Mitigation:* Live `ResizeObserver` + `requestAnimationFrame` tracking during transitions + explicit layer ladder in `tokens.css` / `spotlight.css`.
3. **Simulated timer vs real `dp-timer` corruption (Medium):** If onboarding writes to `dp-timer` or `startedAt` prematurely, refreshing or skipping mid-onboarding could leave a zombie running timer on a dropped setup leaf. *Mitigation:* Keep the simulated onboarding timer strictly in memory (never written to `dp-timer` or `Item.repLog`) until Step 9 commits the real Play Mode transition.
4. **Performance of `#skyWash` + FLIP animations on mobile (Low-Medium):** `scale.ts` recalculates layout and `skyGradientStops()` on scroll/resize/render; adding continuous multi-day sky stops must throttle via `requestAnimationFrame` and avoid forced reflows inside `scroll` handlers.
5. **Accessibility of interactive clock & spotlight (Medium):** Dragging SVG clock hands is inaccessible to keyboard/screen-reader users unless paired with real `<input type="time">` / arrow-key steppers and focus trapping/restoration inside the spotlight dialogue. *Mitigation:* Build keyboard & native time-input controls alongside the pixel ring from day one.

### Decisions requiring owner approval before implementation

1. **Play-first on an unstarted morning (Phase 1):** When a returning user opens `done/by` on a brand-new day that already has a plan (or after creating one) before tapping Wake Up, should Play Mode:
   - *(Recommended)* Open straight into the Play view anchored at `NOW` with a single-tap **"▶ Start day / Start `<first task>`"** button on the NOW card (keeping wake-up logging optional), OR
   - Auto-stamp `startedAt = Date.now()` immediately on open?
2. **Vertical day navigation range (Phase 1):** Should vertical spine scrolling navigate **Today ↔ Tomorrow only** for this milestone (simplest, matches onboarding Step 7–8 cleanly, with older days staying in the Stats Calendar viewer), OR allow unlimited scrolling across arbitrary past/future days?
3. **Desktop wheel zoom vs normal scroll (Phase 2):** Currently `scale.ts` intercepts plain mouse-wheel scrolling whenever the cursor is within ±36px of the centre spine. Because vertical scrolling now also navigates down to tomorrow, should desktop zoom use **`Ctrl/Cmd + wheel` (and trackpad pinch) + the 3 scale buttons** so normal wheel always scrolls cleanly *(Recommended)*, OR keep the ±36px spine-band wheel zoom?
4. **Day scale wake/bed bounds when wake tracking is off (Phase 2):** When a user turns off wake-up tracking (`Settings.wake = false`) or hasn't woken up yet, should the **Day scale** default to their onboarding wake/bed preference (`Settings.wakeTime` → `Settings.bedtime`, falling back to `07:00` → `23:00`) *(Recommended)*, OR dynamically fit from earliest item to bedtime?
5. **Singleton behaviour when splitting a group (Phase 3):** When inserting an activity splits a 3-item group `[A, B, C]` into `[A, X, B, C]`, should `[B, C]` remain a group while isolated `A` becomes an independent activity *(Recommended — matches "splits into smaller groups or independent activities")*, OR should `A` stay a 1-item group?
6. **Mascot character direction (Phase 5):** Should the original pixel-art onboarding mascot be:
   - *(Recommended)* A **new original cheeky pixel companion** dedicated to `done/by` (e.g., an expressive little pixel hourglass/slash-sprite with Balatro-like card energy), OR
   - Reuse the existing Lv 1 **Dawn Rooster / Sleepy Moon** sprites from `features/spine/sprites.ts`?
7. **Fixed commitments persistence (Phase 5):** During onboarding preferences, when a user adds optional fixed commitments (e.g., *Work 09:00*):
   - *(Recommended)* Add them as pinned items (`Item.at`) on **today's** plan (and offer to copy to tomorrow), OR
   - Also save them as recurring daily commitments in `Settings` that auto-populate every new day?
8. **Onboarding Step 9 finish state (Phase 6):** Once onboarding completes and marks the setup task `done`, should the user's first real task in Play Mode:
   - *(Recommended)* Appear active in the Play NOW card with its timer **running** (or 1-tap paused/ready if it's pinned later in the day), OR
   - Always wait paused until the user manually taps `▶ Start timer`?

---

## 10. Explicitly deferred features

Out of scope for this milestone (preserved on roadmap for later sessions):
- **Nested groups (groups inside groups):** v1 groups contain activities only; data model stays extensible via reserved additive fields.
- **User accounts, cloud sync, or backend infrastructure:** Everything stays 100% local (`localStorage` + offline solar math).
- **Recurring schedule rules engine** (weekday/weekend recurrence rules, calendar `.ics` sync).
- **Multi-week / infinite vertical timeline scrolling** across arbitrary historical months (past days stay in Stats → Calendar).
- **Tauri desktop / mobile native wrappers** (`src-tauri/`), OS notifications, and wake-up alarms.
- **New third-party libraries or UI frameworks** (keep zero runtime dependencies).
- **Rebuilding or replacing already-merged PR #7 systems** (XP/unlockable themes, 11 sprites, 3 architectures, 4×4 grid resize, break snips, checklists, `// list`, `.doneby.json` import/export).

---

## 11. Recommended model, effort and execution mode per phase

| Phase | Scope | Essential or Polish | Recommended Model | Effort | Execution Mode |
|---|---|---|---|---|---|
| **Phase 1** *(Start here)* | Multi-day spine (`S.viewDate` / tomorrow) + Play-first hierarchy | **Essential** | High-reasoning (Claude Opus / Gemini Pro) | Medium–High | Single agent, sequential; unit tests + 390/1280 browser check |
| **Phase 2** | 3 scales (Activity / Day / 24h), looping sky & mobile/desktop gestures | **Essential** | Mid–High (Claude Sonnet / Gemini Pro) | Medium | Single agent; unit tests + browser check + owner phone check |
| **Phase 3** | Reusable groups (empty, consecutive, split/separate, pixel bond) | **Essential** | Mid-tier (Claude Sonnet / Gemini Flash-Pro) | Medium | Single agent; unit tests + 390/1280 browser check |
| **Phase 4** | Landing page showcase & interactive zero-backend demo | **Essential** | Mid-tier (Claude Sonnet / Gemini Flash) | Low–Medium | Single agent; 390/1280 light/dark browser check |
| **Phase 5** | Mascot sprite, spotlight overlay, interactive 24h clock & safe replay | **Essential** | High-reasoning (Claude Opus / Gemini Pro) | High | Single agent; replay-isolation tests + 390/1280 browser check |
| **Phase 6** | 9-step first-use journey, setup activity & simulated timer | **Essential** | High-reasoning (Claude Opus / Gemini Pro) | High | Single agent; end-to-end happy/skip/replay browser walkthrough |
| **Phase 7** | i18n parity (`en`/`ja`/`de`), micro-juice, a11y & perf hardening | **Polish** | Mid-tier (Claude Sonnet / Gemini Flash) | Medium | Single agent; full test, format, schema & visual regression pass |

*Execution guidance:* Run **one phase per focused PR/branch**, keeping patches small and verifiable. Avoid parallel subagents editing the same `src/features/spine/` or `src/core/` files simultaneously.
