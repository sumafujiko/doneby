// Colours mean priority: gold main thing, purple important, blue must-do, grey free or optional. Old days stay as they were.
import './load.ts'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'
import type { Plan } from '../src/core/format'

const load = <T>(p: string) => import(p) as Promise<T>
const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const C = await load<typeof import('../src/core/card')>('../src/core/card.ts')
const F = await load<typeof import('../src/core/format')>('../src/core/format.ts')
const A = await load<typeof import('../src/core/apply')>('../src/core/apply.ts')
const T = await load<typeof import('../src/core/themes')>('../src/core/themes.ts')
const { xpForItem } = await load<typeof import('../src/core/xp')>('../src/core/xp.ts')
const { atDate, hm } = await load<typeof import('../src/core/time')>('../src/core/time.ts')
const { S } = await load<typeof import('../src/core/state')>('../src/core/state.ts')

const D = P.LIVE_DATE
const day = (items: object[], o = {}): Day =>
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
const it = (id: string, o = {}) => ({ id, k: 'c', t: id, m: 60, w: 'mid', status: 'todo', gb: 0, ...o })
const doneBy = (d: Day) => {
  S.day = d
  S.days.clear()
  S.viewDate = D
  const f = P.finish()
  return [hm(f.tasks), f.later.map(i => i.id)]
}
beforeEach(() => {
  S.set.mods = []
  S.timer = null
})

test('a new task is blue whatever its size; what fills a gap is grey', () => {
  for (const w of ['minor', 'mid', 'major', 'xl'] as const)
    assert.equal(P.mkFrom({ t: 'Thing', m: 30, w }, new Set()).prio, 'steady')
  assert.equal(P.mkFrom({ t: 'Thing', m: 30, kind: 'fill' }, new Set()).prio, 'routine')
  assert.equal(P.mkFrom({ t: 'Thing', m: 30, prio: 'anchor' }, new Set()).prio, 'anchor')
  // an activity's own colour is what its tasks start with
  S.set.mods = [{ id: 'deep', name: 'Deep', minutes: 30, rarity: 'keystone' }]
  assert.equal(P.mkFrom({ k: 'deep', t: 'Deep', m: 30 }, new Set()).prio, 'keystone')
})
test('the big number is the end of the last task that isn’t grey', () => {
  const a = it('a', { prio: 'steady' }),
    b = it('b', { prio: 'keystone' }),
    g = it('g', { prio: 'routine' })
  assert.deepEqual(doneBy(day([a, b, g])), ['12:00', []])
  // a grey one in between still takes its time
  assert.deepEqual(doneBy(day([a, g, b])), ['13:00', []])
  // a fixed must-do in the evening counts; an optional one is only named
  const at = atDate('20:00', D)
  assert.deepEqual(doneBy(day([a, { ...b, at }])), ['21:00', []])
  assert.deepEqual(doneBy(day([a, { ...g, at }])), ['11:00', ['g']])
  // work counts too, now that colours decide
  const blocks = [{ name: 'Work', role: 'work' }]
  assert.deepEqual(doneBy(day([a, { ...b, block: 'Work' }], { blocks }))[0], '12:00')
})
test('a day from before keeps its look, its finish time and its XP', () => {
  const old = [
    it('s', { w: 'minor' }),
    it('b', { w: 'major' }),
    it('r', { rar: 'anchor' }),
  ] as unknown as Item[]
  assert.deepEqual(
    old.map(i => T.tierOf(i)),
    ['routine', 'keystone', 'anchor'],
  )
  assert.equal(doneBy(day(old))[0], '13:00') // small was grey, but never optional
  assert.deepEqual(
    old.map(i => xpForItem({ ...i, status: 'done' })),
    [10, 35, 60],
  )
  // exported and put back, it still has no priority
  const p = A.dayToPlan(day(old), true)
  const back = A.applyPlan(day([]), JSON.parse(JSON.stringify(p)) as Plan, {
    date: D,
    happened: true,
    now: Date.now(),
    mode: 'update',
  }).day
  assert.deepEqual(
    back.items.map(i => [i.prio, i.rar]),
    [
      [undefined, undefined],
      [undefined, undefined],
      [undefined, 'anchor'],
    ],
  )
})
test('tapping a colour goes round all four', () => {
  let c = 'steady' as ReturnType<typeof T.nextPrio>
  const seen = [c]
  for (let i = 0; i < 4; i++) seen.push((c = T.nextPrio(c)))
  assert.deepEqual(seen, ['steady', 'keystone', 'anchor', 'routine', 'steady'])
})

const CARD = `doneby plan · 2026-12-30

MUST-DOS
- Report · 2 x 25 min · main thing
- Dentist · at 14:00 · 45 min · important
- Shower · open
- Tidy desk · 20 min · optional

FREE TIME
- Gaming · fills the gap
- Call home · 20 min · must-do`

test('the card says what matters, and free time is grey', () => {
  const plan = C.readCard(CARD)!.plan
  assert.deepEqual(
    plan.items.map(i => i.priority),
    ['anchor', 'keystone', undefined, undefined, undefined, 'steady'],
  )
  assert.deepEqual(
    plan.items.map(i => !!i.optional),
    [false, false, false, true, true, false],
  )
  // written and read again, it is the same
  assert.deepEqual(C.readCard(C.writeCard(plan))!.plan.items, plan.items)
  const src = { date: D, happened: true, now: Date.now(), mode: 'update' as const }
  const d = A.applyPlan(day([]), plan, src).day
  assert.deepEqual(
    d.items.map(i => i.prio),
    ['anchor', 'keystone', 'steady', 'routine', 'routine', 'steady'],
  )
  const de = C.readCard(
    'doneby plan\n- Bericht · 30 min · Hauptsache\n- Arzt · 30 min · wichtig\n- 掃除 · 30分 · 任意',
  )!
  assert.deepEqual(
    de.plan.items.map(i => i.priority ?? i.optional),
    ['anchor', 'keystone', true],
  )
})
test('a file may say priority in other words, and free time in a file is grey too', () => {
  const r = F.checkFile({
    doneby: 2,
    plan: {
      blocks: [{ name: 'Evening', role: 'free' }],
      items: [
        { name: 'A', priority: 'important' },
        { name: 'B', block: 'Evening' },
        { name: 'C', rarity: 'anchor' },
      ],
    },
  })
  assert.deepEqual(r.errors, [])
  const d = A.applyPlan(day([]), r.file!.plan!, { date: D, happened: true, now: 0, mode: 'update' }).day
  assert.deepEqual(
    d.items.map(i => i.prio),
    ['keystone', 'routine', 'anchor'],
  )
})
