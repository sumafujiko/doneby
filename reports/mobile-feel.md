# Mobile feel

How doneby feels on a phone, walked through with real touch events on clean browser profiles, at 390x844 and 360x640.
All days, names and numbers in the pictures are invented.

**Before** (Focus when time is up, Edit with a new task, Play's list, Add, Edit's list at 360px):

![Before](mobile-feel/before.jpg)

**After** (the same five):

![After](mobile-feel/after.jpg)

**In short:** the tabs are at the bottom, Edit shows the plan at once, each screen has one *+ Add* and one main button,
changes that wait are said where you are, and the six walks were done again on the live site without an open A or B
problem, except the parts named under *Still open*.

## What I found

A = blocks or misleads, B = annoys, C = polish. "Seen" = I saw it happen in this round.

### A

| # | What I expect | What happens |
|---|---|---|
| A1 | Tapping *Done* twice by accident finishes one task | The second tap lands on *5 min break*, which has just appeared there: a break starts |
| A2 | Tapping *Add* twice adds one task | The second tap goes through to the plan behind and opens "Break & recovery" |
| A3 | "Breakfast 20m" in a pasted plan is 20 minutes | Its length is thrown away: Focus shows 00:00 and counts up |
| A4 | A new user can read the tip "Your time is running" | Deep focus covers it after 4 seconds |
| A5 | A 10 min task finished after 15 seconds | The end screen says "10m logged" and "10m ahead of plan" |
| A6 | A new must-do at the end of the day goes before what is optional | It goes after Gaming, and done by jumps from 16:40 to 18:00 |
| A7 | A task added in Edit is safe and easy to find in Play | Play shows the old plan and another done by, with only a small dot on the Edit tab |
| A8 | A new user reads one language | A Japanese phone gets Japanese with new parts in English |
| A9 | Each button on the page can be tapped | At 360px the date button lies under the Focus tab |

### B

| # | What I expect | What happens |
|---|---|---|
| B1 | One main button when the time is up | *Stop*, *Done* and *Task complete* together, two of them red; "next" is cut off below them |
| B2 | See my plan in Edit | 374px of header before the first task; with the unsaved bar open at 360x640 almost no plan |
| B3 | One clear way to add | Play's list has *+ Now*, *+ add*, *+ Add*, *+ pick* and a text field |
| B4 | Add starts with typing and what I did lately | Trackers and day states come first, the sheet is over 6000px long |
| B5 | Add with the keyboard open | At 360x640 *Add to today* is under the keyboard; only Enter works |
| B6 | Undo a set I ended by mistake | *Set done* has no Undo, a finished task has |
| B7 | "Time's up" while I edit | The message covers the task itself, on top of the unsaved bar |
| B8 | Read a task's name in Edit | Scissors lie over long names; short finished tasks in Day cut the name for the time range |
| B9 | Hit what I aim at | Scissors 26px, undo 24px, times 14–16px high, names 13–22px high, day arrows 32px wide, *+ add* 36px high |
| B10 | Read small text | Much of it is 9 to 11px |
| B11 | −5 and +5 look like buttons | Dim red on dark red, as if switched off (task sheet, break sheet) |
| B12 | Tabs near my thumb | They are at the top |
| B13 | The app opens fast | One script of 1.27 MB (446 KB compressed) |
| B14 | A timer left running overnight | "+491:06" fills the whole width in minutes |
| B15 | "Saved" doesn't hide things | The message lies over the banner, and *Start my day* adds one more row above the plan |
| B16 | The date and *Back to today* can be read | Both are cut on tomorrow, as soon as *AI* shows too |

### C

| # | What I expect | What happens |
|---|---|---|
| C1 | One style of title | "// history", "// stats & history", "// Settings", "Look" |
| C2 | One name for one thing | *Review and save*, then *Put it on today* |
| C3 | "done/" stays below the last task | It lay over it once, right after switching to Day on a PC |
| C4 | The end screen has one next step | *+ Add another task*, *edit plan*, *+ Now*, *Log* and *Today* |

### What was already good

First setup, Focus while a timer runs, History, reopening in the middle of a timer, the question after midnight and the
fresh start next morning, moving a task by holding it, clearing a day, half swipes (nothing happens), slanted scrolling,
20 tasks. No script errors and no sideways scrolling on any screen.

## What was done

| # | Now |
|---|---|
| A1, A2 | The second half of a double tap does nothing when the first half put something else there (whole app) |
| A3 | "Breakfast 20m" keeps its 20 minutes, also with "min", "h" and times beside it |
| A4 | Deep focus waits while a tip, message or question is showing, and starts its 4 seconds after that |
| A5 | The end screen shows the time that really ran |
| A6 | A new must-do goes before the optional tasks at the end, in Edit and in Play |
| A7 | Play says "not saved yet" with *See it* and *Save* |
| A8 | New users start in English. A language somebody chose stays |
| A9 | The date button and the Focus and List tabs have their own places at 360px |
| B1 | One wide main button: *Done* or *Set done*. *+5 min* and *5 min break* are smaller, below it |
| B2 | The first task is about 210px from the top (it was 374px). The bar for changes is one line and three buttons |
| B3, B4 | One *+ Add* per screen. Typing and recent activities first, the rest folded |
| B5 | With the keyboard open the main button of the sheet stays above it |
| B6 | *Set done* has an Undo |
| B7, B15 | The bar "Time's up" is docked on the tabs. Messages always come right above it. *Start my day* is in the line that says where you are |
| B8 | No scissors over names on a phone (*Remove* is at the top of the task). Short finished tasks show name and start |
| B9, B10 | Tap areas of 44px or a larger invisible area, text of 12px or more (hour marks 11px) |
| B11 | −5 and +5 look like buttons |
| B12 | The tabs are at the bottom |
| B13 | First script 364 KB instead of 438 KB compressed. Stats and the Japanese and German texts load on their own |
| B14 | "+8h25m" |
| B16 | The date is never cut; *Back to today* is in the line below it |
| C1, C2 | History, Stats and Settings have the word of their tab as title. *Done*, *Set done*, *Save*, *+ Add* are the same everywhere |
| C4 | The end of the day is one line, with + Add and Log below |

### Found while checking again, and fixed

- **A task let go over a bar at the bottom went back**, although it said "moves here": the place to cancel a move was
  hidden under the bars. The bars step aside now, and that place is in the middle.
- Clearing the plan brought the trophy "Every must-do done". It only comes for finishing a task now.
- The "/" in the logo changed the colour of the app when a thumb touched it. It only does so with a mouse.
- Log and the question after midnight cut the timer or its button at 360x640. They make room now.
- Between two sets the card said only "set 3/3". It has the name now.
- 24h opened in the middle of the night. Another view keeps the time you were looking at.
- On an empty day the switch said 24h while Activity was picked. "+ bedtime" lay over tasks in Day and 24h.

## Choices

Asked and answered: tabs at the bottom; two slim rows in Edit; *Save* in Play for changes that wait; one *+ Add* in Play.

Made without asking:

- The tabs at the bottom are only for phones. A PC keeps them on top.
- The AI button of Edit and Focus is in the ⋯ menu.
- The switch in Edit goes away while scrolling down and comes back when scrolling up, so there is more room for the plan.
- "Save this for next time" after + Add is only on a PC. On a phone it made the message two rows high, over + Add; what
  was typed comes back as a recent activity anyway.
- The end screen has no boxes with numbers any more. They are in Stats.
- Only Stats and the other languages were split off. The other parts use each other so much that splitting them would
  save little and risk more.

## Still open

- **C3, "done/" over the last task on a PC:** not seen again. Looked at every frame for the first 0.7 seconds after each
  change between Activity, Day and 24h, with 3 to 12 tasks, with no breaks and with 5 minute tasks: no overlap. The cause
  was not found.
- **Real phones:** everything here was done with real touch events in Chrome at phone sizes, with a stand-in for the
  keyboard. An iPhone, a real keyboard, vibration, notifications and the phone's own back gesture were not tried.
- **Signed-in accounts and syncing** between two devices were not tried in this round. That code was not changed.
- The links at the bottom (*privacy*, *github*) are 32px high.
