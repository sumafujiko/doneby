// 0.10: values for trackers in an AI's answer, words that say nothing, places in the order, and breaks.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const C = await load<typeof import('../src/core/card')>('../src/core/card.ts')
const A = await load<typeof import('../src/core/apply')>('../src/core/apply.ts')
const R = await load<typeof import('../src/core/rests')>('../src/core/rests.ts')
const P = await load<typeof import('../src/core/prompt')>('../src/core/prompt.ts')
const { trackers } = await load<typeof import('../src/core/trackers')>('../src/core/trackers.ts')

const DATE = '2031-05-06',
  NOW = new Date(2031, 4, 6, 12, 47).getTime()
const read = (lines: string) =>
  C.readCard(`doneby plan · ${DATE}\n${lines}`, { today: DATE, trackers: trackers() })!
const names = (l: { name?: string }[]) => l.map(i => i.name)

test('a weight is a value of the tracker and no task, however it is written', () => {
  for (const line of [
    '✓ Weigh myself · 70 kg',
    '- Weight · 70 kg',
    'Weight · 70 kg',
    'Weight: 70 kg',
    '✓ Weighed myself · finished 09:00 · 70 kg',
    '- Weight · 70',
  ]) {
    const c = read(line + '\n- Anki · 20 min')
    assert.deepEqual(c.tracked, [{ id: 'weight', value: 70 }], line)
    assert.deepEqual(names(c.plan.items), ['Anki'], line)
  }
  assert.deepEqual(read('- Weight · 70,4 kg').tracked, [{ id: 'weight', value: 70.4 }])
  assert.deepEqual(read('- Weight · 154 lb').tracked, [{ id: 'weight', value: 69.9 }])
})
test('without a value, or with one of something else, it stays a task', () => {
  const c = read('- Weigh myself\n- Weights · 30 min\n- Weigh the parcel · 2 kg\n- Anki · 20 min')
  assert.equal(c.tracked, undefined)
  assert.equal(c.plan.items.length, 4)
})
test('words that say nothing are never kept', () => {
  const c = read(
    [
      '- Reading · 25 min · book: [not specified] · place: unknown',
      '- Anki · 20 min · [not specified] · n/a',
      '- Language output · open · later · note: unknown',
      '- Dinner · later',
    ].join('\n'),
  )
  for (const i of c.plan.items)
    assert.deepEqual([i.values, i.description, i.place], [undefined, undefined, undefined], i.name)
  assert.equal(c.plan.items[3].around, '19:00')
  assert.equal(c.plan.items[2].around, undefined)
})
test('"after Reading" is a place in the order', () => {
  const c = read('- Language output · 25 min · after Reading\n- Anki · at 13:30 · 20 min\n- Reading · 25 min')
  assert.deepEqual(names(c.plan.items), ['Anki', 'Reading', 'Language output'])
  assert.ok(c.plan.items.every(i => !i.description && !i.after))
  const two = read('- A · after Reading\n- B · after Reading\n- Reading · 25 min')
  assert.deepEqual(names(two.plan.items), ['Reading', 'A', 'B'])
})
test('the AI can set breaks', () => {
  for (const c of [
    read('- Anki · 20 min · 10 min break after\n- Reading · 25 min'),
    read('- Anki · 20 min\n- Reading · 25 min\n10 min break after Anki'),
    read('- Anki · 20 min\n- Break · 10 min · after Anki\n- Reading · 25 min'),
  ]) {
    assert.deepEqual(names(c.plan.items), ['Anki', 'Reading'])
    assert.equal(c.plan.items[1].breakBefore, 10)
  }
  assert.equal(read('no breaks\n- Anki · 20 min').plan.gap, 0)
})

const item = (id: string, k: string, o: Partial<Item> = {}) =>
  ({ id, k, t: id, m: 20, w: 'mid', status: 'todo', ...o }) as Item
const day = (items: Item[], gap?: number) =>
  ({ date: DATE, items, coffee: [], ...(gap === undefined ? {} : { gap }) }) as unknown as Day
const gbs = (d: Day) => d.items.map(i => i.gb)

test('a new day has a break only between two things that take effort', () => {
  const d = day(
    [item('a', 'anki'), item('r', 'read'), item('b', 'brk'), item('g', 'gym'), item('w', 'walk')],
    0,
  )
  R.setRests(d)
  assert.deepEqual(gbs(d), [undefined, 5, undefined, undefined, undefined])
  // moved away it goes, and what a person set stays
  d.items = [d.items[1], d.items[2], { ...d.items[0], gb: 10 }, d.items[3]]
  R.setRests(d)
  assert.deepEqual(gbs(d), [undefined, undefined, 10, 5])
  R.setRests(d, 15)
  assert.deepEqual(gbs(d), [undefined, undefined, 10, undefined])
})
test('a day from before, and one with a length of its own, stays as it is', () => {
  for (const gap of [undefined, 10]) {
    const d = day([item('a', 'anki'), item('r', 'read')], gap)
    R.setRests(d)
    assert.deepEqual(gbs(d), [undefined, undefined])
    assert.equal(d.gap, gap)
  }
})
test('"no breaks" and "Breaks 10 min" hold for the day that is filled in', () => {
  const put = (top: string) => {
    const d = day([item('Anki', 'anki'), item('Reading', 'read')], 0),
      plan = read(top + '\n- Anki · 20 min\n- Reading · 25 min').plan,
      out = A.applyPlan(d, plan, { date: DATE, happened: true, now: NOW, mode: 'fill' }).day
    R.setRests(out)
    return [out.gap, ...gbs(out)]
  }
  assert.deepEqual(put('no breaks'), [0, 0, 0])
  assert.deepEqual(put('Breaks 10 min'), [10, undefined, undefined])
  assert.deepEqual(put(''), [0, undefined, 5])
})
test('the prompt names the trackers and never a value', () => {
  const t = P.fillPrompt({ modules: [], plan: { items: [] }, trackers: [{ name: 'Weight', unit: 'kg' }] })
  assert.match(t, /My trackers[\s\S]*- Weight · kg/)
})

const { S } = await load<typeof import('../src/core/state')>('../src/core/state.ts')
const PL = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const EA = await load<typeof import('../src/core/early')>('../src/core/early.ts')
const RO = await load<typeof import('../src/core/rough')>('../src/core/rough.ts')
const MIN = 60_000,
  T0 = Date.now()
const task = (id: string, o: Partial<Item> = {}) =>
  ({ id, k: id, t: id, ic: '', m: 20, w: 'mid', status: 'todo', kind: 'clock', prio: 'steady', ...o }) as Item
/** Anki in 43 minutes, and Reading, the big one, 5 minutes after it. */
function testDay(o: Partial<Item> = {}) {
  S.day = {
    date: PL.LIVE_DATE,
    gap: 0,
    startedAt: T0 - MIN,
    coffee: [],
    brief: {},
    items: [task('anki', { at: T0 + 43 * MIN }), task('read', { m: 25, gb: 5, prio: 'anchor', ...o })],
  } as unknown as Day
  S.viewDate = PL.LIVE_DATE
  S.screen = 'play'
  S.timer = S.rest = null
  return S.day!
}
const inMin = (t: number) => Math.round((t - T0) / MIN)

test('until the first fixed time it is free, to the minute', () => {
  const d = testDay()
  assert.equal(EA.freeTill(T0), d.items[0].at)
  assert.equal(EA.freeTill(T0 + 42 * MIN), d.items[0].at)
  assert.equal(EA.freeTill(T0 + 43 * MIN), undefined)
})
test('beginning early: the next one moves up, or stays where it is, and both times are true', () => {
  const d = testDay(),
    c = EA.earlyChoice()!
  assert.deepEqual([c.next.id, inMin(c.stays), inMin(c.up), inMin(c.only)], ['read', 68, 50, 93])
  assert.equal(S.timer, null)
  assert.equal(d.items[1].around, undefined)
  EA.keepPlace(c)
  assert.equal(inMin(PL.project().map.read), 68)
})
test('another fixed time never moves, and then there is nothing to ask', () => {
  testDay({ at: T0 + 70 * MIN })
  assert.equal(EA.earlyChoice(), null)
})
test('rough times are asked one at a time, with the one of now among the answers', () => {
  const d = testDay({ kind: 'open' })
  d.wokeAt = T0 - 200 * MIN
  d.wokeBy = ['guess', d.wokeAt]
  const l = RO.roughTimes(d, T0)
  assert.deepEqual(
    l.map(r => r.id + r.ask),
    ['@upup', 'readlen'],
  )
  assert.ok(l.every(r => r.answers.length === 3 && new Set(r.answers).size === 3))
  RO.tellRough(d, l[0], l[0].answers[0])
  RO.tellRough(d, l[1], 35)
  assert.deepEqual([RO.roughTimes(d, T0).length, d.items[1].m, d.wokeBy![0]], [0, 35, 'told'])
})
test('what comes after done by is no part of the progress, done or not', () => {
  const d = testDay()
  d.items.push(task('lang'), task('tea'))
  assert.deepEqual([...PL.afterDone()].sort(), ['lang', 'tea'])
  PL.keepAfter(d.items[3])
  Object.assign(d.items[3], { status: 'done', doneAt: T0 })
  assert.deepEqual([...PL.afterDone()].sort(), ['lang', 'tea'])
  // the big one is done: what is left still doesn't count
  for (const i of d.items.filter(x => x.id === 'anki' || x.id === 'read'))
    Object.assign(i, { status: 'done', doneAt: T0 })
  assert.equal(PL.finish().over, true)
  assert.equal(PL.finishedWith(), 'read')
  assert.deepEqual([...PL.afterDone()].sort(), ['lang', 'tea'])
})
test('after the start Play says plain times, and the day still knows what was a guess', () => {
  const d = testDay({ kind: 'open' })
  assert.deepEqual([PL.rough(), PL.unsureBy()], ['', 0])
  delete d.startedAt
  assert.equal(PL.rough(), '~')
  assert.ok(PL.unsureBy() > 0)
})
