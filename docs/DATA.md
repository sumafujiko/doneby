# The history record

What really happened, kept for good. Code: `src/core/events.ts` (the list and the maths), `src/core/record.ts` (writes
the events by comparing each save with the one before, so no button can forget). Tests: `tests/events.test.ts`.

**Rules**

- Events are only ever added. They are never edited or deleted. A fix is a new `corrected` event.
- Totals, averages and usual lengths are always worked out from the events, never stored as the only copy.
- Event types and fields this version doesn't know are kept as they are.
- Kept in IndexedDB: database `doneby`, store `events`, key `id`, index `date`. The full backup carries them as
  `events`, and restoring joins them by `id`. If a save fails the app says so.

## One event

| field      | what it is                                                                             |
| ---------- | -------------------------------------------------------------------------------------- |
| `id`       | unique; sorts in the order events were made                                            |
| `v`        | 1                                                                                      |
| `at`       | when, UTC milliseconds                                                                 |
| `tz`       | minutes ahead of UTC then (UTC+1 is 60)                                                |
| `date`     | the doneby day it belongs to; 01:00 at night can belong to the day before              |
| `device`   | a random name for this browser                                                         |
| `type`     | see below                                                                              |
| `itemId`   | the task on that day. Unique within a day only, so use `date` + `itemId`               |
| `activity` | the stable activity id, as `module` in the file format                                 |
| `name`     | the task's name then                                                                   |
| `data`     | extra facts: `kind`, `block`, `parent`, `tag`, `details`, and what the type adds       |

| type        | when                             | `data` adds                                                                 |
| ----------- | -------------------------------- | --------------------------------------------------------------------------- |
| `planned`   | a task was put on a day          | `planned` (minutes, whole task), `sets`, `fixed` (start time), `source`     |
| `changed`   | its length, name, kind… changed  | `changes`: `{ field: [old, new] }`, or `removed: true`                      |
| `started`   | play, or the next set            | `planned` (this stretch), `brk` (planned break before it), `set`, `sets`    |
| `paused`    | the timer stopped, for any reason |                                                                            |
| `resumed`   | play again                       | `set`                                                                       |
| `finished`  | done, with or without play       | `planned` (whole task), `trust`                                             |
| `skipped`   | skipped                          | `reason`                                                                    |
| `moved`     | another start time, or later     | `from`, `to`, or `later: true`                                              |
| `reopened`  | back to not done                 |                                                                             |
| `corrected` | a person said how it really was  | `minutes`, or `start` and `end`, and `trust`, `extras`; `of: "coffee"` with `removed` for a cup taken off |
| `coffee`    | a cup was logged                 | `where`, `price`, `time`                                                    |
| `state`     | what a stretch of the day was like | `state` (its id), `icon`, `start`, `end`, `before`, or `takes: true`. The last event about an id counts |

`source: "import"` marks what came from a pasted plan or a file.

## Reading it

```ts
await listEvents('2026-05-01', '2026-05-31') // loaded from the disk first; both ends included
eventsNow('2026-05-01') // what is in memory, without waiting
sessionsFrom(events) // one row per stretch of real time
onEvent(e => …) // hear about new ones; returns a function that stops it
mergeEvents(list) // from a backup or another device; the same id is added once
```

`sessionsFrom` gives `date, itemId, start, end, minutes, planned, brk, activity, name, details, tag, kind, block,
parent, set, status, trust, extras`. Good to know:

- A task has several rows if it was paused or has sets. Add up `minutes`. `planned` is only on the first stretch, so it
  can be added up too.
- A task ticked off without play has **no row**: its time is unknown, not made up.
- `status` is how the task stands now: `done`, `skipped`, `open`, or `running` (only if you pass the time now).
- `trust`: `sure`; `unsure` (ran well over with no answer, under half a minute, or another task was started without
  stopping it); `outlier` (over 3 times the usual, not confirmed). Averages use `sure` rows only.
- `extras`: other things were done along the way. Leave it out of the task's own average.
- Pass whole days, oldest history included, if you want `outlier` judged against earlier days.
- `gapsOf(rows)` splits the time between tasks into planned `breaks` and `sidetracked`.

Days from before the record have no events. They open as always, but never feed an average.
