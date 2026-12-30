# Data Safety Audit (Code Review)

Code-only audit of sync, "Erase everything and start over", plan import over an existing day, backup & restore, undo, offline/two-tabs behaviour, and Firestore isolation. Listed **worst first**.

---

## 1. Two tabs open in the same browser silently overwrite each other's day, settings, and cloud copy
- **Confidence**: Sure
- **What would have to happen**: Have doneby open in two tabs on the same PC or phone (for example, an older tab sitting open in the background while you plan and tick tasks in a newer tab), then interact with anything that triggers `save()` or `saveSet()` in the older tab.
- **What you'd lose**: Every task added, edited, or completed for that day in the newer tab (and any settings/saved plans changed there) is overwritten by the older tab's stale in-memory `S.day` / `S.set`, and that stale overwrite then syncs to Firestore as the newest edit across all devices. IndexedDB events sync across tabs via `BroadcastChannel` (`src/core/events.ts:168-174`), but `localStorage` days, settings, and timers have **no `window.addEventListener('storage', ...)` listener anywhere**.
- **Where**: `src/core/store.ts:199-245`, `src/core/backend.ts:16-45`, `src/app.ts:71-260`
- **Fix**: Add a `window.addEventListener('storage', ...)` listener that reloads `S.day`, `S.set`, `S.draft`, and `S.timer` and re-renders whenever another tab updates a `dp-*` key.

## 2. "Download a backup first" before "Erase everything and start over" can save a backup with zero history events
- **Confidence**: Sure
- **What would have to happen**: Open the app, go straight to **Settings → My data → Everything → Erase everything and start over**, and tap **Download a backup first** before IndexedDB (`eventsReady`) has finished loading into memory — then erase everything.
- **What you'd lose**: Your entire real-time session history (`events` in IndexedDB: actual task durations, streaks/heat-map timing, and history logs) is silently exported as `"events": []` because `data.ts:716-717` calls `exportAll()` (`io.ts:90-105`), which calls `allFile(days)` (`exchange.ts:448`) using synchronous `eventsNow()` without ever awaiting `eventsReady`. (Unlike `saveCopy` at `data.ts:230`, `exportAll` never awaits `eventsReady`.)
- **Where**: `src/features/data/data.ts:716-719`, `src/features/io/io.ts:90-105`, `src/core/exchange.ts:434-452`
- **Fix**: Make `exportAll()` `await eventsReady` before calling `allFile(days)`.
