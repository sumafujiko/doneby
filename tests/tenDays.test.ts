// The whole way of My day with an AI: a day is tapped together, the AI gets it as a card, the person says some details
// (or nothing), and an answer comes back, tidy or sloppy. Whatever the answer looks like, nothing that was tapped is lost
// or there twice. All days, people and places are invented.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const M = await load<typeof import('../src/core/myDay')>('../src/core/myDay.ts')
const S = await load<typeof import('../src/core/start')>('../src/core/start.ts')
const B = await load<typeof import('../src/core/bundle')>('../src/core/bundle.ts')
const C = await load<typeof import('../src/core/card')>('../src/core/card.ts')
const F = await load<typeof import('../src/core/format')>('../src/core/format.ts')
const A = await load<typeof import('../src/core/apply')>('../src/core/apply.ts')
const P = await load<typeof import('../src/core/prompt')>('../src/core/prompt.ts')
const X = await load<typeof import('../src/core/missing')>('../src/core/missing.ts')
const E = await load<typeof import('../src/core/editDraft')>('../src/core/editDraft.ts')

const { known: words } = await load<typeof import('../src/core/useDetails')>('../src/core/useDetails.ts')

const DATE = '2031-05-06',
  at = (t: string) => new Date(DATE + 'T' + t + ':00').getTime(),
  hm = (t?: number | null) => (t ? new Date(t).toTimeString().slice(0, 5) : '-')

/** Taps: "shower" puts it there, "shower>teeth" teeth inside the shower. `done | to come`. */
function tapped(now: string, wake: string, done: string, next = '', times: Record<string, string> = {}): Day {
  const d = {
    date: DATE,
    items: [],
    coffee: [],
    wokeAt: at(wake),
    wokeBy: ['guess', at(wake)],
  } as unknown as Day
  for (const [side, list] of [
    ['done', done],
    ['next', next],
  ] as const)
    for (const tap of list.split(' ').filter(Boolean)) {
      const [id, kid] = tap.split('>')
      M.addThing(d, M.thingOf(id)!.tpl, side, at(now))
      S.tidyStart(d, at(now))
      if (!kid) continue
      const host = d.items.filter(i => !i.parent && (i.status === 'done') === (side === 'done')).at(-1)!
      M.addThing(d, M.thingOf(kid)!.tpl, side, at(now))
      const last = d.items
        .filter(i => i.id !== host.id && !i.parent && (i.status === 'done') === (side === 'done'))
        .at(-1)!
      assert.ok(B.putInto(d, last.id, host.id, at(now)))
    }
  for (const [name, t] of Object.entries(times))
    S.setStart(
      d,
      d.items.find(i => i.t === name)!,
      at(t),
      at(now),
    )
  S.tidyStart(d, at(now))
  return d
}
/** What the AI gets, with what was said, and the day its answer makes. */
function way(d: Day, now: string, spoken: string, answer: string) {
  const sent = P.fillPrompt({
    day: 'Tuesday ' + DATE,
    now,
    modules: [],
    plan: A.tappedPlan(d),
    missing: X.missingOf(d.items),
  })
  assert.ok(sent.endsWith(P.OWN_WORDS[2] + '\n'))
  // every thing of the day is on the card that goes out
  const card = C.readCard(sent.slice(sent.indexOf('My card now')), { today: DATE })!
  assert.deepEqual(
    card.plan.items.map(i => i.name),
    d.items.map(i => i.t),
  )
  // somebody may copy the whole chat
  const read = C.readCard(P.answerIn(sent + spoken + '\n\n' + answer).text, { today: DATE, words: words() })!
  assert.ok(read, 'reads as a card')
  const plan = F.checkFile({ doneby: 2, plan: read.plan }).file!.plan!
  return A.applyPlan(d, plan, { date: DATE, happened: true, now: at(now), mode: 'fill' })
}
const line = (i: Item) =>
  [
    (i.parent ? '> ' : '') + (i.status === 'done' ? '✓ ' : '- ') + i.t,
    i.with?.map(p => '+' + p.t).join(' '),
    i.place && '@' + i.place.t,
    ...Object.values(i.values || {}).map(String),
    i.d && '(' + i.d + ')',
  ]
    .filter(Boolean)
    .join(' ')
const say = (d: Day) => d.items.map(line)
/** Every tapped thing is still there, once, and nothing is there that nobody said. */
function nothingLost(was: Day, now: Day, fresh: string[] = [], off: string[] = []) {
  const ids = now.items.map(i => i.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const i of was.items) assert.equal(ids.includes(i.id), !off.includes(i.t), i.t)
  assert.deepEqual(
    now.items.filter(i => !was.items.some(w => w.id === i.id)).map(i => i.t),
    fresh,
  )
}

test('1, a morning plan, a tidy answer: who and which book', () => {
  const d = tapped('08:00', '07:30', 'shower', 'walk read'),
    r = way(
      d,
      '08:00',
      'the walk is with Sam and I read the example book',
      `Here is your card:
\`\`\`
doneby plan · 2031-05-06
Up 07:30 (guess)
✓ Shower · 07:30-07:40 (guess)
- Walk · open · with Sam
- Reading · 25 min · book: the example book
\`\`\`
Tap Copy on the card.`,
    )
  nothingLost(d, r.day)
  assert.deepEqual(say(r.day), ['✓ Shower', '- Walk +Sam', '- Reading the example book'])
  assert.equal(hm(r.day.items[0].startAt), '07:30')
  // only what was said is different
  assert.deepEqual(
    E.dayChanges(d, r.day).map(c => c.item.t),
    ['Walk', 'Reading'],
  )
})
test('2, a day logged at 16:00 with something inside: details on what is over', () => {
  const d = tapped('16:00', '10:30', 'shower>teeth brk walk', 'read dinner'),
    r = way(
      d,
      '16:00',
      'breakfast was eggs, I walked with Kim in the old park',
      `doneby plan · 2031-05-06
Up 10:30 (guess)
✓ Shower · 10:30-10:40 (guess)
✓ Brush teeth · during Shower
✓ Breakfast · 10:40-10:55 (guess) · dish: eggs
✓ Walk · 10:55-11:25 (guess) · with Kim · place: old park
- Reading · 25 min
- Dinner · 30 min`,
    )
  nothingLost(d, r.day)
  assert.deepEqual(say(r.day), [
    '✓ Shower',
    '> ✓ Brush teeth',
    '✓ Breakfast eggs',
    '✓ Walk +Kim @old park',
    '- Reading',
    '- Dinner',
  ])
  assert.deepEqual(r.changes.map(c => c.kind).sort(), ['changed', 'changed', 'same', 'same', 'same', 'same'])
})
test('3, two walks on one day: each keeps its own company', () => {
  const d = tapped('18:00', '08:00', 'walk lunch walk', 'dinner', { Walk: '09:00' }),
    second = d.items.filter(i => i.t === 'Walk')[1],
    r = way(
      d,
      '18:00',
      'the second walk was with Sam',
      `doneby plan · 2031-05-06
✓ Walk · from 09:00 · 30 min
✓ Lunch · done
✓ Walk · ${hm(second.startAt)}-${hm(second.doneAt)} (guess) · with Sam
- Dinner · 30 min`,
    )
  nothingLost(d, r.day)
  assert.deepEqual(
    r.day.items.filter(i => i.t === 'Walk').map(i => i.with?.[0]?.t),
    [undefined, 'Sam'],
  )
  assert.equal(r.day.items[0].known?.s?.[0], 'told')
})
test('4, a sloppy answer forgets two things and the ticks: they stay', () => {
  const d = tapped('14:00', '08:00', 'shower brk', 'gym groceries dinner'),
    r = way(
      d,
      '14:00',
      'dinner is curry',
      `doneby plan
- Shower
- Gym · open
- Dinner · dish: curry`,
    )
  nothingLost(d, r.day)
  assert.deepEqual(say(r.day), ['✓ Shower', '✓ Breakfast', '- Gym', '- Shopping', '- Dinner curry'])
  assert.deepEqual(
    r.missing!.map(i => i.t),
    ['Breakfast', 'Shopping'],
  )
})
test('5, a sloppy answer renames, doubles and adds headings', () => {
  const d = tapped('09:00', '08:00', 'shower', 'work gym read'),
    r = way(
      d,
      '09:00',
      'reading the example book after the gym',
      `**doneby plan · 2031-05-06**
MUST-DOS
✓ Take a shower · finished 08:10
- Work · 8 h
- Go to the gym · open
- Gym · open
FREE TIME
- Read · 25 min · book: Example Book`,
    )
  nothingLost(d, r.day)
  assert.deepEqual(say(r.day), ['✓ Shower', '- Work', '- Gym', '- Reading Example Book'])
  assert.equal(r.day.blocks, undefined)
  assert.equal(r.day.items[3].prio, 'routine')
})
test('6, things that were forgotten are added where they belong, done and to come', () => {
  const d = tapped('15:00', '09:00', 'shower lunch', 'dinner'),
    r = way(
      d,
      '15:00',
      'I also called the bank at 11, and I have to do the laundry before dinner',
      `doneby plan · 2031-05-06
✓ Shower · 09:00-09:10 (guess)
✓ Call the bank · from 11:00 · 10 min
✓ Lunch · 09:10-09:40 (guess)
- Laundry · open
- Dinner · 30 min`,
    )
  nothingLost(d, r.day, ['Call the bank', 'Laundry'])
  assert.deepEqual(say(r.day), ['✓ Shower', '✓ Call the bank', '✓ Lunch', '- Laundry', '- Dinner'])
  assert.deepEqual(
    r.day.items.slice(0, 3).map(i => hm(i.startAt)),
    ['09:00', '11:00', '11:10'],
  )
})
test('7, one thing isn’t happening: only that goes', () => {
  const d = tapped('08:00', '07:00', '', 'brk work gym dinner'),
    answers = [
      'doneby plan · 2031-05-06\n- Breakfast · 15 min\n- Work · 8 h\n✗ Gym\n- Dinner · 30 min',
      'doneby change · 2031-05-06\nRemoved: Gym',
      'doneby plan · 2031-05-06\n- Breakfast\n- Work\nRemoved: Gym\n- Dinner',
    ]
  for (const a of answers) {
    const r = way(d, '08:00', 'no gym today', a)
    nothingLost(d, r.day, [], ['Gym'])
    assert.deepEqual(say(r.day), ['- Breakfast', '- Work', '- Dinner'])
  }
})
test('8, times: mine stay, guesses give way to what I say', () => {
  const d = tapped('20:00', '08:00', 'shower brk walk lunch', 'dinner', { Walk: '11:00' }),
    r = way(
      d,
      '20:00',
      'lunch was at half past one, for an hour, dinner at nine',
      `doneby plan · 2031-05-06
✓ Shower · 08:00-08:10 (guess)
✓ Breakfast · 08:10-08:25 (guess)
✓ Walk · 11:00-11:30
✓ Lunch · 13:30-14:30
- Dinner · at 21:00 · 30 min`,
    )
  nothingLost(d, r.day)
  assert.deepEqual(
    r.day.items.map(i => hm(i.status === 'done' ? i.startAt : i.at)),
    ['08:00', '08:10', '11:00', '13:30', '21:00'],
  )
  const lunch = r.day.items[3]
  assert.deepEqual([hm(lunch.doneAt), lunch.known?.s?.[0]], ['14:30', 'told'])
})
test('9, nothing was said and the AI asked; only one question got an answer', () => {
  const d = tapped('22:00', '09:00', 'shower brk walk tv'),
    sent = P.fillPrompt({ modules: [], plan: A.tappedPlan(d), missing: X.missingOf(d.items), now: '22:00' })
  assert.match(sent, /Details that are still missing\n(?:- .+\n?)+/)
  assert.match(sent, /- Walk: with whom, place/)
  assert.match(sent, /at most five questions/)
  const r = way(
    d,
    '22:00',
    '',
    `Who was on the walk, and what did you watch?

Example Film!

\`\`\`
doneby plan · 2031-05-06
✓ Shower · 09:00-09:10 (guess)
✓ Breakfast
✓ Walk
✓ TV · film: Example Film
\`\`\``,
  )
  nothingLost(d, r.day)
  assert.ok(say(r.day).some(l => l.includes('Example Film')))
})
test('10, a change card for something that is over, and a coffee on it', () => {
  const d = tapped('16:00', '09:00', 'shower>teeth walk', 'gym read'),
    r = way(
      d,
      '16:00',
      'got a coffee on the walk, with Robin. and a podcast at the gym',
      `doneby change · 2031-05-06
Changed: Walk · with Robin · coffee
New: Podcast · during Gym`,
    )
  nothingLost(d, r.day, ['Podcast'])
  assert.deepEqual(say(r.day), [
    '✓ Shower',
    '> ✓ Brush teeth',
    '✓ Walk +Robin',
    '- Gym',
    '> - Podcast',
    '- Reading',
  ])
  assert.equal(r.day.items[2].linked?.coffee?.n, 1)
})
test('11, another walk this evening is a new one', () => {
  const d = tapped('12:00', '08:00', 'walk', 'lunch'),
    r = way(
      d,
      '12:00',
      'another walk at six with Sam',
      'doneby plan · 2031-05-06\n- Lunch · 30 min\n- Walk · at 18:00 · with Sam',
    )
  nothingLost(d, r.day, ['Walk'])
  assert.deepEqual(say(r.day), ['✓ Walk', '- Lunch', '- Walk +Sam (Straight out the door.)'])
  // and one that only says more than the first is no mistake either
  const two = way(d, '12:00', '', 'doneby plan · 2031-05-06\n✓ Walk\n✓ Walk · with Kim\n- Lunch')
  nothingLost(d, two.day, ['Walk'])
})
test('12, the same answer twice changes nothing more', () => {
  const d = tapped('16:00', '09:00', 'shower>teeth walk', 'gym read'),
    a =
      'doneby plan · 2031-05-06\n✓ Shower\n✓ Brush teeth · during Shower\n✓ Walk · with Sam\n- Gym\n- Reading · book: Example Book\n- Laundry · open',
    one = way(d, '16:00', '', a).day,
    two = way(one, '16:00', '', a)
  nothingLost(one, two.day)
  assert.deepEqual(E.dayChanges(one, two.day), [])
})
