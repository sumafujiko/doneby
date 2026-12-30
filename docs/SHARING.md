# Sharing with friends (design plan — not built yet)

doneby keeps your own data private. Everything you sync lives under `users/{uid}/` in Firestore, and Firestore security rules only allow your own signed-in account (`request.auth.uid == uid`) to read or write it.

If a future version adds sharing with friends (for example, showing a friend your Reading streak or Gym sessions), it will follow four strict rules:

## 1. Friends never read `users/{uid}/`

Private data and shared data are physically separate in Firestore:

```
users/{uid}/                    <- private forever; only {uid} can read or write
  state/meta                    <- schema version number (v: 1)
  state/settings                <- preferences, activities, saved plans
  state/draft, timer, rest, pomo
  days/{YYYY-MM-DD}             <- whole day JSON
  events/{YYYY-MM-DD}           <- history events for that day

shared/{uid}/feeds/{friendUid}/ <- separate shared copy (future)
  meta                          <- who can read, when updated, schema version
  entries/{YYYY-MM-DD}          <- ONLY the chosen activities' summary/entries
```

A friend's read rule only ever grants `get` / `list` access to their specific shared copy (`shared/{ownerUid}/feeds/{friendUid}/...`), never to `users/{ownerUid}/...`. Even a bug in the app UI cannot accidentally expose private tasks, notes, coffee spend, or unshared activities because the database never serves them.

## 2. Off by default

Nothing is shared when you turn on sync. Sharing requires explicitly opting in, choosing who can see it, and choosing which activities to share.

## 3. Chosen per activity

Sharing is configured per activity (by stable module/activity id, e.g. `read` or `gym`), never "share my whole day" by default. When a day syncs, only completed entries matching the user's explicitly shared activity list are copied into the shared copy — stripping private notes, unrelated tasks, wake/bed times, and unshared details.

## 4. Withdrawable at any time

Because the shared view is a separate copy:

- Turning off sharing for one activity removes its future updates and purges its entries from the shared copy.
- Removing a friend deletes `shared/{uid}/feeds/{friendUid}/...` immediately, revoking their read access right away.
- Deleting your account or stopping sync can delete all `shared/{uid}/` documents without touching local data on your device.
