// The quick check after a paste (src/core/ask.ts): only what is unsure, at most four, and an answer fills in the day.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const load = <T>(p: string) => import(p) as Promise<T>
const { applyPlan } = await load<typeof import('../src/core/apply')>('../src/core/apply.ts')
const { readCard } = await load<typeof import('../src/core/card')>('../src/core/card.ts')
const { answer, asksFor, typedAnswer } = await load<typeof import('../src/core/ask')>('../src/core/ask.ts')
const { about } = await load<typeof import('../src/core/honest')>('../src/core/honest.ts')
const { atDate, clockOn } = await load<typeof import('../src/core/time')>('../src/core/time.ts')
const { LIVE_DATE } = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
type Day = import('../src/core/types').Day

const T = LIVE_DATE,
  NOW = atDate('15:20', T)
const paste = (card: string) => {
  const { plan } = readCard('doneby plan\n' + card, { today: T, known: n => /^project work$/i.test(n) })!
  const r = applyPlan({ date: T, items: [], coffee: [], brief: {} }, plan, {
    date: T,
    happened: true,
    now: NOW,
    mode: 'update',
  })
  return { day: r.day, guessed: new Map(r.changes.map(c => [c.item.id, c.guessed || []])) }
}
const asks = (p: ReturnType<typeof paste>) =>
  asksFor(p.day, new Set(p.day.items.map(i => i.id)), p.guessed, NOW)
const said = (p: ReturnType<typeof paste>) => asks(p).map(a => [a.kind, a.item?.t ?? ''])
const hm = (d: Day, i: number) => {
  const it = d.items[i]
  return [
    about(it, 's') + clockOn(it.startAt!, T),
    about(it, 'e') + clockOn(it.doneAt!, T),
    about(it, 'm') + it.m,
  ]
}

test('a clear plan asks nothing', () => {
  assert.deepEqual(
    said(
      paste(
        'Up 09:00\n✓ Run · 09:30-10:10\n✓ Laundry\n- Reading · 2 x 25 min\n- Shower · open\n- Dentist · at 17:00 · 45 min\n- Gaming · fills the gap',
      ),
    ),
    [],
  )
})

test('one answer settles two finished tasks that share a time', () => {
  const p = paste(
    'Up 11:00 (guess)\n✓ Run · since waking up\n✓ Drawing · since Run · until now\n- Shower · open',
  )
  assert.deepEqual(said(p), [
    ['length', 'Run'],
    ['wake', ''],
  ])
  const [run] = asks(p)
  answer(p.day, run, 45)
  assert.deepEqual(hm(p.day, 0), ['~11:00', '~11:45', '45'])
  assert.deepEqual(hm(p.day, 1), ['11:45', '15:20', '215'])
  const [wake] = asks(p)
  answer(p.day, wake, atDate('11:30', T))
  assert.deepEqual(hm(p.day, 0), ['~11:30', '~12:15', '45'])
  assert.deepEqual(hm(p.day, 1), ['12:15', '15:20', '185'])
  assert.deepEqual(asks(p), [])
})

test('what moves the end of the day comes first', () => {
  const p = paste('✓ Reading\n- Dentist · at 17:00 (guess) · 45 min\n- Project work')
  assert.deepEqual(said(p), [
    ['start', 'Dentist'],
    ['plan', 'Project work'],
    ['length', 'Reading'],
  ])
  answer(p.day, asks(p)[1], 60)
  assert.equal(
    about(
      p.day.items.find(i => i.t === 'Project work')!,
      'm',
    ),
    '',
  )
})

test('when did it end, for something with only a start', () => {
  const p = paste('✓ Drawing · from 13:10')
  const [a] = asks(p)
  assert.equal(a.kind, 'end')
  assert.deepEqual(
    a.choices.map(t => clockOn(t, T)),
    ['14:00', '14:30', '15:20'],
  )
  answer(p.day, a, a.choices[0])
  assert.deepEqual(hm(p.day, 0), ['13:10', '14:00', '50'])
})

test('typing an answer is possible', () => {
  const len = { key: '', kind: 'length' as const, choices: [] },
    end = { key: '', kind: 'end' as const, choices: [] }
  assert.deepEqual(
    ['40', '1h', '1h 20', '1:20', '1.5h', 'soon', '0'].map(s => typedAnswer(len, s, T)),
    [40, 60, 80, 80, 90, null, null],
  )
  assert.equal(typedAnswer(end, '13:15', T), atDate('13:15', T))
  assert.equal(typedAnswer(end, '1315', T), atDate('13:15', T))
  assert.equal(typedAnswer(end, '99', T), null)
})
