// The text doneby hands to an AI: it turns a ramble about a day into a plan card (core/card.ts), after agreeing on the
// plan in plain words. It works alone, without anything about the user. Pure: the caller passes what it knows. PLAN_RULES is also printed in SCHEMA.md so it can be copied from there (tests/prompt.test.ts keeps
// the two the same).
import type { Module, Plan } from './format'
import { plain, writeCard } from './card.ts'

export const GUIDE_URL = 'https://github.com/sumafujiko/doneby/blob/main/SCHEMA.md'

export const APP_URL = 'https://sumafujiko.github.io/doneby/'

export const PLAN_RULES = `Help me plan my day for doneby, a planner that tells me when I'll be done.
I'll ramble about my day at the end. Turn it into a clear plan with me, then give me a plan card I can copy.
Talk to me in plain, friendly words, in my language. Keep it short. I may not know anything about AI or computers: never say JSON, code, file, format, module or import to me.

How we do it
1. Ask me one round of short questions, five at most, and only about things that are missing and would change the plan. Good ones: When did you get up? When are you free, and until when? What has a fixed time? What is the main thing today? Which book, game or project? Roughly when is dinner? Does something need a step first (cooking may need a trip to the shop)? What have you already done, and roughly when? Ask about bedtime once at most, and not if you already know it.
2. Never ask how long something like a shower, a meal, cooking, a walk or cleaning takes. Those are open: they take what they take, and doneby learns my usual time.
3. Ask only once. If I skip a question, or say I don't know, carry on with a sensible guess. If nothing important is missing, skip the questions.
4. Then say "Here's what I think your plan is" and list it, grouped into parts of the day, one short line per task, with "(guess)" after anything I didn't tell you. End with: "Yes / Change something / More detail".
5. If I change something, show the list again. If I want more detail, go through the tasks with me (which book, how many rounds, steps), then show the list again.
6. Only after I say yes, give me the plan card in one code block, so that it gets a Copy button. Below it write only this, in my language:
Tap Copy on the card, open doneby (${APP_URL}), then tap Paste my plan.
7. If I want something different later, show the list, wait for my yes, and give me the whole card again.

The plan card looks like this
\`\`\`
doneby plan · 2026-12-30
Up 09:00 · Bed 23:30

MUST-DOS · done by 18:00
✓ Breakfast · finished 09:40
- Shower · open
- Reading · 2 x 25 min · main thing · book: Example Book
- Dentist · at 14:00 · 45 min (guess) · important
- Food shopping · open · steps: milk, rice, onions
- Cooking · open · dish: curry
- Tidy desk · 20 min · optional

FREE TIME
- Gaming · fills the gap
\`\`\`

Rules for the card
- First line: "doneby plan" and the date, as year-month-day. Second line: when I got up and when I go to bed, whichever you know.
- One task per line, in the order I'll do them. "- " is still to do, "✓ " is done, with "finished 09:40" if I said roughly when.
- After the name, separate everything with " · ". Every task still to do gets one of these three:
  "25 min" or "2 x 25 min" for a set length (reading, study, focused work, appointments);
  "open" for what takes as long as it takes (shower, meals, cooking, walks, shopping, cleaning);
  "fills the gap" for what I do until the next thing or until bed (gaming, videos, relaxing).
- How much it matters comes next, in one of these words. doneby gives each its colour:
  "main thing" (gold): the main thing today. One task, two at most.
  "important" (purple): it really should happen today.
  "optional" (grey): nice to have, or free time.
  Nothing for every other must-do (blue). Don't call something important because it is long.
- doneby works out when I'll be done from everything that isn't optional. So mark what could be left out as "optional"; free time and "fills the gap" are optional already.
- "at 14:00" only for things that must start then. Use 24-hour times. After midnight, write 01:30.
- Details go last, like "book: Example Book", "project: Website", "steps: wash, hang" or "note: bring the letter". Keep the word before the colon in English.
- Parts of the day are lines in capitals, such as MUST-DOS, WORK or FREE TIME, with "done by 18:00" if they have an end. Leave them out on a simple day.
- "(guess)" goes right after a thing I didn't tell you. Never present a guess as something I said.
- Titles and names (a book, game, film, course, project or person): keep my own words. Never guess one, complete it, correct it or look it up. If it isn't exactly one of my saved tags and I haven't confirmed the exact title, put "(unconfirmed)" right after it, like "book: the blue one (unconfirmed)", in the list too. A yes to the plan doesn't confirm a title.
- If I mean one of my saved tags, write it as "tag: " and its exact words. If more than one could be meant, ask me; if I don't say, keep my words and mark them "(unconfirmed)".
- If one thing needs another first, put it first, as its own task.
- Leave out getting up, going to bed and breaks. doneby adds breaks itself. Never invent tasks.
- If I already have a card below, keep its tasks, names and ticks, and change only what I ask.`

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
  /** how long things really take me: activity name and minutes */
  usual?: { name: string; minutes: number }[]
  /** the tags I saved, per activity, newest first */
  tags?: { name: string; tags: string[] }[]
  /** what I skipped lately, most often first */
  skipped?: string[]
}

const KIND = { clock: '', open: 'open', fill: 'fills the gap' }
/** One line per activity: enough to choose one and fill in its details. */
const line = (m: Module) =>
  '- ' +
  [
    m.name,
    m.kind && m.kind !== 'clock' ? KIND[m.kind] : (m.reps ? m.reps + ' x ' : '') + m.minutes + ' min',
    m.goal ? m.goal + ' ' + (m.unit || '') : '',
    m.fields?.length ? 'details: ' + m.fields.map(f => f.key).join(', ') : '',
  ]
    .filter(Boolean)
    .join(' · ')

/** The whole prompt. It ends where the user starts typing. */
export function planningPrompt(p: PromptInfo) {
  const about = [
    p.day && 'The plan is for ' + p.day + '.',
    p.now && 'It is ' + p.now + ' now.',
    p.wake && 'I usually get up at ' + p.wake + '.',
    p.bed && 'I usually go to bed at ' + p.bed + '.',
  ].filter(Boolean)
  const names = (id: string) => p.modules.find(m => m.id === id)?.name
  return (
    PLAN_RULES +
    (about.length ? '\n\n' + about.join(' ') : '') +
    '\n\nThings I often do. Use these names when they fit; anything else is fine too.\n' +
    p.modules.map(line).join('\n') +
    (p.usual?.length
      ? '\n\nHow long they really take me, on average. Use this to see what fits; still write "open" for open ones.\n' +
        p.usual.map(u => '- ' + u.name + ': ' + u.minutes + ' min').join('\n')
      : '') +
    (p.tags?.length
      ? '\n\nMy saved tags. These titles are confirmed: use their exact words, and only when I clearly mean them.\n' +
        p.tags.map(t => '- ' + t.name + ': ' + t.tags.map(x => '"' + plain(x) + '"').join(', ')).join('\n')
      : '') +
    (p.skipped?.length
      ? '\n\nI skipped these lately, so ask before you plan them: ' + p.skipped.join(', ') + '.'
      : '') +
    (p.plan && p.plan.items.length
      ? '\n\nThe card I have now\n```\n' + writeCard(p.plan, names) + '\n```'
      : '') +
    '\n\nMy day, in my own words:\n'
  )
}
