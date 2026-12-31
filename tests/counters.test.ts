// Things that count themselves wherever they are mentioned (core/counters.ts): reading a text, and a day without
// counting anything twice. Made-up places only.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Module } from '../src/core/format.ts'
import type { Day, Item } from '../src/core/types.ts'

const { readMention } = (await import('../src/core/counters.ts')) as typeof import('../src/core/counters')
const { builtinModules, coffeesOn, countedOn, counterOf, counters } =
  (await import('../src/core/modules.ts')) as typeof import('../src/core/modules')
const { S } = (await import('../src/core/state.ts')) as typeof import('../src/core/state')
const { checkFile } = (await import('../src/core/format.ts')) as typeof import('../src/core/format')
const { dayToPlan, applyPlan } = (await import('../src/core/apply.ts')) as typeof import('../src/core/apply')
const { mergeDay3Way } = (await import('../src/core/syncMerge.ts')) as typeof import('../src/core/syncMerge')

const coffee = builtinModules().find(m => m.id === 'coffee')!
const T = new Date(2026, 4, 4, 9, 0).getTime()
const min = (n: number) => T + n * 60000
const item = (id: string, t: string, x: Partial<Item> = {}): Item => ({
  id,
  k: 'c',
  t,
  m: 30,
  w: 'mid',
  ic: '',
  status: 'done',
  ...x,
})
const day = (items: Item[], x: Partial<Day> = {}): Day => ({ date: '2026-05-04', items, coffee: [], ...x })

test('a coffee is found in a text, with how many, where, which and how much', () => {
  const cases: [string, number, Record<string, unknown>?][] = [
    ['Walk with a coffee', 1, {}],
    ['coffee at Example Café, 3.50€', 1, { where: 'Example Café', spend: 3.5 }],
    ['Walk, then 2 coffees at home', 2, { where: 'Home' }],
    ['two cups of coffee', 2, {}],
    ['coffee x3', 3, {}],
    ['flat white @ Testbar €4', 1, { where: 'Testbar', drink: 'Flat white', spend: 4 }],
    ['a coffee, a flat white', 1, { drink: 'Flat white' }],
    ['cappuccino and later an espresso', 2, { drink: 'Cappuccino, Espresso' }],
    ['coffee in the park with a friend', 1, { where: 'park' }],
    ['coffee in the morning', 1, {}],
    ['at 9 coffee', 1, {}],
    ['10:30 coffee', 1, {}],
    ['30 min coffee', 1, {}],
    ['Coffee at Testbar 4.20, groceries 45€', 1, { where: 'Testbar', spend: 4.2 }],
    ['groceries 45€, coffee 3€', 1, { spend: 3 }],
    ['散歩しながらコーヒー', 1, {}],
    ['コーヒーを2杯', 2, {}],
    ['散歩、テスト喫茶でコーヒー', 1, { where: 'テスト喫茶' }],
    ['家でカフェラテ', 1, { where: 'Home', drink: 'Latte' }],
    ['Spaziergang mit zwei Kaffees im Testcafé', 2, { where: 'Testcafé' }],
    ['Kaffee zu Hause', 1, { where: 'Home' }],
  ]
  for (const [text, n, values] of cases) {
    const got = readMention(text, coffee)
    assert.equal(got?.n, n, text)
    if (values) assert.deepEqual(got!.values, values, text)
  }
})

test('the word alone is not enough when the thing is not there', () => {
  for (const text of [
    'no coffee today',
    'ohne Kaffee',
    'buy coffee',
    'coffee beans',
    'clean the coffee machine',
    'coffee-free day',
    'matcha latte',
    '抹茶ラテ',
    'コーヒー豆を買う',
    'コーヒーなし',
    'Kaffeemaschine putzen',
    'Walk',
    '',
  ])
    assert.equal(readMention(text, coffee), null, text)
})

test('a planned coffee counts once it happened, a ticked step at once', () => {
  assert.equal(coffeesOn(day([item('a', 'Walk with a coffee', { status: 'todo' })])), 0)
  assert.equal(coffeesOn(day([item('a', 'Walk with a coffee', { status: 'dropped' })])), 0)
  assert.equal(coffeesOn(day([item('a', 'Walk with a coffee')])), 1)
  const steps = { status: 'todo' as const, checks: [{ t: 'coffee', ok: true }, { t: 'coffee' }] }
  assert.equal(coffeesOn(day([item('a', 'Morning', steps)])), 1)
})

test('nothing is counted twice', () => {
  const walk = item('w', 'Walk with a coffee', { d: 'coffee at Testbar', startAt: min(0), doneAt: min(30) })
  assert.equal(coffeesOn(day([walk])), 1, 'name and note')
  assert.equal(
    coffeesOn(day([walk], { coffee: [{ t: min(10), w: 'Testbar', p: 3 }] })),
    1,
    'tapped during it',
  )
  assert.equal(coffeesOn(day([walk], { coffee: [{ t: min(90), w: 'Home', p: 0 }] })), 2, 'tapped later')
  assert.equal(
    coffeesOn(day([walk, item('k', 'Coffee', { parent: 'w' })])),
    1,
    'its own task inside the walk',
  )
  assert.equal(coffeesOn(day([walk], { wrap: { raw: 'Nice walk. Had a coffee.' } })), 1, 'notes for tonight')
  assert.equal(coffeesOn(day([walk], { wrap: { raw: 'Had 3 coffees today' } })), 3, 'the notes know of more')
  assert.equal(coffeesOn(day([], { wrap: { raw: 'Coffee tomorrow.' } })), 0)
  const own = item('c', 'Coffee', { k: 'coffee', values: { cups: 2, where: 'Home' } })
  const cups = [
    { t: min(1), w: 'Home', p: 0 },
    { t: min(2), w: 'Home', p: 0 },
  ]
  assert.equal(coffeesOn(day([own], { coffee: cups })), 2, 'the task filled in from the log')
  assert.equal(coffeesOn(day([own])), 2)
  assert.equal(coffeesOn(day([item('c', 'Coffee', { k: 'coffee' })])), 1, 'a coffee task without a number')
})

test('a correction by hand wins, also none at all', () => {
  const fixed = (n: number) =>
    item('w', 'Walk with a coffee', { counted: { coffee: { n, values: { where: 'X' } } } })
  assert.equal(coffeesOn(day([fixed(0)])), 0)
  const t = countedOn(day([fixed(2)]), counterOf('coffee')!)
  assert.deepEqual([t.n, t.values.where], [2, 'X'])
})

test('your own thing to count works the same way, with its own details', () => {
  const water: Module = {
    id: 'water',
    name: 'Water',
    minutes: 5,
    words: ['water', 'お水'],
    fields: [
      { key: 'amount', label: 'Amount', type: 'number', unit: 'ml' },
      { key: 'kind', label: 'Kind', type: 'text' },
    ],
  }
  assert.deepEqual(readMention('Run, 2 glasses of water 500 ml', water), { n: 2, values: { amount: 500 } })
  assert.deepEqual(readMention('water, kind: sparkling', water), { n: 1, values: { kind: 'sparkling' } })
  const old = S.set.mods
  S.set.mods = [water]
  try {
    const d = day([item('r', 'Run and water 300 ml')], {
      taps: [{ t: min(200), id: 'water', values: { amount: 200 } }],
    })
    const got = countedOn(d, counterOf('water')!)
    assert.deepEqual([got.n, got.values.amount], [2, 500])
  } finally {
    S.set.mods = old
  }
})

test('a coffee activity changed before it had words still counts; an empty list turns it off', () => {
  const old = S.set.mods
  try {
    S.set.mods = [{ id: 'coffee', name: 'My coffee', minutes: 10 }]
    assert.ok(counterOf('coffee')!.words!.length)
    S.set.mods = [{ id: 'coffee', name: 'My coffee', minutes: 10, words: [] }]
    assert.equal(counters().length, 0)
    assert.equal(coffeesOn(day([], { coffee: [{ t: T, w: 'Home', p: 0 }] })), 1, 'what was logged stays')
  } finally {
    S.set.mods = old
  }
})

test('words, the + button, corrections and taps survive files and sync', () => {
  const r = checkFile({ doneby: 2, modules: [{ name: 'Tea', words: ['tea', 'tea', ' '], button: true }] })
  assert.deepEqual(r.file!.modules![0].words, ['tea'])
  assert.equal(r.file!.modules![0].button, true)
  const d = day([item('w', 'Walk', { counted: { coffee: { n: 2 } } })], { taps: [{ t: T, id: 'tea' }] })
  const back = applyPlan(
    { date: d.date, items: [], coffee: [], brief: {} },
    JSON.parse(JSON.stringify(dayToPlan(d, true))),
    { date: d.date, happened: true, now: 0, mode: 'update' },
  ).day
  assert.deepEqual(back.taps, d.taps)
  assert.deepEqual(back.items[0].counted, d.items[0].counted)
  const meta = { localAt: 1, remoteAt: 2, localDev: 'a', remoteDev: 'b' }
  const base = day([]),
    a = day([], { taps: [{ t: 1, id: 'tea' }] }),
    b = day([], { taps: [{ t: 2, id: 'tea' }] })
  assert.equal(mergeDay3Way(base, a, b, meta)!.taps!.length, 2, 'taps on two devices both stay')
})

test('open counter items never block a finished day and their counts show in Stats totals', async () => {
  const { classifyPlayState } = await import('../src/features/now/playStates.ts')
  const { computeNumericTotals } = await import('../src/core/history.ts')
  const openWater = item('water', 'Water', {
    status: 'todo',
    type: 'counter',
    goal: 8,
    count: 3,
    unit: 'glasses',
    doneAt: undefined,
  })
  const doneTask = item('walk', 'Walk', { status: 'done' })
  assert.equal(
    classifyPlayState({ items: [doneTask, openWater], startedAt: min(0) }),
    'completed',
    'an open counter does not block a finished day',
  )
  const totals = computeNumericTotals([day([doneTask, openWater])], '2026-06-15')
  assert.ok(
    totals.some(t => t.label === 'Water (glasses)' && t.total === 3),
    'open counter count appears in Stats totals',
  )
})
