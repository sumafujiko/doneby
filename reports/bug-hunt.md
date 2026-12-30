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
