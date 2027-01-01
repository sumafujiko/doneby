import './load.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Day, Item } from '../src/core/types.ts'

const load = <T>(p: string) => import(p) as Promise<T>
const H = await load<typeof import('../src/core/handover.ts')>('../src/core/handover')
const P = await load<typeof import('../src/core/prompt.ts')>('../src/core/prompt')
const A = await load<typeof import('../src/core/apply.ts')>('../src/core/apply')
const C = await load<typeof import('../src/core/card.ts')>('../src/core/card')
const T = await load<typeof import('../src/core/time.ts')>('../src/core/time')

const DATE = '2026-05-10'
const it = (k: string, t: string, o: Partial<Item> = {}): Item =>
  ({ id: k, k, t, m: 10, w: 'minor', ic: '', status: 'todo', ...o }) as Item
const day = (items: Item[], date = DATE): Day => ({ date, items, coffee: [] }) as Day
test('the app picks the handover', () => {
  const teeth = it('teeth', 'Brush teeth'),
    done = { ...teeth, status: 'done' } as Item
  assert.equal(H.handoverFor(day([])), 'fresh')
  assert.equal(H.handoverFor(day([]), { tapping: true }), 'fresh')
  // tapped together in My day, whatever is on it
  for (const l of [[teeth], [done], [done, it('gym', 'Gym')]])
    assert.equal(H.handoverFor(day(l), { tapping: true }), 'fill')
  assert.equal(H.handoverFor(day([teeth])), 'change')
  assert.equal(H.handoverFor(day([done, it('walk', 'Walk')]), { running: true }), 'change')
  assert.equal(H.handoverFor(day([done]), { running: true }), 'rest')
  assert.equal(H.handoverFor(day([]), { running: true }), 'rest')
})
test('under way: what is finished, what is running and the time are in the text', () => {
  const doneAt = T.parseLocalDate(DATE).getTime() + 9 * 36e5,
    plan = A.dayToPlan(day([it('walk', 'Walk', { status: 'done', doneAt })]), false),
    p = P.planningPrompt({ modules: [], plan, now: '09:20', doing: 'Reading' })
  assert.match(p, /My day so far/)
  assert.match(p, /✓ Walk[^\n]*finished 09:00/)
  assert.match(p, /I am doing this right now: Reading\./)
  assert.match(p, /It is 09:20 now/)
})
test('all three know the details of a task and keep my words last', () => {
  const plan = A.dayToPlan(day([it('walk', 'Walk')]), false)
  for (const p of [P.planningPrompt({ modules: [], plan }), P.changePrompt({ modules: [], plan })]) {
    assert.match(p, /details of the task, never a part of its name/)
    assert.match(p, /ask me one short question/)
  }
})
test('"the gym is closed" is a short change card', () => {
  const c = C.readCard('doneby change · ' + DATE + '\nRemoved: Gym')!
  assert.equal(c.plan.change, true)
  assert.equal(c.plan.items.length, 1)
})
test('only the wake-up: said in words, as there is no card to read it from', () => {
  const t = T.parseLocalDate(DATE).getTime() + 8 * 36e5
  assert.match(
    P.planningPrompt({ modules: [], plan: A.dayToPlan({ ...day([]), wokeAt: t }, false) }),
    /I woke up at 08:00 today\./,
  )
})
