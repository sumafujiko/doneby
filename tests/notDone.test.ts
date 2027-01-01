// Not done is information: what counts as it, how far a begun task got, and what is said about planning.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'

const N = await import('../src/core/notDone.ts')
const H = await import('../src/core/history.ts')
const it = (o: object) =>
  ({ id: 'x', k: 'c', t: 'Thing', m: 30, status: 'todo', prio: 'steady', w: 'mid', ic: '', ...o }) as Item
const day = (date: string, items: Item[], o: object = {}) =>
  ({ date, items, coffee: [], brief: {}, v3: 1, v4: 1, startedAt: at(date, 9), ...o }) as unknown as Day
const at = (date: string, h: number, m = 0) => {
  const [y, mo, d] = date.split('-').map(Number)
  return new Date(y, mo - 1, d, h, m).getTime()
}
const name = (i: Item) => ({ key: i.t, label: i.t })

test('three endings, and free time is never one of them', () => {
  const d = { blocks: undefined }
  assert.equal(N.endingOf(it({ status: 'done' }), d), 'done')
  assert.equal(N.endingOf(it({}), d), 'not')
  assert.equal(N.endingOf(it({ status: 'dropped' }), d), 'skipped')
  assert.equal(N.endingOf(it({ prio: 'routine' }), d), 'left')
  assert.equal(N.endingOf(it({ kind: 'fill', prio: undefined }), d), 'left')
  assert.equal(N.endingOf(it({ type: 'counter', goal: 50 }), d), 'left')
})

test('what was begun says how far it got', () => {
  assert.equal(N.endingOf(it({ m: 60 }), {}, 25), 'part')
  assert.deepEqual(N.howFar(it({ m: 60 }), 25), { n: 25, m: 60, of: 'min' })
  assert.deepEqual(N.howFar(it({ reps: 3, repsDone: 1 })), { n: 1, m: 3, of: 'sets' })
  assert.deepEqual(N.howFar(it({ type: 'counter', goal: 50, count: 12 })), { n: 12, m: 50, of: 'count' })
  assert.deepEqual(N.howFar(it({ checks: [{ t: 'a', ok: true }, { t: 'b' }] })), { n: 1, m: 2, of: 'steps' })
})

test('free and optional tasks that were left are not in a day’s total', () => {
  const d = day('2027-03-01', [
    it({ status: 'done' }),
    it({}),
    it({ prio: 'routine' }),
    it({ status: 'dropped' }),
  ])
  assert.deepEqual([H.dayHeat(d).done, H.dayHeat(d).total], [1, 2])
})

test('a full evening that mostly stays undone is one plain pattern', () => {
  const dates = Array.from({ length: 8 }, (_, i) => '2027-03-0' + (i + 1))
  const days = dates.map(d =>
    day(d, [
      it({ id: 'a', t: 'Work', status: 'done', at: at(d, 10) }),
      it({ id: 'b', t: 'Dinner', status: 'done', at: at(d, 19) }),
      it({ id: 'c', t: 'Read', at: at(d, 20) }),
      it({ id: 'd', t: 'Tidy', around: at(d, 21) }),
      it({ id: 'e', t: 'Write', at: at(d, 22) }),
      it({ id: 'f', t: 'Games', prio: 'routine', at: at(d, 23) }),
    ]),
  )
  const p = N.plannedDone(days, '2027-03-09', name)
  assert.deepEqual(p.pattern, { part: 'evening', n: 4, m: 1 })
  assert.equal(p.missing, 0)
  assert.deepEqual([p.done, p.planned], [16, 40])
  assert.equal(
    p.weekdays.reduce((s, w) => s + w.planned, 0),
    40,
  )
  assert.ok(p.activities.every(a => a.label !== 'Games'))
  // today is not over, and a day doneby wasn't opened on says nothing
  assert.equal(N.plannedDone(days, '2027-03-08', name).days, 7)
  const few = N.plannedDone(days.slice(0, 3), '2027-03-09', name)
  assert.equal(few.missing, 4)
  assert.equal(few.pattern, undefined)
  const unused = day('2027-03-08', [it({})], { startedAt: undefined })
  assert.equal(N.plannedDone([unused], '2027-03-09', name).days, 0)
})

test('loose tasks are placed in the order they were planned, not the order they were finished', () => {
  const d = day('2027-03-01', [it({ id: 'late', m: 60, status: 'done' }), it({ id: 'first', m: 600 })])
  const p = N.plannedOn(
    d,
    name,
    new Map([
      ['first', 0],
      ['late', 1],
    ]),
  )
  assert.deepEqual(
    p.map(x => N.partOf(x.hour!)),
    ['morning', 'evening'],
  )
})
