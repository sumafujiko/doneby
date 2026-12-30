# Real time, plan cards, play as the Pomodoro

30 December 2026, branch `claude/real-time`, merged into `main`. For the other agent and the owner.

## Done

1. **History record** (`src/core/events.ts`, `src/core/record.ts`, `docs/DATA.md`): permanent events in IndexedDB,
   `addEvent`, `listEvents`, `mergeEvents`, `onEvent`, `sessionsFrom`, plus `eventsNow`, `gapsOf`. In the full backup
   and restore. A failed save shows a warning.
2. **True time.** A task's time is what was played. The reported case, played in the app (shower 25, wait 40, reading 175 min):
   shower 25, reading 175 marked for a check, break 5, sidetracked 35. Ticked without play: no time. Old days open
   unchanged and never feed averages.
3. **Three kinds of time**: `clock`, `open`, `fill` on tasks, activities and in the file (`src/core/kind.ts`). Learning
   from the last five trusted times (`src/core/learn.ts`), one quiet line, one nudge at twice the usual.
4. **Several done-bys**: `Day.blocks`. The big number is when the must-dos are done, the others get a small line.
5. **Handover**: the plan card (`src/core/card.ts`, reads and writes), a new conversation (`PLAN_RULES`), three big
   steps, one-tap paste with friendly fallbacks, a preview trimmed with one tap per change. The prompt sends learned
   lengths and recently skipped activities. SCHEMA.md, the JSON schema, FOR-AGENTS.md, llms.txt and an example are
   updated.
6. **Play is the Pomodoro**: clock tasks over one focus round break by themselves, and the breaks count in the finish
   time. "Pomodoro for this task" is gone. One timer at a time. The timer without a plan stays.
7. **When it ran over**: Forgot to stop / Really took that long / Did other things too. Ignored means unsure.
8. **Fuzzy done-by**: outlined digits with a ± range while open tasks remain, solid after that.

## Checked

- Unit tests, build, `format:check` and `check:examples`, also in a clean copy with `npm ci`, as the deploy does.
- In the browser at 390 px and 1280 px, light and dark: empty day, first setup, paste, preview, play, rounds, learning,
  overrun, list with parts of the day. In English and Japanese; the German card was imported too.
- Four rambles (workday, free day, late start, dinner plus gaming), as cards imported in `tests/handover.test.ts`.

## Not done, or not checked

- **No real AI has run the conversation yet.** I wrote the four cards myself, following the rules. Try the instructions
  once each in ChatGPT, Claude and Gemini.
- Reading the clipboard was tested with a stand-in, and refusal with the real thing. Not tried on a real phone. Safari
  shows its own small Paste button first.
- The German screens were not looked at one by one.
- **For the Stats owner:** the day view in `stats.ts` still shows planned lengths (shower 10m where it took 25), and
  counts an extra ("Tea") as 1m. `core/stats.ts` uses the planned length when `actualMinutes` is missing, which is
  now the normal case for a task ticked without play. Use `sessionsFrom`, and leave items with `parent` out of totals.
- Settings still says "Copy a planning prompt"; everywhere else it is "Copy the instructions".

## Choices

- Events come from comparing what is saved, so no button can forget to write one.
- "Well past its length" is at least 5 minutes and 1.4 times over.
- Learned lengths are used when a task is added, not for tasks already on a day.
- Tasks with sets: you tap when a set is done, then the break starts by itself. Clock tasks without sets pause
  themselves. After a break you tap Start.
- A gap-filler with a loose task after it keeps its own length, since nobody knows when that task starts. With nothing
  after it, it runs to bed, or is open-ended if no bedtime is set.
- Extras are done tasks inside the other one, without a time of their own.
- A card line with no length becomes an open task. Words the app can't read stay as a note, marked "please check".
- A fixed task absorbs earlier uncertainty: if there is time enough before the dentist, the number is solid.
- With parts of the day, every must-do counts in the big number, a fixed one later in the day too.
- JSON is tried first when pasting, then the card.
