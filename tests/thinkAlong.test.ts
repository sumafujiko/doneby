// The AI may move things, and the reader forgives a broken line: what its answer does to a day that was tapped together.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const M = await load<typeof import('../src/core/myDay')>('../src/core/myDay.ts')
const C = await load<typeof import('../src/core/card')>('../src/core/card.ts')
const F = await load<typeof import('../src/core/format')>('../src/core/format.ts')
const A = await load<typeof import('../src/core/apply')>('../src/core/apply.ts')
const P = await load<typeof import('../src/core/prompt')>('../src/core/prompt.ts')
const N = await load<typeof import('../src/core/news')>('../src/core/news.ts')
const T = await load<typeof import('../src/core/titles')>('../src/core/titles.ts')
const { layOut, unblock } = await load<typeof import('../src/core/sense')>('../src/core/sense.ts')
const { known: words } = await load<typeof import('../src/core/useDetails')>('../src/core/useDetails.ts')
const { kindOf } = await load<typeof import('../src/core/filter')>('../src/core/filter.ts')
const { isOptional } = await load<typeof import('../src/core/kind')>('../src/core/kind.ts')
const { setBig, deciding } = await load<typeof import('../src/core/doneBy')>('../src/core/doneBy.ts')

const { NAMES } = await load<typeof import('../src/core/names')>('../src/core/names.ts')
const DATE = '2031-05-06'
const at = (h: number, m = 0) => new Date(2031, 4, 6, h, m).getTime()
const hm = (t?: number | null) => (t ? new Date(t).toTimeString().slice(0, 5) : '')
const NOW = at(10, 24)
const tapped = (ids: string) => {
  const d = { date: DATE, items: [], coffee: [], tapped: true, wokeAt: NOW } as unknown as Day
  for (const id of ids.split(' ')) {
    M.addThing(d, M.thingOf(id)!.tpl, 'next', NOW)
    layOut(d, { now: NOW, wake: NOW, gap: 5, len: i => i.m })
  }
  return d
}
const EIGHT = 'teeth walk read shower brk dinner anki language-output'
const names = (d: Day) => d.items.map(i => i.t)
const read = (text: string) => C.readCard(text, { today: DATE, words: words() })!.plan
const put = (d: Day, card: string) => {
  const plan = F.checkFile({ doneby: 2, plan: read(card) }).file!.plan!
  return A.applyPlan(d, plan, { date: DATE, happened: true, now: NOW, mode: 'fill' })
}
const get = (d: Day, t: string) => d.items.find(i => i.t === t)!

test('a line that holds only details belongs to the task above it, with a dash or without', () => {
  for (const line of [
    '- optional',
    'optional',
    '  optional',
    '· optional',
    '* *optional*',
    '- **Optional**',
  ]) {
    const p = read(`doneby plan · ${DATE}\n- Anki · 20 min\n- Language output · 25 min\n${line}`)
    assert.deepEqual(
      p.items.map(i => [i.name, !!i.optional]),
      [
        ['Anki', false],
        ['Language output', true],
      ],
      line,
    )
  }
  const p = read(`doneby plan · ${DATE}
- Walk · at 11:30
· with Sam
· coffee
- Reading · 25 min
book: The Quiet Hour
- Breakfast
- dish: porridge · 15 min
- Dinner ·
around 19:00 · note: warm it up`)
  assert.deepEqual(
    p.items.map(i => i.name),
    ['Walk', 'Reading', 'Breakfast', 'Dinner'],
  )
  const [walk, reading, brk, dinner] = p.items
  assert.deepEqual([walk.start, walk.with, walk.counts], ['11:30', ['Sam'], { coffee: 1 }])
  assert.deepEqual(reading.values, { book: 'The Quiet Hour' })
  assert.deepEqual([brk.values, brk.minutes], [{ dish: 'porridge' }, 15])
  assert.deepEqual([dinner.around, dinner.description], ['19:00', 'warm it up'])
})
test('an unsure title on a line of its own keeps its mark', () => {
  const p = read(`doneby plan\n- Reading · 25 min\n- book: the quite our (unconfirmed)`)
  assert.deepEqual(p.items[0].values, { book: 'the quite our' })
  assert.deepEqual(p.items[0].guessed, ['unconfirmed:book'])
})
test('what can be a task of its own stays one', () => {
  for (const l of [
    'Coffee',
    'Podcast',
    'Gym: legs',
    'Call Sam',
    'Lunch with Sam',
    '14:00 Dentist',
    'Shower · open',
  ]) {
    const p = read(`doneby plan\n- Walk · 30 min\n- ${l}`)
    assert.equal(p.items.length, 2, l)
  }
  assert.ok(!read('doneby plan\n- optional\n- Walk · 30 min').items.some(i => /optional/i.test(i.name!)))
})
test('words around the card, numbers and a list of what moved are no tasks', () => {
  const p = read(`Sure! Here's your day:

**doneby plan · ${DATE}**
1. **Brush teeth** · 5 min
2. **Walk** · at 11:30 · with Sam

What I moved:
- Your walk is at half eleven now, so breakfast comes first.
I put Anki before reading.`)
  assert.deepEqual(
    p.items.map(i => i.name),
    ['Brush teeth', 'Walk'],
  )
})

test('everyday counts like any other task, optional does not, and both are read back', () => {
  const p = read(
    'doneby plan\n- Brush teeth · 5 min · everyday\n- Film · 90 min · optional\n- Gym · 1 h · bigger\n- Report · 1 h · the big one',
  )
  assert.deepEqual(
    p.items.map(i => [i.priority, i.optional]),
    [
      ['routine', false],
      [undefined, true],
      ['keystone', undefined],
      ['anchor', undefined],
    ],
  )
  assert.deepEqual(C.readCard(C.writeCard(p))!.plan.items, p.items)
  const d = A.applyPlan({ date: DATE, items: [], coffee: [] } as unknown as Day, p, {
    date: DATE,
    mode: 'update',
    now: NOW,
  }).day
  assert.deepEqual(
    d.items.map(i => isOptional(i)),
    [false, true, false, false],
  )
})

test('the answer of the real test: the order is the one of the answer, eight tasks stay eight', () => {
  const was = tapped(EIGHT),
    r = put(
      was,
      `\`\`\`
doneby plan · ${DATE}
Up 10:24 (guess)
- Brush teeth · 5 min · everyday
- Shower · about 10 min
- Breakfast · about 15 min · dish: porridge
- Walk · at 11:30 · with Sam · coffee
- Anki · about 20 min
- Reading · 25 min · book: The Quiet Hour
- Language output · 25 min
- optional
- Dinner · around 19:00 (guess) · note: heat up food
\`\`\`
I put breakfast before your walk.`,
    ),
    d = r.day
  assert.deepEqual(names(d), [
    'Brush teeth',
    'Shower',
    'Breakfast',
    'Walk',
    'Anki',
    'Reading',
    'Language output',
    'Dinner',
  ])
  assert.equal(hm(get(d, 'Walk').at), '11:30')
  assert.equal(hm(get(d, 'Dinner').around), '19:00')
  assert.equal(get(d, 'Dinner').laid, get(d, 'Dinner').around)
  assert.equal(d.tapped, undefined)
  const n = N.newsOf(was, d)
  assert.deepEqual(n.moved.map(id => d.items.find(i => i.id === id)!.t).sort(), ['Anki', 'Walk'])
  assert.deepEqual([n.details, n.fresh, n.off], [5, [], []])
})
test('another big one takes the gold from the one before', () => {
  const was = tapped('anki read')
  setBig(was, get(was, 'Anki').id, true)
  const d = put(was, 'doneby plan\n- Anki · 20 min\n- Reading · 25 min · the big one').day
  assert.equal(get(d, 'Reading').prio, 'anchor')
  assert.notEqual(get(d, 'Anki').prio, 'anchor')
  // no word about it: it stays
  const e = put(was, 'doneby plan\n- Anki · 20 min\n- Reading · 25 min').day
  assert.equal(get(e, 'Anki').prio, 'anchor')
})
test('a dinner that was moved waits for its hour no longer, one that stayed does', () => {
  const was = tapped('read dinner anki')
  assert.ok(get(was, 'Dinner').laid)
  const d = put(was, 'doneby plan\n- Dinner · about 30 min\n- Reading · 25 min\n- Anki · 20 min').day
  assert.equal(get(d, 'Dinner').around, undefined)
  const e = put(was, 'doneby plan\n- Anki · 20 min\n- Reading · 25 min\n- Dinner · about 30 min').day
  assert.equal(hm(get(e, 'Dinner').around), hm(get(was, 'Dinner').around))
})
test('the fewest things that moved', () => {
  assert.deepEqual(N.movedIn(['a', 'b', 'c', 'd'], ['a', 'd', 'b', 'c']), ['d'])
  assert.deepEqual(N.movedIn(['a', 'b'], ['a', 'x', 'b']), [])
  assert.deepEqual(N.movedIn(['a', 'b', 'c'], ['c', 'b', 'a']).length, 2)
})

const past = (date: string, t: string, values: Item['values']): Day =>
  ({
    date,
    coffee: [],
    items: [{ id: 'x' + date, k: 'read', t, m: 25, status: 'done', values }],
  }) as unknown as Day
test('the last titles of the tasks of today go along, and the one that sounds alike comes first', () => {
  const days = [
      past('2031-04-28', 'Reading', { book: 'The Quiet Hour' }),
      past('2031-05-01', 'Reading', { book: 'Salt Roads' }),
      past('2031-05-02', 'Reading', { book: 'The quiet hour' }),
    ],
    d = tapped('read anki walk'),
    l = T.titlesOn(d.items, days)
  assert.deepEqual(l, [{ name: 'Reading', field: 'book', titles: ['The quiet hour', 'Salt Roads'] }])
  const sent = P.fillPrompt({ modules: [], plan: A.tappedPlan(d), titles: l, now: '10:24' })
  assert.match(sent, /My titles lately\n- Reading: "The quiet hour", "Salt Roads"/)
  assert.deepEqual(T.closest('the quite hour', ['Salt Roads', 'The Quiet Hour']), [
    'The Quiet Hour',
    'Salt Roads',
  ])
  assert.equal(kindOf(d.items[0]), 'read')
})
test('the text for the AI is short, and its own example reads like an answer', () => {
  assert.ok(P.FILL_RULES.length < 3500, String(P.FILL_RULES.length))
  const boxes = [...P.FILL_RULES.matchAll(/```\n([\s\S]*?)```/g)].map(
    m => C.readCard('doneby plan\n' + m[1])!.plan,
  )
  assert.deepEqual(
    boxes[1].items.map(i => i.name),
    ['Breakfast', 'Call', 'Write the report', 'Dinner'],
  )
  assert.notEqual(boxes[0].items[0].name, boxes[1].items[0].name)
})

test('an answer that puts too much before a fixed time: what does not fit comes right after it', () => {
  const was = tapped('read anki language-output walk'),
    o = { now: NOW, wake: NOW, gap: 5, len: (i: Item) => i.m },
    d = put(
      was,
      'doneby plan\n- Reading · 25 min\n- Anki · 20 min\n- Language output · 25 min\n- Walk · at 11:30\n- Gym · at 11:00',
    ).day
  unblock(d, o)
  assert.deepEqual(names(d), ['Reading', 'Gym', 'Walk', 'Anki', 'Language output'])
  // what fits stays as the answer has it, also when there is free time
  const e = put(
    was,
    'doneby plan\n- Walk · at 11:30\n- Anki · 20 min\n- Reading · 25 min\n- Language output',
  ).day
  unblock(e, o)
  assert.deepEqual(names(e), ['Walk', 'Anki', 'Reading', 'Language output'])
})

test('the card of a tapped day comes back as it went: nothing changed', () => {
  const was = tapped('shower brk gym tv dinner'),
    card = C.writeCard(A.tappedPlan(was), undefined, true)
  assert.doesNotMatch(card, /fills the gap/)
  for (const text of [card, card.replace(/(- TV · [^·]*)· [^\n]*/, '$1· fills the gap')]) {
    const r = put(was, text),
      n = N.newsOf(was, r.day)
    assert.deepEqual([n.moved, n.fresh, n.more, n.other, n.off], [[], [], [], [], []], text)
    assert.equal(get(r.day, 'TV').m, get(was, 'TV').m)
  }
})
test('what goes on during a task is a detail of that one, and done by knows of it', () => {
  const was = tapped('walk laundry clean lunch'),
    { day } = put(
      was,
      'doneby plan\n- Walk\n- Take out the trash · during Walk\n- Laundry · 45 min\n- Cleaning · during Laundry\n- Lunch',
    ),
    n = N.newsOf(was, day),
    id = (t: string) => get(day, t).id
  assert.deepEqual(n.fresh, [])
  assert.equal(n.details, 1)
  assert.deepEqual(n.more, [id('Walk')])
  assert.ok(n.moved.includes(id('Laundry')) && !n.moved.includes(id('Cleaning')))
  const open = day.items.filter(i => i.status === 'todo' && !i.parent)
  assert.equal(deciding(day.items, open, day).open.at(-1)!.t, 'Laundry')
})
test('a title that was cut off has no dots at its end', () => {
  const it = read('doneby plan\n- Reading · book: The Lantern Keeper’s… (unconfirmed)').items[0]
  assert.equal(it.values!.book, 'The Lantern Keeper’s')
  assert.deepEqual(it.guessed, ['unconfirmed:book'])
})

test('an appointment that got its name is still one task; a forgotten one is not swallowed', () => {
  const was = tapped('anki read appointment groceries'),
    card = 'doneby plan\n- Anki\n- Reading\n- Dentist · at 14:15 · 30 min\n- Shopping',
    { day } = put(was, card)
  assert.deepEqual(names(day), ['Anki', 'Reading', 'Dentist', 'Shopping'])
  const it = get(day, 'Dentist')
  assert.equal(it.id, get(was, 'Appointment').id)
  assert.deepEqual([kindOf(it), hm(it.at), it.m], ['appointment', '14:15', 30])
  // the laundry was only left out: both are there
  const e = put(tapped('walk laundry dinner'), 'doneby plan\n- Walk\n- Call the bank\n- Dinner').day
  assert.equal(e.items.length, 4)
})

test('an answer in English to a Japanese day doubles nothing', () => {
  const was = tapped('teeth language-output gym')
  for (const it of was.items) it.t = NAMES[it.t][0]
  const { day } = put(was, 'doneby plan\n- Brush teeth\n- Gym\n- Language output')
  assert.equal(day.items.length, 3)
})

test('a time in words is a time, and one part that can’t be read takes no other with it', () => {
  const card = `doneby plan
✓ Walk · just after 11:30 · coffee · with Sam
✓ Shopping · milk
- Cooking · later on · about 45 min
- Dinner · about 30 min`
  const p = read(card).items
  assert.deepEqual([p[0].start, p[0].with, Object.keys(p[0].counts ?? {})], ['11:30', ['Sam'], ['coffee']])
  assert.ok(!p[0].description)
  assert.deepEqual([p[2].minutes, p[2].description], [45, undefined])
  const NOON = at(13),
    plan = F.checkFile({ doneby: 2, plan: read(card) }).file!.plan!,
    empty = { date: DATE, items: [], coffee: [], tapped: true, wokeAt: at(9) } as unknown as Day,
    { day } = A.applyPlan(empty, plan, { date: DATE, happened: true, now: NOON, mode: 'fill' })
  assert.equal(hm(get(day, 'Walk').startAt), '11:30')
  assert.ok(get(day, 'Shopping').startAt! >= get(day, 'Walk').doneAt!)
  assert.equal(get(day, 'Cooking').parent, get(day, 'Dinner').id)
  assert.equal(get(day, 'Cooking').lead, 45)

  const open = (w: string) => read('doneby plan\n- Walk · ' + w + ' · with Sam').items[0],
    want: [string, string][] = [
      ['just after 11:30', '11:30'],
      ['shortly before nine', '09:00'],
      ['half past two', '14:30'],
      ['about 3pm', '15:00'],
      ['around quarter to six', '17:45'],
      ['a bit after 4', '16:00'],
      ['nearly noon', '12:00'],
      ['roughly half eleven', '11:30'],
      ['about ten past seven in the evening', '19:10'],
      ['towards 18:00', '18:00'],
    ]
  const got = want.map(([w]) => [w, open(w).around] as [string, string | undefined])
  // in the morning or the afternoon: that depends on the day, the clock face doesn't
  const face = (t?: string) => t && (+t.slice(0, 2) % 12) + t.slice(2)
  assert.deepEqual(
    got.map(([w, t]) => [w, face(t)]),
    want.map(([w, t]) => [w, face(t)]),
  )
  for (const [w] of want) assert.deepEqual([open(w).with, open(w).description], [['Sam'], undefined], w)
  for (const w of ['later on', 'a bit later', 'at some point'])
    assert.equal(open(w).description, undefined, w)
  // no time at all
  assert.equal(open('about 45 min').around, undefined)
  assert.equal(open('from 2 to 3pm').around, undefined)
  const m = read(
    'doneby plan\n- Dinner · at 19:00 · takeaway\n- Lunch · eating out\n- Breakfast · cooking 10 min',
  ).items
  assert.deepEqual(
    m.map(i => [i.made, i.cook]),
    [
      ['takeaway', undefined],
      ['out', undefined],
      ['cooked', 10],
    ],
  )
  const was = tapped('dinner lunch'),
    after = put(was, 'doneby plan\n- Lunch · takeaway\n- Dinner · cooking 20 min').day
  assert.equal(get(after, 'Lunch').made, 'takeaway')
  assert.equal(after.items.find(i => i.parent === get(after, 'Dinner').id)?.lead, 20)
  const back = read(C.writeCard({ date: DATE, items: m } as Parameters<typeof C.writeCard>[0])).items
  assert.deepEqual(
    back.map(i => [i.made, i.cook]),
    m.map(i => [i.made, i.cook]),
  )
})
