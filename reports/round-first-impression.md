# First-impression round

Steps 4 to 9 are built and live. `firestore.rules` is unchanged.

| Activity, before | Activity, after |
|---|---|
| ![](round-first-impression/activity-before.jpg) | ![](round-first-impression/activity-after.jpg) |
| **Hours, before** | **Hours, after** |
| ![](round-first-impression/hours-before.jpg) | ![](round-first-impression/hours-after.jpg) |

The same invented day in both versions, minutes apart.

## Done

- **States:** a day can be ill, travelling, a day off and so on. Stats compares those days with the ones around them.
- **Clear day:** the plan only, or the whole day, with 12 seconds to undo.
- **Trackers:** one *Log* in Focus, one chart per tracker, weight lists can be pasted in where the chart is.
- **Leaves:** sets are inside the frame, the colour is the priority, the height is the length, finished ones say from when to when.
- **Month:** tap the date in Edit, or the small date in Play.
- **Deep focus:** four seconds after a timed task was started, only its name and time are left.

## Decided, and why

- **States** are saved as events of their own, so the sync rules could stay as they are. They count at once, also from Edit.
- **Clear day** replaced *Reset today*. A task with some sets done stays, as those sets.
- **Trackers:** the first value from *Log* switches a tracker on. Coffee is one of them now.
- **Leaves** shaped by hand keep their shape. The phone's Day and 24h stay plain blocks, without sets.
- **Month:** a day that is over opens in History, since Edit doesn't go back. Partly done days are filled partly.
- **Play got a small date of its own**, because it has no day arrows.
- **Deep focus is on by default** and can be switched off in Focus' ⋯ menu. The first tap only brings the buttons back; a
  tap outside, *Leave* or Esc ends it until the next start. It also ends when the time is up, so the choices can be seen.
- **A timer that already ran** when the app was opened doesn't start Deep focus.

## Not done

- New texts are English only (`docs/TRANSLATE-LATER.md`).
- Some old styles for sets are still in the code, overruled by the new ones.
- Once, right after switching to Day on a PC, `done/` lay over the last task. It didn't come back and the cause is unknown.

## Please test

- **A real phone.** Everything was checked in Chrome at 390x844 and 1440x900, with an invented day. Safari wasn't.
- Deep focus while a task really runs out, and with the phone locked in between.
- States and trackers on two devices with the same account; only the automatic tests cover that.
- Not looked at in the browser: *Clear day* in History, the tracker row on the shelf, coffee from *Log*, states in *My data*.
