import './load.ts'
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import type { DayEvent } from '../src/core/events.ts'
import type { Day, Item, Settings, Tracker } from '../src/core/types.ts'

const load = <T>(p: string) => import(p) as Promise<T>
const { S } = await load<typeof import('../src/core/state.ts')>('../src/core/state')
const T = await load<typeof import('../src/core/trackers.ts')>('../src/core/trackers')
const V = await load<typeof import('../src/core/events.ts')>('../src/core/events')
const CSV = await load<typeof import('../src/core/csv.ts')>('../src/core/csv')
const DV = await load<typeof import('../src/core/dataView.ts')>('../src/core/dataView')
const DEL = await load<typeof import('../src/core/deleted.ts')>('../src/core/deleted')
const ST = await load<typeof import('../src/core/stats.ts')>('../src/core/stats')
const PK = await load<typeof import('../src/core/pick.ts')>('../src/core/pick')
const MG = await load<typeof import('../src/core/syncMerge.ts')>('../src/core/syncMerge')
const FR = await load<typeof import('../src/core/friends.ts')>('../src/core/friends')

const D1 = '2026-05-04',
  D2 = '2026-05-05'
let n = 0
const ev = (id: string, date: string, data: Record<string, unknown>, at = ++n * 1000): DayEvent =>
  ({
    id: 'e' + ++n,
    v: 1,
    at,
    tz: 0,
    date,
    device: 'd',
    type: 'tracked',
    activity: 'tracker:' + id,
    name: id,
    data,
  }) as DayEvent
const mood: Tracker = { id: 'mood', name: 'Mood', type: 'number', per: 'many', on: true }

beforeEach(() => {
  delete S.set.trackers
})

test('everything is off until it is switched on', () => {
  assert.deepEqual(T.trackersOn(), [])
  assert.ok(T.trackers().some(t => t.id === 'weight'))
  T.saveTracker({ ...T.trackerOf('weight')!, on: true, unit: 'lb' })
  assert.deepEqual(
    T.trackersOn().map(t => [t.id, t.unit]),
    [['weight', 'lb']],
  )
})

test('once a day: a new value corrects the earlier one, and both stay in the record', () => {
  const evs = [ev('weight', D1, { value: 72.4, unit: 'kg' }), ev('weight', D1, { value: 72.1, unit: 'kg' })]
  assert.deepEqual(
    T.entriesOf({ id: 'weight', per: 'day' }, evs).map(e => e.value),
    [72.1],
  )
  const csv = CSV.trackersCsv(evs)
  assert.match(csv, /72\.4,kg,no/)
  assert.match(csv, /72\.1,kg,yes/)
})

test('taking a value back brings the one before it back', () => {
  const a = ev('weight', D1, { value: 72.4, unit: 'kg' }),
    b = ev('weight', D1, { value: 7.24, unit: 'kg' })
  assert.deepEqual(
    T.entriesOf({ id: 'weight', per: 'day' }, [a, b, ev('weight', D1, { takes: b.id })]).map(e => e.value),
    [72.4],
  )
})

test('many times a day: counts are added up, numbers averaged, a yes wins', () => {
  const day = (t: Tracker, ...v: unknown[]) =>
    T.byDay(
      t,
      v.map(value => ev(t.id, D1, { value })),
    )[0].value
  assert.equal(day({ ...mood, id: 'w', type: 'count' }, 1, 1, 2), 4)
  assert.equal(day(mood, 3, 4), 3.5)
  assert.equal(day({ ...mood, id: 'h', type: 'yes' }, false, true), 1)
})

test('kilos and pounds are the same weight', () => {
  const t = { ...T.trackerOf('weight')!, unit: 'lb' }
  assert.equal(T.byDay(t, [ev('weight', D1, { value: 70, unit: 'kg' })])[0].value, 154.3)
})

test('coffee is never counted a second time: it is what the app counts already', () => {
  const t = T.trackerOf('coffee')!,
    day = {
      date: D1,
      items: [],
      coffee: [
        { t: 1, w: 'Home', p: 0 },
        { t: 2, w: 'Home', p: 0 },
      ],
    } as unknown as Day
  assert.equal(T.log(t, 1, D1), null, 'nothing is logged beside the cups')
  assert.equal(T.byDay(t, [], [day])[0].value, 2)
})

test('a weight list from another app: dates, commas, pounds, days that are there already', () => {
  const r = T.readWeights(
    'date,kg\n2026-05-01,72.4\n2026-05-02;72,1\n2026-05-03,"72,0"\nnonsense\n2026-05-04,71',
    new Set([D1]),
    D2,
  )
  assert.deepEqual(
    r.rows.map(x => x.value),
    [72.4, 72.1, 72],
  )
  assert.equal(r.had, 1)
  assert.equal(r.bad, 1)
  assert.equal(T.readWeights('Date,Weight (lb)\n2026-05-01,160', new Set(), D2).unit, 'lb')
  assert.equal(T.readWeights('13/04/2026,72\n02/04/2026,71', new Set(), D2).rows[0].date, '2026-04-02')
  assert.equal(T.readWeights('04/13/2026,72\n04/02/2026,71', new Set(), D2).rows[0].date, '2026-04-02')
  assert.equal(T.readWeights('2026-05-01,72\n', new Set(), D2).rows.length, 1, 'no heading is fine too')
  assert.equal(T.readWeights('2030-01-01,72\n2026-02-31,72\n2026-05-01,-4', new Set(), D2).rows.length, 0)
})

test('a definition is only data: tags are taken out, sizes limited, unknown types refused', () => {
  const c = T.cleanTracker({
    id: 'x<b>',
    name: '<img src=x>' + 'a'.repeat(99),
    type: 'number',
    per: 'day',
    run: 'alert()',
  })!
  assert.ok(!/[<>]/.test(c.name + c.id) && c.name.length <= 40)
  assert.ok(!('run' in c))
  assert.equal(T.cleanTracker({ id: 'x', name: 'X', type: 'script' }), null)
})

test('a weight on an old day does not change how that day is counted', () => {
  const day = {
      date: D1,
      startedAt: 1,
      coffee: [],
      items: [{ id: 'a', k: 'read', t: 'Reading', m: 30, w: 'mid', ic: '', status: 'done' }] as Item[],
    } as Day,
    map = new Map([[D1, day]]),
    w = [ev('weight', D1, { value: 72 })]
  assert.equal(ST.computeStats([D1], map, w).minutes, ST.computeStats([D1], map, []).minutes)
  assert.deepEqual(DV.dayRows([day], w, {})[0].tasks, DV.dayRows([day], [], {})[0].tasks)
  assert.equal(CSV.historyCsv([day], w), CSV.historyCsv([day], []))
})

test('deleting covers it: one day, one tracker, everything; other values stay', () => {
  const evs = [
      ev('weight', D1, { value: 72 }),
      ev('weight', D2, { value: 71 }),
      ev('mood', D1, { value: 4 }),
    ],
    left = (k: string) =>
      DEL.cleaner({ [k]: 1e12 }, { days: [], events: evs })
        .events(evs)
        .map(e => e.name + e.date.slice(-2))
  assert.deepEqual(left('day:' + D1), ['weight05'])
  assert.deepEqual(left('act:tracker:weight'), ['mood04'])
  assert.deepEqual(left('all'), [])
})

test('a file of some dates has them, a file of one other activity does not', () => {
  const evs = [ev('weight', D1, { value: 72 }), ev('mood', D2, { value: 4 })]
  assert.equal(PK.pickPart([], evs, { from: D1, to: D1 }).events.length, 1)
  assert.equal(PK.pickPart([], evs, { activity: 'read' }).events.length, 0)
  assert.equal(PK.pickPart([], evs, { activity: 'tracker:mood' }).events.length, 1)
})

test('trackers made on two devices both stay', () => {
  const m = MG.mergeSettings3Way(
    { trackers: [mood] } as Settings,
    { trackers: [mood, { ...mood, id: 'sleep', name: 'Sleep' }] } as Settings,
    {
      trackers: [
        { ...mood, on: false },
        { ...mood, id: 'steps', name: 'Steps' },
      ],
    } as Settings,
    { localAt: 1, remoteAt: 2 } as never,
    false,
  )!
  assert.deepEqual(m.trackers!.map(t => t.id).sort(), ['mood', 'sleep', 'steps'])
  assert.equal(m.trackers!.find(t => t.id === 'mood')!.on, false)
})

test('nothing logged can be on a friend card', () => {
  const c = FR.cardOf({ name: 'a', weight: 72, trackers: [mood], tracked: [1] })
  assert.ok(!/72|mood|track/i.test(JSON.stringify(c)))
})

test('an older app version leaves logged values alone', () => {
  assert.deepEqual(V.sessionsFrom([ev('weight', D1, { value: 72 })]), [])
})

test('what counts when it is mentioned is a tracker too, with everything it had', () => {
  const water = {
    id: 'water',
    name: 'Water',
    icon: '💧',
    minutes: 5,
    size: 'small',
    words: ['water'],
    button: true,
  }
  S.set.mods = [water] as Settings['mods']
  try {
    const t = T.trackerOf('counted:water')!
    assert.deepEqual([t.name, t.type, t.counter, t.on], ['Water', 'count', 'water', true])
    const old = {
      date: D1,
      coffee: [],
      items: [],
      taps: [
        { t: 1, id: 'water' },
        { t: 2, id: 'water', n: 2 },
      ],
    } as Day
    assert.deepEqual(
      T.byDay(t, [], [old]).map(d => [d.date, d.value]),
      [[D1, 3]],
    )
    // off and on again stays with the thing itself, where it always was: no copy among the trackers
    T.switchTracker(t, false)
    assert.equal(T.trackerOf('counted:water')!.on, false)
    assert.equal(S.set.trackers, undefined)
    assert.deepEqual(S.set.mods![0].words, ['water'])
    assert.equal(T.byDay(T.trackerOf('counted:water')!, [], [old])[0].value, 3)
    // a tracker of one's own can never get its id
    assert.equal(T.cleanTracker({ id: 'counted:water', name: 'x', type: 'count' })!.id, 'countedwater')
  } finally {
    delete (S.set as Partial<Settings>).mods
  }
})

test('Log offers what is on, or the ones that ship while nothing is', () => {
  assert.deepEqual(
    T.starters().map(t => t.id),
    ['weight', 'coffee', 'drinks'],
  )
  T.switchTracker(T.trackerOf('weight')!, true)
  assert.deepEqual(
    T.starters().map(t => t.id),
    ['weight'],
  )
})

test('a day without a weight is a hole in the line, and the trend is calmer than the days', () => {
  const v = (d: number, value: number) => ({ date: '2026-05-' + String(d).padStart(2, '0'), value, n: 1 })
  const vals = [v(1, 70), v(2, 70.4), v(5, 74), v(6, 70.2), v(20, 69)]
  assert.deepEqual(
    T.runsOf(vals).map(r => r.length),
    [2, 2, 1],
  )
  const trend = T.trendOf(vals)
  assert.equal(trend[0].value, 70)
  assert.ok(trend[2].value < 72 && trend[2].value > 70)
  assert.ok(Math.abs(trend.at(-1)!.value - 69) < 0.5) // after a long gap the new value says more
  assert.ok(T.perWeek(trend)! < 0)
  assert.equal(T.perWeek(trend.slice(0, 4)), null) // under a week: nothing to say
  // over the change to summer time a day is still a day
  assert.equal(T.runsOf([{ date: '2026-03-28' }, { date: '2026-03-29' }, { date: '2026-03-30' }]).length, 1)
})
