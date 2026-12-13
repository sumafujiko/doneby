// The text doneby hands to an AI so it can plan a day with the user and answer with a doneby file.
// The long version for people and agents is docs/FOR-AGENTS.md; keep the two in step.
import type { DonebyFile } from './format'

export const GUIDE_URL = 'https://github.com/sumafujiko/doneby/blob/main/docs/FOR-AGENTS.md'

export const PLAN_RULES = `You are helping me plan my day in doneby, a day planner that shows when my day will be "done by".
Talk with me first: what I want to do today, roughly how long each thing takes, anything with sets or reps, what time I want to be in bed, and details worth tracking (for reading, the book). Keep questions short, a few at a time.
When we agree, reply with ONE JSON code block in the doneby format, nothing else after it:

{"doneby": 1, "kind": "plan", "plan": {"bed": "23:30", "gap": 5, "items": [
  {"module": "brk"},
  {"module": "read", "reps": 3, "minutes": 25, "values": {"book": "To Kill a Mockingbird"}},
  {"name": "Japanese flashcards", "icon": "🈁", "minutes": 20, "size": "medium"}
]}}

Rules:
- items are in the order I'll do them. Use "module" with an id from my modules below when one fits; otherwise give "name" (and "icon", "size").
- minutes is the length of the card, or of ONE rep when "reps" is set. Whole minutes, 1 to 600.
- size is "small", "medium" or "big" (how much it matters). gap is the break between cards in minutes; "breakBefore" on an item overrides it. "rest" on an item with reps is the rest in minutes between its reps (none after the last).
- "values" holds details for the module's fields (see "fields" below), e.g. the book. You can add new keys if useful.
- To add a new kind of activity I'll reuse, also include it in a top-level "modules" list: {"id": "japanese", "name": "Japanese flashcards", "icon": "🈁", "minutes": 20, "fields": [{"key": "deck", "label": "Deck", "type": "text"}]} and refer to it with "module": "japanese".
- Don't add wake-up or finish cards; doneby adds those itself.
Full format: ${GUIDE_URL}`

/** A prompt for planning a day: the rules, my modules, and what my recent days looked like. */
export function planningPrompt(modules: DonebyFile, recent: string) {
  return (
    PLAN_RULES +
    '\n\nMy modules:\n```json\n' +
    JSON.stringify(modules.modules, null, 1) +
    '\n```\n' +
    (recent ? "\nMy recent days (for context, don't copy them blindly):\n" + recent + '\n' : '')
  )
}
