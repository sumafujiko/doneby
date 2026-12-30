# Round Fixes — Data Safety, Bug Hunt, Play Tree & Edit Navigation

## Fixed

### 1. Data safety (`reports/data-safety.md` — all 8 findings)
- **DS-1 Cross-tab live reload** (`76f106b`, `bc77eba`): Added `shouldReloadOnStorageEvent()` in `src/core/syncMerge.ts` and a `window` `storage` listener in `src/features/sync/sync.ts` that reloads live state via `queueMicrotask` (never background-throttled to 1s like `setTimeout`), preventing a second open tab from overwriting newer edits. Tested in `tests/sync.test.ts` and two-tab headless Chrome.
- **DS-2 Pre-erase backup history events** (`49c7cc9`): `exportAll()` (`src/features/io/io.ts`) and Stats export (`src/features/stats/stats.ts`) now `await eventsReady` before building the export so IndexedDB history events are never missing.
- **DS-3 Joining device vs erased cloud account** (`6460f55`): Added `onJoinErased` (`'ask' | 'clear' | 'keep'`) and `code: 'join-after-erase'` in `src/core/sync.ts`, plus a trilingual **Clear this device** / **Keep this device’s data** prompt in Settings → Account & sync (`src/features/sync/sync.ts`), and cleared `dp-deleted` inside `forgetAccount()`. Tested in `tests/sync.test.ts` and two separate headless Chrome profiles against a local fake cloud.
- **DS-4 Per-user Firestore security rules** (`64cc468`): Committed `firestore.rules` at repo root restricting `users/{uid}/state|days|events` strictly to `request.auth != null && request.auth.uid == uid` with schema checks and default deny-all (no email address in repo; not published).
- **DS-5 Mid-sync local edit protection** (`4ce054b`): `syncOnce()` pushes to cloud before writing local, guards local writes with `safeSetLocal`/`safeRemoveLocal` against mid-sync changes, preserves old `base` for mid-sync dirty keys, and keeps `meta.localAt` entries newer than sync start. Tested in `tests/sync.test.ts`.
- **DS-6 Incremental sync base persistence** (`15d11ed`): `syncOnce()` commits `dp-sync-base` after each synced key/deletion succeeds so a mid-sync network drop never leaves `localStorage` ahead of `base`. Tested in `tests/sync.test.ts`.
- **DS-7 Monotonic clock floor** (`c218bef`): Added `SyncMeta.clockFloor` in `src/core/sync.ts` and monotonic floor advancement in `erase()` (`src/core/erase.ts`) so clock skew cannot make an older edit beat a newer one or resurrect erased data. Tested in `tests/sync.test.ts`.
- **DS-8 Backup restore after erase & accurate write verification** (`872c10e`): `writeDay()` returns the stamped `Day`, and `restoreBackup()` stamps `settings` and `dp-draft` with `keepAnyway()` and verifies against the stamped day so post-erase restores survive sync with zero false storage-full errors. Tested in `tests/sync.test.ts` and headless Chrome.

### 2. Bug hunt (`reports/bug-hunt.md` — all `broken` and non-look `annoying` findings)
- **#1 (broken) Offline reload**: Registered `./sw.js` on `DOMContentLoaded`/immediately in `src/main.ts` (never blocked on external fonts in `window.load` or missed if `load` already fired), precached `./` with `cache: 'reload'` and `Promise.allSettled` in `public/sw.js`, and added offline cache fallbacks (`tests/sw.test.ts`, verified with Chrome offline reload).
- **#2 (broken) Midnight (`00:00`) task after `23:55` & stripped clock text**: Added `resolveClockForDay()` (`src/core/time.ts`) and `clockAtForDay()` (`src/core/plan.ts`) so `00:00`–`04:59` rolls to tonight’s next-day midnight when added in the evening, after evening tasks, or with a past-midnight bedtime; preserved clock text in the name when `#plQTime` is already set (`src/core/quick.ts`, `src/features/list/editor.ts`, `list.ts`, `timing.ts`). Tested in `tests/time.test.ts` & `tests/quick.test.ts`.
- **#9 (broken) & #16 (annoying) Messy AI paste & short plain schedules**: Stopped `BULLET` from eating `-` before digits (`-5:00`), rejected negative/invalid clocks (`-5:00`, `12:75`) and zero lengths (`0m`) with explicit preview warning notes (`NOTES.badTime`, `NOTES.zeroLen`, `NOTES.nextDay` in `src/core/card.ts`, `format.ts`, `texts.ts`, `io.ts`), and accepted clean 2–3 line plain schedules while still rejecting single-line chat (`tests/card.test.ts`).
- **#4 (annoying) Task editor sheet sticky Close/Done**: Added sticky `.hdDone` top header with `Done` button (`#cxTop`) in `src/features/list/editor.ts` using existing `.box h4.hdDone` styling.
- **#5 (annoying) Empty quick-add feedback**: Focusing `#plQ` and showing `Type a task name first` toast when `+ Add` is tapped with empty/spaces-only input (`src/features/list/editor.ts`, `texts.ts`).
- **#6 (annoying) Back button exiting after Settings section**: Added `homeDepth()` in `src/features/backGesture.ts` so pressing Back from `Settings → Look` steps to `Settings`, then `Play`, before leaving the app.
- **#7 (annoying) Task length > 1440 min**: Clamped `#pleM` to `1440` and showed `Maximum length is 24h (1440 min)` (and `Enter at least 1 minute` below 1) in `src/features/list/editor.ts`.
- **#8 (annoying) Projected finish crossing midnight**: Added `dayOffset()` / `hmDay()` (`src/core/time.ts`) and surfaced `tomorrow` / `+1d` on `#finLbl`, `#chip`, `#miniT`, `#capEt`, list footer, and Play Focus `doneBySpan` (`src/features/head/head.ts`, `list.ts`, `tests/time.test.ts`).
- **#10 (annoying) Compact doneby JSON keys**: Added `t`, `m`, `ic`, `w`, `d`, `gb`, `gbt`, `prio` aliases in `ITEM_ALIAS` (`src/core/format.ts`, `tests/format.test.ts`).
- **#11 (annoying) Notification switch feedback**: Guarded `reg()` and `Notification.requestPermission()` rejections in `src/features/now/notify.ts` and displayed the explanation both as a toast and inline inside Play Focus’s `⋯ more` sheet (`#fmNotifyNote` in `src/features/now/now.ts`).
- **#12 (annoying) `#collectionBtn` accessibility label**: Added `aria-label="Collection" title="Collection"` in `index.html`, automatically localized to EN/JA/DE via `lang.ts`.
- **#17 (annoying) Invalid wake-up/bedtime input**: Restored previous valid time and showed `Use a 24h time like 07:30` on invalid clock text or `badInput` (`src/features/clock.ts`, `src/features/settings/settings.ts`, `texts.ts`).
- **#18 (annoying) Future dates in History**: Disabled stepping into future periods (`#invNext`) and routed tapping a future day in History straight to Edit (`src/features/inventory/inventory.ts`).
- **#19 (annoying) Open bottom sheets on navigation**: Dismissed non-onboarding bottom sheets when changing tabs, sub-tabs, or Settings sections (`src/features/screens/screens.ts`, `src/features/settings/settings.ts`).

### 3. Play Focus swipe-down tree
- Replaced the look-alike `#todayTree` renderer in `src/features/now/todayTree.ts` / `todayTree.css` with the real Activity-view tree (`.planSec` / `#list` forced to `'fit'` via `scaleState.viewOnlyFit` without touching `S.set.zoom`), strictly view-only via capture-phase event guards showing `Only to look at. Change it in Edit.`.

### 4. Edit day navigation
- Disabled Edit’s edge scroll/pull/swipe day navigation by default (`EDIT_EDGE_DAY_NAV_DEFAULT = false` in `src/features/spine/dayNav.ts`, tested in `tests/multiday.test.ts`), and kept `#dayPrev` on today from stepping into past days (`Past days are in History.` in `src/features/head/head.ts`).

### 5. Second pass (break-testing our own fixes)
- Caught and fixed Chrome’s 1-second background-tab `setTimeout` throttling on `storage` events by switching `reloadFromOtherTab` to `queueMicrotask` (`bc77eba`).
- Also fixed a Windows CRLF parsing failure in `tests/looks.test.ts` (`f7c77f4`) so `npm test` passes reliably on Windows.
- Verified 23/23 end-to-end checks in headless Chrome (390×844 touch + 1280×800 desktop, EN + JA, light + dark) covering two tabs, offline reload, backup restore after erase, two-profile fake-cloud erase & join prompt, midnight tasks, messy pasted plans, Play Focus real view-only tree, and disabled Edit edge scroll.

## Not fixed

- **Bug Hunt #14 (annoying, visual/CSS)**: Inventory Week 100%-done solid inverted highlight — left untouched because Claude owns CSS/look redesign on `main`.
- **Bug Hunt #3, #13, #15, #20 (cosmetic)**: Explicitly skipped per instructions (cosmetic/look owned by Claude).
- **Live Firestore rules deployment & real Google Sign-In**: `firestore.rules` was committed locally and intentionally not published; sync/erase were verified with unit tests and a local fake-cloud HTTP harness, not against real user data.
- **Physical phone touch drag/swipe**: Tested with Chrome mobile touch emulation (`390×844`), not on a physical handset.

## Choices

- **Post-midnight `00:00`–`04:59` rollover**: Rolled early-morning times to tonight only when bedtime runs past midnight, evening tasks (`>= 18:00`) already exist, or `now` is afternoon/evening today (leaving an early-morning user at `00:30` adding `01:00` on the same morning).
- **`25:00` in pasted plans**: Kept doneby’s 24h+ post-midnight support (`25:00` → next morning `01:00`) so round-trip tests keep working, while surfacing an explicit note (`was read as the next morning`) and rejecting negative/invalid clocks (`-5:00`, `12:75`) and `0m`.
- **Edit `#dayPrev` vs `#dayNext`**: Kept `#dayNext` (`›`) working so planning tomorrow from Edit remains easy, while stopping `#dayPrev` (`‹`) at today with `Past days are in History.` and disabling all edge scroll/swipe day switches by default.
- **Play Focus real tree without overwriting user’s Edit scale**: Used an ephemeral `scaleState.viewOnlyFit` flag instead of changing `S.set.zoom`, so a user who prefers `Day` or `24h` in Edit keeps their chosen scale.
