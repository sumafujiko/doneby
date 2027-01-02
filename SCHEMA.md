# done/by file format, version 2

The one format for moving data in and out of done/by: AI plans, exported days, activities and full backups.

- Machine-readable: [`schema/doneby.schema.json`](schema/doneby.schema.json). Examples: [`examples/`](examples).
- Version 1 files still import. A file with a higher version than the app knows is refused, with a message.
- **Versions:** adding an optional field doesn't change the number. Changing what a field means does.

| Version | Changes |
|---|---|
| 2 | Start times, task types, ticks, tags, guesses, restorable backups. `minutes` without `reps` means one block |
| 1 | First version |

## The plan card: what an AI gives a person

People never need to see JSON. An AI hands over a **plan card**, plain text in one code block, and done/by reads it:

````text
done/by plan · 2026-12-30
Up 09:00 · Bed 23:30

MUST-DOS · done by 18:00
✓ Breakfast · finished 09:40
- Shower · open
- Reading · 2 x 25 min · the big one · book: Example Book
- Walk · open
- Podcast · during Walk
- Dentist · at 14:00 · 45 min (guess) · bigger

FREE TIME
- Gaming · fills the gap
````

| On the card | In the file |
|---|---|
| `Up 09:00`, `Bed 23:30`, `Start 10:00`, `Breaks 5 min` | `wake`, `bed`, `start`, `gap` |
| a line in capitals, `· done by 18:00` | a block in `blocks`, with `by` |
| `State: Ill · from 14:00 to 18:00 · must-dos before` | `states`, with `start`, `end`, `before` |
| `- `, `✓ `, `✗ ` | to do, `done`, `dropped` |
| `finished 09:40`, `until now`, `finished this morning` | `doneAt` (`"now"`), `doneAbout` |
| `✓ Run · since waking up`, `✓ Drawing · since Run` | `since`: when a finished task began |
| `25 min`, `1 h 30`, `2 x 25 min` | `minutes`, with `reps` |
| `Write the report · 2 h` | one task of 120 `minutes`. A long task is never cut into rounds by a plan; done/by asks the person when it begins |
| `open`, `fills the gap` | `kind` |
| `at 14:00`, `14:00-15:30` | `start`, `minutes`: a fixed time |
| `around 19:00` | `around`: a soft time, never late |
| `until about 14:00` | `until`: it takes the time until then |
| `during Walk` | `during`: it goes on inside that task and takes no time of its own. A visit (`Burger place`) and the one thing done there become one task with `place` |
| `0/50 cards` | `count`, `goal`, `unit` |
| `rest 5 min`, `break 10 min before` | `rest`, `breakBefore` |
| `book: Example Book` | `values` |
| `with Sam, Kim`, `place: Old Park` | `with`, `place`: who comes along and where. They never become a part of the name |
| `coffee`, `2 x coffee`, `coffee: Latte, at Old Mill` | `counts`: it goes with the task and counts once that is done |
| `steps: a, b`, `note: …`, `tag: …` | `checks`, `description`, `tag` |
| `the big one`, `bigger`, `everyday` | `priority`: `anchor`, `keystone`, `routine`: how big a deal it is, and its colour. Nothing said: the activity's own, else `steady`. Done by follows the big one |
| `optional` | `optional`: it may be left out, whatever its colour |
| `(guess)` | `guessed`. A guessed importance keeps a `?` until it is tapped |
| `(unconfirmed)` after a title | `guessed`, as `unconfirmed:book`: my own words, not a checked title |

The reader forgives other bullets, dashes and quotes, bold, `2pm`, words around the card, Japanese and German. What it
can't read stays as a note on the task, marked *please check*. A task with no length is `open`. Pasting a changed card
for the same day keeps the ticks: tasks are matched by activity and name. JSON stays the format for backups, exports
and exact plans.

### The change card: a small change to a day that has a plan

Only what is new, different or gone is on it. Everything else stays, and what is finished always does.

````text
done/by change · 2026-12-30
New: Pharmacy · 15 min · after Walk
Changed: Dentist · at 17:00
Removed: Laundry
✓ Walk · finished 14:10
````

| On the card | In the file |
|---|---|
| `done/by change` | `"change": true` in the plan |
| `New:`, `Changed:`, `Removed:` | `change` on the task: `new`, `changed`, `removed` |
| `after Walk`, `before Cooking`, `first`, `last` | `after`, `before`: a task's name, or `*` for all of them |
| `no coffee`, `with nobody` | `counts` with 0, or an empty `with` |
| `no fixed time`, `on its own` | `start` and `around`, or `during`, as `null` |

After a changed task comes only what is different. Steps are added to the ones it has. A line without a word changes the
task of that name, or is a new one. Without a place, a new task goes by its time, else after the last task that isn't
optional. Something removed that was begun stays in the day as skipped. For a big change, use a whole plan card.

## Smallest useful file

```json
{ "doneby": 2, "plan": { "items": [{ "name": "Laundry", "minutes": 20 }] } }
```

## A plan as JSON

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
| `change` | `true`: a small change. `items` holds only what is new, changed or removed (see *The change card*). |
| `blocks` | Parts of the day: `[{ "name": "Must-dos", "role": "must", "by": "18:00" }]`. `role` is `must`, `work` or `free`. Tasks in a `free` part are optional unless they say otherwise. |
| `states` | What a stretch of the day is like, never a task: `[{ "name": "Drinking", "start": "19:00", "before": true }]`. No `start` means the whole day; `end` is optional. `before`: the must-dos should be done before it begins. In a small change, `"change": "removed"` takes it off. |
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
| `around` | A soft start time, `"19:00"`: not before it, and never late. |
| `until` | A soft end, `"14:00"`: the task takes the time until then. |
| `change`, `after`, `before` | Only in a plan with `change: true`: what happens to the task, and where it goes. |
| `during` | Name of the task it is done during (a podcast during a walk). It is ticked and counted on its own and takes no extra time. |
| `reps`, `rest` | Number of sets, 1 to 20, and minutes of rest between them. `reps: 0` means no sets. |
| `goal`, `unit` | For a counter: `60`, `"cards"`. |
| `size` | `small`, `medium`, `big` or `anchor` (the biggest): how big it is drawn. Small tasks have no sets. |
| `icon` | One emoji. |
| `breakBefore`, `breakKind` | Minutes of break before it, and `break`, `stretch`, `water`, `air` or `eyes`. |
| `description` | A short note. |
| `values` | Details, e.g. `{ "book": "Example Book" }`: text, number or list of text. |
| `checks` | Steps: `["wash", "hang"]`, or `{ "text": "wash", "done": true }`. Not together with `reps`. |
| `with` | Who it is done with: a list of names. In a change it names everybody who comes along now; `null` or an empty list means alone. |
| `place` | Where it is done. |
| `counts` | What goes with it and counts, once, when the task is done: activity id to how many, `{ "coffee": 1 }`, or with details, `{ "coffee": { "n": 1, "drink": "Latte", "where": "Old Mill" } }`. 0 or `null` takes it off. |
| `tag`, `link` | A short label and its web address (`https://…`). |
| `group`, `groupId` | Tasks next to each other with the same group are drawn together. |
| `priority` | Its colour, which says how big a deal it is: `anchor` (gold, the big one today), `keystone` (purple, bigger), `steady` (blue, normal) or `routine` (grey, everyday). Left out: the activity's own colour. Done by is the end of the big one and of everything before it; without one, of the last thing that is no meal or leisure. |
| `made` | For a meal: `cooked`, `takeaway` or `out`. Left out: nobody said. |
| `cook` | For a cooked meal: minutes of cooking before it is eaten. Its time is when it is eaten. |
| `optional` | `true`: nobody misses it when it is left. Left out, a `routine` task is optional, as it was before colours said how big a deal a task is. |
| `side` | `left` or `right`. |
| `rarity` | A look from before colours meant priority. Read as `priority` when there is none. |
| `guessed` | Names of fields the AI guessed, e.g. `["minutes"]`. Shown in the preview, not saved. |
| `id` | Written by exports. **Keep it** when changing an exported plan: it is how ticks are matched. |
| `status`, `setsDone`, `count` | What was done: `todo`, `done` or `dropped`; sets finished; the counter. |
| `doneAt` | On a done task: when it was finished, `"08:20"`, or `"now"`. `start` is then when it began. |
| `since` | On a done task: it began right when that one ended (its name, or `previous`), or when I got up (`wake`). |
| `doneAbout` | On a done task when only the part of the day is known: `morning`, `midday`, `afternoon`, `evening` or `night`. |
| `parent` | Written by exports: `id` of the task it is done during. |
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
| `words` | It counts itself: wherever one of these words stands in a task's name, note, tag or steps, it is counted ("Walk with a coffee at Testbar 3.50€" is one coffee, with where and how much). `[]` turns that off. |
| `button` | `true` keeps its + button on the day. |
| `builtin` | Written by exports for activities that ship with the app. Never imported. |

An import never changes one of the user's own activities unless they say so in the preview.

### Core activities

The default length is a guess for a task that gives none. The sets are only what adding one by hand starts with: a plan has
the sets it names, or those of an activity the user made.

| Id | Name | Default |
|---|---|---|
| `walk` | Walk | timer, 30 min |
| `shower` | Shower | tick, 10 min |
| `meal` | Meal | timer, 30 min · detail `dish` |
| `med` | Meditation | timer, 15 min |
| `read` | Reading | timer, 25 min · detail `book` |
| `fun-reading` | Fun reading | timer, 30 min · detail `book` |
| `anki` | Anki | counter, 50 cards, 20 min · detail `deck` |
| `language-output` | Language output | timer, 25 min · details `language`, `topic` |
| `project-work` | Project work | timer, 90 min · detail `project` |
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

They go before the rest, in the order they were done. Say only what is known. done/by works out what follows (the end from
the start and the length, the start from `since`) and marks where each time comes from: said, worked out, guessed or
unknown. A finished task never gets a usual length or sets nobody mentioned: without a time it is just done, and a guess
is shown with "~" and never counted in Stats. A time that is still to come counts as now. All this only counts on the
day the plan is for, never on a later one.

## Changing a plan that is already on the day

1. Copy the prompt from done/by. It includes today's plan with each task's `id`.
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

*Copy the instructions* (on an empty day, or in Settings) adds the date, your activities, how long they really take
and today's plan to this. The text below
also works alone, with any AI.

The done/by skill for an AI app is built from the same text (`scripts/make-skill.mjs`), with nothing personal in it. Its
version changes whenever the text does, so an older installed skill has to be replaced.

<!-- prompt:start -->
````text
Help me plan my day for done/by, a planner that tells me when I'll be done.
I'll ramble about my day at the end. Turn it into a plan card I can copy.
Talk to me in plain, friendly words, in my language. Keep it short. I may not know anything about AI or computers: never say JSON, code, file, format, module or import to me.

How we do it
1. Give me the plan card in your first answer, in one code block, so that it gets a Copy button. Don't show me a list first and don't ask me to say yes.
2. Ask first only if the answer would really change the day and you can't make a sensible guess: then one short question, once. If I don't answer it, give me the card anyway. Never ask how long something I did took: done/by asks me that itself.
3. Never ask how long something like a shower, a meal, cooking, a walk or cleaning takes. Those are open: they take what they take, and done/by learns my usual time.
4. Below the card write only these two lines, in my language:
Tap Copy on the card, open done/by (https://sumafujiko.github.io/doneby/), then tap Paste my plan.
If something is wrong or changes, just tell me.
5. When I tell you what to change, answer with a card right away too: a short change card for a small change, a whole plan card for a big one.

Keep what I said
- Everything I said I'll do is on the card, small things too. Add nothing I didn't say: no tasks, no steps, no breaks, no getting up or going to bed.
- "Up" and "Bed" only if I said when, for this day. Never fill them in, not even from my usual times.
- Titles and names (a book, game, film, course, project or person): keep my own words. Never guess one, complete it, correct it or look it up. If it isn't exactly one of my saved tags and I haven't confirmed the exact title, put "(unconfirmed)" right after it, like "book: the blue one (unconfirmed)".
- A long task is one line with its whole length: "write the report, two hours" is "Write the report · 2 h". Never cut it into pieces of 25 minutes or any other length, and never add breaks to it.
- Sets only if I say sets or rounds. "A set", "a round" or "a session" means one. More only if I say so.
- What you had to guess gets "(guess)" right after it. Never present a guess as something I said.
- What you don't know, leave out: how long something took, when it began, when it ended. Never fill it in, never work it out yourself. done/by works out what follows and asks me for the rest with one tap.

The plan card looks like this
```
done/by plan · 2026-12-30
Up 09:00

MUST-DOS · done by 18:00
✓ Laundry · finished this morning
✓ Breakfast · finished 09:40
- Desk work · until about 14:00
- Reading · 2 x 25 min · the big one · book: Example Book
- Walk · open · with Sam · place: Old Park · coffee
- Podcast · during Walk
- Dentist · at 16:00 · 45 min (guess) · bigger (guess)
- Food shopping · open · steps: milk, rice, onions
- Clean the kitchen · open · steps: dishes, counter, floor

FREE TIME
- Dinner · around 19:00 · open · dish: curry
- Gaming · fills the gap
```

Rules for the card
- First line: "done/by plan" and the date, as year-month-day.
- One task per line, in the order I'll do them. "- " is still to do, "✓ " is done, with "finished 09:40" or "finished this morning", as I said it.
- What I've done already, with only what I said about its time, in these words:
  "10:30-11:10", "from 10:30", "until 14:00", or "until now" when I'm at it up to this moment;
  "since Walk" when it began right after another task on the card, "since waking up" when it was the first thing;
  "40 min" only if I said how long. "I got up around nine I think, went for a run and I've been drawing since" is:
  "Up 09:00 (guess)", "✓ Run · since waking up", "✓ Drawing · since Run · until now".
- Names are my own word for it, short and plain: "eat" is "Eat".
- After the name, separate everything with " · ". Every task still to do gets one of these, unless it has an end or is done during another:
  "25 min" or "2 x 25 min" for a set length (reading, study, focused work, appointments);
  "open" for what takes as long as it takes (shower, meals, cooking, walks, shopping, cleaning);
  "fills the gap" for what I do until the next thing or until bed (gaming, videos, relaxing).
- Times, the way I said them. Use 24-hour times. After midnight, write 01:30.
  "at 14:00" only for things that must start then;
  "around 19:00" when I said roughly when;
  "until about 14:00" when I said how long it goes on.
- "during Walk" for something I do at the same time as another task on the card. It is a line of its own. That makes a bundle: Walk is the outer one and owns the time, and what is inside adds none. One level only: nothing goes inside something that is inside.
- Who comes along, where it is, and a coffee or another drink are details of the task, never a part of its name and never a task of their own: "I'll walk, get a coffee, with Sam" is one line, "Walk · open · with Sam · coffee". Several people: "with Sam, Kim". A place: "place: Old Park". Two coffees: "2 x coffee"; what kind and where: "coffee: Latte, at Old Mill". Leave out what I didn't say. If getting the coffee is all I do, it is a task called Coffee.
- How big a deal it is comes next, in one of these words. done/by gives each its colour:
  "the big one" (gold): what I really want to get done today and what takes effort, or what I call the main thing. One task, two at most.
  "bigger" (purple): bigger but usual, like work, the gym or a study session.
  "everyday" (grey): small things nobody thinks about, like brushing teeth or taking the bin out.
  Nothing for everything else (blue), like a shower, a meal, a walk or shopping. If I didn't say it but you think so, write "the big one (guess)".
- If one thing I said needs another first (cooking needs the shopping), put that one first.
- I am done when the big one is done, and everything that stands before it. What comes after the big one never counts, so the order matters: what has to be done today stands before it, or is a big one too. Without a big one, done/by counts up to the last thing that is no meal and no free time.
- "optional" is for what I may leave out, whatever its size. What is only for living or for fun after that (meals, videos, films, games, relaxing) goes under FREE TIME. If I say the rest of the day is free, everything in that rest does. What I only tell you as a record of what I did gets its "✓" and never decides when I'm done. "Two hours of reading is my main thing, then dinner, a few videos and a game" is:
  "- Reading · 2 h · the big one", "FREE TIME", "- Dinner · open", "- Videos · open", "- Gaming · fills the gap".
- Going somewhere and what I did there are one task, named after what I did, with the place as its detail: "I went to a burger place and ate there" is "✓ Eat · place: Burger place". Never one line for the place and another for the eating. If I did several things there, the visit is the task and they go on "during" it.
- Small things that belong together are one task with steps: "did the dishes, wiped the counter and mopped" is "✓ Clean the kitchen · steps: dishes, counter, floor". Things that only come one after the other stay apart: "a shower, then breakfast" is two lines.
- Details go last, like "book: Example Book", "project: Website", "steps: wash, hang" or "note: bring the letter". Keep the word before the colon in English. What I said about a task and doesn't fit anywhere else goes into its note.
- Parts of the day are lines in capitals, such as MUST-DOS, WORK or FREE TIME, with "done by 18:00" if they have an end. On a simple day leave them out, except FREE TIME when something belongs there.
- A state is what a stretch of my day is like, not something I do: drinking, ill, travelling, a day off, visitors. It is a line of its own right under the first line and never a task: "State: Ill · all day", "State: Drinking · from 19:00", with "to 23:00" only if I said when it ends. It takes no time from the plan. If the rest should be done before that, add "must-dos before": "State: Drinking · from 19:00 · must-dos before".
- If I mean one of my saved tags, write it as "tag: " and its exact words. If more than one could be meant, keep my words and mark them "(unconfirmed)".

When I change something
- A small change: a change card, with one line for each thing that is new, changed or removed, and nothing else. Everything you don't mention stays as it is. It looks like this:
```
done/by change · 2026-12-30
New: Pharmacy · 15 min · after Walk
Changed: Dentist · at 17:00
Removed: Laundry
```
- If I only add one thing, that is one "New:" line and nothing else. Never repeat, move or shorten the rest: done/by moves it along, and fixed times stay. "Reading for an hour now" is "New: Reading · 60 min · first".
- Something that goes on during a task that is there already: "New: Podcast · during Walk".
- Start each line with "New:", "Changed:" or "Removed:". Call the task exactly what my card calls it.
- After a changed task, write only what is different, in the same words as on a plan card. "no fixed time" takes its time away, "no coffee" takes the coffee off. "with Kim" names everyone who comes along now, "with nobody" means I go alone.
- "State: Ill · from 14:00" on a line of its own adds a state or changes its times. "Removed: State: Ill" takes it off.
- Say where a task goes with "after Walk", "before Cooking", "first" or "last", if it matters.
- What I've finished meanwhile is "✓ Walk · finished 14:10".
- A big change, when most of the day is different: a whole new plan card. Keep my names, and what is finished with its ticks and times.
- Never remove or change something I've finished.

When I ask for something of my own in done/by, to use again and again
- An activity is something I do, like Planks. A bundle is an activity with things inside it, like a walk with a podcast. A tracker is a value I log, like weight or mood.
- Choose the one that fits what I describe and answer with it right away, in one code block. One thing per block of lines. It looks like one of these:
```
done/by share
activity: Planks
icon: 🧱
minutes: 5
size: medium
sets: 3
what counts: the time
details: Variation, Weight (number)
```
```
done/by share
bundle: Walk and listen
activity: Walk
minutes: 45
inside: Podcast, Coffee
```
```
done/by share
tracker: Mood
kind: number
unit: of 10
how often: once a day
```
- The first line is always "done/by share". Keep the words before the colon in English, and use my words after it.
- Activity: "size" is small, medium, big or anchor. "sets: 3" only for sets, "count to: 50 cards" only for counting. "time: open" when it takes as long as it takes. "what counts" is "the time" or "a tick". "link: Name = https://..." only for a link I gave you. Leave out every line you don't need.
- Bundle: one level only. Nothing in "inside" adds time.
- Tracker: "kind" is number, count or "yes or no". "how often" is "once a day" or "many times a day".
- Never put names of people or places in it, or anything private I told you.
- Below it write only this line, in my language: Tap Copy on it, open done/by (https://sumafujiko.github.io/doneby/), then tap Paste my plan. It goes into my library.
````
<!-- prompt:end -->

## Sharing an activity, a bundle or a tracker

A few plain lines, first line `done/by share`. Pasted in the library (Settings → Plans & AI → Library), it shows a preview and is saved only after a tap. The words before the colon stay in English.

```
done/by share
activity: Planks
icon: 🧱
minutes: 5
size: medium
sets: 3
what counts: the time
details: Variation, Weight (number)
link: How to = https://example.com/planks
```

| Line | Meaning |
| --- | --- |
| `activity` / `bundle` / `tracker` | What it is, and its name. |
| `icon` | One emoji. |
| `minutes` | 1 to 720; for sets, the length of one set. |
| `size` | `small`, `medium`, `big` or `anchor`. |
| `sets` | How many sets. |
| `count to` | A goal and its unit, such as `50 cards`. |
| `time` | `open` (as long as it takes) or `fills the gap`. |
| `what counts` | `the time` or `a tick`. |
| `details` | Up to 8 fields to fill in; `(number)` after one that is a number. |
| `link` | `Name = https://…`, up to 5. Only http and https. |

A bundle has `activity` (the outer one), `minutes` and `inside` (`Podcast, 2 x Coffee`), one level deep. A tracker has `kind` (`number`, `count`, `yes or no`), `unit` and `how often` (`once a day`, `many times a day`). At most 12 things in one text. Anything else is ignored.

## Trackers in a backup

`settings.trackers` lists them: `id`, `name`, `icon`, `type` (`number`, `count`, `yes`), `per` (`day`, `many`), `unit`, `on`. Each value is an event of type `tracked` with `activity` `tracker:<id>` and `data` `{ "value": 72.4, "unit": "kg" }`; `{ "takes": "<event id>" }` takes one back. The trackers CSV has `date, time, tracker, value, unit, counts, tracker_id`; `counts` is `no` for a value that was corrected later. The history CSV ends with `reported_min`: how long the person said an unmeasured task took.
