// Loose words in a card: during another task, around a time, until about a time, finished this morning, a guess.
import './load.ts'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const C = await load<typeof import('../src/core/card')>('../src/core/card.ts')
const F = await load<typeof import('../src/core/format')>('../src/core/format.ts')
const A = await load<typeof import('../src/core/apply')>('../src/core/apply.ts')
const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const X = await load<typeof import('../src/core/exchange')>('../src/core/exchange.ts')
const I = await load<typeof import('../src/core/inside')>('../src/core/inside.ts')
const H = await load<typeof import('../src/core/history')>('../src/core/history.ts')
const { atDate, hm } = await load<typeof import('../src/core/time')>('../src/core/time.ts')
const { S } = await load<typeof import('../src/core/state')>('../src/core/state.ts')

const D = P.LIVE_DATE
/** Put a day on screen: Edit shows its own copy of today, made afresh from it. */
const show = (d: Day) => {
  S.day = d
  S.edit = null
}
const day = (items: object[] = [], o = {}): Day =>
  ({
    date: D,
    items,
    coffee: [],
    brief: {},
    v3: 1,
    v4: 1,
    planStart: atDate('10:00', D),
    ...o,
  }) as unknown as Day
const row = (t: string) => C.readCard('doneby plan\n- ' + t)!.plan.items[0]
const read = (lines: string) =>
  F.checkFile({ doneby: 2, plan: C.readCard('doneby plan · ' + D + '\n' + lines)!.plan }).file!.plan!
const put = (lines: string, on = day(), o = {}) =>
  A.applyPlan(on, read(lines), { date: D, mode: 'update', happened: true, now: atDate('21:00', D), ...o })
beforeEach(() => {
  S.viewDate = D
  S.timer = null
  S.screen = 'edit'
  S.set.rest = 0
})

test('during, in the words people use', () => {
  for (const t of [
    'Podcast · during Walk',
    'Podcast · during the Walk',
    'Podcast · while on Walk',
    'Podcast · Walk中',
    'Podcast · beim Walk',
  ])
    assert.deepEqual([row(t).during, row(t).guessed], ['Walk', undefined], t)
})
test('a soft time is not a fixed one', () => {
  for (const t of [
    'Dinner · around 19:00',
    'Dinner · ~19:00',
    'Dinner · about 7pm',
    'Dinner · 19時ごろ',
    'Dinner · gegen 19 Uhr',
    'Dinner around 19:00',
    'Dinner · at around 19:00',
  ])
    assert.deepEqual([row(t).around, row(t).start, row(t).guessed], ['19:00', undefined, undefined], t)
  assert.equal(row('Dinner · at 19:00').start, '19:00')
  assert.equal(row('Reading · about 25 min').minutes, 25)
})
test('until about a time', () => {
  for (const t of [
    'Desk work · until about 14:00',
    'Desk work · until 14:00',
    'Desk work · 14時頃まで',
    'Desk work · bis etwa 14 Uhr',
  ])
    assert.deepEqual([row(t).until, row(t).kind, row(t).guessed], ['14:00', 'open', undefined], t)
  assert.deepEqual(
    [
      row('Desk work · at 13:00 · until about 14:00').minutes,
      row('Desk work · at 13:00 · until about 14:00').start,
    ],
    [60, '13:00'],
  )
  assert.equal(row('Desk work · 45 min · until about 14:00').around, '13:15')
  assert.deepEqual(
    [
      row('Games · fills the gap · until about 18:00').kind,
      row('Games · fills the gap · until about 18:00').until,
    ],
    ['fill', '18:00'],
  )
})
test('finished this morning', () => {
  for (const t of [
    'Laundry · finished this morning',
    'Laundry · done in the morning',
    'Laundry · 今朝終了',
    'Laundry · fertig heute Morgen',
  ])
    assert.deepEqual(
      [row(t).status, row(t).doneAbout, row(t).doneAt, row(t).guessed],
      ['done', 'morning', undefined, undefined],
      t,
    )
  assert.deepEqual(
    [row('Laundry · finished earlier today').status, row('Laundry · finished earlier today').guessed],
    ['done', undefined],
  )
})
test('a guessed importance keeps its mark, and none of this asks for a check', () => {
  assert.deepEqual(
    [row('Email · important (guess)').priority, row('Email · important (guess)').guessed],
    ['keystone', ['priority']],
  )
  const it = put('- Email · important (guess)').day.items[0]
  assert.deepEqual([it.prio, it.prioGuess], ['keystone', true])
})

const CARD = `- Walk · open
- Podcast · 30 min · during Walk
- Dinner · around 19:00 · 45 min
✓ Laundry · finished this morning`

test('a task during another sits inside it and adds no time', () => {
  const { day: d, changes } = put(CARD)
  const by = (t: string) => d.items.find(i => i.t === t)!
  assert.equal(by('Podcast').parent, by('Walk').id)
  assert.ok(
    changes.every(c => !c.guessed),
    'nothing to check',
  )
  assert.deepEqual(
    [hm(by('Laundry').doneAt), by('Laundry').early, by('Laundry').doneAbout],
    ['10:00', true, 'morning'],
  )
  show(d)
  const p = P.project()
  assert.equal(p.map[by('Podcast').id], undefined)
  assert.equal(hm(p.map[by('Dinner').id]), '19:00')
  // dinner is a meal: the day is done before it
  assert.equal(hm(P.finish(p).tasks), hm(P.endOf(by('Walk'), p)))
  assert.deepEqual(
    P.todo().map(i => i.t),
    ['Walk', 'Dinner'],
  )
})
test('the preview of a pasted plan says the same times as the plan itself', () => {
  const d = put(CARD + '\n- Desk work · until about 21:30\n- Email · 15 min').day
  show(d)
  const p = P.project(),
    o = X.outlook(d, D, Date.now())
  assert.deepEqual(o.starts, p.map)
  assert.equal(o.done, P.finish(p).tasks)
})
test('a soft time that is over just moves on, and is no problem', () => {
  const d = put('- Report · 20 min\n- Tea · around 10:10 · 10 min').day
  show(d)
  const p = P.project()
  assert.equal(hm(p.map[d.items[1].id]), '10:25')
  assert.deepEqual(P.pinIssues(p), {})
})
test('until about: it takes the time until then', () => {
  const d = put('- Desk work · until about 14:00\n- Tea · 10 min').day
  show(d)
  const p = P.project()
  assert.equal(P.dur(d.items[0]), 240)
  assert.equal(hm(p.map[d.items[1].id]), '14:05')
})
test('the card written back says the same, and reads the same again', () => {
  const d = put(CARD + '\n- Email · important (guess)\n- Desk work · open · until about 21:30').day
  const card = C.writeCard(A.dayToPlan(d, false))
  for (const s of [
    'during Walk',
    'around 19:00',
    'finished this morning',
    'important (guess)',
    'until about 21:30',
  ])
    assert.ok(card.includes(s), s + '\n' + card)
  const again = A.applyPlan(day(), C.readCard(card)!.plan, {
    date: D,
    mode: 'update',
    happened: true,
    now: atDate('21:00', D),
  }).day
  assert.equal(C.writeCard(A.dayToPlan(again, false)), card)
  // and as a file
  const full = A.applyPlan(day(), A.dayToPlan(d, true), {
    date: D,
    mode: 'update',
    happened: true,
    now: 0,
  }).day
  assert.deepEqual(full.items, d.items)
})
test('when the outer task is not on the day, nothing is lost and it says so', () => {
  const { day: d, changes } = put('- Podcast · 30 min · during Swimming\n- Tea · 10 min')
  assert.equal(d.items[0].parent, undefined)
  assert.match(d.items[0].d!, /during Swimming/)
  assert.deepEqual(changes[0].guessed, ['during'])
})
test('finishing the outer task finishes what went on during it; it counts, its time does not', () => {
  const d = put(CARD).day,
    walk = d.items.find(i => i.t === 'Walk')!
  walk.m = 40
  walk.status = 'done'
  walk.doneAt = atDate('12:00', D)
  assert.deepEqual(
    I.finishInside(walk, d.items, walk.doneAt).map(i => i.t),
    ['Podcast'],
  )
  const h = H.dayHeat(d)
  assert.deepEqual([h.done, h.total], [3, 4])
  assert.equal(h.minutes, 40 + d.items.find((i: Item) => i.t === 'Laundry')!.m)
})
test('one that is still open when the outer one is over stands on its own again', () => {
  const d = put(CARD).day,
    [walk, pod] = ['Walk', 'Podcast'].map(t => d.items.find(i => i.t === t)!)
  walk.status = 'done'
  assert.equal(I.isInside(pod, d.items), false)
  pod.status = 'done'
  assert.equal(I.isInside(pod, d.items), true)
})
test('a length that was given counts, also for what normally takes as long as it takes', () => {
  const [breakfast, lunch] = put('- Breakfast · 20 min\n- Lunch').day.items
  assert.deepEqual([breakfast.kind, breakfast.m], [undefined, 20])
  assert.equal(lunch.kind, 'open')
})
