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

## 3. A signed-out device signing back in after "Erase everything and start over" brings erased data back into the cloud (and a signed-out erase is undone on re-sign-in)
- **Confidence**: Sure
- **What would have to happen**: Either (a) you sign out on your PC (or had old days on a browser whose `dp-sync-meta` has no `uid`), run **Erase everything and start over** on your phone, and later sign into Google on your PC; or (b) you run **Erase everything** while signed out (calling `forgetAccount()`), and later sign back into Google.
- **What gets wrongly brought back**: In (a), `syncOnce` sees `joining = (meta.uid !== uid)` is `true` and runs `keepAnyway(marks, ...)` (`sync.ts:286-305`), stamping all old local days/events/settings on the PC with `since = now > marks.all` and **uploading all your supposedly erased old data back to Firestore and back onto your wiped phone**. In (b), `forgetAccount()` clears `dp-sync-meta`, so on re-sign-in `hereMarks` is ignored (`joining ? null : ...`, `sync.ts:274`) and **every erased day in the cloud is pulled right back down**.
- **Where**: `src/core/sync.ts:273-305`, `src/features/data/data.ts:644-646`, `src/features/sync/sync.ts:546-552`
- **Fix**: When `joining && !fresh && cloudMarks?.all` is present, pause sync and ask the user whether to wipe this device's old local copy or keep and merge it.

## 4. Firestore access control cannot be verified from the repo (no `firestore.rules` file is committed)
- **Confidence**: Sure (that client paths are scoped to `users/{uid}/` and no `firestore.rules` exists in the repo); Suspect (cannot verify live Firebase Console rules from code alone)
- **What would have to happen**: The client code only writes and reads under `users/{uid}/state`, `users/{uid}/days`, and `users/{uid}/events` using the signed-in Google user's `uid` (`firebase.ts:144-180`), which is the right path design — **but** `firebaseConfig` (`projectId: 'doneby-791d7'`) is public in the bundle (`firebase.ts:7-14`) and there is no `firestore.rules` file in this repo. If the rules in Firebase Console were ever left open, expired, or misconfigured (e.g. `allow read, write: if request.auth != null` without `request.auth.uid == uid`), any signed-in Google user could read or overwrite your entire cloud history under your `uid`.
- **What you'd lose**: Privacy and integrity of all synced days, settings, notes, and event logs in Firestore.
- **Where**: `src/features/sync/firebase.ts:6-14, 142-180` (and missing `firestore.rules` in repo root)
- **Fix**: Check Firebase Console and commit a `firestore.rules` file enforcing `match /users/{uid}/{doc=**} { allow read, write: if request.auth != null && request.auth.uid == uid; }` (optionally also checking `request.auth.token.email == '<your-email>'` if this is a personal-only Firebase project).

## 5. Edits made while a cloud sync is in flight can be overwritten locally and lose their conflict timestamps
- **Confidence**: Sure
- **What would have to happen**: On a slow mobile network, tap a task, finish it, or change settings during the 1–3 seconds while `syncOnce` is awaiting `cloud.pullAll(uid)` or looping through `await cloud.putDay(...)`.
- **What you'd lose**: `syncOnce` reads `meta` once at the start (`sync.ts:201`) and at the end unconditionally writes `meta.localAt = {}` and `writeBase(b, nextBase)` (`sync.ts:592-596`), wiping any `touchLocalKey` timestamp written during the sync — AND if `syncOnce` already merged a day before your mid-sync edit, `b.set(storageKey, mergedJson)` (`sync.ts:365`) followed by `refreshAppFromStorage()` (`features/sync/sync.ts:345`) overwrites your live in-memory `S.day` with the pre-edit merged copy.
- **Where**: `src/core/sync.ts:201, 344-368, 591-596`, `src/features/sync/sync.ts:334-345, 401-418`
- **Fix**: Before writing `b.set(storageKey, mergedJson)`, re-read the key and skip/re-merge if it changed since the loop began, and preserve any `meta.localAt` entries recorded after `now`.

## 6. Dropping offline mid-sync leaves `localStorage` mutated ahead of `dp-sync-base`, risking resurrected deletions
- **Confidence**: Sure
- **What would have to happen**: Lose signal halfway through `syncOnce` (for instance, after `b.set(storageKey, mergedJson)` or `b.remove(storageKey)` has run for earlier days, while an `await cloud.putDay(...)` or `putState(...)` fails and throws).
- **What gets wrongly brought back**: Because `writeBase(b, nextBase)` only runs once at the very end (`sync.ts:592`), the aborted sync leaves `localStorage` updated with the merged/deleted days while `dp-sync-base` still holds the older pre-sync snapshot. On the next sync, `mergeDay3Way` compares the updated local day against the stale old base, so changes pulled from the cloud look like new local edits and can resurrect tasks deleted on the other device (`syncMerge.ts:212-215`).
- **Where**: `src/core/sync.ts:361-397, 591-596`, `src/core/syncMerge.ts:209-225`
- **Fix**: Update `dp-sync-base` incrementally for each key as soon as both its local write and cloud write succeed (or stage all local writes until all cloud pushes succeed).

## 7. Clock skew between phone and PC lets older edits win conflicts and lets old items survive "Erase everything"
- **Confidence**: Sure
- **What would have to happen**: One device's system clock is ahead of the other's by even a minute or two (common across Windows PCs and phones), and both devices edit the same field offline, OR the slower-clock device runs **Erase everything and start over** shortly after the faster-clock device saved an item/event.
- **What you'd lose / wrongly bring back**: Conflict tie-breaking (`pickWinner`, `syncMerge.ts:80-84`) compares raw client `Date.now()` (`localAt` vs `remoteDoc.updatedAt`), so the device with the fast clock always overwrites the slower device even when its edit was older. Worse, `erase()` sets `marks.all = Math.max(Date.now(), ...)` (`erase.ts:64`), so any task or event stamped with a faster device's `since`/`at > marks.all` survives `cleaner()` (`deleted.ts:89, 106-107`) and syncs back into the cloud.
- **Where**: `src/core/sync.ts:199, 253-259, 373`, `src/core/syncMerge.ts:80-84`, `src/core/erase.ts:64`, `src/core/deleted.ts:89, 106-107`
- **Fix**: Stamp `updatedAt` and deletion marks using Firestore server time (or a monotonic max-seen clock that advances past any remote `updatedAt` / `at` timestamp).

## 8. Restoring a backup after "Erase everything" deletes your restored draft plan (and can wipe restored settings on a fresh browser or trigger a false "out of space" error)
- **Confidence**: Sure
- **What would have to happen**: Run **Erase everything and start over** (leaving `marks.all` in `dp-deleted`), then restore a `.doneby.json` backup file (`Bring it back`).
- **What you'd lose**: `restoreBackup()` passes only `{ days, events }` through `keepAnyway(marks, ...)` (`exchange.ts:520`), **not `b.extra['dp-draft']` or `b.settings`**. Your restored `dp-draft` is written raw (`exchange.ts:545`) without `since > marks.all`, so the very next sync's `clean.draft()` (`deleted.ts:176`) deletes it permanently; likewise, if you restore on a fresh device after pulling `marks.all` (so `S.set.since` is missing), `clean.settings()` (`deleted.ts:174`) wipes your restored custom activities, plans, and tags on the next sync. In addition, `exchange.ts:528` checks `readKey(dayKey(d.date)) !== JSON.stringify(d)` right after `writeDay()`, which can falsely report "device is out of space" whenever `writeDay`'s `stampNew()` (`store.ts:71`) modifies `d.since`.
- **Where**: `src/core/exchange.ts:519-546`, `src/core/deleted.ts:174-179`, `src/core/store.ts:68-72`
- **Fix**: Pass `settings` and `draft` through `keepAnyway(marks, ...)` inside `restoreBackup()`, and compare against the stamped day returned by `writeDay()` when verifying the write.
