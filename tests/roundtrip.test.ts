// Export then import loses nothing, re-importing keeps what was done, and imports go where they say.
import './load.ts'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types.ts'
import type { DonebyFile, Plan } from '../src/core/format.ts'

const load = <T>(p: string) => import(p) as Promise<T>
const { applyPlan, dayToPlan } = await load<typeof import('../src/core/apply')>('../src/core/apply.ts')
const { checkFile } = await load<typeof import('../src/core/format')>('../src/core/format.ts')
const { migrate } = await load<typeof import('../src/core/migrate')>('../src/core/migrate.ts')
const { atDate, hm } = await load<typeof import('../src/core/time')>('../src/core/time.ts')
const { shiftDate } = await load<typeof import('../src/core/history')>('../src/core/history.ts')
const X = await load<typeof import('../src/core/exchange')>('../src/core/exchange.ts')
const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const Plans = await load<typeof import('../src/core/plans')>('../src/core/plans.ts')
const Mods = await load<typeof import('../src/core/modules')>('../src/core/modules.ts')
const { S } = await load<typeof import('../src/core/state')>('../src/core/state.ts')
const St = await load<typeof import('../src/core/store')>('../src/core/store.ts')

const T = P.LIVE_DATE,
  at = (c: string, d = T) => atDate(c, d)
let disk = new Map<string, string>()
St.setBackend({
  get: k => disk.get(k) ?? null,
  set: (k, v) => void disk.set(k, v),
  remove: k => void disk.delete(k),
  keys: () => [...disk.keys()],
})
const fresh = () => {
  S.day = null
  S.days.clear()
  S.draft = null
  S.drafting = false
  S.timer = null
  S.viewDate = T
  S.set.mods = []
  S.set.plans = undefined
}
beforeEach(() => {
  disk = new Map()
  fresh()
})

const plainDay = (date = T): Day => ({ date, items: [], coffee: [], brief: {} })
const through = (f: DonebyFile): DonebyFile => {
  const r = checkFile(JSON.parse(JSON.stringify(f)))
  assert.equal(r.ok, true, r.errors.join('; '))
  return r.file!
}
const update = (day: Day, plan: Plan, o = {}) =>
  applyPlan(day, plan, { date: day.date, happened: true, now: at('12:00'), mode: 'update', ...o })
const byName = (d: Day, t: string) => d.items.find(i => i.t === t)!

/** A day with every field a task or a day can have. */
function fullDay(): Day {
  const items = [
    {
      id: 'brk',
      k: 'brk',
      t: 'Breakfast',
      m: 15,
      w: 'minor',
      ic: '🍳',
      d: 'With a full glass of water.',
      status: 'done',
      startAt: at('08:00') + 1234,
      doneAt: at('08:17') + 777,
      side: 'L',
    },
    {
      id: 'walk',
      k: 'walk',
      t: 'Morning walk',
      m: 20,
      w: 'xl',
      ic: '🚶',
      d: '',
      status: 'dropped',
      droppedAt: at('09:00'),
      reason: 'Tired',
      side: 'R',
    },
    {
      id: 'read',
      k: 'read',
      t: 'Reading',
      m: 25,
      w: 'major',
      ic: '📖',
      d: 'x',
      reps: 4,
      repsDone: 2,
      repLog: [at('10:00'), at('10:31')],
      rest: 7,
      status: 'todo',
      startAt: at('09:40'),
      tag: 'Example Book',
      tagUrl: 'https://example.com/b',
      values: { book: 'Example Book' },
      side: 'L',
      at: at('09:40') + 23512,
      grid: [3, 2],
    },
    {
      id: 'a1',
      k: 'c',
      t: 'Laundry',
      m: 40,
      w: 'mid',
      ic: '',
      d: '',
      extra: true,
      status: 'todo',
      checks: [{ t: 'wash', ok: true }, { t: 'hang' }],
      gb: 0,
      gbt: 'water',
      side: 'R',
      skin: 'rarity',
      rar: 'anchor',
    },
    {
      id: 'a2',
      k: 'c',
      t: 'Gym',
      m: 60,
      w: 'major',
      ic: '🏋️',
      d: '',
      extra: true,
      status: 'todo',
      shrunk: true,
      orig: { t: 'Gym long', m: 90 },
      pushed: 2,
      side: 'L',
      group: 'Evening',
      groupId: 'grp-1',
    },
    {
      id: 'a3',
      k: 'gym',
      t: 'Leg day',
      m: 30,
      w: 'major',
      ic: '🏋️',
      d: 'note\nwith two lines',
      extra: true,
      status: 'todo',
      side: 'R',
      group: 'Evening',
      groupId: 'grp-1',
      at: at('00:30', shiftDate(T, 1)),
    },
    {
      id: 'anki',
      k: 'anki',
      t: 'Anki',
      m: 20,
      w: 'mid',
      ic: '🃏',
      d: '',
      extra: true,
      status: 'todo',
      type: 'counter',
      goal: 60,
      unit: 'cards',
      count: 12,
      side: 'L',
    },
    { id: 'shower', k: 'shower', t: 'Shower', m: 10, w: 'minor', ic: '🚿', d: '', status: 'todo', side: 'R' },
    {
      id: 'a4',
      k: '本を読む',
      t: '本を読む',
      m: 33,
      w: 'mid',
      ic: '📚',
      d: '',
      extra: true,
      status: 'todo',
      side: 'L',
      futureField: { deep: [1, { a: null }] },
    },
    {
      id: 'a5',
      k: 'read',
      t: 'Reading',
      m: 50,
      w: 'mid',
      ic: '📖',
      d: '',
      reps: 0,
      status: 'todo',
      side: 'R',
    },
  ] as unknown as Item[]
  const d = {
    date: T,
    items,
    coffee: [{ t: at('08:10'), w: 'Home', p: 0 }],
    wrap: { raw: 'went well', tidy: 'Went well.' },
    brief: { note: 'hello' },
    gap: 10,
    startedAt: at('08:00') + 999,
    plannedEnd: at('22:00'),
    wokeAt: at('07:12') + 5,
    planStart: at('08:00') + 42,
    bed: at('00:30', shiftDate(T, 1)),
    mode: 'play',
    futureDayField: 'kept',
  } as unknown as Day
  migrate(d)
  return d
}

test('a day exported and imported on an empty day is the same day', () => {
  const d = fullDay(),
    f = through(X.dayFile(d))
  assert.equal(f.doneby, 2)
  const back = applyPlan(plainDay(), f.plan!, {
    date: T,
    mods: f.modules,
    version: 2,
    happened: true,
    mode: 'update',
  })
  assert.deepEqual(back.day, d)
  migrate(back.day)
  assert.deepEqual(back.day, d)
})

test('importing a day over itself changes nothing', () => {
  const d = fullDay(),
    f = through(X.dayFile(d)),
    r = update(d, f.plan!, { mods: f.modules })
  assert.deepEqual(r.day, d)
  assert.ok(
    r.changes.every(c => c.kind === 'same' || c.kind === 'kept'),
    JSON.stringify(r.changes.map(c => c.kind)),
  )
})

test('the preview of an exported day is exactly that day, with nothing made up', () => {
  const d = fullDay()
  delete byName(d, 'Reading').startAt
  // at midday: late in the evening the rest no longer fits before 00:30, and the order changes on purpose
  const p = X.previewImport(through(X.dayFile(d)), { target: T, mode: 'update' }, at('12:00'))
  assert.deepEqual(p.day, d)
})

test('an empty day with notes comes back too', () => {
  const d = { ...plainDay(), wrap: { raw: 'only a note' }, v3: 1, v4: 1 } as Day
  assert.deepEqual(update(plainDay(), through(X.dayFile(d)).plan!).day, d)
})

test('a day exported by the previous version still imports, with its sets', () => {
  const f = through({
    doneby: 1,
    kind: 'day',
    plan: {
      date: T,
      bed: '23:30',
      items: [
        { module: 'read', name: 'Reading', minutes: 25, checks: undefined },
        { module: 'walk', name: 'Morning walk', minutes: 20, size: 'big' },
      ],
    },
  } as DonebyFile)
  const { day } = applyPlan(plainDay(), f.plan!, { date: T, version: 1, happened: true, mode: 'update' })
  migrate(day)
  assert.equal(byName(day, 'Reading').reps, 3)
  assert.equal(byName(day, 'Morning walk').m, 20, 'a 20-minute walk stays 20 minutes')
  assert.equal(byName(day, 'Morning walk').w, 'major', 'and keeps its size')
})

test('a length without sets is one block', () => {
  const { day } = update(plainDay(), {
    items: [{ module: 'read', minutes: 50 }, { module: 'read', reps: 2 }, { module: 'read' }],
  })
  assert.deepEqual(
    day.items.map(i => [i.reps, i.m]),
    [
      [0, 50],
      [2, 25],
      [0, 25],
    ],
    'and nobody said how many sets, so it is one',
  )
})

test('start times, wake, bedtime after midnight', () => {
  const { day } = update(plainDay(), {
    start: '08:30',
    wake: '07:45',
    bed: '00:30',
    items: [
      { name: 'Dentist', start: '14:00' },
      { name: 'Late', start: '25:15' },
    ],
  })
  assert.equal(day.planStart, at('08:30'))
  assert.equal(day.wokeAt, at('07:45'))
  assert.equal(day.bed, at('00:30', shiftDate(T, 1)))
  assert.equal(day.items[0].at, at('14:00'))
  assert.equal(day.items[1].at, at('01:15', shiftDate(T, 1)))
  const p = dayToPlan(day, false)
  assert.deepEqual([p.start, p.wake, p.bed, p.items[1].start], ['08:30', '07:45', '24:30', '25:15'])
})

test('core activities have the kinds the format promises', () => {
  const { day } = update(plainDay(), {
    items: ['walk', 'shower', 'anki', 'exercise', 'project-work'].map(module => ({ module })),
  })
  assert.deepEqual(
    day.items.map(i => i.type ?? (i.reps ? 'sets' : 'timer')),
    ['timer', 'tick', 'timer', 'timer', 'timer'],
    'sets are only what the plan says',
  )
  assert.deepEqual([day.items[2].goal, day.items[2].unit], [undefined, undefined])
})

test('a task with just the name of an activity is that activity', () => {
  const { day } = update(plainDay(), { items: [{ name: 'Shower' }, { name: 'reading', minutes: 50 }] })
  assert.deepEqual(
    day.items.map(i => [i.k, i.t, i.m, i.type, i.reps]),
    [
      ['shower', 'Shower', 10, 'tick', undefined],
      ['read', 'reading', 50, undefined, 0],
    ],
  )
})

// ---- importing again ----
const ai: Plan = {
  items: [
    { module: 'brk' },
    { module: 'read', reps: 3 },
    { name: 'Laundry', minutes: 20, checks: [{ text: 'wash' }, { text: 'hang' }] },
    { name: 'Call', minutes: 10 },
  ],
}

test('importing the same plan again keeps every tick', () => {
  const { day } = update(plainDay(), ai)
  Object.assign(byName(day, 'Breakfast'), { status: 'done', doneAt: at('08:20'), startAt: at('08:00') })
  Object.assign(byName(day, 'Reading'), { repsDone: 1, repLog: [1] })
  byName(day, 'Laundry').checks![0].ok = true
  const again = update(day, ai)
  assert.deepEqual(again.day, day)
})

test('a changed plan updates, adds and removes, and never drops what was done', () => {
  const { day } = update(plainDay(), ai)
  Object.assign(byName(day, 'Breakfast'), { status: 'done', doneAt: at('08:20') })
  Object.assign(byName(day, 'Reading'), { repsDone: 2, repLog: [1, 2] })
  byName(day, 'Laundry').checks![0].ok = true
  const id = byName(day, 'Laundry').id
  const r = update(day, {
    items: [
      { id, name: 'Washing', minutes: 45, start: '15:00', checks: [{ text: 'hang' }, { text: 'fold' }] },
      { module: 'read', reps: 1 },
      { name: 'Dentist', start: '16:00' },
    ],
  })
  const kinds = Object.fromEntries(r.changes.map(c => [c.item.t, c.kind]))
  assert.deepEqual(kinds, {
    Breakfast: 'kept',
    Washing: 'changed',
    Reading: 'same',
    Dentist: 'new',
    Call: 'removed',
  })
  const wash = byName(r.day, 'Washing')
  assert.equal(wash.id, id)
  assert.deepEqual(
    [wash.m, wash.at, wash.checks],
    [45, at('15:00'), [{ t: 'wash', ok: true }, { t: 'hang' }, { t: 'fold' }]],
  )
  assert.equal(byName(r.day, 'Reading').repsDone, 2, 'sets done stay')
  assert.equal(byName(r.day, 'Reading').reps, 3, 'and one is left to do')
  assert.equal(byName(r.day, 'Breakfast').doneAt, at('08:20'))
})

test('tasks with progress stay when the plan leaves them out; so does the running one', () => {
  const { day } = update(plainDay(), ai)
  Object.assign(byName(day, 'Reading'), { repsDone: 1 })
  const run = byName(day, 'Call').id
  const r = update(day, { items: [{ name: 'Other' }] }, { running: run })
  assert.deepEqual(
    r.day.items.map(i => i.t),
    ['Call', 'Reading', 'Other'].sort((a, b) => (a === 'Call' ? -1 : b === 'Call' ? 1 : 0)),
  )
})

test('a field left out keeps its value, null clears it', () => {
  const { day } = update(plainDay(), {
    bed: '23:00',
    items: [{ name: 'A', start: '14:00', tag: 'x', values: { a: '1', b: '2' } }],
  })
  const id = day.items[0].id
  assert.deepEqual(update(day, { items: [{ id }] }).day, day)
  const r = update(day, { bed: null, items: [{ id, start: null, tag: null, values: { a: null } }] }).day
  assert.deepEqual(
    [r.items[0].at, r.items[0].tag, r.items[0].values, r.bed],
    [undefined, undefined, { b: '2' }, undefined],
  )
})

test('an id given to another task never swallows a finished one', () => {
  const { day } = update(plainDay(), { items: [{ module: 'brk' }] })
  day.items[0].status = 'done'
  const r = update(day, { items: [{ id: 'brk', module: 'walk', name: 'Walk' }] }).day
  assert.deepEqual(
    r.items.map(i => [i.t, i.status]),
    [
      ['Breakfast', 'done'],
      ['Walk', 'todo'],
    ],
  )
  assert.notEqual(r.items[1].id, 'brk')
})

test('adding to the end changes nothing else', () => {
  const { day } = update(plainDay(), { gap: 5, bed: '23:00', items: [{ name: 'A' }] })
  const r = applyPlan(
    day,
    { gap: 15, bed: '20:00', start: '06:00', items: [{ name: 'A' }, { name: 'B', breakBefore: 0 }] },
    { date: T, mode: 'append', happened: true },
  ).day
  assert.deepEqual([r.bed, r.gap, r.planStart], [day.bed, 5, undefined])
  assert.deepEqual(
    r.items.map(i => i.gb),
    [undefined, 15, 0],
  )
})

test('a day imported onto another day brings the plan, not the ticks', () => {
  const tomorrow = shiftDate(T, 1),
    f = through(X.dayFile(fullDay()))
  const { day } = X.previewImport(f, { target: tomorrow, mode: 'update' })
  assert.ok(day.items.every(i => i.status === 'todo' && !i.repsDone && !i.doneAt && !i.count))
  assert.equal(day.startedAt, undefined)
  assert.equal(hm(byName(day, 'Reading').at), '09:40')
  assert.equal(byName(day, 'Reading').at! >= at('00:00', tomorrow), true)
  assert.equal(byName(day, 'Gym long').m, 90, 'a shortened task is back to its full length')
})

// ---- the right day, and undo ----
test('a task marked done on a past day was finished on that day', () => {
  const y = shiftDate(T, -1),
    f = through({ doneby: 2, plan: { date: y, items: [{ name: 'A', status: 'done' }] } })
  const { day } = X.previewImport(f, { target: y, mode: 'update' })
  assert.equal(day.items[0].doneAt, at('23:59', y))
})

test('tasks that are already done come in with their times, before the rest', () => {
  const { day } = update(plainDay(), {
    items: [
      { name: 'Later', minutes: 20 },
      { name: 'Walk', status: 'done', start: '09:00', doneAt: '09:40', minutes: 30 },
      { module: 'brk', status: 'done', doneAt: '08:20' },
      { name: 'Call', status: 'done', start: '10:00', minutes: 15 },
      { name: 'Soon', status: 'done', doneAt: '15:00' },
      { name: 'Sometime', status: 'done' },
    ],
  })
  assert.deepEqual(
    day.items.map(i => [i.t, i.status, hm(i.doneAt), i.at]),
    [
      ['Breakfast', 'done', '08:20', undefined],
      ['Walk', 'done', '09:40', undefined],
      ['Call', 'done', '10:15', undefined],
      ['Soon', 'done', '12:00', undefined],
      ['Sometime', 'done', '12:00', undefined],
      ['Later', 'todo', hm(undefined), undefined],
    ],
  )
  assert.equal(byName(day, 'Walk').startAt, at('09:00'))
  assert.equal(byName(day, 'Breakfast').early, undefined, 'its time is known')
  assert.equal(byName(day, 'Sometime').early, true, 'its time is not')
})
test('a task on the day can be reported done; a finished one keeps its own time', () => {
  const { day } = update(plainDay(), ai),
    id = byName(day, 'Breakfast').id
  const r = update(day, {
    items: [
      { id, status: 'done', doneAt: '08:20' },
      { module: 'read', setsDone: 1 },
    ],
  }).day
  assert.deepEqual([byName(r, 'Breakfast').status, byName(r, 'Breakfast').doneAt], ['done', at('08:20')])
  assert.equal(byName(r, 'Reading').repsDone, 1)
  const again = update(r, { items: [{ id, status: 'done', doneAt: '09:00' }] }).day
  assert.equal(byName(again, 'Breakfast').doneAt, at('08:20'))
  assert.equal(dayToPlan(r, false).items[0].doneAt, '08:20', 'the AI is told when')
})
test('a changed end time in an exported day counts, the rest comes back exactly', () => {
  const plan = through(X.dayFile(fullDay())).plan!,
    done = plan.items.find(i => i.doneAt)!,
    name = done.name!
  assert.equal(done.doneAt, '08:17')
  done.doneAt = '08:30'
  const { day } = update(plainDay(), plan)
  assert.equal(byName(day, name).doneAt, at('08:30'))
  assert.equal(byName(day, name).startAt, at('08:00') + 1234)
})

test('an import changes the day it names and undo puts it back', () => {
  const tomorrow = shiftDate(T, 1)
  P.D().items.push(...update(plainDay(), { items: [{ name: 'Mine' }] }).day.items)
  St.save()
  const before = new Map(disk),
    f = through({ doneby: 2, plan: { date: tomorrow, items: [{ name: 'New' }] } })
  assert.equal(X.likelyTarget(f), tomorrow)
  const undo = X.applyImport(tomorrow, X.previewImport(f, { target: tomorrow, mode: 'update' }), [])
  assert.deepEqual(
    St.loadDay(tomorrow)!.items.map(i => i.t),
    ['New'],
  )
  assert.deepEqual(
    St.loadDay(T)!.items.map(i => i.t),
    ['Mine'],
  )
  assert.equal(P.viewDate(), tomorrow)
  undo()
  assert.equal(P.viewDate(), T)
  assert.deepEqual([...disk.keys()].sort(), [...before.keys()].sort())
  assert.deepEqual(
    P.D().items.map(i => i.t),
    ['Mine'],
  )
})

test('undoing a plan put on today keeps what was ticked after it', () => {
  P.D().items.push(...update(plainDay(), { items: [{ name: 'Mine' }, { name: 'Other' }] }).day.items)
  St.save()
  const f = through({ doneby: 2, plan: { items: [{ name: 'Mine' }, { name: 'New' }] } })
  const undo = X.applyImport(T, X.previewImport(f, { target: T, mode: 'update' }), [])
  const mine = P.D().items.find(i => i.t === 'Mine')!
  mine.status = 'done'
  mine.doneAt = Date.now()
  St.save()
  undo()
  const now = Object.fromEntries(
    P.D()
      .items.filter(i => i.status !== 'dropped')
      .map(i => [i.t, i.status]),
  )
  assert.deepEqual(now, { Mine: 'done', Other: 'todo' })
})

test('a plan without a date goes to the plan being made, and today stays as it is', () => {
  P.D().items.push(...update(plainDay(), { items: [{ name: 'Mine' }] }).day.items)
  St.save()
  S.drafting = true
  P.D()
  const f = through({ doneby: 2, plan: { items: [{ name: 'New' }] } })
  assert.equal(X.likelyTarget(f), 'draft')
  X.applyImport('draft', X.previewImport(f, { target: 'draft', mode: 'update' }), [])
  assert.deepEqual(
    S.draft!.items.map(i => i.t),
    ['New'],
  )
  assert.deepEqual(
    St.loadDay(T)!.items.map(i => i.t),
    ['Mine'],
  )
})

test('the preview warns about a time that can’t be kept and about bedtime', () => {
  const tomorrow = shiftDate(T, 1)
  const f = through({
    doneby: 2,
    plan: {
      date: tomorrow,
      start: '09:00',
      bed: '20:00',
      items: [
        { name: 'Long', start: '09:00', minutes: 600 },
        { name: 'Then', start: '18:00', minutes: 300 },
      ],
    },
  })
  const p = X.previewImport(f, { target: tomorrow, mode: 'update' })
  assert.deepEqual(
    p.warnings.map(w => w.text),
    [X.LATE, X.NO_FIT],
  )
  assert.equal(p.day.mode, 'edit')
})

test('a saved plan keeps fixed times, also after midnight, tags and task types', () => {
  const { day } = update(plainDay(), {
    items: [
      { name: 'Dentist', start: '14:00', tag: 'Clinic' },
      { module: 'anki', type: 'counter', goal: 50, unit: 'cards' },
      { name: 'Late', start: '25:15' },
    ],
  })
  const saved = Plans.snapshotPlanFromDay('P', day, []),
    y = shiftDate(T, 5),
    again = P.fromTpl(saved.items, y)
  assert.deepEqual([again[0].at, again[0].tag], [at('14:00', y), 'Clinic'])
  assert.deepEqual([again[1].type, again[1].goal, again[1].unit], ['counter', 50, 'cards'])
  assert.equal(again[2].at, at('01:15', shiftDate(y, 1)))
})
test('names in any language make ids of their own', () => {
  assert.deepEqual(['Frühstück', 'イカ', 'イガ', '本を読む', '🏋️'].map(Mods.slug), [
    'fruhstuck',
    'イカ',
    'イガ',
    '本を読む',
    'activity',
  ])
})

// ---- activities ----
test('activities that ship with the app are never saved as your own', () => {
  assert.deepEqual(X.fileActivities(through(X.modulesFile())), { fresh: [], differ: [] })
  assert.deepEqual(X.fileActivities(through(X.dayFile(fullDay()))), { fresh: [], differ: [] })
})
test('your own activities are only changed when asked', () => {
  S.set.mods = [{ id: 'guitar', name: 'Guitar', minutes: 15 }]
  const f = through({
    doneby: 2,
    modules: [
      { id: 'guitar', name: 'Guitar', minutes: 40 },
      { id: '本', name: '本', minutes: 5 },
    ],
  })
  const a = X.fileActivities(f)
  assert.deepEqual([a.fresh.map(m => m.id), a.differ.map(m => m.id)], [['本'], ['guitar']])
})

// ---- backups ----
test('a backup restored on an empty device gives everything back', () => {
  const past = { ...fullDay(), date: shiftDate(T, -3) },
    today = fullDay()
  St.writeDay(past.date, past)
  St.writeDay(T, today)
  S.set.mods = [{ id: 'guitar', name: 'Guitar', minutes: 15 }]
  S.set.plans = [{ id: 'p', name: 'Plan', items: [], createdAt: 1 }]
  St.saveSet()
  disk.set('dp-xp-unlock', '1')
  const draft = plainDay()
  disk.set('dp-draft', JSON.stringify(draft))
  S.viewDate = shiftDate(T, 1) // looking at another day must not lose today
  const text = JSON.stringify(X.allFile(X.allDays())),
    before = new Map(disk)
  disk = new Map()
  fresh()
  const b = X.readBackup(through(JSON.parse(text)))
  assert.equal(X.compareWithDevice(b).added.length, 2)
  assert.deepEqual(X.restoreBackup(b, { replaceDays: false, theirSettings: true }), [])
  for (const [k, v] of before) assert.deepEqual(JSON.parse(disk.get(k)!), JSON.parse(v), k)
})
test('a backup never replaces a day or a saved plan here unless asked', () => {
  const mine = update(plainDay(), { items: [{ name: 'Mine' }] }).day
  St.writeDay(T, mine)
  S.set.plans = [{ id: 'here', name: 'Here', items: [], createdAt: 1 }]
  const file = {
    doneby: 2,
    kind: 'all',
    days: [fullDay()],
    settings: { ...S.set, plans: [{ id: 'there', name: 'There', items: [], createdAt: 1 }] },
    extra: { evil: 1 },
  }
  const b = X.readBackup(through(file as unknown as DonebyFile))
  assert.equal(X.compareWithDevice(b).differ.length, 1)
  X.restoreBackup(b, { replaceDays: false, theirSettings: true })
  assert.deepEqual(St.loadDay(T), mine)
  assert.deepEqual(S.set.plans!.map(p => p.id).sort(), ['here', 'there'])
  assert.equal(disk.has('evil'), false)
  S.days.clear()
  X.restoreBackup(b, { replaceDays: true, theirSettings: false })
  assert.deepEqual(St.loadDay(T), fullDay())
})
test('a full device is reported, not ignored', () => {
  const b = X.readBackup(through({ doneby: 2, kind: 'all', days: [fullDay()] } as unknown as DonebyFile))
  St.setBackend({
    get: k => disk.get(k) ?? null,
    set: () => {},
    remove: () => {},
    keys: () => [...disk.keys()],
  })
  assert.deepEqual(X.restoreBackup(b, { replaceDays: false, theirSettings: true }), [T])
  St.setBackend({
    get: k => disk.get(k) ?? null,
    set: (k, v) => void disk.set(k, v),
    remove: k => void disk.delete(k),
    keys: () => [...disk.keys()],
  })
})

test('the import preview and the page give the same done-by, whatever comes after the must-dos', () => {
  const plans: Plan['items'][] = [
    [
      { name: 'Water plants', minutes: 30 },
      { name: 'Fold towels', minutes: 45 },
    ],
    [
      { name: 'Water plants', minutes: 30 },
      { name: 'Sort photos', minutes: 40, priority: 'routine' },
      { name: 'Card games', kind: 'fill' },
    ],
    [
      { name: 'Water plants', minutes: 30 },
      { name: 'Film night', start: '21:00', minutes: 90, priority: 'routine' },
    ],
  ]
  for (const items of plans) {
    fresh()
    const tomorrow = shiftDate(T, 1),
      f = through({ doneby: 2, plan: { date: tomorrow, bed: '23:30', items } }),
      p = X.previewImport(f, { target: tomorrow, mode: 'update' })
    X.applyImport(tomorrow, p, [])
    assert.equal(hm(P.finish().tasks), hm(p.done), items.map(i => i.name).join())
  }
})
