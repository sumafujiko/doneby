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
const morning = (date: string, ...ks: [string, string][]) => {
  const t = T.parseLocalDate(date).getTime() + 7 * 36e5
  return day(
    ks.map(([k, n], i) =>
      it(k, n, { status: 'done', startAt: t + i * 6e5, doneAt: t + (i + 1) * 6e5, d: 'private note' }),
    ),
    date,
  )
}

test('a new person is offered what nearly everybody begins with', () => {
  const f = H.firstThings([])
  assert.ok(f.length >= 4 && f.length <= H.FIRSTS)
  assert.ok(f.some(x => x.name === 'Brush teeth'))
})
test('later it offers what this person really does first, without that day’s details', () => {
  const f = H.firstThings([
    morning(
      '2026-05-07',
      ['c', 'Feed the cat'],
      ['teeth', 'Brush teeth'],
      ['walk', 'Walk'],
      ['read', 'Reading'],
    ),
    morning('2026-05-08', ['c', 'Feed the cat'], ['walk', 'Walk'], ['c', 'Once only']),
  ])
  assert.deepEqual(
    f.slice(0, 2).map(x => x.name),
    ['Feed the cat', 'Walk'],
  )
  // the fourth thing of a day is not how it begins, and once is no habit
  assert.ok(!f.some(x => x.name === 'Reading' || x.name === 'Once only'))
  assert.ok(!JSON.stringify(f).includes('private note'))
  assert.equal(new Set(f.map(x => x.id)).size, f.length)
})
test('the app picks the handover', () => {
  const firsts = ['teeth', 'walk', 'shower', 'brk'],
    of = (d: Day, run = false) => H.handoverFor(d, firsts, run)
  assert.equal(of(day([])), 'fresh')
  assert.equal(of(day([it('teeth', 'Brush teeth'), it('walk', 'Walk')])), 'fresh')
  assert.equal(of(day([it('teeth', 'Brush teeth'), it('gym', 'Gym')])), 'change')
  assert.equal(of(day([it('teeth', 'Brush teeth')]), true), 'change')
  // what was done first is still how the day starts, until it is under way
  assert.equal(of(day([it('teeth', 'Brush teeth', { status: 'done' })])), 'fresh')
  assert.equal(of(day([it('teeth', 'Brush teeth', { status: 'done' }), it('walk', 'Walk')])), 'fresh')
  assert.equal(of(day([it('teeth', 'Brush teeth', { status: 'done' })]), true), 'rest')
  assert.equal(of(day([it('teeth', 'Brush teeth', { status: 'done' }), it('walk', 'Walk')]), true), 'change')
  assert.equal(of(day([it('gym', 'Gym', { status: 'done' })])), 'rest')
})
test('starting fresh: the first things are in the text, and it asks what else', () => {
  const plan = A.dayToPlan(day([it('teeth', 'Brush teeth'), it('walk', 'Walk', { kind: 'open' })]), false),
    p = P.planningPrompt({ modules: [], plan, first: true, now: '07:10' })
  assert.match(p, /How my day starts/)
  assert.match(p, /- Brush teeth[^\n]*\n- Walk/)
  assert.match(p, /what else do I want to do\?/)
  assert.ok(p.endsWith(P.OWN_WORDS[0] + '\n'))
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
  for (const p of [
    P.planningPrompt({ modules: [], plan, first: true }),
    P.planningPrompt({ modules: [], plan }),
    P.changePrompt({ modules: [], plan }),
  ]) {
    assert.match(p, /details of the task, never a part of its name/)
    assert.match(p, /ask me one short question/)
  }
})
test('"the gym is closed" is a short change card', () => {
  const c = C.readCard('doneby change · ' + DATE + '\nRemoved: Gym')!
  assert.equal(c.plan.change, true)
  assert.equal(c.plan.items.length, 1)
})
test('how the day started goes along with its ticks and times, and comes back once', () => {
  const t = T.parseLocalDate(DATE).getTime() + 8 * 36e5,
    d = day([
      it('shower', 'Shower', {
        status: 'done',
        startAt: t,
        doneAt: t + 6e5,
        known: { s: ['guess', t], e: ['guess', t + 6e5] },
      }),
      it('brk', 'Breakfast', { m: 20 }),
    ])
  d.wokeAt = t - 6e5
  const p = P.planningPrompt({ modules: [], plan: A.dayToPlan(d, false), first: true, now: '08:20' })
  assert.match(p, /Up 07:50/)
  assert.match(p, /✓ Shower[^\n]*finished 08:10/)
  assert.match(p, /- Breakfast/)
  // an AI that follows it: nothing is there twice, and the finished one keeps its time
  const card = C.readCard(
      'doneby plan · ' +
        DATE +
        '\nUp 07:50\n✓ Shower · finished 08:10\n- Breakfast · 20 min\n- Reading · 60 min',
    )!,
    next = A.applyPlan(d, card.plan, { date: DATE, now: t + 12e5, mode: 'update', happened: true }).day
  assert.deepEqual(
    next.items.map(i => (i.status === 'done' ? '✓ ' : '') + i.t),
    ['✓ Shower', 'Breakfast', 'Reading'],
  )
  assert.equal(next.items[0].doneAt, t + 6e5)
  // only the wake-up: said in words, as there is no card to read it from
  assert.match(
    P.planningPrompt({ modules: [], plan: A.dayToPlan({ ...day([]), wokeAt: t }, false), first: true }),
    /I woke up at 08:00 today\./,
  )
})
