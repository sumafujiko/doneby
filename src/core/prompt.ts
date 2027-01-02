// The text doneby hands to an AI: it turns a ramble about a day into a plan card (core/card.ts) in the first answer, or
// what is different into a short change card (core/changeCard.ts), and what somebody wants to keep into a few lines for the
// library (core/share.ts). It works alone, without anything about the user. Pure:
// the caller passes what it knows. The skill (scripts/make-skill.mjs) is made of PLAN_RULES too, so the
// two can't drift apart. PLAN_RULES is also printed in SCHEMA.md so it can be copied from there
// (tests/format.test.ts keeps the two the same).
import type { Module, Plan } from './format'
import { plain, writeCard } from './card.ts'

export const GUIDE_URL = 'https://github.com/sumafujiko/doneby/blob/main/SCHEMA.md'

export const APP_URL = 'https://sumafujiko.github.io/doneby/'

const PLAIN =
  'Talk to me in plain, friendly words, in my language. Keep it short. I may not know anything about AI or computers: never say JSON, code, file, format, module or import to me.'

/** Keeping to what the person said: the same for a new plan and for a change. */
const KEEP = `Keep what I said
- Everything I said I'll do is on the card, small things too. Add nothing I didn't say: no tasks, no steps, no breaks, no getting up or going to bed.
- "Up" and "Bed" only if I said when, for this day. Never fill them in, not even from my usual times.
- Titles and names (a book, game, film, course, project or person): keep my own words. Never guess one, complete it, correct it or look it up. If it isn't exactly one of my saved tags and I haven't confirmed the exact title, put "(unconfirmed)" right after it, like "book: the blue one (unconfirmed)".
- A long task is one line with its whole length: "write the report, two hours" is "Write the report · 2 h". Never cut it into pieces of 25 minutes or any other length, and never add breaks to it.
- Sets only if I say sets or rounds. "A set", "a round" or "a session" means one. More only if I say so.
- What you had to guess gets "(guess)" right after it. Never present a guess as something I said.
- What you don't know, leave out: how long something took, when it began, when it ended. Never fill it in, never work it out yourself. done/by works out what follows and asks me for the rest with one tap.`

const CARD = `The plan card looks like this
\`\`\`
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
\`\`\`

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
- If I mean one of my saved tags, write it as "tag: " and its exact words. If more than one could be meant, keep my words and mark them "(unconfirmed)".`

/** The short card for a small change (core/changeCard.ts). */
const CHANGE = `When I change something
- A small change: a change card, with one line for each thing that is new, changed or removed, and nothing else. Everything you don't mention stays as it is. It looks like this:
\`\`\`
done/by change · 2026-12-30
New: Pharmacy · 15 min · after Walk
Changed: Dentist · at 17:00
Removed: Laundry
\`\`\`
- If I only add one thing, that is one "New:" line and nothing else. Never repeat, move or shorten the rest: done/by moves it along, and fixed times stay. "Reading for an hour now" is "New: Reading · 60 min · first".
- Something that goes on during a task that is there already: "New: Podcast · during Walk".
- Start each line with "New:", "Changed:" or "Removed:". Call the task exactly what my card calls it.
- After a changed task, write only what is different, in the same words as on a plan card. "no fixed time" takes its time away, "no coffee" takes the coffee off. "with Kim" names everyone who comes along now, "with nobody" means I go alone.
- "State: Ill · from 14:00" on a line of its own adds a state or changes its times. "Removed: State: Ill" takes it off.
- Say where a task goes with "after Walk", "before Cooking", "first" or "last", if it matters.
- What I've finished meanwhile is "✓ Walk · finished 14:10".
- A big change, when most of the day is different: a whole new plan card. Keep my names, and what is finished with its ticks and times.
- Never remove or change something I've finished.`

/** Making something of one's own for the library (core/share.ts reads it). */
const MAKE = `When I ask for something of my own in done/by, to use again and again
- An activity is something I do, like Planks. A bundle is an activity with things inside it, like a walk with a podcast. A tracker is a value I log, like weight or mood.
- Choose the one that fits what I describe and answer with it right away, in one code block. One thing per block of lines. It looks like one of these:
\`\`\`
done/by share
activity: Planks
icon: 🧱
minutes: 5
size: medium
sets: 3
what counts: the time
details: Variation, Weight (number)
\`\`\`
\`\`\`
done/by share
bundle: Walk and listen
activity: Walk
minutes: 45
inside: Podcast, Coffee
\`\`\`
\`\`\`
done/by share
tracker: Mood
kind: number
unit: of 10
how often: once a day
\`\`\`
- The first line is always "done/by share". Keep the words before the colon in English, and use my words after it.
- Activity: "size" is small, medium, big or anchor. "sets: 3" only for sets, "count to: 50 cards" only for counting. "time: open" when it takes as long as it takes. "what counts" is "the time" or "a tick". "link: Name = https://..." only for a link I gave you. Leave out every line you don't need.
- Bundle: one level only. Nothing in "inside" adds time.
- Tracker: "kind" is number, count or "yes or no". "how often" is "once a day" or "many times a day".
- Never put names of people or places in it, or anything private I told you.
- Below it write only this line, in my language: Tap Copy on it, open done/by (${APP_URL}), then tap Paste my plan. It goes into my library.`

export const PLAN_RULES = `Help me plan my day for done/by, a planner that tells me when I'll be done.
I'll ramble about my day at the end. Turn it into a plan card I can copy.
${PLAIN}

How we do it
1. Give me the plan card in your first answer, in one code block, so that it gets a Copy button. Don't show me a list first and don't ask me to say yes.
2. Ask first only if the answer would really change the day and you can't make a sensible guess: then one short question, once. If I don't answer it, give me the card anyway. Never ask how long something I did took: done/by asks me that itself.
3. Never ask how long something like a shower, a meal, cooking, a walk or cleaning takes. Those are open: they take what they take, and done/by learns my usual time.
4. Below the card write only these two lines, in my language:
Tap Copy on the card, open done/by (${APP_URL}), then tap Paste my plan.
If something is wrong or changes, just tell me.
5. When I tell you what to change, answer with a card right away too: a short change card for a small change, a whole plan card for a big one.

${KEEP}

${CARD}

${CHANGE}

${MAKE}`

/** The prompt for making an activity, a bundle or a tracker with an AI. It ends where the person starts typing. */
export const MAKE_START = 'Help me make something of my own for done/by'
export const MAKE_WORDS = 'What I want, in my own words:'
export const makePrompt = (words = '') => `${MAKE_START}, a planner that tells me when I'll be done.
${PLAIN}

Answer in your first message. Ask one short question first only if you can't tell what I mean.

${MAKE}

If there is nothing after the next line, ask me one short question and wait for my answer: what would I like to keep track of or do?

${MAKE_WORDS}
${words.trim()}`

/** For a day that has a plan already. */
export const CHANGE_RULES = `Help me change my day in done/by, a planner that tells me when I'll be done.
My day as it is now is on the card further down. What I want to change comes after it, at the very end.
${PLAIN}

How we do it
1. Answer with a card right away, in one code block, so that it gets a Copy button: a short change card for a small change, a whole plan card for a big one. Don't show me a list first and don't ask me to say yes.
2. Ask first only if the answer would really change the day and you can't make a sensible guess: then one short question.
3. Below the card write only these two lines, in my language:
Tap Copy on the card, open done/by (${APP_URL}), then tap Paste my plan.
If something is wrong or changes again, just tell me.

${CHANGE}

${KEEP}

${CARD}

${MAKE}`

/** For a day that was tapped together in My day: the AI thinks along, and gives back the whole card. */
export const FILL_RULES = `Help me fill in my day in done/by.
It tells me when I'll be done with what matters today, and keeps a true record of my day. My tasks are on the card below, what I say about them at the very end. Use plain words, in my language.

Think along
- You may change anything on the card if what I say means it: order, times, lengths, sizes, the big one.
- Think about time. Use what I say: "first", "then", "before", "after", "while", "half eleven" (11:30). I don't talk in the order of my day. The rest goes where it belongs: washing and breakfast soon after getting up, dinner in the evening, after the tasks. Fill free time, but what I say as a row ("Anki, then read") stays together. Nothing still to come is before now. At the end check by the clock: does this day make sense?
- What I set or finished stays, unless I say otherwise. No task goes missing or is there twice without my word. "about" and "(guess)" are done/by's own numbers: change them freely.
- I dictate, so words are often wrong. Understand what I meant: "anchor review" next to Anki is just Anki. If a title sounds like one of my titles below, take that one as it is there. If you can't know, write what you heard and "(unconfirmed)" after it. Never invent anything.

Your answer
1. My whole card in one code block. Don't ask first.
2. Under it, in at most two short lines: what you moved, and why.
Only if I said nothing at the end, ask first, in one message: what has a fixed time, in what order, and what is the big one today? Add that I may also say who, where and which book.

The card
- One line for each task with everything on it, in the order of the day: name, times, size, details, with " · " between them.
- "✓" is done, "-" still to come, "✗" not happening.
- "at 14:00" must start then, "around 19:00" is roughly. Write a time only like these two, also for what is done: never "just after 11:30" or "later on". Without a time it comes right after the line before it. Done: "08:00-08:30". Length: "45 min".
- "the big one" is the one thing I really want to get done today: I'm done after it, and after all that stands before it. "bigger" is work, sports, study. "everyday" is small stuff. "optional" is what I may leave out.
- "with Sam, Kim", "place: Old Park", "coffee", "book: Example Book", "film: …", "dish: …", "project: …", "note: …". Keep the word before the colon in English.
- Breaks only if I ask: a line "Breaks 10 min", "no breaks" or "10 min break after Anki".
- Leave out what I didn't say. Never write "not specified" or "unknown".
- "during Walk" goes on at the same time as Walk. So is an errand or a coffee on a walk: "Shopping · during Walk".
- A meal is one line with its cooking. Only if I said so: "cooked" or "cooking 45 min", "takeaway", "eating out".
- Small things one only ticks (teeth, vitamins, the bin) have no length.
- What I forgot to tap is a new line, but only if nothing on the card is it: a film is TV.

For example, at 09:05 my card says
\`\`\`
- Write the report · 60 min
- Call · 30 min
- Breakfast · about 15 min
- Dinner · around 19:00 (guess)
\`\`\`
and I say "call with Kim at ten, I eat something before that, toast. Dinner is leftovers. And then the report, that's the main thing". Your answer:
\`\`\`
- Breakfast · about 15 min · dish: toast
- Call · at 10:00 · 30 min · with Kim
- Write the report · 60 min · the big one
- Dinner · around 19:00 (guess) · dish: leftovers
\`\`\`
Breakfast is before your call now, and dinner stays in the evening.`

export interface PromptInfo {
  /** e.g. "Monday 2026-12-28" */
  day?: string
  /** HH:MM */
  now?: string
  /** it is after midnight, and the day goes on */
  night?: boolean
  wake?: string
  bed?: string
  modules: Module[]
  /** what is already on the day, if anything */
  plan?: Plan | null
  /** how long things really take me: activity name and minutes */
  usual?: { name: string; minutes: number }[]
  /** the tags I saved, per activity, newest first */
  tags?: { name: string; tags: string[] }[]
  /** saved bundles: the name, the outer activity and what is inside. No people, no places. */
  bundles?: { name: string; outer: string; inside: string[]; minutes: number }[]
  /** what I skipped lately, most often first */
  skipped?: string[]
  /** what is being done right now */
  doing?: string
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

const tagLines = (tags: PromptInfo['tags']) =>
  tags?.length
    ? '\n\nMy saved tags. These titles are confirmed: use their exact words, and only when I clearly mean them.\n' +
      tags.map(t => '- ' + t.name + ': ' + t.tags.map(x => '"' + plain(x) + '"').join(', ')).join('\n')
    : ''

const bundleLines = (list: PromptInfo['bundles']) =>
  list?.length
    ? '\n\nMy saved bundles. When I say the name of one, write its outer activity and what is inside it.\n' +
      list
        .map(
          b =>
            '- ' +
            plain(b.name) +
            ': ' +
            plain(b.outer) +
            ' · ' +
            b.minutes +
            ' min, with ' +
            b.inside.map(plain).join(', '),
        )
        .join('\n')
    : ''

/** Where the person's own words start, at the end of each prompt. What is pasted back up to here is no answer. */
export const OWN_WORDS = [
  'My day, in my own words:',
  'What changes, in my own words:',
  'What I want to say about it, in my own words:',
] as const
/** How each prompt begins. */
export const STARTS = [
  'Help me plan my day for done/by',
  'Help me change my day in done/by',
  'Help me fill in my day in done/by',
] as const
/**
 * The answer in what was copied. Somebody may copy a whole chat, or the prompt by mistake: its own examples are no
 * answer. `prompt`: one of doneby's texts was in it.
 */
export function answerIn(text: string): { text: string; prompt: boolean } {
  if (![...STARTS, MAKE_START].some(s => text.includes(s))) return { text, prompt: false }
  const at = Math.max(...[...OWN_WORDS, MAKE_WORDS].map(w => text.lastIndexOf(w)))
  return { text: at < 0 ? '' : text.slice(at), prompt: true }
}

/** When nothing is written at the end, the AI asks instead of making something up. */
const IF_EMPTY = [
  'If there is nothing after the next line, ask me one short question and wait for my answer: what else do I want to do?',
  'If there is nothing after the next line, ask me one short question and wait for my answer: what has changed?',
  'If there is nothing after the next line, ask me those questions and wait for my answer.',
] as const
/** What time it is, and what follows from that: only for a day that is going on. */
const nowLines = (p: PromptInfo) =>
  p.now
    ? [
        'It is ' +
          p.now +
          ' now' +
          (p.night ? ', after midnight, but for me this day goes on until I sleep.' : '.'),
        'Plan from now on: nothing I still have to do may be at a time before ' +
          p.now +
          (p.night ? ' tonight' : '') +
          '. If a time I say has gone by, leave the time away and tell me in one short line under the card.',
        p.bed &&
          'If something no longer fits before I go to bed, leave it on the card, after what matters more, and tell me which in one short line under the card.',
      ]
    : []

/** The prompt for changing a day that has a plan: the card as it is now, with ticks and times. */
export function changePrompt(p: PromptInfo & { plan: Plan; done?: string }) {
  const about = [
    p.day && 'The card is for ' + p.day + '.',
    ...nowLines(p),
    p.now &&
      p.bed &&
      'I usually go to bed at ' + p.bed + '. That is only for seeing what fits: leave it off the card.',
    p.doing && 'I am doing this right now: ' + plain(p.doing) + '.',
    p.done && 'As it is, done/by says I will be done by ' + p.done + '.',
  ].filter(Boolean)
  return (
    CHANGE_RULES +
    tagLines(p.tags) +
    bundleLines(p.bundles) +
    (about.length ? '\n\n' + about.join(' ') : '') +
    '\n\nMy card now\n```\n' +
    writeCard(p.plan, id => p.modules.find(m => m.id === id)?.name) +
    '\n```\n\n' +
    IF_EMPTY[1] +
    '\n\n' +
    OWN_WORDS[1] +
    '\n'
  )
}

/** The prompt for a day that was tapped together: its card, and the titles I had lately for what is on it. */
export function fillPrompt(
  p: PromptInfo & {
    plan: Plan
    titles?: { name: string; field: string; titles: string[] }[]
    /** what there is to log: names and units, never a value */
    trackers?: { name: string; unit?: string }[]
  },
) {
  return (
    FILL_RULES +
    (p.trackers?.length
      ? '\n\nMy trackers\nA value I tell you for one of these is a line of its own and no task, like "Weight · 70 kg".\n' +
        p.trackers.map(t => '- ' + plain(t.name) + (t.unit ? ' · ' + plain(t.unit) : '')).join('\n')
      : '') +
    (p.titles?.length
      ? '\n\nMy titles lately\n' +
        p.titles
          .map(t => '- ' + plain(t.name) + ': ' + t.titles.map(x => '"' + plain(x) + '"').join(', '))
          .join('\n')
      : '') +
    (p.day || p.now ? '\n\n' : '') +
    [
      p.day && 'My card is for ' + p.day + '.',
      p.now &&
        'It is ' +
          p.now +
          ' now' +
          (p.night ? ', after midnight, but for me this day goes on until I sleep.' : '.'),
    ]
      .filter(Boolean)
      .join(' ') +
    '\n\nMy card now\n```\n' +
    writeCard(p.plan, id => p.modules.find(m => m.id === id)?.name, true) +
    '\n```\n\n' +
    IF_EMPTY[2] +
    '\n\n' +
    OWN_WORDS[2] +
    '\n'
  )
}

/** The whole prompt. It ends where the user starts typing. */
export function planningPrompt(p: PromptInfo) {
  const about = [
    p.day && 'The plan is for ' + p.day + '.',
    ...nowLines(p),
    (p.wake || p.bed) &&
      'I usually ' +
        [p.wake && 'get up at ' + p.wake, p.bed && 'go to bed at ' + p.bed].filter(Boolean).join(' and ') +
        '. That is only for seeing what fits: leave it off the card.',
    // without a task there is no card to read it from
    p.plan?.wake && !p.plan.items.length && 'I woke up at ' + p.plan.wake + ' today.',
    p.doing && 'I am doing this right now: ' + plain(p.doing) + '.',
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
    tagLines(p.tags) +
    bundleLines(p.bundles) +
    (p.skipped?.length
      ? '\n\nI skipped these lately, so make them optional unless I say otherwise: ' +
        p.skipped.join(', ') +
        '.'
      : '') +
    (p.plan && p.plan.items.length
      ? '\n\n' +
        'My day so far. Put it on your card too, as it is: what is finished keeps its tick and its time. Plan the rest after it.' +
        '\n```\n' +
        writeCard(p.plan, names) +
        '\n```'
      : '') +
    '\n\n' +
    IF_EMPTY[0] +
    '\n\n' +
    OWN_WORDS[0] +
    '\n'
  )
}
