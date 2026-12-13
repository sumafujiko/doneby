# doneby — spec and decisions

This is the source of truth for how doneby should behave and look. It was written at the end of the first build session (Dec 2026), in which the app went through about 20 iterations with the owner.

## 1. Core idea

- **Vision (Dec 2026):** know when your day is *done by*, build your own plan out of **modules** (the leaves on the spine: reading, gym, Anki…), and **track your own data**. Modules have settings and tags (e.g. Reading → book title, 3 sets × 25 min). An agent such as Claude can talk with you about your day, write a plan file, and doneby reads it and builds the spine. Everything can be exported for a dashboard or another AI. Data stays in local files the user owns; accounts come later.
- **One question:** "What time will I be done if I do everything I want to do today?" The big number at the top is the projected finish time, labelled *done by HH:MM*. If you haven't started yet, it adds *if you start now*.
- **One card at a time:** when the day is running, the *NOW* card shows the current activity, a timer and Done / Skip.
- **Skipping isn't failing:** Skip first offers a smaller version of the activity (for example "2-minute rinse" instead of "Shower"), then *later* (moves it to the end) or *drop*, with an optional reason.
- **Time moves forward:** finished items sit at the top in the order they were done. Only the most recently finished one can be unticked; trying to untick any other one shakes it. Dragging a finished card down into the plan asks "Untick …?".

## 2. Two modes

- **Edit mode** (what exists now): build and arrange the plan. You can add, drag, change sides, resize, change lengths and breaks, change reps, and minus a rep off a finished card.
- **Play mode** (designed Dec 2026, not built yet): the live day.
  - **When:** starts with **Start now** on the wake node and ends when the last card is done. *Back to planning* (Settings) returns to edit mode.
  - **Soft lock:** reorder, resize and editing upcoming lengths are hidden. A small **edit plan** button unlocks them for a moment. Still available: Done, Skip (smaller / later / drop), extending the current timer, and adding a spontaneous card.
  - **Layout:** the NOW card grows to fill most of the first screen. The tree stays below as the timeline, with its progress bar.
  - **Gym-style reps** (cards with reps, like Reading 3×25):
    - The NOW card shows **SET 2/3** in the big Doto font, with the rep blocks underneath lighting up as you go.
    - **Set done** starts a **rest countdown** (the break length). When it ends, you tap **Go** to start the next set; it doesn't start by itself.
  - **Still open:**
    - Where a spontaneous card goes (right after the current one?).
    - How long *edit plan* stays unlocked.
    - Whether the breaks between cards should use the same rest countdown. That would also give the break nodes their "something more interesting" (see roadmap).

## 3. Default plan for a new user

`wake up` (a fixed node at the top of the spine) → **Breakfast** → `finish` (a fixed node at the bottom).

- The wake node is the start button (there is no separate *Start day* button). Before the day starts it gently pulses and says "tap when you're ready". Tapping it opens *Ready to begin?* with **Start now** and an optional **I woke up at __**. Wake time (`wokeAt`) and start time (`startedAt`) are separate, so a late start doesn't count as a late wake-up. After starting, tapping it again lets you fix the wake time.
- Under the wake node: `woke HH:MM · avg HH:MM`. The average is over the **last 7 days before today** that have a wake time, read from the days saved on this device.
- The finish node shows the projected end time.
- Below finish sits an optional, faded **`awake/by`** bedtime node (dashed diamond). Tap it to set tonight's bedtime (saved per day as `bed`; times before wake-up count as after midnight). It shows the bedtime and the free time left after you're done, or `over` in the accent colour.
- Everything else comes from the **Add** sheet, which has two groups:
  - **general:** Breakfast, Shower, Meditation, Morning walk, Reading (3×25 reps), Lunch, Coffee, Dinner, Cooking & shopping, Run, Gym, Free time, Fun reading.
  - **yours:** anything the user types under "or your own". It is saved in `set.lib` for next time.

## 4. Layout and design language

**Art direction:** Nothing OS × Marathon (Bungie) × Destiny × ASCII terminal. That means blocky square shapes, square corner brackets on cards, the dot-matrix font **Doto** for big numbers, **Space Mono** for labels, `// section` headers, a red accent by default, and no rounded corners.

**Square pixels:** dots are square pixels, never circles. This covers dot patterns, the dot field, nodes, toggles and swatches. It gives the numeric terminal/ASCII look. Keep to it in everything new.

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

**Day progress bar:** a 12px bar behind the spine, from the wake node to the finish node. It fills down to the current card and creeps through it as its minutes pass (reps count per rep), with a glowing line at the tip. Colour goes from a pale tint of the theme accent at wake-up to full accent at finish. Before the day starts it's a faint empty track.

**Headers:**
- The sticky top bar shows `done/by` plus the finish time once you scroll. The time **flaps into existence** like a departure board: each digit clacks through a couple of random digits and lands, left to right, with **no fade** (`flapIn()`). After that, changes flip only the digits that changed.
- The `// plan` label sticks under the top bar until the plan ends. It is also a button (with a `≡` icon) that opens the **list view**.

**List view:** a compact list of the plan: tick box, time (done time, `now`, or projected start), title, length. You can **tick** items (same rule: only the latest finished one can be unticked; others shake). Reordering stays in the tree. Footer: woke, start, done by, bed. On screens 1200px and wider it sits beside the tree (the main column narrows to fit) and stays open across reloads (`set.listOpen`); on narrower screens it slides in from the right over a scrim. Close with ×, Esc, or the scrim.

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
| `wokeAt` | when you actually woke up (optional, set from the wake node) |
| `bed` | tonight's bedtime for the `awake/by` node (optional) |

**Settings fields:**

| Field | Meaning |
|---|---|
| `day[]` | the user's default plan template (*Save today as my day*) |
| `lib[]` | the "yours" library |
| `desc{}` | per-key description overrides |
| `cafes[]`, `lastCafe` | the café list and the last café picked |
| `theme`, `scheme`, `motion` | appearance settings |
| `widgets{coffee,links}` | widget toggles |
| `listOpen` | list view left open on a wide screen |
| `libV`, `cafesV` | migration flags |

Settings also has: **Reset today to my day**, **Save today as my day**, **Try the fresh start**, and **Export** (JSON, Markdown, coffee CSV).

## 6. Owner's private integrations (artifact only, not in this repo)

- An evening Claude scheduled task reads the day, writes a journal note to his notes app, logs coffee to a Google Sheet and writes tomorrow's brief. A morning task writes a brief.
- The prompts for these tasks still use the old app name ("Daily plan") and the old mode fields, so they need updating.

## 7. Roadmap (agreed order)

Done: edit mode polish, Build B (wake node, 7-day wake average, `awake/by`, list view, day progress bar, flap-in top bar time; ported to the private artifact), design fixes, the start of the Vite + TypeScript move.

- **A. UI fixes:** done (Dec 2026).
  - The 10+ rep bar lines up with its + / −.
  - Drag dots slide across the spine.
  - The list view is a full-height right panel, like an artifact pane, with edit actions (move up/down, remove with undo, tap to edit, + Add).
- **B. Finish the Vite move, step 2:** a storage adapter (`core/store.ts`) and the UI split into `src/ui/`.
- **C. The doneby file format:** done (Dec 2026). `src/core/format.ts`, `schema/`, `examples/`, `docs/FOR-AGENTS.md`, `public/llms.txt`.
  - Import: paste, open or drop a file, see a preview with the finish time, then replace today or add to the end.
  - Export: copy today for an AI, export today, export everything, and copy a planning prompt.
  - Cards carry `values` for module fields (e.g. the book), editable in the card's edit sheet. *Save as a module* stores user modules in settings (`mods`).
  - The original plan for this phase: one versioned JSON format (`"doneby": 1`) with a JSON Schema in the repo. Three parts:
  - **modules:** leaf definitions with typed fields and tags, and what they track.
  - **plan:** a day.
  - **log:** what actually happened.
  - Built on top of it: import (paste/drop/open, with a preview, replace or append), export (JSON plus the Markdown summary for AIs), and an agent guide with example files.
- **E. Mobile, part 1:** the installable web app (PWA) is done (Dec 2026).

**Finish the product first, port it last.** "Finished" means:
- a plan you can produce, export and import
- stats shown as graphs
- everything works
- one consistent design language

Next, in order:
- **F. Square pixels:** every round dot and node becomes a square pixel. See the design rule below.
- **G. Structure:**
  - feature folders under `src/features/`, each with its own code and CSS
  - the UI in TypeScript
  - readable formatting (Prettier)
  - the blocky overrides folded into one style layer with design tokens
- **H. Module editor and rarity theme (done):** Settings → Edit modules. Change length, reps, size, the note, the smaller version, the details to track and the links; reset a built-in or delete your own; export or import modules. Editing a module changes new cards, not the ones already on today. Size shows as one to three square pips; big cards get accent corner brackets.
- **I. Stats dashboard (done):** the bar-chart button in the top bar. 7 / 30 / 90 days or all: time spent, cards done, skipped, done-by vs plan; time per day; time by module; time by detail (the book, the deck); finished vs planned per day; a table of the same numbers; export the range as a doneby file. Time = measured time when timed, else planned time once done.
- **J. Play mode** (designed, see section 2).
- **K. Break nodes.** The `5 min` chips are plain today; ideas not decided yet.
- **L. A single-file build** for the Claude artifact.
- **M. The tree** (Dec 2026 brief): rep and clock fixes (phase 1 done), easier drag, the spine as an original pixel-art trunk with leaves, "create your own" in Add, themes with an original rarity system, then play mode. Plan, decisions and open questions: `docs/TREE.md`.
- **Then port:** the PC app (Tauri, a Rust app showing the same UI), then the store mobile apps (Tauri mobile), then accounts and sync.
  - The PC app gets a data folder `Documents\doneby\`, an inbox folder that agents can drop plan files into, timer notifications and a tray icon.

**Porting rules, so the port stays cheap:**
- All data goes through `core/store.ts`.
- Data only crosses the app's edge (import, export, downloads) in the doneby file format.
- No browser-only API without a fallback.

## 8. Known gaps

- The planning prompt's "recent days" and *Export everything* use the days saved on this device (plus the synced db in the artifact). There is no cross-device sync on the web yet.
- No in-app editor yet for a module's fields beyond "add a detail" on a card and *Save as a module*. The full mod editor is later.

- Touch drag and long-press haven't been verified on a real phone.
- The scheduled-task prompts are out of date (see section 6).
- There is no licence yet; that is the owner's decision.
- The 7-day wake average only reads days saved in this browser's `localStorage`. In the artifact, days synced from another device through `db` aren't counted unless they were also opened here.
