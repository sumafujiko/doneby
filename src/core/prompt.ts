// The text doneby hands to an AI: it turns a ramble about a day into a plan card (core/card.ts) in the first answer. It works alone, without anything about the user. Pure: the caller passes what it knows. PLAN_RULES is also printed in SCHEMA.md so it can be copied from there (tests/prompt.test.ts keeps
// the two the same).
import type { Module, Plan } from './format'
import { plain, writeCard } from './card.ts'

export const GUIDE_URL = 'https://github.com/sumafujiko/doneby/blob/main/SCHEMA.md'

export const APP_URL = 'https://sumafujiko.github.io/doneby/'

export const PLAN_RULES = `Help me plan my day for doneby, a planner that tells me when I'll be done.
I'll ramble about my day at the end. Turn it into a plan card I can copy.
Talk to me in plain, friendly words, in my language. Keep it short. I may not know anything about AI or computers: never say JSON, code, file, format, module or import to me.

How we do it
1. Give me the plan card in your first answer, in one code block, so that it gets a Copy button. Don't show me a list first and don't ask me to say yes.
2. Ask first only if the answer would really change the day and you can't make a sensible guess: then one or two short questions, once. If I don't answer them, give me the card anyway.
3. Never ask how long something like a shower, a meal, cooking, a walk or cleaning takes. Those are open: they take what they take, and doneby learns my usual time.
4. Below the card write only these two lines, in my language:
Tap Copy on the card, open doneby (${APP_URL}), then tap Paste my plan.
If something is wrong or changes, just tell me.
5. When I tell you what to change, give me the whole card again with that changed.

Keep what I said
- Everything I said I'll do is on the card, small things too. Add nothing I didn't say: no tasks, no steps, no breaks, no getting up or going to bed.
- "Up" and "Bed" only if I said when, for this day. Never fill them in, not even from my usual times.
- Titles and names (a book, game, film, course, project or person): keep my own words. Never guess one, complete it, correct it or look it up. If it isn't exactly one of my saved tags and I haven't confirmed the exact title, put "(unconfirmed)" right after it, like "book: the blue one (unconfirmed)".
- "A set", "a round" or "a session" means one. More only if I say so.
- What you had to guess gets "(guess)" right after it. Never present a guess as something I said.

The plan card looks like this
\`\`\`
doneby plan · 2026-12-30
Up 09:00

MUST-DOS · done by 18:00
✓ Laundry · finished this morning
✓ Breakfast · finished 09:40
- Desk work · until about 14:00
- Reading · 2 x 25 min · main thing · book: Example Book
- Walk · open
- Podcast · during Walk
- Dentist · at 16:00 · 45 min (guess) · important (guess)
- Food shopping · open · steps: milk, rice, onions
- Cooking · around 19:00 · open · dish: curry

FREE TIME
- Gaming · fills the gap
\`\`\`

Rules for the card
- First line: "doneby plan" and the date, as year-month-day.
- One task per line, in the order I'll do them. "- " is still to do, "✓ " is done, with "finished 09:40" or "finished this morning", as I said it.
- After the name, separate everything with " · ". Every task still to do gets one of these, unless it has an end or is done during another:
  "25 min" or "2 x 25 min" for a set length (reading, study, focused work, appointments);
  "open" for what takes as long as it takes (shower, meals, cooking, walks, shopping, cleaning);
  "fills the gap" for what I do until the next thing or until bed (gaming, videos, relaxing).
- Times, the way I said them. Use 24-hour times. After midnight, write 01:30.
  "at 14:00" only for things that must start then;
  "around 19:00" when I said roughly when;
  "until about 14:00" when I said how long it goes on.
- "during Walk" for something I do at the same time as another task on the card. It is a line of its own.
- How much it matters comes next, in one of these words. doneby gives each its colour:
  "main thing" (gold): what I call the main or the big thing today. One task, two at most.
  "important" (purple): it really should happen today.
  "optional" (grey): nice to have, or free time. If I say the rest of the day is free, everything in that rest is optional.
  Nothing for every other must-do (blue). Don't call something important because it is long. If I didn't say it but you think so, write "important (guess)".
- If one thing I said needs another first (cooking needs the shopping), put that one first and give it the same word: a step the main thing needs is a main thing too.
- doneby works out when I'll be done from everything that isn't optional. Free time and "fills the gap" are optional already.
- Details go last, like "book: Example Book", "project: Website", "steps: wash, hang" or "note: bring the letter". Keep the word before the colon in English. What I said about a task and doesn't fit anywhere else goes into its note.
- Parts of the day are lines in capitals, such as MUST-DOS, WORK or FREE TIME, with "done by 18:00" if they have an end. Leave them out on a simple day.
- If I mean one of my saved tags, write it as "tag: " and its exact words. If more than one could be meant, keep my words and mark them "(unconfirmed)".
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
    (p.wake || p.bed) &&
      'I usually ' +
        [p.wake && 'get up at ' + p.wake, p.bed && 'go to bed at ' + p.bed].filter(Boolean).join(' and ') +
        '. That is only for seeing what fits: leave it off the card.',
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
      ? '\n\nI skipped these lately, so make them optional unless I say otherwise: ' +
        p.skipped.join(', ') +
        '.'
      : '') +
    (p.plan && p.plan.items.length
      ? '\n\nThe card I have now\n```\n' + writeCard(p.plan, names) + '\n```'
      : '') +
    '\n\nMy day, in my own words:\n'
  )
}
