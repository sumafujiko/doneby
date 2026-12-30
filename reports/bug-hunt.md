# Bug Hunt — Live App (`https://sumafujiko.github.io/doneby/`)

Tested fresh profile with made-up data on phone (`390×844` touch) and desktop (`1280×800`), English and Japanese.

1. **Offline reload kills the app** — *Severity: broken · Phone / Desktop*
   - **Did**: Went offline after loading the live app and adding a task, then reloaded the page.
   - **Happened**: Browser showed an empty offline error page (no app loaded at all, no Service Worker cache despite having `manifest.webmanifest`).
   - **Should happen**: App shell should stay cached offline so reloading without signal still opens your saved day.

2. **Midnight (`00:00`) task after `23:55` jumps to the start of the day as "passed"** — *Severity: broken · Phone*
   - **Did**: Added `Late night 23:55` at `23:55`, then added `Midnight 00:00` at `00:00` in Edit List (around 19:24).
   - **Happened**: Both times were silently stripped from the task names (`Late night`, `Midnight`), and `Midnight` jumped to the top of the list above Breakfast with `00:00 has passed`, while `done by` rolled to `00:25` with no next-day cue.
   - **Should happen**: A `00:00` task added after evening tasks (or with a past-midnight bedtime) should be treated as tonight's midnight, not 19 hours ago, and times typed in the name when a clock field is already set should not vanish silently.

3. **Unspaced long task name hard-clips mid-letter into the length pill (and `view` clips under sticky header)** — *Severity: cosmetic · Phone (390px)*
   - **Did**: Added a 120-character unspaced word (`Supercalifragilistic...`) in Edit List and scrolled slightly.
   - **Happened**: The word clipped right through a letter (`Supercalifragilistic` sliced mid-`c`) against the `30m` pill with no ellipsis, while the `view` button above got half-covered by the sticky `// plan` header. ![Long word clip](bug-hunt/01-long-word-clip.png)
   - **Should happen**: Long unspaced words should truncate cleanly with `…` (`overflow-wrap: anywhere` or `text-overflow: ellipsis`) without touching the length pill, and `view` should stay clear of the sticky header.

4. **Task editor sheet on phone has no visible Close or Save button at the top** — *Severity: annoying · Phone (390px)*
   - **Did**: Tapped a task name in Edit List to open its editor sheet (`Midnight`).
   - **Happened**: The sheet filled the entire `390×844` viewport (`Mark as done`, `Move up/down`, `Remove`, `NAME`, `STARTS`, `LENGTH`) with no `×` close button or `Done` button visible anywhere on screen.
   - **Should happen**: Keep a sticky header with `×` / `Done` at the top of the task editor sheet so closing it is obvious on phones.

5. **Tapping `+ Add` with empty or spaces-only task name fails silently** — *Severity: annoying · Phone*
   - **Did**: Typed `"   "` (spaces only) in Edit List's `Task name` box and tapped `+ Add`.
   - **Happened**: Nothing happened — no hint message, no validation outline, and focus did not return to the text box.
   - **Should happen**: Focus the `Task name` field and show a one-line prompt (`Type a task name first`).

6. **Browser / Android Back button exits the app after backing out of a Settings section** — *Severity: annoying · Phone (390px)*
   - **Did**: Navigated `Edit → Play → Settings → Look`, then pressed Back twice.
   - **Happened**: First Back returned from `Look` to the `Settings` list, but the second Back left the app completely (`about:blank`) instead of returning to `Play`.
   - **Should happen**: Stepping back from a top-level tab should return to the previous tab (or Play) before exiting the app.

7. **Entering a task length over 1440 min (24h) silently snaps back to the old length** — *Severity: annoying · Phone / Desktop*
   - **Did**: Opened a 15-minute task in Edit List's editor and typed `1600` into the minutes field (`#pleM`, `max="1440"`).
   - **Happened**: The input silently reverted to `15` with no message explaining the 24-hour limit.
   - **Should happen**: Clamp to `1440` (or show a clear inline limit hint `Max 24h (1440 min)`).

8. **30 tasks pushing finish time into tomorrow show `done by 13:11` with no "tomorrow / +1d" label** — *Severity: annoying · Phone / Desktop*
   - **Did**: Added 30 × 30m tasks in the evening (19:26) so total duration reached 15h 15m and rolled past midnight into the next afternoon.
   - **Happened**: Both the top bar (`done/by 13:11`) and the Play Focus hero (`13:11` outlined, `done by 12:03 if you start now`) displayed an afternoon time with zero `+1d` or `tomorrow` indicator.
   - **Should happen**: Show `tomorrow` or `+1d` whenever the projected finish crosses midnight.

9. **Pasting messy AI text silently drops invalid-time lines and turns `-5:00` into `05:00`** — *Severity: broken · Phone / Desktop*
   - **Did**: Pasted `25:00 Weird hour 30m`, `12:75 Bad mins 20m`, `-5:00 Negative 15m`, `00:00 Midnight 0m`, and `Just a line without time or length` into **Paste my plan**.
   - **Happened**: The `25:00` and `12:75` lines vanished with zero warning (`3 tasks to do`), `-5:00` was accepted as `05:00` (`! 05:00`), and `0m` stayed inside the title (`Midnight 0m`). ![Odd times paste](bug-hunt/02-odd-times-paste.png)
   - **Should happen**: Flag skipped/invalid lines explicitly in the preview and reject negative clock times like `-5:00`.

10. **Pasting doneby's own compact JSON shape (`{"doneby":1,"items":[{"t":"..."}]}`) rejects every task as "has no name"** — *Severity: annoying · Phone / Desktop*
    - **Did**: Pasted `{"doneby":1,"items":[{"t":"Morning tea","m":15},{"t":"Walk dog","m":30}]}` into **Paste my plan**.
    - **Happened**: Import failed with `Task 1 has no name, so it was left out` / `Task 2 has no name` because the importer expects `"name"` or `"title"` rather than internal `"t"`, without saying which field name it wants.
    - **Should happen**: Accept `"t"` as an alias for `"name"` (or show a clearer message when JSON keys don't match).

11. **Notification switch in Play `⋯ more` silently stays Off when permission isn't granted** — *Severity: annoying · Phone / Desktop*
    - **Did**: Opened Play Focus `⋯ more` and tapped `Notification · Off` when browser notification permission was `default`/blocked.
    - **Happened**: The button stayed `Notification · Off` (`aria-pressed="false"`) with zero toast or message explaining why notifications didn't turn on.
    - **Should happen**: Show a one-line message explaining that notifications are blocked or need browser permission.

12. **Top-right Collection icon button (`#collectionBtn`) has no `aria-label` or visible label** — *Severity: annoying · Phone / Desktop*
    - **Did**: Inspected the top header bar on phone and desktop (`#collectionBtn` diamond icon next to XP bars and avatar).
    - **Happened**: Unlike `#xpHud` and `#menuBtn`, `#collectionBtn` has `aria-label="null"` and no tooltip, leaving screen readers and sighted users guessing what the diamond icon opens.
    - **Should happen**: Add a localized `aria-label` and `title` (`Collection` / `コレクション`).

13. **Sticky `// plan` header overflows internally on both 390px and 1280px, and card `Steady`/`定番` badges truncate on desktop** — *Severity: cosmetic · Phone (390px) & Desktop (1280px)*
    - **Did**: Viewed Edit Tree, Edit List, and Play List in English and Japanese at `390px` and `1280px`.
    - **Happened**: `.planSec .sh` had `scrollWidth > clientWidth` (`374/358px` on phone, `1212/1144px` on desktop) clipping the task summary, and on desktop Edit Tree the `Steady` (`51/43px`) and `定番` (`35/27px`) badges clipped inside cards.
    - **Should happen**: Allow `.sh` and badge labels enough breathing room (or responsive hiding) so text never clips.

14. **Inventory Week view highlights 100%-done days in solid inverted contrast, looking more "selected" than the actual selected day** — *Severity: annoying · Phone (390px) & Desktop (1280px)*
    - **Did**: Opened Inventory (Week view) with `Mon 28` 2/2 done and `Wed 30` (today) selected (`1/3 done`).
    - **Happened**: `Mon 28` rendered as a huge solid-white column in dark mode (solid-black in light mode), overpowering the thin red outline on the actually selected `Wed 30` shown in the right-hand preview. ![Inventory week highlight](bug-hunt/03-inventory-week-highlight.png)
    - **Should happen**: Reserve full high-contrast fill for the selected day and use a subtler completion fill or badge for 100%-done days.

15. **Locked colour and background swatches in Settings → Look show bare numbers (`11`, `13`, `19`) with no lock/LV cue, and True Black is invisible in dark mode** — *Severity: cosmetic · Phone (390px) & Desktop*
    - **Did**: Opened Settings → Look in English (light) and Japanese (dark).
    - **Happened**: Locked tiles show only a bare corner number (`11`, `14`, `13`, `19`) with no lock icon or `LV`, and in dark mode the True Black background swatch blends completely into the black background as an empty rectangle.
    - **Should happen**: Prefix locked numbers with `LV` or a small lock pixel icon, and give True Black a subtle inner border/label so it reads clearly in dark mode.

16. **Pasting a clean 2-line or 3-line plain-text schedule is rejected as "This isn't a plan yet"** — *Severity: annoying · Phone / Desktop*
    - **Did**: Pasted `10:00 Morning tea 15m` / `11:00 Garden 40m` and a 3-line schedule (`09:00 Morning tea 15m`, `10:00 Water plants 20m`, `11:00 Call friend 15m`) into **Paste my plan**.
    - **Happened**: Both were rejected with `This isn’t a plan yet. In your AI, tap Copy on the plan card, then paste it here.` (even though a 5-line messy list parsed earlier).
    - **Should happen**: Accept plain `HH:MM Task Xm` schedules even when there are only 2 or 3 tasks.

17. **Invalid wake-up or bedtime input in Settings → Day silently clears the field** — *Severity: annoying · Phone / Desktop*
    - **Did**: Typed `99:99` into `usual wake-up` (`#sWake`) and `not-a-time` into `usual bedtime` (`#sBed`).
    - **Happened**: Both values silently cleared to blank with zero hint or error message.
    - **Should happen**: Keep the previous valid time and show a short format hint (e.g. `Use 24h time like 07:30`).

18. **Inventory Week view opens future dates as history with empty JSON/CSV export actions** — *Severity: annoying · Phone (390px)*
    - **Did**: Tapped tomorrow (`Thu 31`) in Inventory's Week view, then tapped `Raw records & export`.
    - **Happened**: Opened a `Thu, 31 Dec · Nothing recorded` history screen and a raw-records screen offering `Export day (.json)` and `Export CSV` on `{ "date": "2026-12-31", "events": [] }`.
    - **Should happen**: Disable future dates in History/Inventory (or route them directly to Edit instead of showing empty history exports).

19. **An open Paste bottom sheet stays pinned over the screen if navigation changes underneath** — *Severity: annoying · Phone (390px)*
    - **Did**: Opened **Paste my plan** from Settings → Plans & AI and navigated to Settings → Look.
    - **Happened**: The Paste sheet remained open and overlaid on top of Settings → Look (blurred behind it).
    - **Should happen**: Dismiss any open sheet automatically whenever the active screen or Settings section changes.

20. **Locked-swatch toast (`Opens at level 11`) stays stuck across opening Themes and Collection sheets** — *Severity: cosmetic · Phone (390px)*
    - **Did**: Tapped a locked swatch in Settings → Look, then opened **Themes** and **Collection**.
    - **Happened**: `Opens at level 11` remained visible over the bottom of both sheets, covering the `app accent colour` swatches in Themes and the `Deep Whale` icon in Collection.
    - **Should happen**: Clear active toast notes when opening or switching modal sheets.

---

## Grouped by Severity

### Broken (3)
- **#1** Offline reload kills the app (no Service Worker / offline shell cache).
- **#2** Midnight (`00:00`) task after `23:55` jumps to the start of the day as "passed" and strips times from names.
- **#9** Pasting messy AI text silently drops invalid-time lines (`25:00`, `12:75`) and turns `-5:00` into `05:00`.

### Annoying (13)
- **#4** Task editor sheet on phone has no visible Close/Save button at the top.
- **#5** Tapping `+ Add` with empty/whitespace task name fails silently.
- **#6** Browser/Android Back exits the app after backing out of a Settings sub-section.
- **#7** Typing a task length >1440 min silently snaps back to the old length.
- **#8** 30 tasks pushing finish into tomorrow show `done by 13:11` with no `tomorrow` / `+1d` cue.
- **#10** Pasting doneby's own compact JSON (`"t"` key) rejects every task as "has no name".
- **#11** Notification switch silently stays Off when browser permission isn't granted.
- **#12** Top-right Collection button (`#collectionBtn`) has no `aria-label` or tooltip.
- **#14** Inventory Week view highlights 100%-done days in solid inverted fill, overpowering the selected day.
- **#16** Pasting a clean 2-line or 3-line plain schedule is rejected as "This isn't a plan yet".
- **#17** Invalid wake-up/bedtime in Settings → Day silently clears the field.
- **#18** Inventory Week view opens future dates as history with empty JSON/CSV export actions.
- **#19** Open Paste sheet stays pinned over the screen if navigation changes underneath.

### Cosmetic (4)
- **#3** Unspaced long task name hard-clips mid-letter into the length pill, and `view` clips behind sticky header.
- **#13** Sticky `// plan` header overflows internally on 390px and 1280px; desktop `Steady`/`定番` badges truncate.
- **#15** Locked swatches show bare corner numbers (`11`, `13`, `19`) with no lock/LV cue, and True Black disappears in dark mode.
- **#20** Locked-swatch toast (`Opens at level 11`) lingers across opening Themes and Collection sheets.
