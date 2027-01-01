# Round 0.5 "Dogwood"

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

- [ ] A1. The done-by time flickers between three values while a length is uncertain. No way to tell which one is true.
      Header, Focus, and the phone's Edit. The tree's sign and the "if you start now" lines show it as if it were certain.
- [ ] A2. Two sets of names for the same four priorities (Anchor, Keystone, Steady, Routine against Main thing,
      Important, Must-do, Free or optional).
- [ ] A3. Edit > List: finished tasks are as loud as open ones, with filled red ticks.
- [ ] A4. PC: opening History makes the whole page jump up 50px.

### B: annoying

- [ ] B1. Look on the phone: 32 colour and background tiles, half of them locked.
- [ ] B2. PC, History: the lower half is empty while the picked day sits in a small box and hides tasks behind "+4".
- [ ] B3. Sheets have five kinds of header: *// add to today* with a boxed ✕, centred titles with no ✕ at all, a bare ×, a
      title with buttons beside it, and bold text at the left.
- [ ] B4. Opening Edit answers after about 200ms the first time, twice as slow as any other screen.
- [ ] B5. Focus > ⋯: *Deep focus · On* is red on white, the only one of its kind, and hard to read.

### C: polish

- [ ] C1. Small headings in Settings come in two styles (bold, and small grey letters in My data).
- [ ] C2. The list of motion times is long: 30 different ones for the same few kinds of movement.
- [ ] C3. Edit > ⋯: some entries start with a capital letter, some don't (*start from now*, *Clear day*).
- [ ] C4. *Raw records & export* and *Choose charts*: small links 40px high, everything else is 44px.
