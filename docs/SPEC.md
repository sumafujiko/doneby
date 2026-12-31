# doneby — spec and decisions

This is the source of truth for how doneby should behave and look. It was written at the end of the first build session (Dec 2026), in which the app went through about 20 iterations with the owner.

## 1. Core idea

- **Vision (Dec 2026):** know when your day is *done by*, build your own plan out of **modules** (the leaves on the spine: reading, gym, Anki…), and **track your own data**. Modules have settings and tags (e.g. Reading → book title, 3 sets × 25 min). An agent such as Claude can talk with you about your day, write a plan file, and doneby reads it and builds the spine. Everything can be exported for a dashboard or another AI. Data stays in local files the user owns; accounts come later.
- **One question:** "What time will I be done if I do everything I want to do today?" The big number at the top is the projected finish time, labelled *done by HH:MM*. If you haven't started yet, it adds *if you start now*. When an edit changes it (reps, lengths, breaks), it changes digit by digit like a split-flap board, the same way the plan's times do.
- **One card at a time:** when the day is running, the *NOW* card shows the current activity, a timer and Done / Skip.
- **Skipping isn't failing:** Skip first offers a smaller version of the activity (for example "2-minute rinse" instead of "Shower"), then *later* (moves it to the end) or *drop*, with an optional reason.
- **Time moves forward:** finished items sit at the top in the order they were done. In Play only the most recently finished one can be unticked (any other one shakes); in Edit any finished one can be unticked or removed, with Undo, as part of the draft. Dragging a finished card down into the plan asks "Untick …?".

## 2. Two modes

- **Edit is a draft of today** (`core/editDraft.ts`, `S.edit`, `features/edit/`). Nothing done in Edit changes the live day until it is confirmed. Edit shows its own copy of today (`D()` gives it there; `liveDay()` is always the real one), kept with its undo steps in `dp-edit` on this device, so it survives closing the app; it is never synced. A bar says how many changes wait and the done-by time before and after, with *Undo*, *Discard* and *Review and save*; the EDIT tab carries a mark. **Review and save** is one sheet, like a commit: added green, removed red (in its place), changed and moved marked, as a list and on the tree, with the old and new done-by time. *Put it on today* merges the changes into the day as it is by then (`mergeEdit`, three-way): ticks, sets, timers, times, coffee and tasks added in Play meanwhile always stay, a finished task can't be lost, and a task that had begun stays as skipped. The save can be undone; the changes then wait again. Changes left from an earlier day are offered to be brought to today or thrown away. Other days and a plan without a date are not live and save as you go.
- **Edit mode**: build and arrange the plan. You can add, drag, change sides, resize, change lengths, breaks and rests, and change reps that aren't ticked yet. Ticking is not a planning action: it happens on the NOW card (sequential, the play part). The plan and the list only untick the latest finished card. A developer setting (*Tick from the plan*) brings back plan ticks for testing.
  - **Ticked reps are locked:** + / − and the edit sheet never change a ticked rep. On a finished card they shake it (untick it first); on a card part-way through, − stops at one rep left to do.
  - **Checklists:** ticking the last step finishes the task, with an Undo that opens only that step again (`tickStep` in `features/now/undoDone.ts`).
  - Once the day has begun there is no NOW card or clock in Edit: today goes on in Play, whatever is being planned.
- **Four screens (built):** Edit, Play, List, Stats, side by side, with Play as home (`features/screens`, `S.screen`, kept in memory only). Swipe between them (from anywhere, tasks included; see the table of gestures below), click the tabs, or press Q and E. The outer 24px of the screen belong to Android's back gesture, and back from another screen goes to Play. Play is today only; the day navigation is in Edit. The top bar holds the logo with the done-by time, Collection, Stats and the account, and is always on top.
- **A day goes on past midnight** until you wake up or start a new one (`core/dayroll.ts`). Until two hours before the usual wake-up (4:00 to 10:00; 5:00 without one) doneby stays on the day before, whatever is left on it; a plan that is still under way stays open longer (12 hours after the last touch). One line in Play says so, with *Start Thursday* (`features/now/newDay.ts`); in the morning, after four hours without a touch, it asks *Did you sleep?* with two answers. The choice is kept in `dp-day` on this device, and has an undo.
- **I'm awake now** (`features/now/beginDay.ts`): on a new day Play begins with *Begin your day* and one big button. It sets the wake-up (`wokeAt`) to this moment and the day follows from it (`wakeDay` in `core/ahead.ts`): the planned start goes away, times that have gone by are taken off and named, times to come stay. The toast has an undo that puts back only this. *I woke up at another time* opens the wake-up sheet, which does the same to a day that hasn't started; once it has, only the time is written down. With a plan it asks until five hours after the usual wake-up, on an empty day at any time; never on the first day, never when *Track my wake-up time* is off.
- **Plans know the time** (`core/ahead.ts`). Whatever is put on today (a pasted plan, a saved plan, a plan without a date, yesterday's changes) starts now: a task that isn't finished never stands at a time that has gone by. It loses that time and comes in its turn; one that is under way comes first with the minutes that are left. A time such as 01:30 is this night. The preview says each of these, and names every task that ends after bedtime; nothing is left out. The text for the AI says the time, to plan from there, and to tell what doesn't fit (`nowLines` in `core/prompt.ts`). After midnight *Plan with AI* and a pasted plan without a clear date ask once: *Tonight* or *Tomorrow*.
- **Play's first view:** the done-by time, what is now and what is next, big and centred. Changing the plan is one button; finished tasks are folded behind *show n earlier* in the list of Play.
- **The tree of Focus** (under it on a phone, beside it on a PC; only to look at) shows the whole day, finished tasks too. In *Activity* each task is as high as its time, between a lowest and a highest size, so it is never a stub and one long task never pushes the rest away (`core/fitTree.ts`); finished ones are smaller and closer together, and it opens with now in view. *Hours* draws the same day to the clock. The choice is kept as `Settings.focusZoom`, apart from the scale of Edit.
- **When something ends, you choose:** a task's time, a finished task or set, a focus round, a break. The NOW card, a bar at the bottom on the other screens, and the notification offer the same choices, only those that make sense right then (`src/core/ending.ts`): *Task complete*, *+10 min*, *Start next*, *5 min break*. After a finished task *Start next* is the main button and the break the second; no countdown shows until a break really runs. Nothing moves on by itself, and the question is still there after a reload. Phones show about two notification buttons; tapping its text opens doneby for the rest.
- **Notification (opt-in, per device):** one quiet notification with done by, now and next, and the choices of the moment on it (`features/now/notify.ts`, `public/sw.js`). It is updated in place. A tap is written down first (`doneby-taps` in IndexedDB), so it also counts when doneby is closed; it is applied at the next open, at the time of the tap. No server: alerts can't arrive once the phone has put doneby to sleep, and the app says so.
- **Colour:** the mark in the logo steps through the accents. Play has backgrounds (`Settings.playBg`), one that follows the time of day, and *true black*, which makes the whole app black.
- **Controller:** `features/pad`. L1/R1 screens, D-pad or left stick focus, A select, B back, Y +10 min, Start settings, right stick scroll. Hints show only while it is being used.
- **Play mode** (designed Dec 2026; the lock and the switch are built, the items below are not all built): the live day.
  - **When:** starts with **Start now** on the wake node and ends when the last card is done. *Back to planning* (Settings) returns to edit mode.
  - **Soft lock:** reorder, resize and editing upcoming lengths are hidden. A small **edit plan** button unlocks them for a moment. Still available: Done, Skip (smaller / later / drop), extending the current timer, and adding a spontaneous card.
  - **Layout:** the NOW card grows to fill most of the first screen. The tree stays below as the timeline, with its progress bar.
  - **Changing the plan while playing** (`features/now/adjust.ts`): under the NOW card, the task going on and the next one each have more time, *Later* (one place), *Skip today* and *Optional*. **I'm behind** (`core/behind.ts`) suggests what could go: grey first (after the must-dos), then blue, purple only if that isn't enough, never gold or an appointment. It shows the new done-by time and changes nothing until accepted. Each change has an Undo.
  - **Gym-style reps** (cards with reps, like Reading 3×25):
    - The NOW card shows **SET 2/3** in the big Doto font, with the rep blocks underneath lighting up as you go.
    - **Set done** asks what next: *Start break* (a rest countdown) or the next set. Neither starts by itself, and when the rest is over you choose again.
  - **Still open:**
    - Where a spontaneous card goes (right after the current one?).
    - How long *edit plan* stays unlocked.
    - Whether the breaks between cards should use the same rest countdown. That would also give the break nodes their "something more interesting" (see roadmap).

## 3. Default plan for a new user

`wake up` (a fixed node at the top of the spine) → `finish` (a fixed node at the bottom). Every new day starts with nothing on it, the first one too: doneby never puts a task there by itself. An empty day shows **two equal choices** (`features/io/ways.ts`), the same in the first setup, in Edit and in Play: **Plan it myself** asks for the first task, **Plan with AI** opens one box to say what you want to do (`features/io/talk.ts`). Below them, quietly: *Paste my plan*, saved plans, and `or start from your saved day` if a day is saved. The launch page says in plain words that doneby is a daily planner and doesn't mention AI.

Past days can't be ticked, moved or edited on the plan itself. **Change this day** (History, the plan menu, or a task's sheet) opens the change sheet for that day: *It was done* / *Not done after all*, remove, put back, with the review on top and undo after it. A task ticked there has no time (*not timed*). Importing a file for a past day goes through the same review.

- **Wake up and bedtime** open the same sheet (`features/times`): the day as a strip from night to night, with a sun and a moon to drag, the day's tasks and now under it, and the usual times marked. Their grips hang below the strip, so a thumb never covers it; a drag goes in steps of 5 minutes. Each also has its time to type, −5 / +5, and its usual time to take with one tap. What was tapped is saved as shown; the other one says *not set yet* and is only saved once it is touched. With a keyboard the time is selected: type it, Enter saves. The same strip sets the usual day in Settings → Day; *Learn it from my days instead* goes back to what the days say.
- **Wake up** records when you woke (`wokeAt`). Before noon it starts at the time now, later at the usual one. A time later than now counts as yesterday's. It moves no task and starts nothing: play mode starts the day (`startedAt`), and `start from now` moves the tasks. On a day to come, or a plan without a date, it sets when the plan starts (`planStart`).
- A day without a bedtime of its own takes the one from Settings, else the usual one, marked `usual` on the node.
- The node shows `woke HH:MM`, or `tap to record the time`. It hides after noon on a started day, but only once the time is recorded. 
- The finish node shows the projected end time.
- A task either **flows** (it starts when the one before it ends, plus the break) or has a **fixed time** (`at`). The app never changes a fixed time by itself. Once today is running, or has no planned start, what flows never starts before now: a fixed time that went by stays where it was and the rest runs on from now. A fixed time that has passed, or that another task is still running into, says so on the leaf and in the list; tapping that on the leaf offers *Let it move* (it flows again) and *Change the time*.
- **The planning prompt gives the card at once** (`core/prompt.ts`, printed in `SCHEMA.md`): the AI answers a ramble with a **plan card** (`core/card.ts`), plain text that reads like a to-do list. It asks first only when the answer would really change the day. It keeps everything that was said and adds nothing: no wake time, bedtime, title or task of its own. Below the card it says that I can just tell it what to change. It never shows JSON and never asks how long an open task takes.
- **A small change is a short card** (`core/changeCard.ts` reads it, `core/applyChange.ts` puts it on the day): `doneby change` with only the lines that are new, changed or removed. Everything it doesn't name stays as it is, finished things are never touched, and something removed that was begun stays in the day as skipped. The preview lists only what changes, each line can be left out with one tap, and it has Undo. A line that can't be placed says so. A big change is a whole plan card.
- **The paste preview is the real tree** (`features/io/treePreview.ts`): the pasted plan drawn with the same leaves, trunk, theme, size and scale as on the plan, before anything is saved. *As a list* shows it as lines, and that is where it is trimmed. A "?" marks what the AI guessed or could not confirm.
- **One change sheet for every change to a plan** (`features/edit/change.ts`, steps in `core/planEdit.ts`): on top the same review as Edit's (added, removed, changed, old and new done-by), under it the plan to change: scissors take a leaf off, a tap opens its tools (earlier, later, shorter, longer, exact minutes, remove), hold or drag moves it, one line adds a task, *Undo* goes back one step. A pasted plan, *Change it by hand* in Play, *I'm behind* and a past day all use it. A day that hasn't started offers **Start now** straight from the preview. Nothing counts until the button; what is ticked or timed meanwhile is kept (`finalDay`), and undoing it afterwards keeps what was done since (`mergeEdit`). The quick buttons under NOW (more time, *Later*, *Skip today*, *Optional*) stay one tap with undo.
- **Loose words in a card are kept loose** (`core/card.ts`). *during Walk* puts the task inside Walk (`parent`); *around 19:00* is a soft start (`around`); *until about 14:00* gives it the time until then (`until`); *finished this morning* is done without a made-up time (`doneAbout`); *important (guess)* keeps a "?" (`prioGuess`). None of these say *please check*.
- **A task inside another one** (`core/inside.ts`) has no leaf of its own: it is a small row with its own box, under the outer task in the tree, the list and Play. It counts as one task everywhere (done/total, statistics, History) and adds no minutes. Finishing the outer task finishes it too, and Undo takes both back. If the outer task is removed or skipped, it stands on its own again.
- **+ Now** (`core/nowInsert.ts`, `features/plusnow/`): one thing on the fly in Play, with a plan or without. Picked from what is done often or typed as it is said ("read for an hour with music"). One line shows when it ends and what it does to "done by"; that line is the review, and the only change of a plan that skips the review screen. It starts now (what was under way is put aside with its time in `Item.held` and goes on from there) or comes next. Fixed times never move; a clash is named. Undo takes it out again. Something new can be saved for next time, offered once.
- **The shelf** (`core/shelf.ts`, `features/shelf/`): planning another day in Edit (and today while it is empty), under the two ways to make a plan, where the AI is first and biggest. Today's plan, the last plan before it, saved days, what is done often, bundles. A tap adds at the end; with a mouse it can be dragged between two tasks or into one, the same way as in the tree. Only what was planned comes over (`templatesOf`), never ticks, times or logged details.
- **Optional trackers** (`core/trackers.ts`): weight, coffee, other drinks, and the person's own (a number, a count or yes/no; once a day or many times). All off until switched on. What a tracker is lives in `Settings.trackers`; each value is a `tracked` event (`activity` = `tracker:<id>`, `data.value`, `data.unit`), so sync, backup and deleting cover it. Once a day the last value counts and the earlier ones stay in the record; undo is an event with `data.takes`. Coffee keeps no values of its own: it is what `core/counters.ts` counts already. The quick log (`features/trackers/quickLog.ts`, in `#quickLog`) is one small closed button under Focus; with nothing on it isn't there. Each tracker has its own chart in Stats and a CSV; weights come in from a date + weight list. Values never reach a friend card or a prompt.
- **States** (`core/states.ts`, `features/states/`): what a stretch of a day was like (drinking, ill, travelling, a day off, visitors, or their own words), with a start, a start and an end, or the whole day. Never a task: no tick, no time taken, no XP, never next, never on a friend card, never moving done-by. Each is a `state` event, so sync, backup and deleting cover it and a fix is a new event with the same id. It shows as a small dashed mark above the plan and a calm band along the spine; History, My data and a CSV list it. With *Must-dos done before it*, its start is the goal, and the head says by how much done-by runs past it. Written down from + Now, the Add sheet or ⋯; it counts at once, also from Edit. Stats puts days with it beside days without (tasks done and once-a-day numbers) from three days on each side, as a pattern, never a cause.
- **Clear day** (`features/clearDay/`, `core/clearDay.ts`): one button at the end of the day in Edit and List, also in ⋯, in a day of History and in Settings. *Clear the plan* keeps what is done, finished sets too; *Erase the whole day* goes through `core/erase.ts`, so ticks, times, coffee, trackers and states of that day leave every device and Stats. One tap, no second question, and Undo for 12 seconds. Both count at once, also from Edit, where unsaved changes to that day go with it and come back with Undo.
- **The library** (`features/library/library.ts`), opened from Settings and from the shelf: made by me (activities, bundles, trackers, templates), built in, trackers. Something is made by hand or with an AI (`makePrompt`), and shared as a few plain lines (`core/share.ts`). Those are only data: known lines, checked and limited, http(s) links only, a preview first, never replacing something of the person's own. People, places, notes and history stay out.
- **Two kinds of tasks** (`core/effort.ts`): *timed*, where the time is the effort (reading, gym, study), and *just done*, where a tick is enough (shopping, a shower). Each activity has a start; the person's choice is in `Settings.effort`, changed in the task's sheet or the activity's page. Ticking a timed task that was never timed asks once *How long was Reading?* (`features/details/howLong.ts`), with quick answers and *I don't know*; the tick is already there. The answer is `Item.reported` (minutes, 0 = doesn't know) and a `reported` event. It is never measured time: totals, averages and what the app learns leave it out, and Stats, My data and the CSV (`reported_min`) label it. A finished leaf shows a small clock with its measured time, `~30m` as told, or only ✓.
- **Who, where and what goes with a task are details** (`core/details.ts`, `core/useDetails.ts`), never part of its name: *Walk, get coffee, with Sam* is Walk, with a coffee and Sam (`core/said.ts` reads the words). `Item.with` and `Item.place` point at people and places kept like tags, with lasting ids (`Settings.tags['@who']`, `['@place']`), so a rename keeps history. `Item.linked` counts things such as a coffee; `core/counters.ts` counts each one once, when the task is done. They show as small icons and as words where the task is opened. A `finished` event always carries `with` (empty means nobody); without it, nobody was asked, and Stats says *not recorded*, never *without*. Copies from yesterday and templates leave these out. They never go on a friend card.
- **Bundles** (`core/bundle.ts`, `features/details/`): dropping something on a leaf puts it inside, whatever it is. A podcast stays a task inside (`parent`); a coffee becomes a detail. Resting on a leaf turns it into a pocket and the label says *goes inside Walk*; between leaves the gap opens and the label says *moves here · 10:05*. What the label says is what happens, with Undo. Dragging it out gives it its own time again. *+ inside* does the same without dragging. One level deep. *Save as a bundle* keeps it in `Settings.groups` (`bundle: true`) with its coffee, person and place; the Add sheet puts it back with one tap. Grouping tasks is in the list's edit menu only.
- **Look something up** (`features/stats/lookup.ts`, `core/filter.ts`): activity, with or without, what, and dates. It shows the days, how often, the time in all and on average (measured time only), and how many are not recorded.
- **A soft time** shows as `~19:00`. The task never starts before it in the plan, but it is never late and never a warning. When it comes, one bar asks once: *Start* or *Later*. A drag or a fixed time takes the softness away.
- **A guessed importance** shows as *Important?*. The first tap says it is right; the next ones change it as always.
- **Titles are never guessed.** The copied instructions carry my saved tags (labels only, no links) as confirmed titles. Any other title stays in my own words with "(unconfirmed)" after it, and the preview says *not confirmed*. The mark is shown before importing and not saved.
- **One button, three handovers** (`core/handover.ts`, texts in `core/prompt.ts`). The day decides what the AI gets, nobody is asked. *A day that hasn't begun:* the sheet first offers a few chips (up now, brush teeth, walk…), learned from what is really done first on my days; a tap puts one on the day at once, and *Plan the rest with AI* hands over a text that has them and asks what else. *Under way with nothing left:* what is finished with its times, what is running and the time now go along. *A plan to change:* the day as it is now, answered with a short change card that ends in the review. With nothing written, the AI asks one short question.
- **Plan with AI** (`features/io/talk.ts`): one main button on each screen. First *What do you want to do?* (typed or spoken, may stay empty) and *Send it to my AI* (shares on a phone, copies elsewhere; the instructions go along). Then links to the AIs and *Paste my plan*. What was typed is kept for the session, also when a phone reloads the page. Pasting reads the clipboard in one tap; if the browser refuses, a box says how to paste. In the preview each task can be moved, made shorter or longer, change its kind or be left out with one tap. An imported task with `status: "done"` and `doneAt` (or `start` and a length) lands before the rest with its real time.
- **Changing the plan with an AI** is the same sheet with another question, *What do you want to change?*. In Play it is **Update my day**, the AI button on the card and in *more*; right after an import the message offers **Change with AI** beside *Undo*; in Edit it is its own button beside the date, and the answer lands in the same draft. It copies or shares what was typed or spoken together with the day as a card, with its ticks and times (`changePrompt` in `core/prompt.ts`). The answer comes back through *Paste my plan*.
- **Edit has one view switch: Tree | List.** Everything else sits in one ⋯ menu beside the date (`head/planMenu.ts`), on phones and on a PC: how the tree looks (*Task by task*, *Hour by hour*, *Whole day*; on a phone also *Two sides* / *One side*), *Show free time*, start from now, preview, plan without a date, export, reset. Before the day has begun, **Start my day** leads to Play.
- **Adding starts with "What do you want to do?"** (`sheets/add.ts`; on a PC also the bubble under *next task*, `spine/create.ts`). Typing is enough: "Dentist 15:00" and "Call back 10 min" are understood, Enter adds. *How long?* has the usual lengths and *as long as it takes*; exact minutes and size are under *More details*. Below the box are activities to pick. A task without an icon shows no empty frame.
- **Parts of a task** (`core/parts.ts`, `features/parts.ts`): **sets**, **counter** and **details** are one row of buttons in the list's editor and in the edit sheet; one tap adds, one removes, with Undo. A task counts one way, so sets and a counter replace each other. Ticked sets stay. Sets on a small task make it medium.
- `+ add earlier` sits under Wake up.
- Every editor of a task shows this as two buttons, **follows on** and **fixed time** (`features/timing.ts`), with the time beside the second. Free time and leisure (gaming, rest) are a slim, faded band on the tree, to scale; **Show free time** (in the ⋯ menu, off by default, `spine/free.css`) brings them out. Free time between tasks shows then too, and always as a `free 2h 28m · 17:32–20:00` line in the list. On phones it is only a small grey label.
- **Honest times** (`core/honest.ts`): every time of a finished task is measured (the history record), said, worked out from what was said, guessed or unknown. What is exact shows as it is, a guess has `~`, an unknown one shows no number. A guess is never written into the record and never counted in Stats. No sets or lengths are made up: a planned task without a length gets the usual one, marked as a guess. The mark is kept with the value it is about (`Item.known`, `Day.wokeBy`), so it ends as soon as the time is changed.
- **Quick check** (`core/ask.ts`, `io/quickAsk.ts`): after a paste the preview asks only about what is unsure or missing, one question at a time, four at most, what moves the end of the day first. Answers are taps, typing is possible, and they fill in the leaf below. *I don’t know* and *Skip all* leave the mark; a tap on the finished task asks again later. A clear plan asks nothing.
- **Gestures** (one movement does one thing in one place; tried with 20 swipes from different spots on every screen):

  | Movement | Where | What it does |
  | --- | --- | --- |
  | Swipe sideways | anywhere on a screen, tasks included | the next page; inside a section, right goes back up. The page follows the finger; a flick or a third of the way is enough, less springs back |
  | Swipe sideways | a slider, a row that scrolls sideways, a field being typed in | that control only |
  | Swipe sideways | the outer 24 px | the phone's own Back |
  | Swipe up or down | anywhere | scrolls |
  | Swipe up or down | Focus on a phone, which has nothing to scroll | today's tree, and back |
  | Tap | a task's box, or Done | finishes it, with Undo |
  | Tap | a task | opens it |
  | Hold, then move | a task in Edit (tree and list) | takes it to another place, onto a leaf, or across to the other side |
  | Two fingers | the tree in Edit | the next scale |
  | Drag down | the top of a sheet | closes it |
  | Mouse: drag a leaf, its inner edge, its corners | the tree in Edit on a PC | move, turn over to the other side, length |

  A finger never resizes a leaf on a phone: a tap on it has the length.
- **Inside a section, back means up** (`features/levels.ts`, `backGesture.ts`): a right swipe, the browser's back, Escape and controller B go up one level. Every screen with places inside it registers them with `addInside`.
- **Play on a wide screen** (900px and up, `now/todayTree.css`): today's tree is the page, across its whole width. Focus floats on the left as a panel that stays in view; it has a column of its own, so it never lies on a task. Once everything is done the tree shows the whole day.
- **Today's tree in Play Focus** (`now/todayTree.ts`): on a phone, Focus is exactly one screen and doesn't scroll (`now/focusFit.css`); only a long checklist scrolls, in its own place. A finger going up opens a view-only tree of today, one going down at the top of the tree comes back. Every other way is a hard stop (`core/treeStep.ts`).
- **History** (`features/inventory/`) opens on this week, Monday to Sunday; one square is one task, filled when done, and a finished day is solid. Its controls are built once, so week, month and year never move them.
- **"Open Anki ↗"** (`core/appLinks.ts`, `features/appOpen.ts`): a task with a known app or a link has one button to it in Focus, in the Play list and in its sheet, where you can paste your own link. Order: its own link or its book's, a link in its name or note, the app its name mentions, its activity's link. Everything is an ordinary https link, which opens the app where there is one, except Anki on a phone: AnkiDroid lets a browser open only its card list, AnkiMobile its sync. If no app opens, the page offers AnkiWeb. On a computer Anki can't be opened from a page, so the button says AnkiWeb.
- **Nothing here yet** is always `emptyHTML` (`fx/empty.ts`): one small icon and a few words. **Colour tiles** show their name on hover, focus or a long press only (`sheets/swatch.ts`).
- **"Free time" is not a task** (`core/freetime.ts`). It never runs, is never late and never moves done by; the tasks flow as if it weren't there, and it lies over what they leave free (a fixed one at its own time). It has no play, swipe or focus rounds. Tapping it asks *What did you do?* (`spine/freeTime.ts`): what is picked is saved as a finished entry with its real time, so it counts in the stats, and comes off the free time that is left. Renamed, it is a task like any other. On phones it is a soft grey wash over its hours; on a PC it keeps its card.
- **Done by** (`finish()` in `core/plan.ts`) is when the last task that isn't grey ends, a fixed one in the evening too. A grey task at a fixed time after that is only named: `then Dinner 20:00`. The finish node on the tree stays at the end of everything. (Old days without priorities: fixed items after the last flowing task don't push the time back.)
- **`just this one`** beside the big time switches it to the next task alone (and back). Each task's editor says when that task alone would be done if started now.
- **`↓ start from now`** (edit mode, today, with something left to do): the unfinished tasks run on from this moment. Done tasks and fixed times stay put; fixed times that need a decision are listed right there. It can be undone.
- Below finish sits an optional, faded **`awake/by`** bedtime node (dashed diamond). Tap it to set tonight's bedtime (saved per day as `bed`; times before wake-up count as after midnight). It shows the bedtime and the free time left after you're done, or `over` in the accent colour.
- Everything else comes from the **Add** sheet, which has two groups:
  - **general:** the core activities that ship with the app (walk, shower, meal or cooking, meditation, reading, fun reading, Anki, language output, project work, job search, exercise; `CORE_IDS` in `src/core/content.ts`) and the older built-ins (breakfast, lunch, coffee, dinner, cooking & shopping, run, gym, free time).
  - **yours:** anything the user types under "or your own". It is saved in `set.lib` for next time.

## 4. Layout and design language

**Art direction:** Nothing OS × Marathon (Bungie) × Destiny × ASCII terminal. That means blocky square shapes, square corner brackets on cards, the dot-matrix font **Doto** for big numbers, **Space Mono** for labels, `// section` headers, a red accent by default, and no rounded corners.

**Square pixels:** dots are square pixels, never circles. This covers dot patterns, the dot field, nodes, toggles and swatches. It gives the numeric terminal/ASCII look. Keep to it in everything new.

**Spine visual effects (keep to these five meanings; never use two effects for one meaning):**
- **now:** solid accent/energy border and trunk energy fill (`var(--energy)` / `var(--acc)`) plus `#nowRoot`. No outer glow or second horizontal line.
- **done:** calm confirmation-green tint and border (`var(--confirm)`) on finished leaves/sets, or the single `#doneWash` pixel dither on phone past. No stacked dither + scanlines + inset stripes.
- **free time:** subtle 4px pixel hatch on free-time strips (`.freeRow`) and full-width `#freeBands` when *Show free time* is on. Filling tasks (e.g. YouTube) keep real, lighter dashed leaves instead of grey hatched bands.
- **night:** one subtle cool tint (`#nightBand`) starting at bedtime, ending strictly at the footer line, no wider than that line, and fading softly at both sides. Never above bedtime, never behind the footer, never a hard box, and absent when no bedtime is set.
- **lifted:** one soft drop shadow, reserved strictly for dragged leaves (`.row.drag` / `.row.lift`) and floating markers (`done/` sign, resize HUD, undo toast). Resting leaves have no drop shadow, pointer glow, or dot texture.

**End of the tree:** one sequence — last must-do → floating `done/` sign → free time / optional filling leaves (capped in Activity view; to scale in Hours) → bedtime (with inline `☾` and calm monochrome roots as one simple ending) → night below. When *plan ends* is within 15 minutes of bedtime (or past it), it merges into bedtime.

**Centre spine ("skill tree"):**
- Cards alternate left and right of a dotted vertical spine. The user drags a card across the spine to change its side, and the side is saved per item.
- On a phone (under 720px) it is the same tree: the spine in the middle, leaves on both sides, every style, theme, size and scale. Leaves are small there (`spine/phone-tree.css`): icon, a name of up to two lines, and the time; a tap opens the rest. **Two sides / One side** (`Settings.phoneTree`, in the ⋯ menu) puts every leaf on one side instead, with all its details.
- **24h is exactly 00:00 to 24:00 of the viewed day, to scale**, on phones and PCs, in Edit and Play: nothing is folded, finished tasks stand at their real times, and the wake-up, finish and bedtime nodes take no height (`spine/scale.ts`, `withinDay` and `dayPpm` in `core/timeline.ts`). A task over midnight is cut at 24:00; what comes after it is named in one line under the tree.
- **The tree is never seen half drawn** (`spine/still.ts`): on first load and on every switch of screen, day, scale or side it is laid out complete with nothing moving, then fades in shortly. The page is blank until then. Whoever redraws the tree calls `drawTree()` or `render()`, never `renderList()` alone.
- **Day and 24h on a phone are a calendar** (`html.phone`, `spine/phone-scale.css`, `spine/places.ts`): clean blocks with a name and a time, nothing else, as tall as their own time. Finished tasks stand at their real times. A tap opens the details, where checklist steps can be ticked too. Activity keeps sets, checklists, counters and breaks; the tools around them (+, corners, scissors, − set / + set) are in the sheet behind a tap.
- **The done filter on a phone** is one wash from the top of the tree down to NOW (`spine/washes.ts`).
- Each card has a diamond node on the spine. The dot-gradient fade inside a card always grows *from the spine side*, so it is mirrored on left-hand cards.

**Card sizes:**
- **small** cards are dashed, inset and lighter. A small card is one task: no reps.
- **medium** is the default; reps allowed (unchanged).
- **big** cards are taller and use a bigger font, and can be split into reps.
- Each size has its own width and height (wide screens, share of its side of the tree × height): small 56% × 46px, medium 74% × 70px, big 91% × 90px (big is the reference). Within its size a leaf can be fine-tuned ±10% in width and height; this is saved on the item as `dim: {w, h}` (factors 0.9–1.1; left out when 1). The ranges never overlap, and big at its widest fills its side exactly, so a leaf never reaches past the tree. What is inside a leaf follows its own width (container queries): narrow leaves use a smaller time, wrap the time line, end long names with `…`, and the narrowest hide the icon; narrow rep rows drop their clock times.
- Resize in edit mode from either outer corner, top or bottom (two equal grips), like resizing a picture: the leaf stays fixed at the spine and follows the pointer (its outer edge across, its bottom, or from the top grip its top, up and down), within its size's ±10%. Pulling past that moves it into the nearest size it may take: the leaf pops and the new size (`SMALL`, `MEDIUM`, `BIG`) flashes at its bottom right. While resizing the leaf wobbles a little, like a character picked up. On release the size and fine-tuning are saved and it springs to them. Arrow keys on the grip step the size. Never in play mode. A card with reps can't become small, and a big card with reps can't shrink, until its reps are removed (− down to none, or edit sheet: reps 0); the leaf resists past that point, the tag says why, and letting go there shows the reason. Reps are never dropped by a resize.
- Size cues: big has the red corner marks, medium short quiet corners, small none.
- Reps: at most 20 (`MAX_REPS`); + says so at the limit. − can remove the last rep of a card with nothing ticked (not Reading): it becomes a plain task.
- Under each leaf (edit mode), below its reps if it has them:
  - a small `+` floating a little below the leaf, centred on it, on a dotted stem (never on the spine): it grows a **new leaf** right after this one, inside the tree. The new leaf is a provisional shell on the side it will take (dashed accent border, a faint pixel grid, gently floating, a pixel node on the spine), marked `NEW LEAF · after …`, with the Add choices inside: size, the general and your own activities (with their details), or your own name and minutes. Choosing one turns the shell into a normal leaf, which boops out of the spine. ✕ or Esc takes the shell away; nothing is saved until a choice is made, so no empty activity is left behind. The last leaf always has the `+` (even when finished). The empty day's call to action, the wake-up sheet and the header's add button still open the Add sheet.
  - tucked under the bottom-left (under its reps, if it has them): a smaller dashed grey `+` with a faint red: adds reps on a big leaf (2 with the default rest when it has none, otherwise one more). A leaf with reps also gets a `−` beside it, shown on hover or keyboard focus: one rep fewer, down to none (back to one task); ticked reps stay. On touch, the leaf's settings (reps 0 = off) also do it.
- Header: the leaf's icon sits in a square tile, the focal point, with the title beside it. In edit mode the icon and title together are the button that opens the leaf's settings (a small pixel cog shows at the tile's corner on hover or focus); dragging from them still drags. The time area only shows times: it shifts colour slightly on hover with a note (`3 × 25 min, 5 min rest between reps · 85 min in all`), the same note is in the header button's label for keyboards and screen readers.
- The spine is pixels too: nodes are stepped pixel diamonds (not rotated squares), their pops and the landing lock move in steps, the drop slot while dragging is a pixel cube turning in frames (square, octagon, diamond), and the drag tether is an elbow of straight dashed pixels (along the spine, then across to the leaf).
- **Colours mean priority** (`Item.prio`, `core/themes.ts`): gold *Anchor* is the main thing today, purple *Keystone* is important, blue *Steady* is a must-do (the default), grey *Routine* is free or optional. Size and colour have nothing to do with each other. One tap on the colour (the label on a leaf, the square in the list) gives the next one. Tasks from before 30 December 2026 have no `prio`: they keep the colour, finish time and XP they had.
- Play mode needs a plan: with nothing on it the play button is off (dimmed), the day stays in edit mode, and the empty plan shows its first-task call to action (the wake-up sheet offers `Add your first activity` instead of Start now).
- **Add sheet:** size first, then an activity (the size applies to it). Each tile's chevron opens its details (length, reps, rest, break before).

**Reps (sets):**
- Rep blocks sit under the card, up to 3 a row; the last row's blocks share the full width (1 fills it, 2 halve it, 4 = 3 + one full-width, 5 = 3 + 2, 6 = 3 + 3). It is a 6-column grid where each block spans 6, 3 or 2 columns.
- Each block has its own progress line along the bottom (full when ticked, filling live on the current rep).
- **Reps, compact:** small rep blocks joined in rows of up to three (10+ reps: one segmented bar with `0/12`, the full width of the leaf), attached straight onto the leaf's bottom edge, with no gap, as part of the leaf. No + or − on the reps themselves (see the reps `+` and `−` under the leaf).
- **Rest between reps:** every gap between two reps is a rest: a tiny pixel chain link joining the two blocks (inside a row), or on a thin strip (between rows). Hover says `5 min rest between rep 1 and rep 2`. The leaf's length shows the total quietly: `3×25m (+ rests · 10m)`. No link after the last rep, or when the rest is 0.
- **Segmented rep bar:** 10+ reps on a leaf, and the reps on the NOW card, are one bar with a segment per rep and a thin line between; hover a segment for `rep 3 of 12 · 40%`. No rest after the last rep. The rest counts in the card's length and the finish time. Default in Settings (5 min), per card in its edit sheet; 0 = no rest.
- Above 9 reps they collapse into one progress bar.
- + and − are joined to the end of the block (side by side for one row, stacked for more). See *Ticked reps are locked* in §2.

**Drag:**
- Drag starts with mouse-down anywhere on the card, or a long-press on touch.
- The card follows the pointer like a pin, and a dashed tether line runs from the diamond slot on the spine to the card.
- **Two interactions, normal cursor (wide screens):**
  - *Side (an action, with a mouse; a finger holds the leaf and takes it across):* the part of a leaf next to the spine (its inner 30%) shows pixel chevrons on hover. Press there and flick towards the other side: a small move only leans the leaf and lights the other half; past 40px the leaf turns over by itself, a 3D half-turn hinged on the spine line (like a page), and lands on the other side with a small overshoot. The point held stays mirrored about the spine. Letting go early, or moving mostly up or down, springs it back. ← → on the grip does the same turn. While it moves sideways, white streaks of air rush past it the way it goes (more with speed; a gust as it turns): pixel streaks of 3px blocks on a 3px grid, brighter at the front, that jump along in steps and fade, the same pixel scale as the vertical drag's dust. Its reps fold up into the leaf like a closed book as the move starts, and open again where it lands (never holding the move up); a vertical drag folds them the same way. Reduced motion swaps instantly. Code: `spine/swipe.ts`.
  - *Time order:* the rest of the leaf, out to the grip on its outer edge, drags it up or down; this never changes sides. On hover pixel chevrons bob above and below the grip. Held, the leaf is picked up (a stretch and settle), the grip turns into a stream of pixels running the way it moves with only that chevron showing, the leaf stretches a little with speed and pixel dust trails behind it; it lands with a squash and a burst of pixels from its spine node.
  - Phones: hold a leaf (0.4 s) to move it; a sideways flick puts it on the other side (Edit mode) or finishes it (Play mode). Moving a finger before that scrolls the page and changes nothing. In Day and 24h a held block steps in quarters of an hour, never lands on the task before it, and gets that fixed time, with Undo (`spine/move.ts`); in Activity it changes the order. Nothing is made by dragging: a tap on an empty place opens Add for that time, or after the task that runs then (`spine/gaps.ts`). Size and length are changed in the sheet.
  - Phones: every movement on the tree takes at most 180 ms, with one easing (`spine/motion.ts`).
- The card can't be dragged above the wake-up node or below the awake/by node, and the page only auto-scrolls until those nodes are in view.
- Other cards keep their elements when one is moved: rows are updated in place (`features/spine/morph.ts`), so nothing else "refreshes".
- Rep blocks and the +/− buttons fold away during the drag and open again on drop.
- While it is dragged, the time on the leaf is the time it would get if you let go there (`startIf` in `core/plan.ts`).
- To cancel, drop on the "drop here to put it back" box in the bottom-left corner or press Esc.

**Day progress bar:** a 12px bar behind the spine, from the wake node to the finish node. It fills down to the current card and creeps through it as its minutes pass (reps count per rep), with a glowing line at the tip. Colour goes from a pale tint of the theme accent at wake-up to full accent at finish. Before the day starts it's a faint empty track.

**Headers:**
- The sticky top bar shows `done/by` plus the finish time once you scroll. The time **flaps into existence** like a departure board: each digit clacks through a couple of random digits and lands, left to right, with **no fade** (`flapIn()`). After that, changes flip only the digits that changed.
- The `// plan` label sticks under the top bar until the plan ends.

**List:** large rows. The box on the left ticks a task (or its next set); a tap on the rest opens a sheet with move, break, remove and everything that can be changed; holding a row (or pulling it with the mouse) moves it. In Play only the task finished last can be opened again; in Edit any. *View* hides times, lengths or colours.

**Number effects:**
- The big finish time "scrambles" (terminal decode) when it changes. The scramble is longer the bigger the change.
- Card start times flip quietly.
- Lengths like `4×25m` simply update. Don't add effects to less important numbers.

**Timer:** a HUD dial with a 60-minute face. Clicking the dial sets the length but **does not start** the timer; a separate button starts it.

**Pomodoro:** the button on Play opens it, with or without a plan. 25 minutes of focus, 5 of break, and a long break of 15 after 4 rounds; all four numbers are editable (`Settings.pomo`).
- It is a timer without a plan. Tasks have their own rounds: a `clock` task longer than one focus round stops after each round and offers the break set here, and those breaks count in the finish time. A task with sets uses its sets as rounds. `open` and `fill` tasks have none.
- Only one timer runs: starting one pauses the other.

**What is usual** (`core/usual.ts`, `core/learn.ts`, `features/usual.ts`) is read from the person's own days each time, nothing is saved:

- **Lengths:** the last twelve trusted times of an activity, without the shortest and the longest from five on. A task with sets is learned per set. **Wake-up and bedtime:** the middle half of the last fourteen days that have one (out of six weeks); weekends and the other days are kept apart once there are more than three of the kind.
- From **three times** on it counts as usual. Below that it is only said how many there are so far. (An `open` task still starts from the one or two times there are, as it has no length of its own.)
- It fills in what nobody said: a task added without a length (Add, the bubble under *next task*, an AI plan) and the wake-up and bedtime of a day, when Settings has none. `Item.est` marks a length that was filled in; it means nothing once `m` differs.
- It never replaces a length that was typed: picked in Add, changed in an activity, or given by a plan. There the sheet shows *usually 21 min* with a button to use it. A day that is over is never guessed.

**Kinds of time** (`Item.kind`, `core/kind.ts`): `clock` has a fixed length. `open` counts up, is never late, and learns its length from the last twelve trusted times (`core/learn.ts`). `fill` takes the time up to the next fixed task, the end of its part of the day, or bed. A task without a kind works as before.

**Parts of the day** (`Day.blocks`): each can have its own done-by. Tasks in free time start out grey, so they never move the big number. While open tasks remain the digits are outlined and show a ± range.

**Real time** (`core/events.ts`, `docs/DATA.md`): every play, pause and finish is written down. A task's time is what was played, never the gap since the last task. A `clock` task that ran well over (5 minutes and 1.4 times) asks once what happened; with no answer its time is unsure and stays out of averages.
- **Messages never cover a button** (`fx/place.ts`): Undo, short notes and XP look for the lowest place on the screen with nothing to tap under it, and move if the page changes under them.
- Nothing starts by itself: after a focus round you choose *Start break* or *+10 min*, after a break the next round or *+10 min*.
- One minute before the end of a round or break there is a chime and a notification, and at the end an alarm and a notification.
- The countdown shows in the tab title and in the top bar. It is counted from timestamps, and a worker keeps it ticking in a background tab. A round that ended while doneby was closed is caught up quietly.

**Footer:** `© 2026 sumafujiko · github ↗`

**Motion:**
- Settings has **smooth** (default) and **reduced**.
- A "retro stepped" motion mode was tried and **rejected** ("looks terrible"). Overall animation speed is still to be tuned at the end.

**Looks** (`core/looks.ts`, `themes/looks.css`): six themes, each a moving background and a still header band of its own colour. The profile icon is picked separately and never changes with a theme.
- **done/by** takes the accent colour the person picks. The other five have a palette and an accent of their own (`--acc`, `--on`): heather on moss green, blue-green on indigo, lime on blueprint blue, neon rose on violet, first blue on a rose sky. The accent chosen for done/by is kept.
- **Heat steps** (`--h1` to `--h4`): how much was done, in History and Stats. Each step is at least 1.65:1 from the one before. Today is always the accent, the picked day always a frame of ink with a gap. Not done is hollow, done is filled, a day without a plan is only a faint box.
- Task colours are the same in every theme. `tests/looks.test.ts` measures all of this; a new theme has to pass it.

**Accent colours** (done/by only): Red, Mono, Blue, Violet, Green, Amber, Pink, Cyan, each in light, dark or system.

**Things that count themselves** (`core/counters.ts`, `features/counters`):

- An activity with `words` (coffee ships with them) is counted wherever one of its words is mentioned: a task's name, note, tag, details or steps, or tonight's notes. "Walk with 2 coffees at Testbar 7€" is two coffees, with where and how much. "No coffee", "coffee beans" or "matcha latte" are not. English, Japanese and German.
- A mention is read from the text each time and never saved, so changing the text changes the count. Only a correction made by hand is saved (`Item.counted`). A task counts once it is done, a step once it is ticked.
- Nothing counts twice: a cup logged during a task that mentions one is that one, a coffee task filled in from the log is the log, and tonight's notes only add what nothing else said (what they say about tomorrow is left out).
- *counted today* on Play and Edit has a row for each one with something today or with its + kept on the day. The + logs one: a coffee asks where (`Day.coffee`, home is free, cafés have their prices), anything else counts at once (`Day.taps`). A tap on the row shows where each came from.
- **Things I count** (Settings → Plans, and My activities): add a ready one (water, tea, sweets…) with one tap, or make your own: a name, the words, what else to remember, and a line to try it on.
- The older switches `Settings.widgets` are no longer shown. `widgets.coffee` still keeps the coffee + on the day until coffee's own setting is changed. Reading's links are the links of the Reading activity, always on its card, and changed there.

**Notes for tonight** (a voice note tidied into bullets) is hidden for now and will come back later.

## 5. Data model

The field-by-field shapes live in `src/core/types.ts` (Day, Item, Settings, Timer) and the file format in `src/core/format.ts` and `schema/doneby.schema.json`. The rules that matter:

- **In the Claude artifact:** the `db` capability, with documents `days/YYYY-MM-DD` and `settings/main`. **Outside Claude:** `localStorage`. Everything goes through `src/core/store.ts`.
- Keys never change: `dp-YYYY-MM-DD` (a day), `dp-settings`, `dp-timer`, `dp-pomo` (the Pomodoro timer, not in backups). Field names and card keys (`brk`, `shower`, `read`…) never change either; new data is added beside the old.
- `wokeAt` (woke up) and `startedAt` (started the day) are separate, so a late start isn't a late wake-up.
- Reps change only through `src/core/reps.ts`. Old days that break the rep rules are repaired on load (`src/core/migrate.ts`).

Settings also has: **Clear today** (the same as *Clear day*, below), **Save today as my day**, **Try the fresh start**, and **Import and export**: a day or everything as a file that can be imported again (format: `SCHEMA.md`), Markdown, and coffee CSV. An import shows what changes first, keeps what is done, and can be undone.

## 6. Roadmap (agreed order)

Done (Dec 2026): Build B, UI fixes, the Vite + TypeScript move, the doneby file format (import, export, planning prompt), the PWA, square pixels, feature folders, the module editor with rarity pips, the stats dashboard, and phases 1–2 of the tree (`docs/TREE.md`). Details are in git history and `docs/ARCHITECTURE.md`.

The longer list of agreed future requirements (saved plans, history snapshots, universal tracking, i18n, XP, onboarding, mobile tree and so on) is in `docs/PROJECT_BRIEF.md` → *Future requirements*. None of it is being built until the desktop basics are reliable.

**Finish the product first, port it last.** "Finished" means:
- a plan you can produce, export and import
- stats shown as graphs
- everything works
- one consistent design language

Next, in order:
- **M. The tree:** the spine as an original pixel-art trunk with leaves, "create your own" in Add, themes with an original rarity system, then play mode. Plan, decisions and open questions: `docs/TREE.md`.
- **J. Play mode** (designed, see section 2).
- **K. Break nodes.** The `5 min` chips are plain today; ideas not decided yet.
- **L. ~~A single-file build for the Claude artifact~~** (retired — this repo is now the only maintained copy, run locally).
- **Then port:** the PC app (Tauri, a Rust app showing the same UI), then the store mobile apps (Tauri mobile), then accounts and sync.
  - The PC app gets a data folder `Documents\doneby\`, an inbox folder that agents can drop plan files into, timer notifications and a tray icon.

**Porting rules, so the port stays cheap:**
- All data goes through `core/store.ts`.
- Data only crosses the app's edge (import, export, downloads) in the doneby file format.
- No browser-only API without a fallback.

## 7. Accounts, friends and trophies

How it is stored and who can read what: `docs/SHARING.md`, `firestore.rules` and `tests/rules/`. Privacy page: `public/privacy.html`.

- **Accounts:** optional, with Google. A person reaches only their own data. Google names and email addresses are never stored or shown to others; people know each other by a username they pick.
- **Friends:** asked by exact username, never searched or listed. A friend sees a card with username, icon, theme, level and trophy counts, and nothing else.
- **Trophies** (`src/core/trophies.ts`): a day counts with at least 3 tasks that aren't optional, all done. Drafts and tasks taken off the day are left out. Days 1 to 3 in a row give bronze, 4 and 5 silver, 6 and 7 gold, day 7 a platinum too; then it starts again, as it does after a missed day. Never stored: always worked out from the days, so syncing can't count one twice.

## 8. Known gaps

- The planning prompt's "recent days" and *Export everything* use the days saved on this device (plus the synced db in the artifact, or your account when you are signed in).
- Touch drag and long-press haven't been verified on a real phone.
- There is no licence yet; that is the owner's decision.
- The 7-day wake average only reads days saved in this browser's `localStorage`. In the artifact, days synced from another device through `db` aren't counted unless they were also opened here.
