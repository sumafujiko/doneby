// What stopped three people in a day of using it: "now" hours too early, a dentist with breaks, and no way to Save.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { Day, Item } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const F = await load<typeof import('../src/core/fresh')>('../src/core/fresh.ts')
const R = await load<typeof import('../src/core/record')>('../src/core/record.ts')
const E = await load<typeof import('../src/core/events')>('../src/core/events.ts')
const { S } = await load<typeof import('../src/core/state')>('../src/core/state.ts')

const D = P.LIVE_DATE,
  MIN = 60_000
const show = (...items: object[]) => {
  S.viewDate = D
  S.timer = null
  S.edit = null
  S.day = {
    date: D,
    items: items.map((i, n) => ({ id: 'a' + n, k: 'c', status: 'todo', prio: 'steady', ...i })),
    coffee: [],
    brief: {},
    v3: 1,
    v4: 1,
  } as unknown as Day
  return S.day.items
}

test('a fixed time hours away is not "now" yet, until it comes or somebody begins early', () => {
  const now = Date.now(),
    [it] = show({ t: 'Call', m: 30, at: now + 480 * MIN })
  assert.equal(P.freeUntil(it, now), it.at)
  assert.equal(P.freeUntil(it, it.at! - 4 * MIN), undefined, 'its time has nearly come')
  S.timer = { id: P.tid(it), run: now, acc: 0 } as typeof S.timer
  assert.equal(P.freeUntil(it, now), undefined, 'begun early')
  S.timer = null
  const [loose] = show({ t: 'Call', m: 30 })
  assert.equal(P.freeUntil(loose, now), undefined, 'no fixed time: it is its turn')
  assert.equal(P.freeUntil(null, now), undefined)
})

test('a long task is one block; rounds are only what somebody chose, and never for an appointment', () => {
  const at = Date.now() + 60 * MIN
  const [dentist, report] = show(
    { t: 'Dentist', m: 45, kind: 'clock', at },
    { t: 'Write the report', m: 120, kind: 'clock' },
  ) as Item[]
  assert.equal(P.rounds(report).n, 1)
  assert.equal(P.dur(report), 120, 'no breaks were put into it')
  S.set.inRounds = { 'write-the-report': true, dentist: true }
  assert.ok(P.rounds(report).n > 1)
  assert.ok(P.dur(report) > 120, 'its breaks count')
  assert.equal(P.rounds(dentist).n, 1)
  S.set.inRounds = { 'write-the-report': false }
  assert.equal(P.rounds(report).n, 1)
  S.timer = { id: P.tid(report), run: null, acc: 25 * MIN, rounds: 1 } as typeof S.timer
  assert.ok(P.rounds(report).n > 1, 'one that has finished a round goes on that way')
  S.timer = null
  delete S.set.inRounds
})

test('"Past bedtime" looks at the done by on screen, not at free time after it', () => {
  const src = readFileSync('src/features/now/adjust.ts', 'utf8')
  assert.match(src, /finishIf\(\)\.tasks > bed/)
})

test('the next task starts once in the log, and the one before stops before it', () => {
  const [a, b] = show({ t: 'Tidy up', m: 5 }, { t: 'Dentist', m: 45 }),
    from = Date.now() - 20 * MIN,
    clock = (id: string, run: number) => ({ date: D, id: id + '#0', acc: 0, run, warned: false, rang: false })
  R.recordTimer(clock(a.id, from), S.day!)
  R.recordTimer(clock(b.id, Date.now() - 1), S.day!)
  const [one] = E.sessionsFrom(E.eventsNow(D, D)).filter(s => s.itemId === a.id)
  assert.equal(Math.round(one.minutes), 20)
  assert.equal(one.trust, 'sure')
  const go = readFileSync('src/features/now/ending.ts', 'utf8')
  assert.match(go, /dismissRest\(true, at\)/)
  assert.doesNotMatch(go, /S\.timer\.run = at/, 'never set back after it was written down')
})

test('a plan that was replaced is drawn again, so no button ticks a task that is gone', () => {
  const [a] = show({ t: 'Shower', m: 10 })
  F.replaced([a])
  const was = F.freshness()
  assert.equal(F.replaced([a]), false)
  a.status = 'done'
  assert.equal(F.replaced([a]), false, 'the same task, only changed')
  assert.equal(F.freshness(), was)
  assert.equal(F.replaced([{ ...a }]), true, 'looks the same, is another one')
  assert.notEqual(F.freshness(), was)
  for (const f of ['now/now.ts', 'list/list.ts'])
    assert.match(readFileSync('src/features/' + f, 'utf8'), /freshness\(\)/, f)
})

test('in Edit the bar with Save is never hidden by the question about the next task', () => {
  const css = readFileSync('src/features/now/stage.css', 'utf8')
  assert.ok(!/asking\s+#editBar/.test(css))
  assert.match(css, /body\.unsaved #endBar\s*\{\s*display: none/)
})
