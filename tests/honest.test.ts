// Where a time comes from: nothing nobody said may look like a fact (src/core/honest.ts and what uses it).
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const load = <T>(p: string) => import(p) as Promise<T>
const { applyPlan, itemToPlan, dayToPlan } =
  await load<typeof import('../src/core/apply')>('../src/core/apply.ts')
const { readCard, writeCard } = await load<typeof import('../src/core/card')>('../src/core/card.ts')
const { about, knownBy, tellLength, unsureTimes, workOut } =
  await load<typeof import('../src/core/honest')>('../src/core/honest.ts')
const { dayEvents, withSource } = await load<typeof import('../src/core/record')>('../src/core/record.ts')
const { atDate, clockOn } = await load<typeof import('../src/core/time')>('../src/core/time.ts')
const { LIVE_DATE } = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const { tookOf } = await load<typeof import('../src/core/effort')>('../src/core/effort.ts')
const { findModule, moduleIdOf } = await load<typeof import('../src/core/modules')>('../src/core/modules.ts')
const { donePlaces } = await load<typeof import('../src/core/timeline')>('../src/core/timeline.ts')
type Day = import('../src/core/types').Day
type Item = import('../src/core/types').Item

const T = LIVE_DATE
const NOW = atDate('15:20', T)
const blank = (): Day => ({ date: T, items: [], coffee: [], brief: {} })
const paste = (card: string, day = blank()) => {
  const { plan } = readCard('doneby plan\n' + card)!
  return applyPlan(day, plan, { date: T, happened: true, now: NOW, mode: 'update' }).day
}
const hm = (t?: number | null) => (t ? clockOn(t, T) : null)
const seen = (i: Item) => [
  i.t,
  knownBy(i, 's') === 'unknown' || !i.startAt ? null : about(i, 's') + hm(i.startAt),
  knownBy(i, 'e') === 'unknown' ? null : about(i, 'e') + hm(i.doneAt),
  knownBy(i, 'm') === 'unknown' ? null : about(i, 'm') + i.m,
  i.reps || 0,
]

test('since then: from the end of the one before until now, and the split between the two is a guess', () => {
  const d = paste(
    'Up 11:10 (guess)\n✓ Run · since waking up\n✓ Project work · since Run · until now\n- Shower · open',
  )
  assert.deepEqual(d.items.slice(0, 2).map(seen), [
    ['Run', '~11:10', '~11:40', '~30', 0],
    ['Project work', '~11:40', '15:20', '~220', 0],
  ])
  assert.ok(d.items.slice(0, 2).every(unsureTimes))
  assert.equal(d.wokeBy?.[0], 'guess')
})

test('one length that is said settles the other', () => {
  const card = 'Up 11:10\n✓ Run · since waking up · 50 min\n✓ Project work · since Run · until now'
  const d = paste(card)
  assert.deepEqual(d.items.map(seen), [
    ['Run', '11:10', '12:00', '50', 0],
    ['Project work', '12:00', '15:20', '200', 0],
  ])
  assert.ok(!d.items.some(unsureTimes))
  // the same, said later on the day itself
  const later = paste(card.replace(' · 50 min', '').replace('Up 11:10', 'Up 11:10 (guess)'))
  tellLength(later.items, later.items[0], 50)
  assert.deepEqual(later.items.map(seen), [
    ['Run', '~11:10', '~12:00', '50', 0],
    ['Project work', '12:00', '15:20', '200', 0],
  ])
})

test('a finished task never gets a usual length, a set or a time nobody said', () => {
  const d = paste('✓ Reading\n✓ Project work · until 14:00\n✓ Laundry')
  assert.deepEqual(d.items.map(seen), [
    ['Reading', null, null, null, 0],
    ['Project work', null, '14:00', null, 0],
    ['Laundry', null, null, null, 0],
  ])
  for (const i of d.items) assert.equal(tookOf(T, i).how, 'tick')
})

test('sets are only what was said', () => {
  const d = paste('- Reading\n- Project work · 2 x 45 min\n- Exercise · 40 min')
  assert.deepEqual(
    d.items.map(i => [i.reps || 0, about(i, 'm') + i.m]),
    [
      [0, '~25'],
      [2, '45'],
      [0, '40'],
    ],
  )
})

test('said times are kept, a length alone is what the person said', () => {
  const d = paste('✓ Run · 10:30-11:10\n✓ Laundry · 25 min\n✓ Dishes · finished this morning')
  const by = (n: string) => d.items.find(i => i.t === n)!
  assert.deepEqual(seen(by('Run')), ['Run', '10:30', '11:10', '40', 0])
  assert.equal(by('Laundry').reported, 25)
  assert.equal(by('Dishes').doneAbout, 'morning')
  assert.deepEqual(tookOf(T, by('Laundry')), { how: 'said', min: 25 })
})

test('a guess is never written into the record as a time, what was said is', () => {
  const events = (card: string) => withSource('import', () => dayEvents(blank(), paste(card)))
  const guess = events('Up 11:10\n✓ Run · since waking up\n✓ Project work · since Run · until now')
  assert.ok(!guess.some(e => e.type === 'corrected' || e.type === 'reported'))
  const said = events('✓ Run · 10:30-11:10').filter(e => e.type === 'corrected')
  assert.deepEqual(
    said.map(e => [hm(e.data!.start), hm(e.data!.end)]),
    [['10:30', '11:10']],
  )
})

test('a mark is gone as soon as the time is another one', () => {
  const it = paste('- Reading').items[0]
  assert.equal(knownBy(it, 'm'), 'guess')
  it.m = 40
  assert.equal(knownBy(it, 'm'), undefined)
})

test('the marks survive an export, and a card says what is a guess', () => {
  const d = paste('Up 11:10\n✓ Run · since waking up\n✓ Drawing · since Run · until now\n- Reading')
  const back = applyPlan(blank(), dayToPlan(d, true), {
    date: T,
    happened: true,
    now: NOW,
    mode: 'update',
  }).day
  assert.deepEqual(back.items, d.items)
  assert.deepEqual(itemToPlan(d.items[2], T, false).guessed, ['minutes'])
  assert.match(writeCard(dayToPlan(d, false)), /Reading · 25 min \(guess\)/)
})

test('working it out: contradictions stay as they were said, and nothing runs backwards', () => {
  const at = (h: number) => h * 36e5
  const f = (v: number) => ({ v, by: 'told' as const })
  const [a, b] = workOut([
    { usual: 30, end: f(at(12)) },
    { usual: 30, since: 0, end: f(at(11)) },
  ])
  assert.equal(b.start, undefined)
  assert.equal(a.start, undefined)
  // a chain that is too short for what things usually take is shared out
  const short = workOut([
    { usual: 60, start: f(at(10)) },
    { usual: 60, since: 0, end: f(at(11)) },
  ])
  assert.deepEqual(
    short.map(x => x.len?.v),
    [30, 30],
  )
})

test('what was done at a time nobody knows stands beside its neighbours, not on top of them', () => {
  const p = donePlaces([
    { id: 'a', doneAt: 60 * 6e4, min: 20 },
    { id: 'x', doneAt: null, min: 10, lost: true, lostAt: 500 * 6e4 },
    { id: 'b', doneAt: 200 * 6e4, min: 30 },
  ])
  assert.deepEqual(p.x, { t0: 60 * 6e4, t1: 70 * 6e4 })
})

test('activities have one plain name, and days and cards with the old one still find them', () => {
  const { day } = applyPlan(
    blank(),
    { items: [{ name: 'Meal or cooking' }, { name: 'Eat', module: 'meal' }] },
    { date: T, mode: 'update' },
  )
  assert.deepEqual(day.items.map(moduleIdOf), ['meal', 'meal'])
  assert.equal(day.items[1].t, 'Eat')
  assert.equal(findModule('meal')!.name, 'Meal')
  assert.equal(moduleIdOf({ k: 'c', t: 'Cooking & shopping' } as Item), 'cooking')
  assert.equal(moduleIdOf(paste('- Eat · open').items[0]), 'meal')
  for (const x of ['meal', 'cooking', 'tv', 'podcast', 'email'])
    assert.doesNotMatch(findModule(x)!.name, / or |&/)
})
