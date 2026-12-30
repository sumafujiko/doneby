import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  POMO_DEFAULT,
  extendPomo,
  newPomo,
  pausePomo,
  pomoDelays,
  pomoLeft,
  pomoLens,
  pomoPaused,
  pomoRunning,
  readPomo,
  relengthPomo,
  skipPomo,
  startPomo,
  tickPomo,
  type Pomo,
} from '../src/core/pomodoro.ts'

const L = POMO_DEFAULT
const M = 60_000
const T = 1_800_000_000_000

test('25/5, and a long break of 15 after 4 rounds; each phase waits to be started', () => {
  let now = T,
    p = startPomo(newPomo(L), now)
  const seen: string[] = []
  for (let i = 0; i < 5; i++) {
    for (let k = 0; k < 2; k++) {
      now = p.endAt!
      const r = tickPomo(p, L, now)
      assert.equal(pomoRunning(r.pomo), false)
      assert.equal(pomoPaused(r.pomo), false)
      seen.push(r.events.join() + ' ' + r.pomo.phase + ' ' + r.pomo.total / M)
      p = startPomo(r.pomo, now)
      assert.equal(p.ended, undefined)
    }
  }
  assert.deepEqual(seen.slice(0, 2), ['focusEnd short 5', 'breakEnd focus 25'])
  assert.equal(seen[6], 'focusEnd long 15')
  assert.equal(seen[8], 'focusEnd short 5') // the count starts again after the long break
})
test('a round that ended long ago: its break has not begun by itself', () => {
  const r = tickPomo(startPomo(newPomo(L), T), L, T + 8 * 60 * M)
  assert.deepEqual(r.events, ['focusEnd'])
  assert.deepEqual([r.pomo.phase, r.pomo.round, r.pomo.endAt], ['short', 1, null])
  assert.deepEqual(r.pomo.ended, { phase: 'focus', round: 0 })
  assert.equal(r.at, T + 25 * M)
  assert.deepEqual(tickPomo(r.pomo, L, T + 9 * 60 * M).events, [])
  assert.deepEqual(readPomo(JSON.parse(JSON.stringify(r.pomo))), r.pomo)
})
test('+10 min goes on with the round that ended, which still counts once', () => {
  const r = tickPomo(startPomo(newPomo(L), T), L, T + 25 * M),
    more = extendPomo(r.pomo, 10, T + 26 * M)
  assert.deepEqual([more.phase, more.round, more.endAt], ['focus', 0, T + 36 * M])
  const end = tickPomo(more, L, T + 36 * M).pomo
  assert.deepEqual([end.phase, end.round], ['short', 1])
})
test('one warning, a minute before the end; none for a one-minute phase', () => {
  let p = startPomo(newPomo(L), T)
  assert.deepEqual(tickPomo(p, L, T + 23 * M).events, [])
  const r = tickPomo(p, L, T + 24 * M)
  assert.deepEqual(r.events, ['warn'])
  assert.deepEqual(tickPomo(r.pomo, L, T + 24.5 * M).events, [])
  p = startPomo(newPomo({ ...L, focus: 1 }), T)
  assert.deepEqual(tickPomo(p, L, T + 30_000).events, [])
})
test('pause keeps the time left and start carries on', () => {
  const p = pausePomo(startPomo(newPomo(L), T), T + 10 * M)
  assert.equal(pomoLeft(p, T + 99 * M), 15 * M)
  assert.equal(pomoPaused(p), true)
  assert.deepEqual(tickPomo(p, L, T + 99 * M).events, [])
  assert.equal(startPomo(p, T + 99 * M).endAt, T + 114 * M)
})
test('skipping: focus goes to its break uncounted, a break to a waiting focus', () => {
  const b = skipPomo(startPomo(newPomo(L), T), L, T + M)
  assert.deepEqual([b.phase, b.round, b.endAt], ['short', 0, T + 6 * M])
  const f = skipPomo(b, L, T + 2 * M)
  assert.deepEqual([f.phase, f.endAt], ['focus', null])
})
test('the task stays through breaks', () => {
  const task = { id: 'a', name: 'Reading' }
  const r = tickPomo(startPomo(newPomo(L, task), T), L, T + 60 * M)
  assert.deepEqual(r.pomo.task, task)
})
test('new lengths change a waiting phase, not one under way', () => {
  const long = { ...L, focus: 50 }
  assert.equal(relengthPomo(newPomo(L), long).total, 50 * M)
  const run = startPomo(newPomo(L), T)
  assert.equal(relengthPomo(run, long), run)
})
test('lengths and saved timers from outside are checked', () => {
  assert.deepEqual(pomoLens(), L)
  assert.deepEqual(pomoLens({ focus: 0, short: 999, long: NaN, every: 2.4 }), {
    focus: 1,
    short: 60,
    long: 15,
    every: 2,
  })
  assert.equal(readPomo({ phase: 'x' }), null)
  assert.equal(readPomo(null), null)
  const p = startPomo(newPomo(L, { id: 'a', name: 'b' }), T)
  assert.deepEqual(readPomo(JSON.parse(JSON.stringify(p))) as Pomo, p)
})
test('wake-ups: the warning and the end', () => {
  const p = startPomo(newPomo(L), T)
  assert.deepEqual(pomoDelays(p, T), [24 * M, 25 * M])
  assert.deepEqual(pomoDelays({ ...p, warned: true }, T + 24 * M), [M])
  assert.deepEqual(pomoDelays(newPomo(L), T), [])
})
