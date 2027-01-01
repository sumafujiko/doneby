# Round 0.6 "Elm"

Version 0.6.0 is live, and all tests pass.

## What changed, in five lines

1. **Every tab opens at once.** Edit took 700 ms and shows now in under 100. At rest the app does almost nothing: 1 to 2%.
2. **Rounds are your choice.** A long task is one block. The first time you start one, doneby asks once and remembers it.
3. **Not done is information.** It stays on its day, calmly. *I did this* repairs a forgotten timer, and Stats has *Planned
   and done*.
4. **Light and dark are equal** on every screen, in all six themes, and a test measures the contrast from now on.
5. **The same action does the same thing everywhere**, and two real mistakes are gone: "2 h" after a comma wasn't understood,
   and *done by* forgot tasks whose time had passed.

## The speed, before and after

The built app in Chrome, 390x780, processor slowed 4x. Middle of three measurements.

| Tab      | Shows: before | now       | Complete: before | now        | At rest: before | now      | With a timer: before | now      |
| -------- | ------------- | --------- | ---------------- | ---------- | --------------- | -------- | -------------------- | -------- |
| Edit     | 698 ms        | **86 ms** | 1187 ms          | **317 ms** | 31.7%           | **1.5%** | 29.4%                | **2.1%** |
| Play     | 224 ms        | **65 ms** | 445 ms           | **65 ms**  | 3.8%            | **1.4%** | 12.4%                | **2.1%** |
| History  | 282 ms        | **90 ms** | 282 ms           | **185 ms** | 3.8%            | **1.0%** | 4.9%                 | **1.0%** |
| Stats    | 467 ms        | **33 ms** | 468 ms           | **219 ms** | 4.4%            | **1.0%** | 5.7%                 | **1.2%** |
| Settings | 257 ms        | **67 ms** | 441 ms           | **67 ms**  | 3.9%            | **1.2%** | 5.1%                 | **1.4%** |

First view: 971 ms before, **717 ms** now. (You measured 1.9 s; my computer starts faster, so compare only my two numbers.)

**One goal missed by a little:** the very first time you open Edit it is complete after 317 ms, not 300. Every time after
that it takes 36 ms.

## Questions for you

1. **Is 19:00 the start of your evening?** Stats and the quiet line while planning use it. My suggestion: keep it.
2. **Skip no longer asks why.** Your old answers stay saved, but no new ones come. My suggestion: leave it out. They
   only appeared in the copied day and the export.
3. **Should the built-in lengths stay?** Without rounds, Reading is now 25 minutes, Study 50, and Project and Deep work 90,
   each in one block. My suggestion: yes, doneby learns your real lengths anyway.
4. **Should leaving a past day with unsaved changes ask first?** The changes are thrown away now. My suggestion: leave it.

## Five things to try on your phone

1. Swipe between the tabs and let go in the middle. Then catch a screen while it is still moving.
2. Type *Write the report, 2 h* and start it. Answer the question, then change the answer in the task.
3. Tomorrow, open today in History and tap **I did this** on something you didn't tick.
4. Switch your phone between light and dark while doneby is open. Then close it and open it from the home screen.
5. Leave a timer running for an hour and see how warm the phone gets. I could only measure a computer.

## What I decided

- The answer about rounds is remembered for each activity, not for the whole app.
- Days on which doneby wasn't used at all don't count in *Planned and done*.
- On an installed Android app the very first colour is fixed by Android: dark grey, the colour of the bar at the top. The
  short white start of an iPhone can't be changed by a website either.
- The background moves slowly and stops while you scroll, behind a sheet and in a hidden tab.

---

Everything below is the detail. Chrome with real touch events, no real phone. All days and names are invented.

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

After letting go of a slide, the screen moves on within 7 to 17 ms (146 ms the very first time). The style for sliding is
there only while something slides: when it was always there, every tab took 60 to 100 ms longer.

## 2. Rounds are a choice

Nothing is cut by itself any more, whether typed, pasted or planned by an AI. The question comes once for each activity, from
50 minutes up, while the clock already runs. Rounds in old plans, templates and past days stay. The AI prompts, the skill and
SCHEMA.md say the same.

## 3. Not done is information

Worked out from what was already saved: no new format. The rules are in docs/SPEC.md. Free and optional tasks never count,
and a task that was begun shows how far it got, such as *25 of 90 min*.

## 4. Light and dark side by side

Dark on the left, light on the right.

![Focus, list, sheets](round-elm/focus-and-list.jpg)
![Edit on a PC](round-elm/edit-on-pc.jpg)
![History and Stats](round-elm/history-and-stats.jpg)
![Charts, trackers, collection](round-elm/charts-and-collection.jpg)
![Late at night](round-elm/night.jpg)
![Change with AI, profile, trophies](round-elm/ai-and-profile.jpg)

Fixed on the way: pale priority colours, greys and greens in light; white writing on pale accents in dark; the bright strip
beside a sheet on PC; the night on the tree; and the flash of the other mode at the start.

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

No A, no script errors in about 200 random taps on phone and PC, and every text in six themes, light and dark, passes the contrast measure.

**B**

- [x] B12. "Past bedtime. What can go?" stayed when only dinner at a fixed time was left, and nothing could go.
- [x] B13. On a day that runs past bedtime the bedtime label lay on *Clear day*.

**C**

- [x] C6. The hours of the night were a little too pale in light (3.5:1).

After these fixes I walked once more and found no A and no B, so I stopped there.

### The three invented people

*The reviews are my own guesses. Nobody real said any of this.*

**Someone who has never planned a day, in light: 4 stars** (4 after the last round). "I typed *Read a book, 1 h* and it understood. It asked me
once if I want breaks, in normal words. After midnight it was friendly about what I didn't do. I still wonder what the big
time at the top means until the little note tells me." **Would have given up:** nowhere.

**Someone busy, five seconds at a time, in dark: 4 stars** (4 after the last round). "Skip is one tap now and nobody asks me why. At night
it told me three things that could go, and then it left me alone. The menu behind the three dots is still long." **Would have
given up:** nowhere, but never opens that menu.

**Plans with AI, changes it twice, in dark: 5 stars** (4 after the last round). "My report stays two hours, as I wrote it. I changed a length,
pressed Save, and done by was right." **Would have given up:** nowhere.
