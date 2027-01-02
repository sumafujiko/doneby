// Start my day opens Play with the first task ready; its clock waits for Start, and a long task is asked about before it.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { Day } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const { S } = await load<typeof import('../src/core/state')>('../src/core/state.ts')
const MIN = 60_000

const begin = (items: object[], ago = 20) => {
  S.viewDate = P.LIVE_DATE
  S.timer = null
  S.edit = null
  S.rest = null
  S.screen = 'play'
  S.day = {
    date: P.LIVE_DATE,
    items: items.map((i, n) => ({ id: 'a' + n, k: 'c', w: 'mid', status: 'todo', prio: 'steady', ...i })),
    coffee: [],
    brief: {},
    v3: 1,
    v4: 1,
    gap: 0,
    startedAt: Date.now() - ago * MIN,
  } as unknown as Day
  return S.day!
}

test('while nothing runs, done by is now and all that is left', () => {
  const d = begin([
    { t: 'Write', m: 60 },
    { t: 'Tidy', m: 30 },
  ])
  assert.ok(P.waitsForStart(d))
  assert.equal(P.cur()?.t, 'Write')
  assert.ok(Math.abs(P.finish().tasks - Date.now() - 90 * MIN) < 1000, 'not 20 minutes ago')
  S.timer = P.clockFor(P.cur()!)
  assert.equal(P.waitsForStart(d), false)
  assert.ok(Math.abs(P.finish().tasks - Date.now() - 90 * MIN) < 1000)
})

test('the day waits for its first Start only until something was begun or done', () => {
  const d = begin([
    { t: 'Logged', m: 10, status: 'done', startAt: Date.now() - 60 * MIN, doneAt: Date.now() - 50 * MIN },
    { t: 'Write', m: 60 },
  ])
  assert.ok(P.waitsForStart(d), 'what was done before the day began says nothing')
  d.items[1].startAt = Date.now()
  assert.equal(P.waitsForStart(d), false)
  delete d.items[1].startAt
  Object.assign(d.items[1], { status: 'done', doneAt: Date.now() })
  assert.equal(P.waitsForStart(d), false)
})

test('a long task is asked about once, a short one and one that was begun are not', () => {
  const d = begin([
    { t: 'Write', m: 60 },
    { t: 'Mail', m: 20 },
  ])
  S.set.inRounds = undefined
  assert.ok(P.roundsOpen(d.items[0]))
  assert.equal(P.roundsOpen(d.items[1]), false)
  assert.equal(P.roundsOpen({ ...d.items[0], held: { ms: 60_000, set: 0 } } as never), false)
  S.set.inRounds = { write: false, c: false }
  assert.equal(P.roundsOpen(d.items[0]), false)
  S.set.inRounds = undefined
})

test('Start my day starts no clock', () => {
  const src = readFileSync('src/features/myday/myDay.ts', 'utf8')
  assert.doesNotMatch(src, /autoTimer|runClock|clockFor/)
})
