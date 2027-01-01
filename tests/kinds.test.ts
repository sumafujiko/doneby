// The three kinds of time, day blocks, learning, focus rounds and what "well past its length" means.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Item } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const K = await load<typeof import('../src/core/kind')>('../src/core/kind.ts')
const L = await load<typeof import('../src/core/learn')>('../src/core/learn.ts')
const R = await load<typeof import('../src/core/record')>('../src/core/record.ts')
const E = await load<typeof import('../src/core/events')>('../src/core/events.ts')

const M = 60000,
  at = (h: number, m = 0) => new Date(2026, 4, 4, h, m).getTime(),
  time = (by: string) => at(+by.split(':')[0], +by.split(':')[1])
const it = (o: object) => ({ id: 'x', k: 'x', t: 'x', m: 25, status: 'todo', ...o }) as unknown as Item

test('gaming between work and cooking takes the gap and shrinks when things run late', () => {
  const flow = [
    { id: 'g', min: 60, kind: 'fill' as const },
    { id: 'c', min: 45, at: at(18) },
  ]
  const o = { gap: 5, time }
  assert.deepEqual(K.fillLen(flow, 0, at(17), o), { min: 60, end: 'fixed' })
  assert.deepEqual(K.fillLen(flow, 0, at(17, 40), o), { min: 20, end: 'fixed' })
  assert.deepEqual(K.fillLen(flow, 0, at(18, 10), o), { min: 0, end: 'fixed' })
})
test('with nothing after it, it runs to bed; a done-by of its block ends it too', () => {
  const g = { id: 'g', min: 60, kind: 'fill' as const, block: 'Work' }
  assert.deepEqual(K.fillLen([g], 0, at(21), { gap: 5, bed: at(23), time }), { min: 120, end: 'bed' })
  const blocks = [{ name: 'Work', role: 'work' as const, by: '17:00' }]
  assert.deepEqual(K.fillLen([g], 0, at(15), { gap: 5, bed: at(23), blocks, time }), { min: 120, end: 'by' })
})
test('free time and fillers never count for the big number; work only when there is nothing else', () => {
  const blocks = K.cleanBlocks([{ name: 'Work' }, { name: 'Must-dos' }, { name: 'Free time' }])!
  assert.deepEqual(
    blocks.map(b => b.role),
    ['work', 'must', 'free'],
  )
  const w = it({ id: 'w', block: 'Work' }),
    m = it({ id: 'm', block: 'Must-dos' }),
    f = it({ id: 'f', block: 'Free time' }),
    g = it({ id: 'g', kind: 'fill' })
  assert.deepEqual(
    K.mustOf([w, m, f, g], blocks).map(i => i.id),
    ['m'],
  )
  assert.deepEqual(
    K.mustOf([w, f], blocks).map(i => i.id),
    ['w'],
  )
})
test('clock tasks over one round get breaks, others don’t', () => {
  const lens = { focus: 25, short: 5, long: 15, every: 4 } as Parameters<typeof K.roundsOf>[1]
  const n = (o: object) => K.roundsOf(it(o), lens).n
  assert.deepEqual(
    [
      n({ kind: 'clock', m: 25 }),
      n({ kind: 'clock', m: 60 }),
      n({ kind: 'open', m: 60 }),
      n({ kind: 'fill', m: 60 }),
      n({ m: 60 }),
    ],
    [1, 3, 1, 1, 1],
  )
  // five minutes over a round: no break for that, they belong to the last one
  assert.deepEqual(
    [n({ kind: 'clock', m: 30 }), n({ kind: 'clock', m: 31 }), n({ kind: 'clock', m: 55 })],
    [1, 2, 2],
  )
  const r = K.roundsOf(it({ kind: 'clock', m: 125 }), lens)
  assert.equal(r.n, 5)
  assert.equal(K.breaksLeft(r, 0), 5 + 5 + 5 + 15)
  assert.equal(K.breaksLeft(r, 4), 0)
})

let n = 0
/** A finished shower of so many minutes on day d. */
const shower = (d: number, min: number, data = {}) => {
  const date = '2026-05-' + String(d).padStart(2, '0'),
    t = new Date(2026, 4, d, 9).getTime()
  const e = (type: string, m: number, x = {}) =>
    ({
      id: 'k' + n++,
      v: 1,
      at: t + m * M,
      tz: 0,
      date,
      device: 'x',
      type,
      itemId: 's' + d,
      activity: 'shower',
      data: x,
    }) as import('../src/core/events').DayEvent
  return [e('started', 0, { kind: 'open', planned: 10 }), e('paused', min), e('finished', min, data)]
}
const usual = (ev: ReturnType<typeof shower>) => L.learnFrom(E.sessionsFrom(ev)).get('shower')
test('the first time replaces the default, then the last twelve count, without the shortest and longest', () => {
  assert.equal(usual(shower(1, 25))!.usual, 25)
  const l = usual([20, 22, 24, 26, 28, 60].flatMap((m, i) => shower(i + 1, m)))!
  assert.deepEqual([l.times.length, l.usual], [6, 25])
  const many = usual(Array.from({ length: 20 }, (_, i) => shower(i + 1, i < 8 ? 50 : 20)).flat())!
  assert.deepEqual([many.times.length, many.usual], [12, 20])
})
test('taps, doubtful times and times over 3x the usual are not learned from', () => {
  assert.equal(usual(shower(1, 0.1)), undefined)
  assert.equal(usual(shower(1, 25, { trust: 'unsure' })), undefined)
  assert.equal(usual([...shower(1, 20), ...shower(2, 90)])!.usual, 20)
})
test('a set started over counts its plan once', () => {
  const [a, b, c] = shower(1, 5),
    again = { ...a, id: 'again', at: a.at + 10 * M }
  const rows = E.sessionsFrom([
    a,
    b,
    again,
    { ...b, id: 'p2', at: a.at + 20 * M },
    { ...c, at: a.at + 20 * M },
  ])
  assert.equal(
    rows.reduce((s, r) => s + (r.planned || 0), 0),
    10,
  )
})
test('well past its length', () => {
  assert.deepEqual(
    [R.RAN_OVER(27, 25), R.RAN_OVER(34, 25), R.RAN_OVER(36, 25), R.RAN_OVER(4, 1)],
    [false, false, true, false],
  )
})
