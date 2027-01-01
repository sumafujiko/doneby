# Round 0.5 "Dogwood"

Good morning. Version 0.5.0 is live, and all tests pass.

## What changed, in five lines

1. **Done works after an AI change.** When you pasted a change while a task was running, *Done* said "Done" and gave XP, but
   the task stayed open. Fixed in Focus, the list and the tree. Also, in about half of my test runs **Start next**
   lost the task's time: 20 minutes counted as 1. Fixed too.
2. **Save in Edit is always there.** The *What next?* question used to lie on top of it.
3. **Done by is one steady time**, with a "~" when it isn't certain. It no longer switches between two times.
4. **Nothing is called "now" hours too early.** Focus says *Free until 18:00*. The dentist no longer gets breaks.
5. **Calmer to look at, and a way out at night:** the same title and ✕ on every sheet, calm green for finished, and *Past
   bedtime. What can go?* under the timer.

## Questions for you

1. **Should a long task cut itself into 25-minute rounds?** *Write the report, 2 h* starts as "1/5, 25:00". I left it. My
   suggestion: keep it for learning and reading, and make it a choice for everything else.
2. **What should happen to tasks you didn't do?** I found no way to move a task to tomorrow. My suggestion: one question the
   next morning, "Bring these along?". It is a new feature, so I didn't build it.
3. **One change in Edit now saves without the review** (two or more still show it). Is that all right? My suggestion: keep it,
   because Undo is there for 15 seconds.
4. **Should a half-typed task survive Back?** It is thrown away now. My suggestion: leave it.
5. **Is the phone on its side important to you?** Focus shows only the done-by time there. My suggestion: leave it.

## Five things to try on your phone

1. Start a task, change your plan with your AI, paste it, then press **Done**. The task must really be gone.
2. Shorten a task in Edit right after another one has ended. **Save** must be there.
3. Plan something for this evening, finish everything before it, and look at Focus: *Free until …*.
4. Open doneby after your bedtime with tasks left, and tap **Past bedtime. What can go?**
5. Tap the name of the next task under the timer: *+10 min*, *Later*, *Skip today*.

---

Overnight review and repair. Walked with real touch events in a clean headless Chrome at 390x844 and 360x640, then at
1440x900. All days and names are invented. No real phone was used.

## View 1: the bug hunter

Walked: double taps, 25 fast tab changes, 12 swipes, back in the middle, turning the phone, closing and reopening
mid-timer, midnight, offline, an empty day, 25 tasks with very long names, a timer ending with unsaved changes, undo
after undo, pasting twice, clearing today and a past day with undo, dragging in a 20-task day (tree and list), coffee
from Log, states.

### A: broken or misleading

- [x] A1. A timer left running overnight is dropped without a question when nothing was ticked in the 12 hours before the
      morning. doneby just starts the new day. (*Did you finish it?* only came when a task was ticked late.)
- [x] A2. PC: the header jumps 7px sideways when you go to History and back (space for the scrollbar only there).
- [x] A3. Phone, Edit > 24h: the "now" label lies over the 15:00 mark and the corner of the running task.
- [x] A4. Phone, Edit > Day and 24h: switching the view from the top of the page opens on hours of empty past, now is out
      of sight.
- [x] A5. "Your plan is in" covers the lower edge of *+ Add*.

### B: annoying

- [x] B1. A very long name in Focus pushes the line about the next task under *+ Add*, where it is cut off.
- [x] B2. 360x640, empty day: *Tell an AI about my day* is out of sight behind *+ Add* and *Log*.
- [x] B3. Edit > 24h: "plan ends 20:50" is printed over the 21:00 mark.
- [ ] B4. Half a typed task is gone when the Add sheet is closed with Back. *Left: closing means closing.*

### C: polish

- [ ] C1. Phone on its side: the first screen of Focus shows only the done-by time. *Left.*

### Looked at and fine

Double taps never start a break, fast tab changes end on the right tab, offline works from start to finish, undo and
clear day bring everything back (today and a past day), a dragged task lands where its label says, and a timer that ends
while changes wait in Edit keeps both.

### Could not be reproduced

The small "NOW" player above the day bar in Edit > Day: tried by tab, swipe, *edit plan*, after a reload, during a
break, with a running timer and with an old day. It never came. A guard is added anyway.

## View 2: the designer

All screens and sheets side by side, and measured: button heights, text sizes, how fast a tap answers, and what moves
while a screen opens.

### A: broken or misleading

- [x] A1. The done-by time flickers between three values while a length is uncertain. No way to tell which one is true.
      Header, Focus, and the phone's Edit. The tree's sign and the "if you start now" lines show it as if it were certain.
- [x] A2. Two sets of names for the same four priorities (Anchor, Keystone, Steady, Routine against Main thing,
      Important, Must-do, Free or optional).
- [x] A3. Edit > List: finished tasks are as loud as open ones, with filled red ticks.
- [x] A4. PC: opening History makes the whole page jump up 50px. *Not a bug: measured again one by one, every change of
      screen is a single step and nothing moves after it.*

### B: annoying

- [x] B1. Look on the phone: 32 colour and background tiles, half of them locked.
- [x] B2. PC, History: the lower half is empty while the picked day sits in a small box and hides tasks behind "+4".
- [x] B3. Sheets have five kinds of header: *// add to today* with a boxed ✕, centred titles with no ✕ at all, a bare ×, a
      title with buttons beside it, and bold text at the left.
- [ ] B4. Opening Edit answers after about 200ms the first time. *Measured again at the end: about 180ms the first time and
      105 to 135ms after that, so still over the 100ms we want. The tab itself reacts to the finger at once. Not done.*
- [x] B5. Focus > ⋯: *Deep focus · On* is red on white, the only one of its kind, and hard to read.
- [x] B6. PC: the first tip about the keys is cut off at the left edge of the window.

### C: polish

- [x] C1. Small headings in Settings come in two styles (bold, and small grey letters in My data).
- [x] C2. Motion times: sheets took 160ms, menus 240ms with a bounce. Now both come in 160 to 180ms and go in 120ms.
- [x] C3. Edit > ⋯: some entries start with a capital letter, some don't (*start from now*, *Clear day*).
- [x] C4. *Raw records & export* and *Choose charts*: small links 40px high, everything else is 44px.

### The rules it came down to

They are in docs/SPEC.md under "One app": one kind of title, one sheet header with a ✕, two kinds of small headings, what
red, white and framed buttons mean, finished is calm and never red, locked things fold into one row, one speed for the
same kind of movement, and one steady done-by time.

## View 3: the user

Three invented people, a whole day each, by touch only, at 390x844. *The reviews are my own guesses. Nobody real said
any of this.*

### The reviews, before

**Someone who has never planned a day: 3 stars.** "I had my first task running after four taps, and that was lovely. Then I
added *Call mum* for six in the evening. At ten in the morning the app said *What next? Call mum, Start next*, and the list
had it marked NOW. So I pressed Start, and it thought I was calling my mum. At the end it told me I was *sidetracked* for an
hour. I wasn't, I was living." **Would have given up:** at ten in the morning, at that red button.

**Someone busy, five seconds at a time: 3 stars.** "Start and Done are one tap and exactly where my thumb is. But I skipped
the afternoon, and at one in the morning it still wanted set 2 of my reading and said I'd be done at *01:57 tomorrow*. It
never offered to let things go. That is somewhere behind three dots, in a list of eighteen buttons." **Would have given up:**
that night.

**Plans with AI, changes it twice, reads with the timer: 4 stars.** "Pasting a plan is two taps and the preview of a change is
the best part of the app: what goes, what comes, the new time. Then I made a task shorter in Edit. It said *nothing changes
until you save*, and there was no Save, because *What next?* sat on top of it. And my dentist has two rounds of 25 minutes,
with a break." **Would have given up:** looking for Save.

### Taps for ten everyday actions, before

| What                                          | Taps |
| --------------------------------------------- | ---- |
| Start the next task                           | 1    |
| Finish it                                     | 1    |
| Take a break when something ends              | 1    |
| Undo                                          | 1    |
| Tick something in the list                    | 2    |
| More time for the task that runs              | 2    |
| Put in a pasted plan                          | 2    |
| Add a task by typing                          | 3    |
| Log a coffee at home                          | 3    |
| Change, move or skip a task later today       | 6    |

### A: broken or misleading

- [x] A1. Edit: while a task has ended or waits to start, the *What next?* bar lies on top of the bar with *Review and save*.
      The line above says "Nothing changes until you save", and there is no Save.
- [x] A2. A task with a fixed time hours away is called NOW in the list and the tree, and Focus asks to start it without
      saying when it is.
- [x] A3. An appointment (dentist at 15:00, 45 min) is cut into focus rounds of 25 minutes with a break.

- [x] A4. *Found while walking the days again.* After an AI change is pasted while a task runs, *Done* ticks an old copy: it
      says "Done" and gives XP, and the task stays open. The same could happen in the list and the tree, and after a change
      from another device.

### B: annoying

- [x] B1. Late at night with tasks left, Focus only moves done by into tomorrow. *I'm behind* exists, but behind ⋯.
- [x] B2. Changing a task later today takes six taps (see above).
- [x] B3. Focus > ⋯ has eighteen buttons, four of them about another task.
- [x] B4. Tell an AI: after *Copied* there is no *Paste my plan* until one of the three AI links was tapped. Who opens their
      AI from the home screen finds no way on.
- [x] B5. The end of the day: "sidetracked 1h 07m" sounds like blame, and "plan 08:41" is the plan from before the other tasks
      were added.
- [x] B6. The empty morning offers *Add it myself* and *+ Add* on one screen.

### C: polish

- [x] C1. The first guide's "done by 08:25" stands still while the clock goes on. *Not a bug: it moves every 5 seconds. My
      test clock jumped faster than that.*
- [x] C2. Sheets that now have a ✕ still end with a *Close* button.
- [x] C3. Sentences that are hard to read: "Log one and its chart stands here", "just this one: ends 14:42 if you start now".

### The same three days again

**Someone who has never planned a day: 4 stars.** "Four taps to the first task, still lovely. Now it says *Free until 18:00*
and leaves me alone. At six it asked. I still don't know what the level and the trophies are for." **Nearly gave up:** the
next morning, when yesterday was simply gone and I had to think of everything again.

**Someone busy, five seconds at a time: 4 stars.** "I moved the kitchen to later with two taps. At night it offered to drop
three things, and I agreed with one look. But it still wants my reading at midnight, and that question stays there."
**Nearly gave up:** not this time.

**Plans with AI, changes it twice, reads with the timer: 4 stars.** "Save is where I look for it, the dentist is one visit, and
Done is done. Changing the length of a task is still five taps." **Nearly gave up:** when Done didn't work after my AI change.
That one is fixed.

### Taps, after

| What                                          | Before | After |
| --------------------------------------------- | ------ | ----- |
| More time, later or skip for the next task    | 2      | 2     |
| The same for any other task today             | 6      | 3     |
| Set any other length for a task later today   | 6      | 5     |

The other nine actions stay at one to three taps.

## Second walk

Random taps on three screen sizes (168 taps) gave no errors and nothing wider than the screen. Then the edges of what
changed tonight.

### A: broken or misleading

- [x] A1. **Start next** and **Start early** sometimes wrote two starts into the history, a thousandth of a second apart. The
      whole task then counted as 1 minute in the finished line, and the same log feeds Stats and the usual times. *The clock
      is now set once. Test added. Times that were already lost this way stay as they are: the real end is in the history,
      but repairing it means changing saved data, and that is yours to decide.*

### B: annoying

- [x] B1. *Past bedtime. What can go?* came at 20:00 although done by was 23:10 and bedtime 23:30: it counted the gaming after
      the last task. My own mistake from earlier tonight. *It uses the done by on screen now. Test added.*

### C: polish

- [x] C1. In a break "next" stood on the card twice. *The second one says "then".*

### Looked wrong, but isn't

- *Done* didn't react after a quiet while: deep focus had come up, and it has its own *Done*.
- No *Past bedtime* at 00:55: my test day had "woken up" at 23:10, so its bedtime was the next night.

## Third walk

Every main screen at 390x844 or 360x640 once more, and 196 random taps on the two phone sizes and the PC: no errors, no A and
no B. This walk was shorter than the first one. I stopped here, as agreed.

## Before and after

| Before                                                | After                                               |
| ----------------------------------------------------- | --------------------------------------------------- |
| ![](round-dogwood/newcomer-before.jpg)                | ![](round-dogwood/newcomer-after.jpg)               |
| ![](round-dogwood/planner-before.jpg)                 | ![](round-dogwood/planner-after.jpg)                |
| ![](round-dogwood/done-by-before.jpg)                 | ![](round-dogwood/done-by-after.jpg)                |
| ![](round-dogwood/sheets-before.jpg)                  | ![](round-dogwood/sheets-after.jpg)                 |
| ![](round-dogwood/pc-history-before.jpg)              | ![](round-dogwood/pc-history-after.jpg)             |
|                                                       | ![](round-dogwood/busy-after.jpg)                   |

## Not done

- Opening Edit is still slower than 100ms (View 2, B4).
- An exact new length for a later task takes five taps.
- The half-typed task on Back, and the phone on its side (questions 4 and 5).
- The change to summer time was only tried by opening the app that day, not by living through it.
- Nothing was tried on a real phone, and sync between two real devices wasn't tried either.
