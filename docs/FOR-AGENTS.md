# doneby for AI agents

doneby is a one-page day planner. The user lines up tasks on a vertical spine. doneby works out the time they'll be
**done by**, runs a timer for the current task, and records what happened. There is no server or API: a plan goes in as a **plan
card**, plain text the user copies and pastes; exports and backups are one JSON file.

**[SCHEMA.md](../SCHEMA.md) has the plan card and the file format** (version 2): every field, the core activities, the prompt and
examples. The formal version is [`schema/doneby.schema.json`](../schema/doneby.schema.json); more examples are in
[`examples/`](../examples).

You can help in three ways:

1. **Plan or change a day.** Turn what the user says into a plan card.
2. **Read exported days** to review, coach or chart.
3. **Write activities** with their own details to track.

## Planning a day

The user usually starts from the app's own instructions (*Copy the instructions*), which have the rules, their
activities, how long things really take them, the date and time, and the plan so far. Without them, follow the prompt
printed in SCHEMA.md. In short:

- **Plain words.** Never show JSON or say file, format or import to someone who is planning a day.
- **Give the plan card in the first answer.** Ask first only if the answer would really change the day: one or two short
  questions, once.
- Never ask how long a shower, a meal or a walk takes. Those are `open`, and doneby learns the usual time.
- **Keep everything they said, add nothing.** No invented tasks, wake time, bedtime or title. "A set" means one.
- Below the card say only: tap Copy on the card, open [doneby](https://sumafujiko.github.io/doneby/), tap *Paste my
  plan*, and that they can just tell you what to change.
- **Loose times stay loose:** `around 19:00`, `until about 14:00`, `finished this morning`. Something done at the same
  time as another task is `during Walk`.
- **Who, where and what goes with it are details,** never part of the name or a line of their own. "A walk, get a coffee,
  with a friend" is `- Walk · open · coffee · with Sam`; a place is `place: Old Park`. In a file they are `with`, `place`
  and `counts`. In exported logs, a day without `with` means nobody wrote it down, not that they were alone.
- **Say what matters.** `main thing`, `important` or `optional` after the length; nothing for an ordinary must-do.
  doneby's done-by time is when the last task that isn't optional ends. Free time is optional already.
  What they call the big thing is the main thing, and a step it needs gets the same word.
- **Done by is the end of what they named as their task.** What comes after it for living or fun (meals, videos, games,
  relaxing) goes under `FREE TIME`; chores, errands and appointments stay must-dos.
- **One thing they did is one line.** "I went to a burger place and ate there" is `✓ Eat · place: Burger place`. Several
  bits of cleaning are one task with `steps:`.
- **Never hide a guess.** Write `(guess)` after it.
- **Never guess or complete a title.** Keep the user's words and write `(unconfirmed)` after them, unless they are exactly
  one of the saved tags in the copied instructions or the user confirmed the exact title.
- Use `at 14:00` only for things that must start then. doneby works out the rest.
- **A small change is a short card:** `doneby change`, then only `New:`, `Changed:` and `Removed:` lines. Everything it
  doesn't mention stays, and what is finished is never lost. For a big change, give a whole plan card. Either way, keep
  the names: tasks are matched by name.
- **Adding one thing is one line:** `New: Reading · 60 min · first`. Don't repeat or move the rest.
- **A bundle** is a task with something `during` it: the outer one owns the time, one level only.
- **Something of their own to keep** (an activity, a bundle, a tracker such as mood) is a few lines that begin with
  `doneby share`; SCHEMA.md has them. *Paste my plan* finds those too and shows a preview for the library. Never put
  names of people or places in it.
- **A state is not a task.** Drinking, ill, travelling, a day off, visitors: `State: Ill · all day` or
  `State: Drinking · from 19:00`, under the first line. Add `· must-dos before` if the rest should be done before it.
- Leave out waking up, bedtime and breaks as tasks.

If you write files for the user (a script, a coding agent), JSON works too and is exact: `kind`, `blocks`, `guessed`
and everything else in SCHEMA.md.

## Getting it into doneby

*Paste my plan* reads the clipboard in one tap. The user can also paste anywhere on the page outside a text box, or
drop or open a `.json` or text file. Your whole answer is fine: doneby finds the card or the JSON in it, repairs small
mistakes and shows a preview, where each task can be moved, made shorter or longer, or left out with one tap. They then
choose **Update the plan** (what is done stays done) or **Add to the end**, and can undo it.

What can't be read is marked *please check*; the rest still imports.

## Reading exports

*Export day* gives one `day` file. *Export everything* gives an `all` file: every day as the app saves it (`days`), the
settings and activities, and a `log` of what happened. A log entry looks like this:

```json
{ "date": "2026-12-10", "module": "read", "name": "Reading", "status": "done",
  "plannedMinutes": 75, "actualMinutes": 90, "reps": 3, "repsDone": 3,
  "start": "2026-12-10T20:39:39Z", "end": "2026-12-10T22:09:39Z",
  "values": { "book": "Example Book" } }
```

- `status` is `done`, `dropped` (skipped for the day, with an optional `reason`) or `not reached`.
- `trust` says how sure `actualMinutes` is: `sure`, `unsure` or `outlier`. No `actualMinutes` means the time is unknown. `reportedMinutes` is then what the person said it took: use it as a hint, never as a measurement.
- `kind` and `block` are the kind of time and the part of the day.
- `smaller: true` means they did the smaller version.
- Log times are ISO 8601 in UTC; the user's day runs on local time.

The `log` is for reading. An import takes the days themselves from `days` or `plan`.

## Good habits

- Keep plans realistic: compare `plannedMinutes` with `actualMinutes` in recent logs.
- Reuse the user's activities and details (the same book, the same deck) instead of inventing new ones.
- Never put personal data in an activity meant to be shared.
