// The text doneby hands to an AI: it turns a loose description of a day into a doneby file. Pure: the caller passes
// what it knows. PLAN_RULES is also printed in SCHEMA.md so it can be copied from there (tests/prompt.test.ts keeps
// the two the same).
import type { Module, Plan } from './format'

export const GUIDE_URL = 'https://github.com/sumafujiko/doneby/blob/main/SCHEMA.md'

export const PLAN_RULES = `Turn my day into a plan for doneby, a planner that works out when I'll be done.
I describe my day loosely at the end. Don't interview me: fill gaps with sensible guesses and mark every guess.
Reply with ONE JSON code block and nothing else. Plain JSON: straight quotes, no comments.

{"doneby": 2, "note": "I guessed how long the dentist takes.", "plan": {"date": "2026-12-28", "start": "09:00", "bed": "23:00", "gap": 5, "items": [
  {"module": "brk"},
  {"module": "read", "reps": 2, "minutes": 25, "values": {"book": "Example Book"}},
  {"name": "Dentist", "icon": "🦷", "start": "14:00", "minutes": 45, "guessed": ["minutes"]}
]}}

Rules
- items are in the order I'll do them. Each has "module" (an id from the list below, if one fits) or a "name" with an "icon".
- minutes: whole minutes, 1 to 600, for every task. With "reps" it is the length of ONE set, and "rest" is the minutes between sets.
- guessed: on each task, list the fields I didn't tell you, such as ["minutes"]. For start, bed or gap of the whole day, put "guessed" inside "plan". Never present a guess as something I said.
- start on a task: only if it must begin at that time (24-hour "14:00"). Otherwise leave it out; doneby works out the times.
- type: "timer" (default), "tick" (just do it), "sets" (with "reps") or "counter" (with "goal" and "unit").
- size: "small", "medium" or "big", for how much it matters. Tasks with sets can't be small.
- values: details such as the book. checks: a list of steps, not together with "reps".
- After midnight, add 24 to the hour: "25:30" is 01:30.
- Don't add waking up, going to bed or breaks as tasks. Use start, bed, gap or "breakBefore" (minutes).
- If I already have a plan below, return the whole plan with my changes. Keep every "id", keep finished tasks as they are, and use null to clear a field.
- note: one short line telling me what you guessed or couldn't fit.`

export interface PromptInfo {
  /** e.g. "Monday 2026-12-28" */
  day?: string
  /** HH:MM */
  now?: string
  wake?: string
  bed?: string
  modules: Module[]
  /** what is already on the day, if anything */
  plan?: Plan | null
  /** a summary of recent days */
  recent?: string
}

/** One line per activity: enough to choose one and fill in its details. */
const line = (m: Module) =>
  '- ' +
  m.id +
  ': ' +
  m.name +
  ', ' +
  (m.reps ? m.reps + ' sets of ' : '') +
  m.minutes +
  ' min' +
  (m.type && m.type !== 'timer' && m.type !== 'sets' ? ', ' + m.type : '') +
  (m.goal ? ', goal ' + m.goal + (m.unit ? ' ' + m.unit : '') : '') +
  (m.fields?.length
    ? ', details: ' +
      m.fields
        .map(
          f => f.key + (f.label && f.label.toLowerCase() !== f.key.toLowerCase() ? ' (' + f.label + ')' : ''),
        )
        .join(', ')
    : '')

/** The whole prompt. It ends where the user starts typing. */
export function planningPrompt(p: PromptInfo) {
  const about = [
    p.day && 'The plan is for ' + p.day + '.',
    p.now && 'It is ' + p.now + ' now.',
    p.wake && 'I usually get up at ' + p.wake + '.',
    p.bed && 'I usually go to bed at ' + p.bed + '.',
  ].filter(Boolean)
  return (
    PLAN_RULES +
    (about.length ? '\n\n' + about.join(' ') : '') +
    '\n\nMy activities (id: name)\n' +
    p.modules.map(line).join('\n') +
    (p.plan && p.plan.items.length
      ? '\n\nAlready on my plan\n```json\n' + JSON.stringify({ doneby: 2, plan: p.plan }) + '\n```'
      : '') +
    (p.recent ? "\n\nMy recent days, for typical lengths only. Don't copy them.\n" + p.recent : '') +
    '\n\nMy day, in my own words:\n'
  )
}
