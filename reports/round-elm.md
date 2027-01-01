# Round 0.6 "Elm"

Work in progress. The short summary comes here when the round is done.

## 1. Fast and modern

Measured with `npm run perf`: the built app in Chrome, 390x780, processor slowed 4x, 28 invented days. "First time" is
when the tab's frame is there, "complete" when the last piece of it is.

### Before

First view 971 ms.

| Tab      | First time | Complete | Next time | Complete | At rest | With a timer | Styles/s |
| -------- | ---------- | -------- | --------- | -------- | ------- | ------------ | -------- |
| Edit     | 698 ms     | 1187 ms  | 508 ms    | 911 ms   | 31.7%   | 29.4%        | 234      |
| Play     |            |          | 224 ms    | 445 ms   | 3.8%    | 12.4%        | 0        |
| History  | 282 ms     | 282 ms   | 184 ms    | 184 ms   | 3.8%    | 4.9%         | 0        |
| Stats    | 467 ms     | 468 ms   | 356 ms    | 357 ms   | 4.4%    | 5.7%         | 0        |
| Settings | 257 ms     | 441 ms   | 308 ms    | 496 ms   | 3.9%    | 5.1%         | 0        |

On a very first visit: 22.9% busy on every tab, 240 styles a second, with nobody touching it.

### What made it slow

- Styles like `body:has(#sheet)`: after every small change anywhere, the browser worked out the whole page again. They
  are plain classes now (`src/fx/marks.ts`), and a test keeps them out.
- Every tab redrew the whole tree, also when it was hidden.
- The height of the top bars was found by asking every element on the page.
- The day was checked and repaired hundreds of times in one drawing. Now once.
- Five endless small movements in the tree ran on every frame, and the background 20 times a second.
- The page was laid out once before the app had even started, and waited for the letters.

## 5. Bugs, logic and feel

Walked with real touch at 390x844 and 360x640 and with a mouse at 1440x900, in light and in dark, with three invented
people. **A** is wrong or loses trust, **B** gets in the way, **C** is polish. Fixed ones get a tick.

### First walk

**A**

- [x] A1. "Write the report, 2 h" became a task of 30 minutes called "Write the report, 2 h". The comma and the space hid the length.
- [x] A2. Late in the evening *done by* forgot a task whose fixed time was over but which was still open: 23:32, with a dinner of 45 minutes still to come.

**B**

- [x] B1. *Skip* did two things: one tap with Undo in the list, and in Focus a sheet that asked why, without Undo.
- [x] B2. *Later* put a task after the next one, *Later today* (in that sheet) at the end of the day.
- [x] B3. *Stop here* (some rounds are done) was only in Focus. In the list, *Skip today* threw the finished rounds away.
- [x] B4. *Done* also closed a sheet in Edit. In an app about being done, one word can't do both.
- [x] B5. Finishing a task was called *Done*, *Mark as done*, *Tick done* and *Set done*.
- [x] B6. A part of a long task was a *set* in some places and a *round* in others.
- [x] B7. A past day: *It was done* in one place, *I did this* in another.
- [x] B8. History called a task *skipped* when it was only taken out while planning, before that day began.
- [x] B9. On PC the strip beside an open sheet stayed bright in light mode, and the new chart left a hole in Stats.
- [x] B10. The *now* mark slid over the view buttons in Edit when the page scrolled by itself after saving.
- [x] B11. White writing on the pale accents of the dark themes (*New day*, the *past* band, a small label).

**C**

- [x] C1. *Drop for today*, *Drop a group*: "drop" is not a word everybody knows for this.
- [x] C2. "Planned vs actual" in Stats is now "Planned and real length".
- [x] C3. "Past bedtime. What can go?" also came for two minutes over, right after you had changed the plan. Now from 15 minutes.
- [x] C4. The big timer in a break said the same thing three times.
- [x] C5. "Runs −50m vs plan" is now "Usually −50m against the plan".

### Second walk

No A, no script errors in 250 random taps on phone and PC, and every text in six themes, light and dark, passes the contrast measure.

**B**

- [x] B12. "Past bedtime. What can go?" stayed when only dinner at a fixed time was left, and nothing could go.
- [x] B13. On a day that runs past bedtime the bedtime label lay on *Clear day*.

**C**

- [x] C6. The hours of the night were a little too pale in light (3.5:1).
