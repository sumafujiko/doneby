# Data Safety Audit (Code Review)

Code-only audit of sync, "Erase everything and start over", plan import over an existing day, backup & restore, undo, offline/two-tabs behaviour, and Firestore isolation. Listed **worst first**.

---

## 1. Two tabs open in the same browser silently overwrite each other's day, settings, and cloud copy
- **Confidence**: Sure
- **What would have to happen**: Have doneby open in two tabs on the same PC or phone (for example, an older tab sitting open in the background while you plan and tick tasks in a newer tab), then interact with anything that triggers `save()` or `saveSet()` in the older tab.
- **What you'd lose**: Every task added, edited, or completed for that day in the newer tab (and any settings/saved plans changed there) is overwritten by the older tab's stale in-memory `S.day` / `S.set`, and that stale overwrite then syncs to Firestore as the newest edit across all devices. IndexedDB events sync across tabs via `BroadcastChannel` (`src/core/events.ts:168-174`), but `localStorage` days, settings, and timers have **no `window.addEventListener('storage', ...)` listener anywhere**.
- **Where**: `src/core/store.ts:199-245`, `src/core/backend.ts:16-45`, `src/app.ts:71-260`
- **Fix**: Add a `window.addEventListener('storage', ...)` listener that reloads `S.day`, `S.set`, `S.draft`, and `S.timer` and re-renders whenever another tab updates a `dp-*` key.
