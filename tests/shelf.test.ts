import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types.ts'

const load = <T>(p: string) => import(p) as Promise<T>
const H = await load<typeof import('../src/core/shelf.ts')>('../src/core/shelf.ts')

const item = (id: string, more: Partial<Item> = {}) =>
  ({ id, k: 'c', t: id, m: 30, w: 'mid', status: 'todo', ...more }) as Item
const day = (date: string, items: Item[], more: Partial<Day> = {}) => ({ date, items, ...more }) as Day
const yesterday = day(
  '2026-03-09',
  [
    item('walk', {
      status: 'done',
      doneAt: 5,
      startAt: 2,
      reported: 20,
      with: [{ id: 'x', t: 'Somebody' }],
      linked: { coffee: { n: 1 } },
      held: { ms: 5, set: 0 },
    }),
    item('podcast', { parent: 'walk', status: 'done', doneAt: 5 }),
    item('chess', { reps: 3, repsDone: 2 }),
    item('steps', { checks: [{ t: 'one', ok: true }] }),
    item('dropped', { status: 'dropped' }),
  ],
  {
    coffee: [{ dr: 'Latte' }] as Day['coffee'],
    blocks: [{ id: 'b', name: 'Morning' }] as unknown as Day['blocks'],
  },
)
const from = (on: string) =>
  H.shelfOf({
    days: [yesterday, day('2026-03-10', [item('today')]), day('2026-03-12', [item('later')])],
    plans: [{ id: 'p', name: 'Rainy day', items: [{ t: 'Read', m: 20 }], createdAt: 1 }] as never,
    groups: [
      {
        id: 'b',
        name: 'Walk and listen',
        bundle: true,
        items: [{ t: 'Walk', m: 40, inside: [{ t: 'Podcast', m: 40 }] }],
      },
      { id: 'g', name: 'A group', items: [{ t: 'x', m: 5 }] },
    ] as never,
    usual: null,
    on,
    today: '2026-03-10',
  })

test('what is on the shelf for another day', () => {
  const r = from('2026-03-11')
  assert.deepEqual(
    r.map(x => x.id + (x.date || '')),
    ['plan2026-03-10', 'plan2026-03-09', 'saved', 'often', 'bundles'],
  )
  assert.deepEqual(
    r.at(-1)!.things.map(x => x.name),
    ['Walk and listen'],
  )
  // for today itself: only what came before it
  assert.deepEqual(
    from('2026-03-10')
      .filter(x => x.date)
      .map(x => x.date),
    ['2026-03-09'],
  )
})

test('yesterday comes over as it was planned, without what happened', () => {
  const all = from('2026-03-11')[1].things[0],
    d = day('2026-03-11', [item('own')])
  const { items, undo } = H.putOn(d, all)
  assert.deepEqual(
    items.map(i => i.t),
    ['walk', 'podcast', 'chess', 'steps'],
  )
  const [walk, pod, chess, steps] = items
  assert.equal(pod.parent, walk.id)
  for (const i of items) {
    assert.equal(i.status, 'todo')
    for (const k of ['doneAt', 'reported', 'with', 'linked', 'held'] as const)
      assert.equal(i[k], undefined, k)
    assert.ok(!i.startAt)
  }
  assert.equal(chess.reps, 3)
  assert.ok(!chess.repsDone)
  assert.equal(steps.checks![0].t, 'one')
  assert.ok(!steps.checks![0].ok)
  assert.equal(d.coffee, undefined)
  assert.equal(d.blocks!.length, 1)
  assert.equal(yesterday.items[0].status, 'done', 'yesterday itself stays as it was')
  undo(d)
  assert.deepEqual(
    d.items.map(i => i.id),
    ['own'],
  )
  assert.equal(d.blocks, undefined)
})

test('dropped before a task, or inside one, with a way back', () => {
  const d = day('2026-03-11', [item('a'), item('b')]),
    one = { id: 'o', name: 'Podcast', tpls: [{ t: 'Podcast', m: 30 }] } as Parameters<typeof H.putOn>[1]
  const r = H.putOn(d, one, { before: 'b' })
  assert.deepEqual(
    d.items.map(i => i.t),
    ['a', 'Podcast', 'b'],
  )
  r.undo(d)
  const s = H.putOn(d, one, { into: 'b' })
  assert.equal(d.items.find(i => i.t === 'Podcast')!.parent, 'b')
  s.undo(d)
  assert.deepEqual(
    d.items.map(i => i.id),
    ['a', 'b'],
  )
})
