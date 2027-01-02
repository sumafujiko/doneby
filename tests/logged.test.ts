// What is logged after it was done: the day goes on, guesses say that they are guesses, and no trophy comes from it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import './load.ts'
import type { Day, Item } from '../src/core/types.ts'

const { goesOn, markLogged } = await import('../src/core/logged.ts')
const { addThing } = await import('../src/core/myDay.ts')
const { lastEnd, startGuess } = await import('../src/core/honest.ts')
const { dayCounts, trophies } = await import('../src/core/trophies.ts')
const { computeStreaks, dayHeat } = await import('../src/core/history.ts')
const { isFullDayComplete } = await import('../src/core/xp.ts')
const { classifyPlayState, summarizeCompletedDay } = await import('../src/features/now/playStates.ts')
const { applyPlan, cleanItem, dayToPlan } = await import('../src/core/apply.ts')
const { mergeItem3Way } = await import('../src/core/syncMerge.ts')
const { mergeEdit } = await import('../src/core/editDraft.ts')

const at = (h: number, m = 0) => new Date(2031, 4, 6, h, m).getTime()
const DATE = '2031-05-06'
const day = (items: Item[] = [], more: Partial<Day> = {}): Day => ({
  date: DATE,
  items,
  coffee: [],
  v3: 1,
  v4: 1,
  ...more,
})
const thing = (t: string, m = 30) => ({ k: 'c', t, m, w: 'mid', prio: 'steady' }) as never
/** Four things tapped as done at 15:40, then kept. */
const loggedDay = () => {
  const d = day([], { wokeAt: at(7), wokeBy: ['guess', at(7)] })
  for (const t of ['Shower', 'Breakfast', 'Emails', 'Lunch']) addThing(d, thing(t), 'done', at(15, 40))
  d.startedAt = d.wokeAt
  return d
}

test('a day that was only logged goes on until it is ended or over', () => {
  const d = loggedDay(),
    state = (over = false) => classifyPlayState({ ...d, goesOn: goesOn(d, over) })
  assert.equal(state(), 'logged')
  assert.equal(state(true), 'completed', 'bedtime, or the next day')
  // the next thing is planned and done: still the same day
  const next = addThing(d, thing('Walk'), 'next', at(15, 45))
  assert.equal(state(), 'active')
  next.status = 'done'
  next.doneAt = at(16, 30)
  assert.equal(state(), 'logged')
  d.endedAt = at(18)
  assert.equal(state(), 'completed')
})

test('a plan that was finished still ends the day, also with something logged on top', () => {
  const d = day([{ id: 'a', k: 'c', t: 'A', m: 30, w: 'mid', ic: '', status: 'done', doneAt: at(10) }], {
    startedAt: at(9),
    plannedEnd: at(10),
  })
  assert.equal(goesOn(d), false)
  d.items.push({
    id: 'b',
    k: 'c',
    t: 'B',
    m: 5,
    w: 'mid',
    ic: '',
    status: 'done',
    doneAt: at(9),
    logged: true,
  })
  assert.equal(goesOn(d), false)
  // kept with 0.8.0, without any mark: as it was
  assert.equal(goesOn(day([d.items[0]], { startedAt: at(9) })), false)
})

test('the end, the start and the sum of a logged day are guesses, and say so', () => {
  const d = loggedDay(),
    last = lastEnd(d.items)!
  assert.ok(last.guess)
  assert.equal(last.t, at(9))
  assert.ok(startGuess(d))
  const sum = summarizeCompletedDay({ items: d.items })
  assert.ok(sum.finishGuess)
  assert.equal(sum.durationLabel, '~2h')
  // what was measured is none
  const real = day([
    { id: 'a', k: 'c', t: 'A', m: 30, w: 'mid', ic: '', status: 'done', startAt: at(9), doneAt: at(9, 30) },
  ])
  real.startedAt = at(9)
  assert.deepEqual(lastEnd(real.items), { t: at(9, 30), guess: false })
  assert.equal(startGuess(real), false)
  assert.equal(summarizeCompletedDay({ items: real.items }).durationLabel, '30m')
  assert.equal(lastEnd([]), null)
})

test('logging earns no trophy, no streak and no full day, but stays in History', () => {
  const d = loggedDay()
  assert.equal(dayCounts(d), false)
  assert.equal(trophies([d], DATE).size, 0)
  assert.equal(computeStreaks(new Map([[DATE, d]]), DATE).longest, 0)
  assert.equal(isFullDayComplete(d), false)
  assert.equal(dayHeat(d).done, 4)
  // three that were planned first count, whatever was logged beside them
  const plan = ['x', 'y', 'z'].map((id): Item => ({
    id,
    ic: '',
    k: 'c',
    t: id,
    m: 20,
    w: 'mid',
    prio: 'steady',
    status: 'done',
    doneAt: at(17),
  }))
  d.items.push(...plan)
  assert.ok(dayCounts(d))
  assert.equal(computeStreaks(new Map([[DATE, d]]), DATE).longest, 1)
})

test('days from before the mark keep their trophies', () => {
  const old = loggedDay()
  for (const i of old.items) delete i.logged
  assert.ok(dayCounts(old))
  assert.equal(computeStreaks(new Map([[DATE, old]]), DATE).longest, 1)
})

test('planned first and then tapped as done is planned; open again, a logged one is', () => {
  const items: Item[] = [
    { id: 'plan', k: 'c', t: 'Plan', m: 20, w: 'mid', ic: '', status: 'done' },
    { id: 'new', k: 'c', t: 'New', m: 20, w: 'mid', ic: '', status: 'done' },
    { id: 'back', k: 'c', t: 'Back', m: 20, w: 'mid', ic: '', status: 'todo', logged: true },
  ]
  markLogged(items, new Set(['plan']))
  assert.deepEqual(
    items.map(i => !!i.logged),
    [false, true, false],
  )
})

test('a pasted report of what was done is logged; an export of the app keeps what it says', () => {
  const o = { date: DATE, happened: true, now: at(15, 40), mode: 'append' } as const
  const told = applyPlan(
    day([{ id: 'w', k: 'c', t: 'Walk', m: 30, w: 'mid', ic: '', status: 'done', doneAt: at(9) }]),
    { date: DATE, items: [{ name: 'Gym', minutes: 60, status: 'done', doneAt: '14:00' }] } as never,
    o,
  ).day
  assert.deepEqual(
    told.items.map(i => [i.t, !!i.logged]),
    [
      ['Walk', false],
      ['Gym', true],
    ],
  )
  const back = applyPlan(day(), dayToPlan(told, true), { ...o, mode: 'update' }).day
  assert.deepEqual(
    back.items.map(i => [i.t, !!i.logged]),
    told.items.map(i => [i.t, !!i.logged]),
  )
  assert.equal(cleanItem({ id: 'a', logged: 'yes' })!.logged, undefined)
})

test('the mark and the end of the day survive syncing and saving a plan from Edit', () => {
  const d = loggedDay(),
    it = d.items[0],
    meta = { localAt: 1, remoteAt: 2, localDev: 'a', remoteDev: 'b' },
    { logged: _, ...before } = it
  assert.equal(mergeItem3Way(before, { ...before, t: 'Bath' }, it, meta).logged, true)
  const base = structuredClone(d)
  d.endedAt = at(18)
  const saved = mergeEdit(base, structuredClone(base), d)
  assert.equal(saved.endedAt, at(18))
  assert.ok(saved.items.every(i => i.logged))
})
