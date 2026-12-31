import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { Day, Item } from '../src/core/types.ts'

const { countTrophies, dayCounts, justEarned, standOf, tiersOf, trophies } =
  (await import('../src/core/trophies.ts')) as typeof import('../src/core/trophies')
const { shiftDate } = (await import('../src/core/history.ts')) as typeof import('../src/core/history')
const { contrast } = (await import('../src/core/looks.ts')) as typeof import('../src/core/looks')
const { TROPHY_ART, TROPHY_FILL } =
  (await import('../src/fx/trophyArt.ts')) as typeof import('../src/fx/trophyArt')

const it = (status: string, prio = 'steady', more: Partial<Item> = {}) =>
  ({ id: 'x', k: 'c', t: '', m: 5, w: 'mid', ic: '', status, prio, ...more }) as Item
const good = () => [it('done'), it('done', 'anchor'), it('done', 'keystone')]
const day = (date: string, items = good()) => ({ date, items, coffee: [] }) as unknown as Day
const run = (from: string, n: number) => Array.from({ length: n }, (_, i) => day(shiftDate(from, i)))

test('a day counts with 3 tasks that are not optional, all done', () => {
  assert.equal(dayCounts(day('2026-01-01')), true)
  assert.equal(dayCounts(day('2026-01-01', [it('done'), it('done')])), false)
  assert.equal(dayCounts(day('2026-01-01', [...good(), it('todo')])), false)
  // optional ones neither help nor hurt
  assert.equal(dayCounts(day('2026-01-01', [...good(), it('todo', 'routine')])), true)
  assert.equal(dayCounts(day('2026-01-01', [it('done'), it('done'), it('done', 'routine')])), false)
  // taken off the day, or not finished being written: not part of it
  assert.equal(dayCounts(day('2026-01-01', [...good(), it('dropped')])), true)
  assert.equal(dayCounts(day('2026-01-01', [...good(), it('todo', 'steady', { draft: true })])), true)
  assert.equal(dayCounts(day('2026-01-01', [it('done'), it('done'), it('dropped')])), false)
  // from before colours: a filler, or a task in free time, is optional
  const old = (x: Partial<Item>) => it('todo', '', x)
  assert.equal(dayCounts(day('2026-01-01', [...good(), old({ kind: 'fill' })])), true)
  assert.equal(dayCounts(null), false)
})

test('days 1-3 bronze, 4-5 silver, 6-7 gold, day 7 a platinum too, then it starts again', () => {
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6, 7].map(n => tiersOf(n).join('+')),
    ['bronze', 'bronze', 'bronze', 'silver', 'silver', 'gold', 'gold+platinum'],
  )
  // over the end of a month and of a year
  const all = trophies(run('2025-12-27', 9), '2026-02-01')
  assert.deepEqual(
    [...all.values()].map(t => t.place),
    [1, 2, 3, 4, 5, 6, 7, 1, 2],
  )
  assert.deepEqual(countTrophies(all), { bronze: 5, silver: 2, gold: 2, platinum: 1 })
})

test('a missed day starts it again: no plan, or not everything done', () => {
  const days = run('2026-03-01', 6)
  assert.equal(
    trophies(
      days.filter(d => d.date !== '2026-03-04'),
      '2026-04-01',
    ).get('2026-03-05')!.place,
    1,
  )
  days[3].items[0].status = 'todo'
  const all = trophies(days, '2026-04-01')
  assert.equal(all.has('2026-03-04'), false)
  assert.equal(all.get('2026-03-06')!.place, 2)
})

test('today breaks nothing before it is done, and tomorrow is not looked at', () => {
  const days = run('2026-03-01', 4)
  days[3].items[0].status = 'todo'
  assert.equal(trophies(days, '2026-03-04').size, 3)
  days[3].items[0].status = 'done'
  assert.deepEqual(trophies(days, '2026-03-04').get('2026-03-04')!.tiers, ['silver'])
  assert.equal(trophies(days, '2026-03-03').size, 3)
})

test('the same day twice, or in another order, is still one trophy', () => {
  const days = run('2026-03-01', 7)
  const once = countTrophies(trophies(days, '2026-04-01'))
  assert.deepEqual(countTrophies(trophies([...days, ...days].reverse(), '2026-04-01')), once)
})

test('four different trophies on 12 squares, whose colours show in every theme', () => {
  const shapes = Object.values(TROPHY_ART)
  for (const s of shapes) assert.ok(s.split('|').length === 12 && s.split('|').every(r => r.length === 12))
  assert.equal(new Set(shapes.map(s => s.replace(/[+o]/g, '+'))).size, 4)
  const css = readFileSync('src/features/themes/looks.css', 'utf8')
  // the line is the text colour (measured in looks.test.ts); the fill has to show inside it, dark or light
  const pairs = [...css.matchAll(/--ink: light-dark\((#\w{6}), (#\w{6})\)/g)].flatMap(m => [m[1], m[2]])
  assert.ok(pairs.length >= 10)
  for (const [tier, [fill]] of Object.entries(TROPHY_FILL))
    for (const ink of pairs) assert.ok(contrast(fill, ink) >= 2, tier + ' inside ' + ink)
})

test('finishing the last task is a moment, taking the open ones off is not', () => {
  const open = standOf(day('2026-01-01', [...good(), it('todo')])),
    all = standOf(day('2026-01-01', [...good(), it('done')]))
  assert.equal(justEarned(open, all), true)
  assert.equal(justEarned(open, standOf(day('2026-01-01', good()))), false) // the plan was cleared
  assert.equal(justEarned(open, standOf(day('2026-01-01', [...good(), it('dropped')]))), false) // removed
  assert.equal(justEarned(all, all), false) // had it already
})
