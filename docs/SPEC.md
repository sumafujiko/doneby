# doneby — spec and decisions

This is the source of truth for how doneby should behave and look. It was written at the end of the first build session (Dec 2026), in which the app went through about 20 iterations with the owner.

## 1. Core idea

- **One question:** "What time will I be done if I do everything I want to do today?" The big number at the top is the projected finish time, labelled *done by HH:MM*. If you haven't started yet, it adds *if you start now*.
- **One card at a time:** when the day is running, the *NOW* card shows the current activity, a timer and Done / Skip.
- **Skipping isn't failing:** Skip first offers a smaller version of the activity (for example "2-minute rinse" instead of "Shower"), then *later* (moves it to the end) or *drop*, with an optional reason.
- **Time moves forward:** finished items sit at the top in the order they were done. Only the most recently finished one can be unticked; trying to untick any other one shakes it. Dragging a finished card down into the plan asks "Untick …?".

## 2. Two modes (planned split)

- **Edit mode** (what exists now): build and arrange the plan. You can add, drag, change sides, resize, change lengths and breaks, change reps, and minus a rep off a finished card.
- **Play mode** (future): the live day. Some edit features will be locked there. This split hasn't been built yet; check with the owner before designing it.

## 3. Default plan for a new user

`wake up` (a fixed node at the top of the spine) → **Breakfast** → `finish` (a fixed node at the bottom).

- The wake node shows "when you're ready", then the time you actually started.
- The finish node shows the projected end time.
- Everything else comes from the **Add** sheet, which has two groups:
  - **general:** Breakfast, Shower, Meditation, Morning walk, Reading (3×25 reps), Lunch, Coffee, Dinner, Cooking & shopping, Run, Gym, Free time, Fun reading.
  - **yours:** anything the user types under "or your own". It is saved in `set.lib` for next time.

## 4. Layout and design language

**Art direction:** Nothing OS × Marathon (Bungie) × Destiny × ASCII terminal. That means blocky square shapes, square corner brackets on cards, the dot-matrix font **Doto** for big numbers, **Space Mono** for labels, `// section` headers, a red accent by default, and no rounded corners.

**Centre spine ("skill tree"):**
- Cards alternate left and right of a dotted vertical spine. The user drags a card across the spine to change its side, and the side is saved per item.
- On a phone (under 720px) it becomes a single column with the spine on the left.
- Each card has a diamond node on the spine. The dot-gradient fade inside a card always grows *from the spine side*, so it is mirrored on left-hand cards.

**Card sizes:**
- **small** cards are dashed, inset and lighter.
- **medium** is the default.
- **big** cards are taller and use a bigger font.

**Reps (sets):**
- Rep blocks sit under the card in rows of 3. The last row stretches to fill the width.
- Above 9 reps they collapse into one progress bar. Hovering over the bar (or tapping it on touch) splits it into numbered per-rep cubes you can tick.
- Next to the blocks are + and − buttons. On a finished card, − takes the last rep off and unticks the card, and + adds a rep and reopens it. Both only work on the most recent finished card.

**Drag:**
- Drag starts with mouse-down anywhere on the card, or a long-press on touch.
- The card follows the pointer like a pin, and a dashed tether line runs from the diamond slot on the spine to the card.
- Rep blocks and the +/− buttons fold away during the drag and open again on drop.
- To cancel, drop on the "drop here to cancel" zone at the bottom or press Esc.

**Headers:**
- The sticky top bar shows `done/by` plus the finish time once you scroll. The time changes with a split-flap (departure-board) flip of only the digits that changed.
- The `// plan` label sticks under the top bar until the plan ends.

**Number effects:**
- The big finish time "scrambles" (terminal decode) when it changes. The scramble is longer the bigger the change.
- Card start times flip quietly.
- Lengths like `4×25m` simply update. Don't add effects to less important numbers.

**Timer:** a HUD dial with a 60-minute face. Clicking the dial sets the length but **does not start** the timer; a separate button starts it.

**Footer:** `© 2026 sumafujiko · github ↗`

**Motion:**
- Settings has **smooth** (default) and **reduced**.
- A "retro stepped" motion mode was tried and **rejected** ("looks terrible"). Overall animation speed is still to be tuned at the end.

**Themes:** Red, Mono, Blue, Violet, Green, Amber, Pink, Cyan, each in light, dark or system.

**Widgets** (Settings toggles):
- **Coffee** counter: home coffee is free and cafés are user-defined with prices. It shows a count plus a € total that counts up.
- **Reading links:** quick links on the Reading card. Off by default.

**Notes for tonight** (a voice note tidied into bullets) is hidden for now and will come back later.

## 5. Data model

Storage:
- **In the Claude artifact:** the `db` capability, with documents `days/YYYY-MM-DD` and `settings/main`.
- **Outside Claude:** `localStorage`. The day is stored under a key per date, and settings under `dp-settings`.

**Day item fields:**

| Field | Meaning |
|---|---|
| `id` | unique id |
| `k` | library key, or `c` for a custom item |
| `t` | title |
| `m` | minutes |
| `w` | size: `minor`, `mid` or `major` |
| `ic` | emoji |
| `side` | `L` or `R` |
| `reps`, `repsDone`, `repLog[]` | rep count, reps done, times each rep was done |
| `status` | `todo`, `done` or `dropped` |
| `doneAt` | when it was finished |
| `early` | ticked before the day started |
| `startAt` | when it started |
| `gb` | break override (minutes) |
| `shrunk`, `orig` | swapped for the smaller version, and the original |
| `pushed` | moved to the end with *later* |
| `reason` | skip or drop reason |
| `extra` | an "or your own" item that isn't in the library |

**Day fields:**

| Field | Meaning |
|---|---|
| `items[]` | the day's items |
| `coffee[]` | coffee log: `{t, w, dr, p}` |
| `wrap` | evening note: `{raw, tidy, note}` |
| `brief` | morning brief notes |
| `gap` | default break between items, in minutes |
| `startedAt`, `plannedEnd` | when the day started, and the planned finish at that moment |

**Settings fields:**

| Field | Meaning |
|---|---|
| `day[]` | the user's default plan template (*Save today as my day*) |
| `lib[]` | the "yours" library |
| `desc{}` | per-key description overrides |
| `cafes[]`, `lastCafe` | the café list and the last café picked |
| `theme`, `scheme`, `motion` | appearance settings |
| `widgets{coffee,links}` | widget toggles |
| `libV`, `cafesV` | migration flags |

Settings also has: **Reset today to my day**, **Save today as my day**, **Try the fresh start**, and **Export** (JSON, Markdown, coffee CSV).

## 6. Owner's private integrations (artifact only, not in this repo)

- An evening Claude scheduled task reads the day, writes a journal note to his notes app, logs coffee to a Google Sheet and writes tomorrow's brief. A morning task writes a brief.
- The prompts for these tasks still use the old app name ("Daily plan") and the old mode fields, so they need updating.

## 7. Roadmap (agreed order)

1. **Finish polishing edit mode.** In progress, and the owner will stress-test it.
2. **Build B:**
   - The wake-up node replaces the *Start day* button ("ready to begin"), with an optional actual wake time and an average wake time over the days.
   - An optional `awake/by` bedtime end node that fades out, saved per day, so sleep data builds up over time.
   - The `// plan` header opens a plain list view: side by side with the tree on PC, and as a slide-in panel on a phone.
3. **Discuss play mode** and a gym-style rep display.
4. **Real app:** Vite + TypeScript, an installable PWA and GitHub Pages, built with Claude Code (the owner uses WSL). Keep the artifact as the daily driver until the new app can hand data to Claude.
5. **Later:** a personal data page (history, wake/sleep, coffee spend), sleep tracking and accounts.

## 8. Known gaps

- Touch drag and long-press haven't been verified on a real phone.
- The scheduled-task prompts are out of date (see section 6).
- There is no licence yet; that is the owner's decision.
