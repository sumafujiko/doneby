// A pasted plan and the text for the AI know what time it is (core/exchange.ts, core/prompt.ts).
import './load.ts'
import { beforeEach, mock, test } from 'node:test'
import assert from 'node:assert/strict'

const at = (h: number, m = 0, d = 10) => new Date(2026, 2, d, h, m).getTime()
mock.timers.enable({ apis: ['Date'], now: at(15) })
const load = <T>(p: string) => import(p) as Promise<T>
const C = await load<typeof import('../src/core/card')>('../src/core/card.ts')
const F = await load<typeof import('../src/core/format')>('../src/core/format.ts')
const X = await load<typeof import('../src/core/exchange')>('../src/core/exchange.ts')
const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const R = await load<typeof import('../src/core/prompt')>('../src/core/prompt.ts')
const { S } = await load<typeof import('../src/core/state')>('../src/core/state.ts')
const { hm } = await load<typeof import('../src/core/time')>('../src/core/time.ts')
const D = P.LIVE_DATE

beforeEach(() => {
  mock.timers.setTime(at(15))
  S.viewDate = D
  S.screen = 'play'
  S.edit = S.timer = null
  S.set.rest = 0
  S.set.bedtime = '23:30'
  S.day = { date: D, items: [], coffee: [], brief: {}, v3: 1, v4: 1 } as never
  S.days.set(D, S.day!)
})
const paste = (lines: string, target = D) =>
  X.previewImport(
    F.checkFile({ doneby: 2, plan: C.readCard('doneby plan · ' + target + '\n' + lines)!.plan }).file!,
    { target, mode: 'update' },
  )
const starts = (p: ReturnType<typeof paste>) =>
  p.day.items.map(i => i.t + ' ' + hm(p.starts[i.id])).join(', ')

test('nothing that is not finished is put in the past, and it says so', () => {
  const p = paste('Up 09:00\n- Dentist · at 10:00 · 45 min\n- Walk · 30 min\n- Film · at 20:00 · 60 min')
  assert.equal(starts(p), 'Dentist 15:00, Walk 15:55, Film 20:00')
  assert.deepEqual(
    p.warnings.map(w => w.text),
    [X.OVER],
  )
  assert.deepEqual(p.over, [p.day.items[0].id])
  assert.ok(Object.values(p.starts).every(t => t >= at(15)))
})
test('a task that is under way keeps what is left of it', () => {
  const p = paste('- Walk · 30 min\n- Workshop · at 14:00 · 90 min')
  // the half hour left is one round: no break inside it
  assert.equal(starts(p), 'Workshop 15:00, Walk 15:35')
  assert.equal(p.day.items[0].m, 30)
  assert.equal(p.warnings[0].text, X.UNDER_WAY)
})
test('what was finished keeps its time', () => {
  const p = paste('✓ Breakfast · finished 09:40\n- Walk · 30 min')
  assert.deepEqual([hm(p.day.items[0].doneAt), p.warnings.length], ['09:40', 0])
})
test('what no longer fits before bed stays, and is named', () => {
  mock.timers.setTime(at(22))
  const p = paste('- Dishes · 30 min\n- Report · 80 min\n- Bath · 20 min')
  assert.equal(p.day.items.length, 3)
  const w = p.warnings.at(-1)!
  assert.deepEqual([w.text, w.vars!.name], [X.NO_FITS, 'Report, Bath'])
  assert.equal(p.late.length, 2)
})
test('a plan for tomorrow keeps its morning', () => {
  const p = paste('Up 08:00\n- Dentist · at 10:00 · 45 min', '2026-03-11')
  assert.equal(hm(p.day.items[0].at), '10:00')
  assert.equal(p.warnings.length, 0)
})
test('the text for the AI says the time, and to plan from there', () => {
  const p = R.planningPrompt({ now: '15:20', bed: '23:30', modules: [] })
  assert.match(
    p,
    /It is 15:20 now\. Plan from now on: nothing I still have to do may be at a time before 15:20/,
  )
  assert.match(p, /no longer fits before I go to bed/)
  assert.match(
    R.planningPrompt({ now: '00:40', night: true, modules: [] }),
    /after midnight, but for me this day/,
  )
  assert.doesNotMatch(R.planningPrompt({ modules: [], bed: '23:30' }), /Plan from now on/)
  const plan = { items: [{ name: 'Walk' }] }
  assert.match(R.changePrompt({ now: '15:20', bed: '23:30', modules: [], plan }), /Plan from now on/)
})

test('a counter never pushes done-by in the preview, as in the day itself', () => {
  const walk = { id: 'w', k: 'c', t: 'Walk', m: 30, w: 'mid', ic: '', d: '', status: 'todo' },
    water = { ...walk, id: 'c', t: 'Water', goal: 8 },
    day = { ...S.day!, items: [walk, water] } as never
  assert.equal(hm(X.outlook(day, D).done), '15:30')
})
