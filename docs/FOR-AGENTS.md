# doneby for AI agents

doneby is a one-page day planner. The user lines up tasks on a vertical spine. doneby works out the time they'll be
**done by**, runs a timer for the current task, and records what happened. There is no server or API: everything goes in
and out as one JSON file that the user pastes, opens or downloads.

**[SCHEMA.md](../SCHEMA.md) is the file format** (version 2): every field, the core activities, the prompt and
examples. The formal version is [`schema/doneby.schema.json`](../schema/doneby.schema.json); more examples are in
[`examples/`](../examples).

You can help in three ways:

1. **Plan or change a day.** Turn what the user says into a plan file.
2. **Read exported days** to review, coach or chart.
3. **Write activities** with their own details to track.

## Planning a day

The user usually starts from the app's own prompt (Settings → *Copy a planning prompt*), which has the rules, their
activities, the date and time, and the plan so far. Without it, follow the prompt printed in SCHEMA.md. In short:

- Ask about what is unclear, a few short questions at most. Guess the small things.
- **Agree before you write the file.** Say "Here's what I think your plan is", list it, ask what is already done and
  roughly when, and offer: yes / change / more detail. Write JSON only after a yes.
- Tasks that are done get `"status": "done"` and, if known, `"doneAt": "08:20"`.
- **Never hide a guess.** List guessed fields in `guessed`, and say the important ones in `note`.
- Use `start` only for things that must happen at that time. doneby works out the rest.
- When changing a plan, keep each task's `id`: ticks are matched by it.
- Don't add wake-up or finish; doneby draws them.
- After the yes, answer with **one JSON code block**.

## Getting it into doneby

The user can paste your whole answer: Settings → *Import a plan*, or anywhere on the page outside a text box. They can
also drop or open a `.json` or text file. doneby finds the JSON, repairs small mistakes and shows a preview: which day, what
is new, changed or removed, what you guessed, and when they'd be done. They then choose **Update the plan** (what is
done stays done) or **Add to the end**, and can undo it.

What can't be used is left out and named in the preview; the rest still imports.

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
- `smaller: true` means they did the smaller version.
- Log times are ISO 8601 in UTC; the user's day runs on local time.

The `log` is for reading. An import takes the days themselves from `days` or `plan`.

## Good habits

- Keep plans realistic: compare `plannedMinutes` with `actualMinutes` in recent logs.
- Reuse the user's activities and details (the same book, the same deck) instead of inventing new ones.
- Never put personal data in an activity meant to be shared.
