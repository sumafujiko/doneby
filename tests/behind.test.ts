// "I'm behind": grey first, then blue, purple last, gold never; nothing is changed by asking.
import './load.ts'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const B = await load<typeof import('../src/core/behind')>('../src/core/behind.ts')
const { atDate, hm } = await load<typeof import('../src/core/time')>('../src/core/time.ts')
const { S } = await load<typeof import('../src/core/state')>('../src/core/state.ts')

const T = P.tomorrowDate(),
  at = (c: string) => atDate(c, T)
const it = (id: string, prio: string, o = {}) =>
  ({ id, k: 'c', t: id, m: 60, w: 'mid', status: 'todo', gb: 0, prio, ...o }) as unknown as Item
const set = (items: Item[]) => {
  S.viewDate = T
  S.day = { date: T, items, coffee: [], brief: {}, v3: 1, v4: 1, planStart: at('10:00') } as unknown as Day
  S.days.clear()
}
const ask = (items: Item[], o = {}) =>
  B.suggest(items, { doneBy: l => P.finishIf(l).tasks, over: l => P.finishIf(l).last, ...o })
const brief = (l: ReturnType<typeof ask>) => l.map(s => [s.id, s.how, s.on, s.saves].join(' '))
beforeEach(() => {
  S.timer = null
  S.set.mods = []
})

test('a grey task moves behind the must-dos, and only as much goes as it takes', () => {
  const items = [it('grey', 'routine'), it('blue', 'steady'), it('last', 'keystone'), it('gold', 'anchor')]
  set(items)
  assert.equal(hm(P.finishIf().tasks), '14:00')
  const before = JSON.stringify(items)
  assert.deepEqual(brief(ask(items, { goal: at('13:00') })), [
    'grey later true 60',
    'blue skip false 60',
    'last skip false 60',
  ])
  assert.deepEqual(
    ask(items, { goal: at('12:00') }).map(s => s.on),
    [true, true, false],
  )
  // not late by the plan: the grey ones are still what to start with
  assert.deepEqual(
    ask(items, { goal: at('15:00') }).map(s => s.on),
    [true, false, false],
  )
  assert.equal(JSON.stringify(items), before)
  const steps = ask(items, { goal: at('12:00') }).filter(s => s.on),
    then = B.withSteps(items, steps)
  assert.deepEqual(
    then.filter(i => i.status === 'todo').map(i => i.id),
    ['last', 'gold', 'grey'],
  )
  assert.equal(hm(P.finishIf(then).tasks), '12:00')
})
test('a grey one that would run past bed is left out instead', () => {
  const items = [it('grey', 'routine'), it('blue', 'steady')]
  set(items)
  assert.equal(ask(items, { goal: at('11:00'), bed: at('11:30') })[0].how, 'skip')
})
test('appointments, the main thing, what is going on and what is part done stay', () => {
  const items = [
    it('now', 'steady'),
    it('half', 'steady', { reps: 2, repsDone: 1, m: 30 }),
    it('dentist', 'steady', { at: at('14:00') }),
    it('gold', 'anchor'),
  ]
  set(items)
  assert.deepEqual(ask(items, { goal: at('11:00'), busy: 'now' }), [])
})
test('grey ones moved together keep their order', () => {
  const items = [it('a', 'routine'), it('b', 'routine'), it('c', 'steady')]
  for (const ids of ['ab', 'ba'])
    assert.equal(
      B.withSteps(
        items,
        [...ids].map(id => ({ id, how: 'later' })),
      )
        .map(i => i.id)
        .join(''),
      'cab',
    )
})
