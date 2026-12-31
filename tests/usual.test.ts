// What is usual: wake-up, bedtime and lengths, from made-up days.
import './load.ts'
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import type { CardTpl } from '../src/core/types'

// a small localStorage, before the app's own files look for one
const kept = new Map<string, string>()
globalThis.localStorage = {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
} as unknown as Storage

const load = <T>(p: string) => import(p) as Promise<T>
const B = await load<typeof import('../src/core/backend')>('../src/core/backend.ts')
const E = await load<typeof import('../src/core/events')>('../src/core/events.ts')
const { S } = await load<typeof import('../src/core/state')>('../src/core/state.ts')
const T = await load<typeof import('../src/core/time')>('../src/core/time.ts')
const H = await load<typeof import('../src/core/history')>('../src/core/history.ts')
const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const U = await load<typeof import('../src/core/usual')>('../src/core/usual.ts')

const today = T.today(),
  back = (n: number) => H.shiftDate(today, -n),
  hm = (m: number) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')
/** Days that have a wake-up (and a bedtime), newest first. */
const days = (wake: string[], bed: string[] = []) =>
  Array.from({ length: Math.max(wake.length, bed.length) }, (_, i) => {
    const date = back(i + 1),
      b = bed[i] && T.atDate(bed[i], date)
    B.writeJSON(B.dayKey(date), {
      date,
      items: [],
      coffee: [],
      ...(wake[i] ? { wokeAt: T.atDate(wake[i], date) } : {}),
      ...(b ? { bed: b + (bed[i] < '12:00' ? 864e5 : 0) } : {}),
    })
  })
beforeEach(() => {
  kept.clear()
  delete S.set.wakeTime
  delete S.set.bedtime
  S.set.mods = []
  U.forgetUsual()
})

test('fewer than three days say so and are not planned with', () => {
  days(['07:00', '07:10'])
  const u = U.usualWake(today)!
  assert.deepEqual([u.n, u.enough], [2, false])
  assert.equal(U.wakeTimeFor(today), undefined)
  assert.equal(U.usualBed(today), null)
})
test('one very late morning does not move the usual', () => {
  days(['07:00', '07:10', '07:05', '12:30', '07:00', '07:10', '07:05', '07:00'])
  assert.ok(Math.abs(U.usualWake(today)!.min - 425) <= 5)
})
test('bedtimes around midnight average to midnight, not noon', () => {
  days([], ['23:40', '00:20', '23:50', '00:10'])
  assert.equal(U.usualBed(today)!.min, 0)
  assert.equal(U.bedTimeFor(today), '00:00')
})
test('it follows as habits change: the newest two weeks count', () => {
  days([...Array(14).fill('08:00'), ...Array(20).fill('06:00')])
  const weekday = [today, back(1), back(2)].find(d => ![0, 6].includes(new Date(d + 'T12:00').getDay()))!
  assert.equal(U.usualWake(weekday)!.min, 480)
})
test('weekends and the other days are kept apart once both have enough', () => {
  const off = (d: string) => [0, 6].includes(new Date(d + 'T12:00').getDay())
  days(Array.from({ length: 28 }, (_, i) => (off(back(i + 1)) ? '09:30' : '07:00')))
  for (let i = 0; i < 7; i++) {
    const d = H.shiftDate(today, i)
    assert.equal(hm(U.usualWake(d)!.min), off(d) ? '09:30' : '07:00')
  }
})
test('what was typed in Settings always wins, and a day that is over gets no guess', () => {
  days(Array(5).fill('07:00'), Array(5).fill('23:00'))
  assert.equal(U.bedTimeFor(today), '23:00')
  assert.equal(U.bedTimeFor(back(20)), undefined)
  S.set.bedtime = '01:00'
  S.set.wakeTime = '09:00'
  assert.deepEqual([U.bedTimeFor(today), U.wakeTimeFor(today)], ['01:00', '09:00'])
})

// ---- lengths ----
let n = 0
const did = (activity: string, day: number, min: number, start = '10:00') => {
  const at = T.atDate(start, back(day)),
    itemId = activity + day
  for (const [type, t, data] of [
    ['started', at, { planned: 30 }],
    ['finished', at + min * 60000, {}],
  ] as const)
    E.mergeEvents([
      { id: 'u' + n++, v: 1, at: t, tz: 0, date: back(day), device: 'x', type, itemId, activity, data },
    ] as never)
}
const add = (t: CardTpl) => P.mkFrom(U.withUsual(t), new Set())

test('a length is filled in from three times on, and never over a chosen one', () => {
  const tpl = { t: 'Water the plants', m: 30 }
  did('water-the-plants', 3, 12)
  did('water-the-plants', 2, 14)
  assert.deepEqual([add(tpl).m, add(tpl).est], [30, undefined])
  did('water-the-plants', 1, 13)
  assert.deepEqual([add(tpl).m, add(tpl).est], [13, 13])
  assert.equal(add({ ...tpl, m: 20 }).m, 20)
  assert.equal(add({ ...tpl, typed: true }).m, 30)
})
test('an own activity keeps the length its owner gave it; a built-in one learns until it is changed', () => {
  for (const d of [1, 2, 3]) {
    did('exercise', d, 71, '17:00')
    did('my-thing', d, 71, '14:00')
  }
  S.set.mods = [{ id: 'my-thing', name: 'My thing', minutes: 40 }] as never
  assert.equal(add({ k: 'my-thing', t: 'My thing', m: 40 }).m, 40)
  assert.equal(add({ k: 'exercise', t: 'Exercise', m: 15 }).m, 71)
  S.set.mods = [{ id: 'exercise', name: 'Exercise', minutes: 50 }] as never
  assert.equal(add({ k: 'exercise', t: 'Exercise', m: 50 }).m, 50)
})
test('the mark ends when somebody changes the length', () => {
  const it = { m: 13, est: 13 }
  assert.ok(U.isUsual(it))
  it.m = 20
  assert.ok(!U.isUsual(it))
})
