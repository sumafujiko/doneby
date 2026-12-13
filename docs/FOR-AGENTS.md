# doneby for AI agents

doneby is a one-page day planner. The user lines up activities (cards) on a vertical spine. doneby works out the time they'll be **done by**, runs a timer for the current card, and records what happened.

You can help a user in three ways:

1. **Plan a day with them** and hand back a plan file. doneby builds the spine from it.
2. **Read their exported days** (plan + log) to review, coach or chart.
3. **Write modules**: new kinds of activity with their own details to track.

Everything goes through one JSON format, the **doneby file** (version 1). The formal definition is [`schema/doneby.schema.json`](../schema/doneby.schema.json). Working examples are in [`examples/`](../examples).

---

## How the user gets your file into doneby

- **Paste:** Settings → *Import a plan*, or Add → *Paste a plan from an AI*. They can paste your whole reply. doneby finds the JSON, even inside a code block with text around it.
- **Paste anywhere:** pasting text that contains `"doneby":` outside a text box opens the import.
- **Drop or open** a `.doneby.json` file.

doneby shows a preview with the projected finish time. The user then picks **Replace today** (coffee and notes stay) or **Add to the end of today**. If the file has errors, doneby lists them one per line. The user can paste those lines back to you, so phrase your fixes to match.

The user can also copy a ready-made prompt from Settings → *Copy a planning prompt*. It contains the rules below, their modules, and a summary of their last 7 days.

## Planning a day: the conversation

Ask briefly, a few questions at a time:

- What do they want to get done today? What matters most?
- Roughly how long does each thing take? Does anything come in **sets or reps** (reading sessions, gym sets, pomodoros)?
- Details worth tracking: the book, the deck, the gym focus, the run distance.
- When do they want to be **in bed**? doneby shows how much free time is left.
- Breaks between cards: the default is 5 minutes.

Then answer with **one JSON code block**, and nothing after it.

## The file

```json
{
  "doneby": 1,
  "kind": "plan",
  "modules": [
    { "id": "flashcards", "name": "Flashcards", "icon": "🗂️", "size": "medium", "minutes": 20,
      "fields": [{ "key": "deck", "label": "Deck", "type": "text" }] }
  ],
  "plan": {
    "gap": 5,
    "bed": "23:00",
    "items": [
      { "module": "brk" },
      { "module": "read", "reps": 3, "minutes": 25, "values": { "book": "To Kill a Mockingbird" } },
      { "module": "flashcards", "values": { "deck": "Spanish verbs" } },
      { "name": "Stretching", "icon": "🤸", "minutes": 15, "size": "small" }
    ]
  }
}
```

### Top level

| key | |
|---|---|
| `doneby` | Always `1`. Required. |
| `kind` | `plan`, `day`, `modules` or `all`. Informational. |
| `modules` | New or changed modules (see below). They're saved to the user's library. |
| `plan` | The day to build. |
| `log` | What happened. This comes in exports; you don't need to write it. |

### `plan`

| key | |
|---|---|
| `items` | Cards in the order they'll be done. At least one. |
| `gap` | Default break between cards, in minutes (0–120). |
| `bed` | Bedtime as `HH:MM`. Times before the day started count as after midnight. |
| `date` | `YYYY-MM-DD`. Informational: an import always goes into today. |

Don't add wake-up or finish cards; doneby draws those itself.

### A plan item

| key | |
|---|---|
| `module` | A module id (built-in, the user's, or from this file's `modules`). Its name, icon, size, length and reps are used unless you override them. |
| `name` | The card's name. Needed if there is no `module`. |
| `minutes` | Length of the card, or of **one rep** when `reps` is set. 1–600. |
| `reps` | Sets or reps, 0–20. Reps are done one at a time with the break between them. |
| `size` | `small`, `medium` or `big`: how much it matters. Big cards are drawn larger. |
| `icon` | One emoji. |
| `side` | `left` or `right` of the spine. Normally leave it out; cards alternate. |
| `breakBefore` | Minutes of break before this card, overriding `gap`. |
| `description` | A short line shown on the NOW card. |
| `values` | Details for the module's fields, e.g. `{"book": "…"}`. Text, a number, or a list of text. Extra keys are allowed and shown on the card. |

### A module

| key | |
|---|---|
| `id` | Lowercase letters, numbers and dashes. Reusing a built-in id overrides that built-in's definition (name, fields…) for this user. |
| `name`, `minutes` | Required. `minutes` is per rep if `reps` is set. |
| `icon`, `size`, `reps`, `description` | As for plan items. |
| `smaller` | `{ "name": "…", "minutes": 5 }`, a smaller version offered when the user skips. |
| `links` | `[{ "name": "…", "url": "…" }]`, quick links on the card. |
| `fields` | Details to track: `{ "key": "book", "label": "Book", "type": "text" }`. Types: `text`, `number` (with an optional `unit`, e.g. `"km"`), `choice` (with `options`), `tags` (a list). |

### Built-in modules

| id | name | default |
|---|---|---|
| `brk` | Breakfast | 15 min, small (a library card; no longer added to new days by itself) |
| `shower` | Shower | 10 min, small |
| `med` | Meditation | 15 min, small |
| `walk` | Morning walk | 30 min, medium |
| `read` | Reading | 3 × 25 min, big · field `book` |
| `lunch` | Lunch | 30 min, small |
| `coffee` | Coffee | 15 min, small |
| `cooking` | Cooking & shopping | 45 min, small |
| `dinner` | Dinner | 30 min, small |
| `run` | Run | 30 min, big · field `distance` (km) |
| `gym` | Gym | 60 min, big · field `focus` |
| `games` | Free time: games | 60 min, big |
| `fun-reading` | Fun reading | 30 min, big · field `book` |

The user's own modules come with the planning prompt (Settings → *Copy a planning prompt*) or with any export.

## Reading exports

*Copy today for an AI* gives a Markdown summary followed by a `day` file. *Export everything* gives an `all` file with every day as saved (`days`), the user's `settings` and `modules`, and a `log` covering every day.

A log entry looks like this:

```json
{ "date": "2026-12-10", "module": "read", "name": "Reading", "status": "done",
  "plannedMinutes": 75, "actualMinutes": 90, "reps": 3, "repsDone": 3,
  "start": "2026-12-10T20:39:39Z", "end": "2026-12-10T22:09:39Z",
  "values": { "book": "To Kill a Mockingbird" } }
```

- `status` is `done`, `dropped` (skipped for the day, with an optional `reason`) or `not reached`.
- `smaller: true` means they did the smaller version.
- Times are ISO 8601 in UTC; the user's day runs on local time.

## Good habits

- Keep plans realistic: compare `plannedMinutes` with `actualMinutes` in recent logs.
- Put what matters most early, and use `size: "big"` for it.
- Reuse the user's modules and details (the same book, the same deck) rather than inventing new ones.
- Never put personal data in a module meant to be shared.
