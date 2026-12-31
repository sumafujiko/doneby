// Plans that are used again: what was planned comes along, with what is inside what; what happened does not.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const T = await load<typeof import('../src/core/plans')>('../src/core/plans.ts')
const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const W = await load<typeof import('../src/core/draft')>('../src/core/draft.ts')
const G = await load<typeof import('../src/core/groups')>('../src/core/groups.ts')
const I = await load<typeof import('../src/core/inside')>('../src/core/inside.ts')
const { atDate, hm } = await load<typeof import('../src/core/time')>('../src/core/time.ts')

const D = P.LIVE_DATE
const item = (id: string, t: string, o: Partial<Item> = {}): Item => ({
  id,
  k: 'c',
  t,
  m: 30,
  w: 'mid',
  ic: '',
  status: 'todo',
  ...o,
})
const day = (items: Item[], o: Partial<Day> = {}): Day => ({ date: D, items, coffee: [], ...o })
const inside = (items: Item[]) =>
  Object.fromEntries(items.flatMap(i => (I.hostOf(i, items) ? [[i.t, I.hostOf(i, items)!.t]] : [])))

test('a saved plan keeps what is inside what, also from a finished day', () => {
  const d = day([
    item('w', 'Walk', { status: 'done', doneAt: 1 }),
    item('s', 'Shower'),
    item('p', 'Podcast', { parent: 'w', status: 'done' }),
    item('m', 'Music', { parent: 's' }),
  ])
  const plan = T.snapshotPlanFromDay('Mine', d, [])
  assert.deepEqual(
    plan.items.map(i => [i.t, (i.inside || []).map(k => k.t)]),
    [
      ['Walk', ['Podcast']],
      ['Shower', ['Music']],
    ],
  )
  // what is inside adds no minutes
  assert.equal(T.templateMinutes(plan.items, 0), 60)
  const back = P.fromTpl(JSON.parse(JSON.stringify(plan.items)), D)
  assert.deepEqual(inside(back), { Podcast: 'Walk', Music: 'Shower' })
  assert.ok(back.every(i => i.status === 'todo' && !i.doneAt))
  assert.equal(new Set(back.map(i => i.id)).size, 4)
})

test('used twice on one day, each copy keeps its own', () => {
  const tpl = T.snapshotPlanFromDay('x', day([item('w', 'Walk'), item('p', 'Podcast', { parent: 'w' })]), [])
  const used = new Set<string>()
  const all = [...P.fromTpl(tpl.items, D, used), ...P.fromTpl(tpl.items, D, used)]
  const kids = all.filter(i => i.parent)
  assert.equal(kids.length, 2)
  assert.notEqual(kids[0].parent, kids[1].parent)
})

test('one whose outer task was taken off stands on its own', () => {
  const d = day([item('w', 'Walk', { status: 'dropped' }), item('p', 'Podcast', { parent: 'w' })])
  assert.deepEqual(
    T.snapshotPlanFromDay('x', d, []).items.map(i => [i.t, i.inside]),
    [['Podcast', undefined]],
  )
})

test('what was planned stays (book, link, project, steps, times), what was recorded does not', () => {
  const d = day(
    [
      item('r', 'Reading', {
        k: 'read',
        reps: 2,
        repsDone: 2,
        repLog: [1, 2],
        status: 'done',
        doneAt: 5,
        startAt: 1,
        tag: 'Example Book',
        tagUrl: 'https://example.com/b',
        tagId: 'b1',
        values: { book: 'Example Book', project: 'X' },
        d: 'it was slow today',
        block: 'Must-dos',
      }),
      item('c', 'Coffee', { k: 'coffee', values: { cups: 2, where: 'somewhere', spend: 9, drink: 'Latte' } }),
      item('k', 'Clean', { checks: [{ t: 'a', ok: true }, { t: 'b' }], counted: { coffee: { n: 2 } } }),
      item('n', 'Cards', { goal: 50, count: 30, unit: 'cards', type: 'counter' }),
      item('d', 'Dentist', { at: atDate('14:00', D) }),
      item('e', 'Dinner', { around: atDate('19:00', D), until: atDate('20:30', D), kind: 'open' }),
    ],
    { blocks: [{ name: 'Must-dos', role: 'must', by: '18:00' }], taps: [{ t: 1, id: 'coffee' }] },
  )
  const plan = T.snapshotPlanFromDay('x', d, [])
  assert.deepEqual(plan.blocks, d.blocks)
  const [r, c, k, n, dentist, dinner] = P.fromTpl(plan.items, D)
  assert.deepEqual(
    [r.tag, r.tagUrl, r.tagId, r.block],
    ['Example Book', 'https://example.com/b', 'b1', 'Must-dos'],
  )
  assert.deepEqual(r.values, { book: 'Example Book', project: 'X' })
  assert.deepEqual([r.repsDone, r.repLog, r.doneAt, r.startAt], [0, undefined, undefined, undefined])
  assert.doesNotMatch(r.d || '', /slow/)
  assert.deepEqual(c.values, { drink: 'Latte' })
  assert.deepEqual(k.checks, [{ t: 'a' }, { t: 'b' }])
  assert.equal(k.counted, undefined)
  assert.deepEqual([n.goal, n.count], [50, undefined])
  assert.equal(hm(dentist.at!), '14:00')
  assert.deepEqual([hm(dinner.around!), hm(dinner.until!), dinner.kind], ['19:00', '20:30', 'open'])
})

test('a plan put on a day that has the same tasks: what is inside follows its new outer task', () => {
  const plan = day([item('walk', 'Walk'), item('pod', 'Podcast', { parent: 'walk' })]),
    now = day([item('walk', 'Walk', { status: 'done' }), item('pod', 'Podcast', { status: 'done' })])
  let n = 0
  const next = W.applyDraft(plan, now, { how: 'append', timing: 'keep', now: 0, newId: () => 'new' + ++n })
  const pod = next.items.find(i => i.t === 'Podcast' && i.status === 'todo')!
  assert.equal(pod.parent, next.items.find(i => i.t === 'Walk' && i.status === 'todo')!.id)
  assert.notEqual(pod.parent, 'walk')
})

test('a saved group keeps what is inside, and something inside never splits a group', () => {
  const items = [
    item('a', 'Walk', { group: 'G' }),
    item('p', 'Podcast', { parent: 'a' }),
    item('b', 'Shower', { group: 'G' }),
  ]
  assert.equal(G.reconcileGroups(items).runs.length, 1)
  const g = T.snapshotGroupFromItems('G', [items[0], items[2]], [], undefined, 1, D, items)
  assert.deepEqual(
    T.expandGroupTemplates(g).map(t => (t.inside || []).map(k => k.t)),
    [['Podcast'], []],
  )
})
