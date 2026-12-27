# UX audit

Written blind: `docs/OWNER_CHECK.md` had not been opened. Checked in Chrome at 390 px (touch) and 1280 px (mouse), light and
dark, in every scale, mode and empty state, plus the first run, all sheets, and past and future days. Not checked: a real
phone, Safari, Japanese or German text.

Severity: **A** = stops or misleads a new person. **B** = confusing or looks broken. **C** = polish.

## A: stops or misleads

| # | What a person expects | What happens |
|---|---|---|
| A1 | "Edit mode" edits the day I'm looking at. | Today disappears and an empty "undated plan" opens. Today's tasks can't be reordered or retimed on the tree, though setup has just taught exactly that. |
| A2 | Tapping a task opens it. | Nothing happens, except on its name (about 66 × 30 px). On a phone the middle of the card is "+ tag", so a tap opens a tag field instead. In Play nothing opens at all. |
| A3 | I can type a wake-up or bed time. | The browser's own time picker opens on top and swallows the keys; 11:30 + Enter is not saved. |
| A4 | The timeline is in time order. | Play, Day and 24h scales: once a task is done, "now 10:20" sits above "wake up 09:00". The finished task is gone, even at the top of the page. |
| A5 | A past day says it is past. | Its card says "TOMORROW · Tue, 15 Dec · 1 planned · finishes 10:40", and the banner says "EDIT MODE", though a past day can't be edited there. |
| A6 | I can tap a day in the calendar and plan it. | An empty day only says "Nothing planned for this date yet", with no button. Scrolling is the only way to an empty tomorrow. |
| A7 | On a phone I can read "now". | In an empty stretch of the day the left half of the "now" label is off the screen. |
| A8 | When I open the app I see what to do next. | It opens scrolled past the big "done by" time and past the Start/Done buttons. |
| A9 | Backing out of adding leaves no trace. | An abandoned "+ new" card stays, takes time and moves the finish time later. |
| A10 | "Reset today" is about today. | The button is also shown on tomorrow. |
| A11 | After setup I start my day. | If the setup task is the only one, I land on "Done for today · all 1 planned task finished". |

## B: confusing or looks broken

| # | What happens |
|---|---|
| B1 | Small touch targets on a phone: + add 18 px, rep + and − 20 × 18, cut 18, resize corners 22. |
| B2 | Switching to another day also changes the scale to 24h by itself. |
| B3 | Two different "free" amounts for one day: "free 8h 25m" beside "bedtime 10h 25m free". |
| B4 | Tomorrow says so four times (top line, card, date button, banner), with two "Back to today" buttons. The new-plan page does the same with "no date" and "Apply to today". On a phone the header takes 4 rows. |
| B5 | Dragging: the card keeps showing its old time. The bottom strip cancels the move, exactly where you drag to go further down. |
| B6 | Rest screen: "Go" and "skip" look the same and the difference isn't said; "+" has no label. On desktop the buttons are scattered. |
| B7 | "Level up" covers the "Done · Undo" message. |
| B8 | "+ tag" sits in a different place on each phone card (below, beside, middle). |
| B9 | In Day scale, short left-hand cards put the name by the time, tall ones by the spine. "Shower" is cut to "Show". |
| B10 | Words nobody explained: keystone, steady, leaf, rep/set (both used), snip, tree group, "5–8 grid squares", "6 · 5h 10m", "spontaneous task", "play · before bed". |
| B11 | The wake-up mark says "tap when you're ready" even after the day is finished. |
| B12 | Phones show a keyboard hint ("ALT+↓") on the next-day strip. |
| B13 | The "activity" scale is greyed out on an empty plan, with no reason given. |
| B14 | The desktop list cuts AM/PM off its time fields where the browser uses 12-hour time, so 13:10 reads "01:10". |
| B15 | In a past day, a task that wasn't done shows an earlier time below later ones (09:10 after 12:20). |
| B16 | When the plan ends just before bed, the "done/" mark disappears. |
| B17 | The edit sheet is long; "Done" is far below the fold. |

## C: polish

| # | What happens |
|---|---|
| C1 | Ruler times collide: 24:00 with bedtime, 15:00 with done/, half-hidden times behind the break labels, two times 5 px apart. |
| C2 | Short coloured stubs beside the spine that connect to nothing. |
| C3 | Phone cards use about 75% of the width while long names wrap to three lines. |
| C4 | On desktop the spine runs through the words "Add your first activity". |
| C5 | On desktop "Cooking & shopping" runs under its icon in the Add box. |
| C6 | The finished page shows the same time twice (10:05 and 10:05). |
| C7 | Setup uses several names for skipping ("skip step", "skip onboarding"); its demo says "finish" where the app says "done/". |
| C8 | "export day" is also the name on an undated plan. |

## Ways to add, before removing the bottom button

| State | Without "+ Add something" |
|---|---|
| Empty plan (Edit) | Big + box |
| Plan with tasks (Edit, tomorrow) | Small + under each card |
| Today in Play, tasks left | **None** |
| Resting | A bare "+" |
| Day finished | "+ Add spontaneous task" |
| Empty today in Play | Its card has buttons |
| Past day | List only |

So Play needs its own clear add button before the bottom one goes.

## Working well

Swipe to finish with Undo, drag to reorder, scroll position while scrolling, Escape closing every sheet, light and dark, and
no page errors in any run.

---

# Compared with the owner's notes

Added after the blind audit was committed. There was no audit on `origin/antigravity/ux-audit` (the branch does not exist).

| Owner's point | Found blind? | Why missed, and what it really is |
|---|---|---|
| Leaves inconsistent across sizes and views; too horizontal outside Activity | Partly (B9, C3) | I noted details, not the shape. In Day and 24h a leaf is as tall as its time but keeps its full width, so short tasks become thin strips. |
| Demo tree doesn't swipe like real leaves | **No** | I only clicked the demo. It has its own swipe: a different distance, no label text, no turn over the spine. |
| Scrolling moves too fast, easy to change day by accident | Partly | I saw a fling land on another day but left it out of the table. A fling that reaches the edge keeps counting toward the next day. |
| Fuzzy pixel thing when scrolling up in Activity | **No** | I took it for part of the design. Two causes: the previous-day strip slides over the header with only its dotted edge showing, and big digits show blurred through the see-through header. |
| New activity at the time I scrolled to? | **No** | I never tapped the empty hours. Worse than asked: after the finish the label says "+ add at 20:00" and the task is not put at 20:00. |
| The tree becomes a plain timeline further along | **No** | I read it as the ruler. The trunk stops at done/ and only a dashed line goes on to bedtime. |
| Is Edit or Play obvious? | Yes (A1, B4) | |

## Second search, same kinds

| Kind | Also found | Severity |
|---|---|---|
| Labels that promise something else | "+ add at 20:00" ignores the time; "reset today" on tomorrow; "export day" on a plan | A |
| Things that move without being asked | Finished tasks unfold up to a minute after scrolling up, when the clock ticks, and push the page | A |
| Demo differs from the app | "finish" for done/, tapping completes a task there but not in the app | B |
| One gesture, several results | Scrolling up can unfold the morning and then change the day | B |
| Art that changes between views | Names swap sides on short leaves; the tag label comes and goes | B |
