// Edit works on a copy of today: what happens live meanwhile is never lost, and the review says what is different.
import './load.ts'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const E = await load<typeof import('../src/core/editDraft')>('../src/core/editDraft.ts')
const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const { S } = await load<typeof import('../src/core/state')>('../src/core/state.ts')
const B = await load<typeof import('../src/core/backend')>('../src/core/backend.ts')
const kept = new Map<string, string>()
B.setBackend({
  get: k => kept.get(k) ?? null,
  set: (k, v) => void kept.set(k, v),
  remove: k => void kept.delete(k),
  keys: () => [...kept.keys()],
})
const St = await load<typeof import('../src/core/store')>('../src/core/store.ts')

const D = P.LIVE_DATE
const it = (id: string, o: object = {}): Item =>
  ({ id, k: 'c', t: id, m: 30, w: 'major', ic: '', d: '', status: 'todo', ...o }) as unknown as Item
const day = (items: Item[], o: object = {}): Day =>
  ({ date: D, items, coffee: [], brief: {}, v3: 1, v4: 1, ...o }) as unknown as Day
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const ids = (d: Day) => d.items.map(i => i.id).join(' ')
const by = (d: Day, id: string) => d.items.find(i => i.id === id)!
const final = (base: Day, mine: Day, live: Day, running?: string) =>
  E.finalDay({ date: D, base, day: mine, undo: [] }, live, { now: 1000, running })

beforeEach(() => {
  kept.clear()
  S.screen = 'edit'
  S.viewDate = D
  S.live = 0
  S.edit = S.timer = S.rest = null
  S.day = day([it('a'), it('b'), it('c')])
  S.days.set(D, S.day)
})

test('a task finished live while it was being changed in Edit stays finished', () => {
  const base = day([it('a'), it('b')]),
    mine = copy(base),
    live = copy(base)
  by(mine, 'a').m = 60
  by(mine, 'b').m = 45
  Object.assign(by(live, 'a'), { status: 'done', doneAt: 5, startAt: 1 })
  const out = final(base, mine, live)
  assert.deepEqual([by(out, 'a').status, by(out, 'a').doneAt, by(out, 'a').startAt], ['done', 5, 1])
  assert.equal(by(out, 'b').m, 45)
})
test('sets, steps, counts and extra time from Play stay; what Edit planned stays too', () => {
  const base = day([
      it('r', { reps: 3, repsDone: 0 }),
      it('s', { checks: [{ t: 'x' }, { t: 'y' }] }),
      it('n', { type: 'counter', goal: 20, count: 2 }),
    ]),
    mine = copy(base),
    live = copy(base)
  by(mine, 'r').t = 'Reading'
  by(mine, 's').checks = [{ t: 'y' }, { t: 'x' }, { t: 'z' }]
  by(mine, 'n').goal = 30
  by(live, 'r').repsDone = 2
  by(live, 's').checks![0].ok = true
  by(live, 'n').count = 9
  const out = final(base, mine, live)
  assert.deepEqual([by(out, 'r').t, by(out, 'r').repsDone], ['Reading', 2])
  assert.deepEqual(by(out, 's').checks, [{ t: 'y' }, { t: 'x', ok: true }, { t: 'z' }])
  assert.deepEqual([by(out, 'n').goal, by(out, 'n').count], [30, 9])
})
test('a task added in Play meanwhile is there, and one taken off in Edit is gone', () => {
  const base = day([it('a'), it('b')]),
    out = final(base, day([it('b')]), day([it('a'), it('b'), it('new')]))
  assert.equal(ids(out), 'b new')
})
test('taken off in Edit but begun: what was done and timed stays, as skipped', () => {
  const base = day([it('a', { startAt: 7 }), it('b')]),
    out = final(base, day([it('b')]), copy(base), 'a')
  assert.equal(ids(out), 'a b')
  assert.deepEqual([by(out, 'a').status, by(out, 'a').startAt, by(out, 'a').droppedAt], ['dropped', 7, 1000])
})
test('a finished task can’t be lost by Edit', () => {
  const base = day([it('a', { status: 'done', doneAt: 5 }), it('b')]),
    out = final(base, day([it('x')]), copy(base))
  assert.equal(by(out, 'a').status, 'done')
  assert.equal(by(out, 'b'), undefined)
})
test('the task whose timer runs stays before the others', () => {
  const base = day([it('a'), it('b')]),
    out = final(base, day([it('b'), it('a')]), copy(base), 'a')
  assert.equal(ids(out), 'a b')
})
test('what a pasted plan says was done stays, unless today says otherwise', () => {
  const base = day([it('a'), it('b')]),
    mine = day([it('a', { status: 'done', doneAt: 5 }), it('b', { status: 'done', doneAt: 6 })]),
    live = day([it('a', { m: 40 }), it('b', { status: 'dropped', droppedAt: 8 })]),
    out = final(base, mine, live)
  assert.deepEqual([by(out, 'a').status, by(out, 'b').status], ['done', 'dropped'])
})
test('the review: added, removed in its place, changed, and only what really moved', () => {
  const was = day([it('a'), it('b'), it('c'), it('d')]),
    now = day([it('d'), it('a'), it('n'), it('c', { m: 45 })]),
    ch = E.dayChanges(was, now)
  assert.deepEqual(
    ch.map(c => c.kind + ' ' + c.item.id),
    ['moved d', 'removed b', 'added n', 'changed c'],
  )
  assert.equal(E.countChanges(was, copy(was)), 0)
})
test('writing down the side a leaf already has is no change; the other side is', () => {
  const was = day([it('a'), it('b')])
  assert.equal(E.countChanges(was, day([it('a', { side: 'L' }), it('b', { side: 'R' })])), 0)
  assert.equal(E.countChanges(was, day([it('a', { side: 'R' }), it('b', { side: 'R' })])), 1)
})
test('Edit changes nothing on today until it is saved, and survives closing the app', () => {
  P.D().items.push(it('n'))
  St.save()
  assert.equal(ids(P.liveDay()), 'a b c')
  assert.equal(kept.has('dp-' + D), false)
  assert.equal(St.editCount(), 1)
  S.edit = null
  St.loadEdit()
  assert.equal(ids(P.D()), 'a b c n')
  St.commitEdit()
  assert.equal(ids(P.liveDay()), 'a b c n')
  assert.equal(St.editDirty(), false)
  assert.equal(kept.has('dp-edit'), false)
})
test('undo goes back one step, discard throws all away and can be taken back', async () => {
  P.D()
  St.syncEdit()
  P.D().items.pop()
  St.save()
  await new Promise(r => setTimeout(r, 260))
  P.D().items[0].m = 60
  St.save()
  assert.equal(St.editCount(), 2)
  St.undoEdit()
  assert.deepEqual([St.editCount(), P.D().items[0].m, ids(P.D())], [1, 30, 'a b'])
  const back = St.discardEdit()
  assert.equal(ids(P.D()), 'a b c')
  back()
  assert.equal(ids(P.D()), 'a b')
  St.undoEdit()
  assert.equal(St.editDirty(), false)
})
test('taking a save back keeps what was done since, and the changes wait again', () => {
  P.D().items.push(it('n'))
  St.save()
  const back = St.commitEdit()
  St.asLive(() => {
    Object.assign(P.D().items[0], { status: 'done', doneAt: 9 })
    St.save()
  })
  back()
  assert.equal(ids(P.liveDay()), 'a b c')
  assert.equal(P.liveDay().items[0].status, 'done')
  assert.equal(ids(P.D()), 'a b c n')
  assert.equal(P.D().items[0].status, 'done')
  assert.equal(St.editCount(), 1)
})
test('a coffee written down in Edit is on today at once', () => {
  P.D().coffee.push({ t: 5 } as never)
  St.save()
  assert.equal(P.liveDay().coffee.length, 1)
  assert.equal(St.editDirty(), false)
})
test('a finished task unticked in Edit is open again only once it is saved, and says so', () => {
  St.asLive(() => {
    Object.assign(P.D().items[1], { status: 'done', doneAt: 9, startAt: 5 })
    St.save()
  })
  const b = P.D().items.find((i: Item) => i.id === 'b')!
  b.status = 'todo'
  delete b.doneAt
  b.startAt = null
  St.save()
  assert.equal(by(P.liveDay(), 'b').status, 'done')
  const ch = E.dayChanges(P.liveDay(), St.editedDay())
  assert.deepEqual(
    ch.map(c => c.kind + ' ' + c.item.id),
    ['changed b'],
  )
  St.commitEdit()
  assert.deepEqual([by(P.liveDay(), 'b').status, by(P.liveDay(), 'b').doneAt], ['todo', undefined])
})
test('a finished task taken off in Edit is off the day, but not wiped from it', () => {
  const base = day([it('a', { status: 'done', doneAt: 5, startAt: 2 }), it('b')]),
    out = final(
      base,
      day([it('a', { status: 'dropped', droppedAt: 9, doneAt: 5, startAt: 2 }), it('b')]),
      copy(base),
    )
  assert.deepEqual([by(out, 'a').status, by(out, 'a').startAt], ['dropped', 2])
  assert.deepEqual(
    E.dayChanges(base, out).map(c => c.kind + ' ' + c.item.id),
    ['removed a'],
  )
})
test('added in Edit and taken off again: it was never there', () => {
  const base = day([it('a')]),
    out = final(base, day([it('a'), it('n', { status: 'dropped', droppedAt: 9 })]), copy(base))
  assert.equal(ids(out), 'a')
})
