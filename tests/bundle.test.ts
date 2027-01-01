import './load.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Day, Item, Settings } from '../src/core/types.ts'
import type { DayEvent } from '../src/core/events.ts'

const load = <T>(p: string) => import(p) as Promise<T>
const { S } = await load<typeof import('../src/core/state.ts')>('../src/core/state')
const B = await load<typeof import('../src/core/bundle.ts')>('../src/core/bundle')
const Q = await load<typeof import('../src/core/filter.ts')>('../src/core/filter')
const M = await load<typeof import('../src/core/modules.ts')>('../src/core/modules')
const V = await load<typeof import('../src/core/csv.ts')>('../src/core/csv')
const Y = await load<typeof import('../src/core/syncMerge.ts')>('../src/core/syncMerge')
const F = await load<typeof import('../src/core/format.ts')>('../src/core/format')
const K = await load<typeof import('../src/core/friends.ts')>('../src/core/friends')
const W = await load<typeof import('../src/core/said.ts')>('../src/core/said')
const T = await load<typeof import('../src/core/time.ts')>('../src/core/time')

const DATE = '2026-05-04'
const it = (id: string, t: string, o: Partial<Item> = {}): Item =>
  ({ id, k: id, t, m: 30, w: 'mid', ic: '', status: 'todo', ...o }) as Item
const day = (items: Item[], o: Partial<Day> = {}): Day => ({ date: DATE, items, coffee: [], ...o }) as Day
const ids = (d: Day) => d.items.map(i => i.id)

test('dropping something into a task: a podcast stays a task inside it, a coffee becomes a detail', () => {
  const d = day([
      it('walk', 'Walk'),
      it('coffee', 'Coffee'),
      it('podcast', 'Podcast'),
      it('shop', 'Shopping'),
    ]),
    before = structuredClone(d)
  const u1 = B.putInto(d, 'podcast', 'walk')!
  assert.equal(d.items.find(i => i.id === 'podcast')!.parent, 'walk')
  const u2 = B.putInto(d, 'coffee', 'walk')!
  assert.ok(!ids(d).includes('coffee'))
  assert.equal(d.items[0].linked?.coffee?.n, 1)
  u2(d)
  assert.equal(d.items[0].linked, undefined)
  assert.ok(ids(d).includes('coffee'))
  u1(d)
  assert.deepEqual(d, before)
})
test('finished inside planned, or the other way round: it takes the side of the outer one', () => {
  const now = new Date(DATE + 'T10:00').getTime(),
    over = { status: 'done', startAt: now - 9e5, doneAt: now - 3e5 } as Partial<Item>
  // brushed teeth in a shower that is over, whether it was ticked or not
  for (const mine of [{ ...over }, {}]) {
    const d = day([it('shower', 'Shower', over), it('teeth', 'Brush teeth', mine)]),
      before = structuredClone(d),
      undo = B.putInto(d, 'teeth', 'shower', now)!
    assert.equal(d.items[1].status, 'done')
    assert.equal(d.items[1].doneAt, d.items[0].doneAt)
    assert.equal(d.items[1].startAt, null)
    undo(d)
    assert.deepEqual(d, before)
  }
  // something nobody has begun: what is done during it is still to come
  const e = day([it('walk', 'Walk'), it('pod', 'Podcast', over)])
  B.putInto(e, 'pod', 'walk', now)
  assert.equal(e.items[1].status, 'todo')
  assert.equal(e.items[1].doneAt, undefined)
  // while it is going on, either can be true
  const f = day([it('walk', 'Walk', { startAt: now - 6e5 }), it('pod', 'Podcast', over), it('call', 'Call')])
  assert.equal(B.statusIn(f.items[1], f.items[0]), 'done')
  assert.equal(B.statusIn(f.items[2], f.items[0]), 'todo')
})
test('something finished comes out again with a time after the outer one', () => {
  const now = new Date(DATE + 'T10:00').getTime(),
    d = day([
      it('shower', 'Shower', { status: 'done', startAt: now - 36e5, doneAt: now - 3e6 }),
      it('teeth', 'Brush teeth', { m: 5, status: 'done', doneAt: now - 3e6, early: true, parent: 'shower' }),
    ])
  B.takeOut(d, 'teeth', undefined, now)
  const t = d.items.find(i => i.id === 'teeth')!
  assert.deepEqual([t.parent, t.startAt, t.doneAt, t.early], [undefined, now - 3e6, now - 27e5, undefined])
  assert.equal(t.known?.s?.[0], 'guess')
})
test('one level deep: what was inside moves along, and nothing goes into something inside', () => {
  const d = day([it('walk', 'Walk'), it('read', 'Reading'), it('music', 'Music', { parent: 'read' })])
  B.putInto(d, 'read', 'walk')
  assert.equal(d.items.find(i => i.id === 'music')!.parent, 'walk')
  assert.equal(B.putInto(d, 'walk', 'read'), null)
  assert.equal(B.putInto(d, 'walk', 'walk'), null)
})
test('undo keeps what else happened since', () => {
  const d = day([it('walk', 'Walk'), it('podcast', 'Podcast')])
  const undo = B.putInto(d, 'podcast', 'walk')!
  d.items[0].status = 'done'
  d.items[0].doneAt = 5
  d.items.push(it('new', 'New'))
  undo(d)
  assert.equal(d.items[0].doneAt, 5)
  assert.ok(ids(d).includes('new'))
  assert.equal(d.items.find(i => i.id === 'podcast')!.parent, undefined)
})
test('taking it out again gives it its own time, where it was dropped', () => {
  const d = day([
    it('walk', 'Walk', { linked: { coffee: { n: 2 } } }),
    it('pod', 'Podcast', { parent: 'walk' }),
    it('shop', 'Shopping'),
  ])
  const undo = B.takeOut(d, 'pod', null)!
  assert.deepEqual(ids(d), ['walk', 'shop', 'pod'])
  undo(d)
  assert.equal(d.items.find(i => i.id === 'pod')!.parent, 'walk')
  const back = B.thingOut(d, d.items[0], 'coffee')!
  assert.equal(d.items[0].linked, undefined)
  assert.equal(d.items.length, 4)
  back(d)
  assert.equal(d.items.length, 3)
  assert.equal(d.items[0].linked?.coffee?.n, 2)
})

const H = 36e5
const at = (date: string, h: number) => T.parseLocalDate(date).getTime() + h * H
const SAM = { id: 'p1', t: 'Sam' }
/** a walk that took an hour */
const walk = (date: string, o: Partial<Item> = {}): Item =>
  it('w' + date, 'Walk', { k: 'walk', status: 'done', startAt: at(date, 9), doneAt: at(date, 10), ...o })
const fin = (date: string, data?: DayEvent['data']): DayEvent =>
  ({
    id: 'e' + date,
    t: at(date, 10),
    date,
    type: 'finished',
    itemId: 'w' + date,
    ...(data ? { data } : {}),
  }) as unknown as DayEvent
const data = () => ({
  days: [
    { ...day([walk('2026-05-01', { linked: { coffee: { n: 1 } } })]), date: '2026-05-01' },
    { ...day([walk('2026-05-02', { with: [SAM] })]), date: '2026-05-02' },
    { ...day([walk('2026-05-03', { doneAt: at('2026-05-03', 11) })]), date: '2026-05-03' },
    // from before any of this was written down
    { ...day([walk('2026-04-01')]), date: '2026-04-01' },
  ],
  events: [
    fin('2026-05-01', { with: [] }),
    fin('2026-05-02', { with: [SAM] }),
    fin('2026-05-03', { with: [] }),
    fin('2026-04-01'),
  ],
  tags: { '@who': [SAM] } as Settings['tags'],
  counters: M.counters(),
})
test('walks with coffee, walks without coffee, walks with Sam', () => {
  const x = data(),
    coffee = { kind: 'thing', id: 'coffee' } as const,
    dates = (q: Parameters<typeof Q.findTasks>[0]) => Q.findTasks(q, x).hits.map(h => h.date)
  assert.deepEqual(dates({ activity: 'walk', detail: coffee }), ['2026-05-01'])
  const without = Q.findTasks({ activity: 'walk', detail: coffee, without: true }, x)
  assert.deepEqual(
    without.hits.map(h => h.date),
    ['2026-05-03', '2026-05-02'],
  )
  assert.equal(without.unknown, 1)
  assert.equal(without.total, 180)
  assert.equal(without.average, 90)
  assert.deepEqual(dates({ activity: 'walk', detail: { kind: 'who', id: 'p1' } }), ['2026-05-02'])
  assert.deepEqual(dates({ activity: 'walk', from: '2026-05-02', to: '2026-05-02' }), ['2026-05-02'])
  assert.equal(dates({ activity: 'walk' }).length, 4)
})
test('a coffee logged while walking is a walk with coffee', () => {
  const x = data()
  x.days[2].coffee = [{ t: at('2026-05-03', 10) }] as Day['coffee']
  assert.deepEqual(
    Q.findTasks({ activity: 'walk', detail: { kind: 'thing', id: 'coffee' } }, x).hits.map(h => h.date),
    ['2026-05-03', '2026-05-01'],
  )
})

test('the CSV says who, where and what, and when nobody wrote it down', () => {
  S.set = { ...S.set, tags: { '@who': [SAM] } }
  const x = data(),
    [head, ...rows] = V.historyCsv(x.days, x.events)
      .replace(/^\ufeff/, '')
      .trim()
      .split(/\r?\n/)
      .map(r => r.split(',').map(c => c.replace(/^"|"$/g, ''))),
    col = (r: string[], n: string) => r[head.indexOf(n)],
    of = (date: string) => rows.find(r => r[0] === date)!
  assert.equal(col(of('2026-05-02'), 'with'), 'Sam')
  assert.match(col(of('2026-05-01'), 'along_with_it'), /Coffee/)
  assert.notEqual(col(of('2026-04-01'), 'company_recorded'), col(of('2026-05-03'), 'company_recorded'))
})

test('two devices: someone added on one and a coffee on the other are both kept', () => {
  const base = day([it('walk', 'Walk')]),
    a = structuredClone(base),
    b = structuredClone(base)
  a.items[0].with = [SAM]
  b.items[0].linked = { coffee: { n: 1 } }
  const meta = { localAt: 2, remoteAt: 1 } as unknown as Parameters<typeof Y.mergeDay3Way>[3],
    m = Y.mergeDay3Way(base, a, b, meta) as unknown as Day | { merged?: Day; day?: Day; value?: Day },
    d = 'items' in m ? m : (m.merged || m.day || m.value)!
  assert.deepEqual(d.items[0].with, [SAM])
  assert.equal(d.items[0].linked?.coffee?.n, 1)
})

test('other words for the same thing in a pasted plan', () => {
  const r = F.checkFile({ plan: { items: [{ name: 'Walk', people: ['Sam'], location: 'Park' }] } }),
    x = r.ok ? r.file!.plan!.items[0] : ({} as { with?: string[]; place?: string })
  assert.deepEqual(x.with, ['Sam'])
  assert.equal(x.place, 'Park')
})
test('"a podcast" is a Podcast', () => {
  assert.deepEqual(W.readDetail('a podcast'), { inside: ['Podcast'] })
  assert.deepEqual(W.splitName('Walk, podcast'), { name: 'Walk', inside: ['Podcast'] })
})
test('a friend card never carries who, where or what', () => {
  const c = JSON.stringify(
    K.cardOf({ name: 'ann_1', with: ['Sam'], place: 'Park', people: ['Sam'], trackers: { weight: 60 } }),
  )
  assert.ok(!/Sam|Park|weight/.test(c))
})
