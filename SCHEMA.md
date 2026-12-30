# doneby file format, version 2

The one format for moving data in and out of doneby: AI plans, exported days, activities and full backups.

- Machine-readable: [`schema/doneby.schema.json`](schema/doneby.schema.json). Examples: [`examples/`](examples).
- Version 1 files still import. A file with a higher version than the app knows is refused, with a message.
- **Versions:** adding an optional field doesn't change the number. Changing what a field means does.

| Version | Changes |
|---|---|
| 2 | Start times, task types, ticks, tags, guesses, restorable backups. `minutes` without `reps` means one block |
| 1 | First version |

## Smallest useful file

```json
{ "doneby": 2, "plan": { "items": [{ "name": "Laundry", "minutes": 20 }] } }
```

## A normal plan from an AI

```json
{
  "doneby": 2,
  "note": "I kept the evening free.",
  "plan": {
    "date": "2026-12-28",
    "start": "08:30",
    "bed": "23:30",
    "gap": 5,
    "guessed": ["bed"],
    "items": [
      { "module": "brk" },
      { "module": "read", "reps": 2, "minutes": 25, "values": { "book": "Example Book" } },
      { "name": "Dentist", "icon": "🦷", "start": "14:00", "minutes": 45, "guessed": ["minutes"] },
      { "module": "anki", "goal": 60, "minutes": 20 },
      { "name": "Laundry", "type": "tick", "minutes": 5, "checks": ["wash", "hang"] }
    ]
  }
}
```

## Top level

| Field | Meaning |
|---|---|
| `doneby` | `2`. Required. |
| `kind` | `plan`, `day`, `modules` or `all`. Optional, for people. |
| `note` | One line for the user, shown in the preview. |
| `plan` | One day, see below. |
| `modules` | Activities, see below. |
| `days`, `settings`, `extra` | Only in *Export everything*: the app's own data, restored as it is. |
| `created`, `log`, `summary` | Written by exports for reading and charts. Ignored on import. |

## `plan`

| Field | Meaning |
|---|---|
| `items` | Tasks in order. Required, at least one. |
| `date` | `YYYY-MM-DD`. The day it is for. The user can pick another day before importing. |
| `start` | When the first task starts. Left out: now for today, 09:00 for other days. |
| `wake` | When the user really got up. |
| `bed` | Bedtime. |
| `gap` | Minutes of break between tasks, 0 to 120. Default 5. |
| `blocks` | Parts of the day: `[{ "name": "Must-dos", "role": "must", "by": "18:00" }]`. `role` is `must`, `work` or `free`. The big done-by counts the must-dos; free time is never late. |
| `guessed` | Names of fields in `plan` the AI guessed, e.g. `["bed"]`. |
| `app` | Written by exports: the day's notes, coffee and exact times. Leave it as it is. |

**Times** are 24-hour `HH:MM`. After midnight, add 24: `25:30` is 01:30 the next morning. A `bed` such as `00:30` is
understood as after midnight by itself.

## A task (`plan.items[]`)

| Field | Meaning |
|---|---|
| `module` | Id of an activity: a built-in one, the user's own, or one from this file. |
| `name` | The task's name. Needed if there is no `module`. |
| `minutes` | Length, 1 to 600. With `reps`, the length of **one** set. |
| `type` | `timer` (default), `tick`, `sets` or `counter`. |
| `kind` | `clock`: a fixed length. `open`: takes what it takes (a shower, a meal), never late. `fill`: takes the time up to the next fixed task, or until bed. Left out: as the activity says. |
| `block` | Name of the part of the day it is in, from `plan.blocks`. |
| `start` | A fixed start time. Only for things that must happen then. |
| `reps`, `rest` | Number of sets, 1 to 20, and minutes of rest between them. `reps: 0` means no sets. |
| `goal`, `unit` | For a counter: `60`, `"cards"`. |
| `size` | `small`, `medium`, `big` or `anchor`: how much it matters. Small tasks have no sets. |
| `icon` | One emoji. |
| `breakBefore`, `breakKind` | Minutes of break before it, and `break`, `stretch`, `water`, `air` or `eyes`. |
| `description` | A short note. |
| `values` | Details, e.g. `{ "book": "Example Book" }`: text, number or list of text. |
| `checks` | Steps: `["wash", "hang"]`, or `{ "text": "wash", "done": true }`. Not together with `reps`. |
| `tag`, `link` | A short label and its web address (`https://…`). |
| `group`, `groupId` | Tasks next to each other with the same group are drawn together. |
| `side`, `rarity` | `left` or `right`; `routine`, `steady`, `keystone` or `anchor`. Looks only. |
| `guessed` | Names of fields the AI guessed, e.g. `["minutes"]`. Shown in the preview, not saved. |
| `id` | Written by exports. **Keep it** when changing an exported plan: it is how ticks are matched. |
| `status`, `setsDone`, `count` | What was done: `todo`, `done` or `dropped`; sets finished; the counter. |
| `doneAt` | On a done task: roughly when it was finished, `"08:20"`. `start` is then when it began. |
| `parent` | Written by exports: `id` of the task it was done during (brushing teeth during a shower). |
| `app` | The app's own bookkeeping (exact times, shape). Leave it as it is. |

A task without `module` whose `name` is exactly an activity's name becomes that activity.

If `minutes` is given without `reps`, it is one block, even for an activity that normally has sets. If both are left
out, the activity's own length and sets are used.

### Task types

| Type | How it works | Example |
|---|---|---|
| `tick` | Do it, tick it | `{ "module": "shower" }` |
| `timer` | One stretch of time | `{ "module": "walk", "minutes": 40 }` |
| `sets` | Several rounds with rests | `{ "module": "exercise", "reps": 4, "minutes": 12, "rest": 2 }` |
| `counter` | Count up to a goal | `{ "module": "anki", "goal": 60, "minutes": 20 }` |

Every type has `minutes`, so the finish time always adds up.

## An activity (`modules[]`)

```json
{
  "doneby": 2,
  "kind": "modules",
  "modules": [
    {
      "id": "guitar",
      "name": "Guitar",
      "icon": "🎸",
      "type": "sets",
      "minutes": 15,
      "reps": 2,
      "size": "medium",
      "fields": [{ "key": "song", "label": "Song", "type": "text" }],
      "smaller": { "name": "One song", "minutes": 5 },
      "links": [{ "name": "Tabs", "url": "https://example.com" }]
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `id` | Lowercase letters of any language, numbers and dashes. Required. |
| `name`, `minutes` | Required. |
| `type`, `reps`, `goal`, `unit`, `icon`, `size`, `rarity`, `description` | Defaults for its tasks, as above. |
| `smaller` | The short version offered when skipping. |
| `links` | Web links shown on the task. |
| `fields` | Details to track. `type` is `text`, `number` (with `unit`), `choice` (with `options`) or `tags`. |
| `builtin` | Written by exports for activities that ship with the app. Never imported. |

An import never changes one of the user's own activities unless they say so in the preview.

### Core activities

| Id | Name | Default |
|---|---|---|
| `walk` | Walk | timer, 30 min |
| `shower` | Shower | tick, 10 min |
| `meal` | Meal or cooking | timer, 30 min · detail `dish` |
| `med` | Meditation | timer, 15 min |
| `read` | Reading | sets, 3 × 25 min · detail `book` |
| `fun-reading` | Fun reading | timer, 30 min · detail `book` |
| `anki` | Anki | counter, 50 cards, 20 min · detail `deck` |
| `language-output` | Language output | timer, 25 min · details `language`, `topic` |
| `project-work` | Project work | sets, 2 × 45 min · detail `project` |
| `job-search` | Job search | timer, 45 min · detail `applications` |
| `exercise` | Exercise | sets, 3 × 15 min · detail `focus` |
| `custom` | Your own | give it a `name` |

Also built in: `brk` Breakfast, `lunch`, `dinner`, `cooking`, `coffee`, `run`, `gym`, `games`.

### Tasks that are already done

A plan made in the middle of the day can say what is done:

```json
{
  "doneby": 2,
  "plan": {
    "wake": "07:30",
    "items": [
      { "module": "brk", "status": "done", "doneAt": "08:20" },
      { "module": "walk", "status": "done", "start": "09:00", "doneAt": "09:40" },
      { "module": "read", "reps": 3, "minutes": 25, "setsDone": 1 },
      { "name": "Laundry", "minutes": 20 }
    ]
  }
}
```

They go before the rest, in the order they were done. Without `doneAt`, the end is worked out from `start` and the
length; without either, the task is just done. A time that is still to come counts as now. All this only counts on the
day the plan is for, never on a later one.

## Changing a plan that is already on the day

1. Copy the prompt from doneby. It includes today's plan with each task's `id`.
2. Tell the AI what to change, and paste its answer.
3. The preview lists what is **new**, **changed**, **removed** and **kept**. Nothing happens until you confirm.

Rules:

- Tasks are matched by `id`, then by activity and name.
- Finished and skipped tasks, ticked sets, ticked steps and counts always stay, even if the file leaves them out.
- A field the file leaves out keeps its value. `null` clears it: `"start": null` unfixes the time.
- A file for another day brings the plan, not the ticks.
- *Undo* puts everything back. It shows for 15 seconds after an import.

```json
{
  "doneby": 2,
  "plan": {
    "date": "2026-12-28",
    "items": [
      { "id": "brk", "module": "brk", "status": "done" },
      { "id": "a1", "name": "Dentist", "start": "15:00", "minutes": 45 },
      { "module": "walk", "minutes": 20 }
    ]
  }
}
```

## A backup

*Export everything* writes this. Import it on another device to get everything back.

```json
{
  "doneby": 2,
  "kind": "all",
  "created": "2026-12-28T20:00:00.000Z",
  "settings": { "lang": "en", "theme": "Red" },
  "modules": [],
  "days": [
    {
      "date": "2026-12-27",
      "coffee": [],
      "items": [{ "id": "brk", "k": "brk", "t": "Breakfast", "m": 15, "w": "minor", "ic": "🍳", "status": "done" }]
    }
  ],
  "extra": {}
}
```

Days that aren't on the device are added. Where both have something different, the user chooses which to keep. Saved
plans and activities on the device are never removed. A backup has no *Undo*, so replacing days takes a second tap.

## What import repairs

The app fixes these and lists what it did. Anything else it can't use is skipped and named; the rest still imports.

- Text around the JSON, several blocks (the last plan wins), a reply that was cut off.
- Trailing or missing commas, comments, curly or single quotes.
- A missing `doneby`, a bare list of tasks, `tasks` instead of `items`.
- `title`, `duration`, `time` and similar names; `"30 min"`, `"1h 30m"`, `"2pm"`, `"9:30"`.
- An activity's name instead of its id.

## The handover prompt

Settings → *Copy a planning prompt* adds the date, your activities and today's plan to this. The text below
also works alone, with any AI.

<!-- prompt:start -->
```text
Help me plan my day for doneby, a planner that works out when I'll be done.
I describe my day loosely at the end. First we agree on the plan in plain words. The file comes last.

How we do it
1. If something important is unclear, ask me, at most three short questions at a time. Fill small gaps with sensible guesses.
2. Say "Here's what I think your plan is" and list it in order, one line per task: name, length, a fixed time if it has one, and "(guess)" where I didn't tell you. No JSON yet.
3. Below the list, ask what I've already done and roughly when, unless I told you or the plan is for another day. End with: "yes / change / more detail?"
4. If I say change, change it and show the list again. If I say more detail, go through the tasks with me (sets, steps, which book, breaks), then show the list again.
5. Only after I say yes, reply with ONE JSON code block and nothing else. Plain JSON: straight quotes, no comments. If I want something different later, show the list and wait for my yes again.

The JSON looks like this
{"doneby": 2, "note": "I guessed how long the dentist takes.", "plan": {"date": "2026-12-28", "wake": "07:30", "bed": "23:00", "gap": 5, "items": [
  {"module": "brk", "status": "done", "doneAt": "08:20"},
  {"module": "read", "reps": 2, "minutes": 25, "values": {"book": "Example Book"}},
  {"name": "Dentist", "icon": "🦷", "start": "14:00", "minutes": 45, "guessed": ["minutes"]}
]}}

Rules for the JSON
- items are in the order I'll do them. Each has "module" (an id from the list below, if one fits) or a "name" with an "icon".
- minutes: whole minutes, 1 to 600, for every task. With "reps" it is the length of ONE set, and "rest" is the minutes between sets.
- Already done: "status": "done" and "doneAt", roughly when I finished ("08:20"). If I don't know when, leave "doneAt" out. Partly done: "setsDone" for sets, "count" for a counter.
- start on a task: only if it must begin at that time (24-hour "14:00"). Otherwise leave it out; doneby works out the times. On a done task it is when I began.
- In "plan": "wake" is when I got up today, if I said so. "start" is when the first task still to do begins; leave it out to begin now. "bed" is bedtime.
- guessed: on each task, list the fields I didn't tell you, such as ["minutes"]. For start, bed or gap of the whole day, put "guessed" inside "plan". Never present a guess as something I said.
- type: "timer" (default), "tick" (just do it), "sets" (with "reps") or "counter" (with "goal" and "unit").
- size: "small", "medium" or "big", for how much it matters. Tasks with sets can't be small.
- values: details such as the book. checks: a list of steps, not together with "reps".
- After midnight, add 24 to the hour: "25:30" is 01:30.
- Don't add waking up, going to bed or breaks as tasks. Use wake, bed, gap or "breakBefore" (minutes).
- If I already have a plan below, return the whole plan with my changes. Keep every "id", keep finished tasks as they are, and use null to clear a field.
- note: one short line telling me what you guessed or couldn't fit.

My activities (id: name)
- brk: Breakfast, 15 min
- walk: Walk, 30 min
- shower: Shower, 10 min, tick
- meal: Meal or cooking, 30 min, details: dish
- med: Meditation, 15 min
- read: Reading, 3 sets of 25 min, details: book
- fun-reading: Fun reading, 30 min, details: book
- anki: Anki, 20 min, counter, goal 50 cards, details: deck
- language-output: Language output, 25 min, details: language, topic
- project-work: Project work, 2 sets of 45 min, details: project
- job-search: Job search, 45 min, details: applications
- exercise: Exercise, 3 sets of 15 min, details: focus

My day, in my own words:
```
<!-- prompt:end -->
