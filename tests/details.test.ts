import './load.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Day, Item } from '../src/core/types.ts'

const load = <T>(p: string) => import(p) as Promise<T>
const { S } = await load<typeof import('../src/core/state.ts')>('../src/core/state')
const A = await load<typeof import('../src/core/apply.ts')>('../src/core/apply')
const C = await load<typeof import('../src/core/card.ts')>('../src/core/card')
const U = await load<typeof import('../src/core/useDetails.ts')>('../src/core/useDetails')
const T = await load<typeof import('../src/core/details.ts')>('../src/core/details')
const M = await load<typeof import('../src/core/modules.ts')>('../src/core/modules')
const R = await load<typeof import('../src/core/record.ts')>('../src/core/record')
const G = await load<typeof import('../src/core/tags.ts')>('../src/core/tags')
const X = await load<typeof import('../src/core/deleted.ts')>('../src/core/deleted')
const P = await load<typeof import('../src/core/plans.ts')>('../src/core/plans')
const L = await load<typeof import('../src/core/plan.ts')>('../src/core/plan')
const F = await load<typeof import('../src/core/format.ts')>('../src/core/format')

const DATE = '2026-05-04'
const day = (items: Item[] = []): Day => ({ date: DATE, items, coffee: [] }) as Day
const it = (id: string, t: string, o: Partial<Item> = {}): Item =>
  ({ id, k: id, t, m: 30, w: 'mid', ic: '', status: 'todo', ...o }) as Item
const read = (lines: string, change = false) =>
  C.readCard('doneby ' + (change ? 'change' : 'plan') + ' · ' + DATE + '\n' + lines, { words: U.known() })!
    .plan
const put = (d: Day, plan: ReturnType<typeof read>) =>
  A.applyPlan(d, plan, { date: DATE, mode: 'update', happened: true, now: 0 }).day

test('"Walk, get coffee, with Sam" is one task called Walk', () => {
  for (const line of [
    '- Walk, get coffee, with Sam',
    '- Walk · open · with Sam · coffee',
    '- Walk with Sam · coffee',
    '- Walk · get a coffee with Sam',
  ]) {
    const d = put(day(), read(line + '\n- Reading · 25 min'))
    assert.deepEqual(
      d.items.map(i => i.t),
      ['Walk', 'Reading'],
      line,
    )
    const w = d.items[0]
    assert.deepEqual(
      w.with?.map(x => x.t),
      ['Sam'],
      line,
    )
    assert.equal(w.linked?.coffee?.n, 1, line)
    assert.ok(!w.d?.includes('Sam'), line)
  }
})
test('places, several people, a drink and something done meanwhile', () => {
  const d = put(
    day(),
    read('- Walk · open · with Sam and Kim · at the park · coffee: latte, 3.50 € · with a podcast'),
  )
  const [w, p] = d.items
  assert.deepEqual(
    w.with?.map(x => x.t),
    ['Sam', 'Kim'],
  )
  assert.equal(w.place?.t, 'park')
  assert.deepEqual(w.linked?.coffee, { n: 1, values: { drink: 'Latte', spend: 3.5 } })
  assert.equal(p.t, 'Podcast')
  assert.equal(p.parent, w.id)
})
test('what only looks like a detail stays where it was', () => {
  const p = read(
    '- Dentist · at 14:00 · 30 min\n- Tea with milk · open\n- Movie · in English · open\n- Coffee machine repair · 20 min\n- Desk work · in the morning · 1 h',
  )
  assert.equal(p.items[0].start, '14:00')
  assert.equal(p.items[1].name, 'Tea with milk')
  assert.equal(p.items[2].place, undefined)
  assert.equal(p.items[3].name, 'Coffee machine repair')
  assert.equal(p.items[3].counts, undefined)
  assert.equal(p.items[4].place, undefined)
})
test('a card carries the details there and back', () => {
  const d = put(day(), read('- Walk · 45 min · with Sam, Kim · place: Old park · 2 coffees'))
  const text = C.writeCard(A.dayToPlan(d, false), id => M.findModule(id)?.name)
  assert.match(text, /with Sam, Kim · place: Old park · 2 x coffee/)
  const again = put(day(), C.readCard(text, { words: U.known() })!.plan)
  for (const k of ['with', 'place', 'linked'] as const) assert.deepEqual(again.items[0][k], d.items[0][k])
  // a full export keeps every field
  const full = A.dayToPlan(d, true)
  assert.deepEqual(put(day(), full).items[0], d.items[0])
})
test('a change card changes only the detail it names', () => {
  const d = put(day(), read('- Walk · 45 min · with Sam · place: Old park · coffee'))
  const a = put(d, read('Changed: Walk · with Kim · no coffee', true)).items[0]
  assert.deepEqual(
    a.with?.map(x => x.t),
    ['Kim'],
  )
  assert.equal(a.place?.t, 'Old park')
  assert.equal(a.linked, undefined)
  const b = put(d, read('Changed: Walk · with nobody', true)).items[0]
  assert.equal(b.with, undefined)
  assert.equal(b.linked?.coffee.n, 1)
})
test('the format reads the details, and drops what has the wrong shape', () => {
  const f = F.checkFile({
    doneby: 1,
    plan: { items: [{ name: 'Walk', with: ['Sam', 7, {}], place: 'Park', counts: { coffee: 2, tea: 'x' } }] },
  } as never)
  const i = (f as unknown as { file: { plan: { items: Record<string, unknown>[] } } }).file.plan.items[0]
  assert.deepEqual(i.with, ['Sam', '7'])
  assert.equal(i.place, 'Park')
  assert.deepEqual(i.counts, { coffee: 2 })
  const c = A.cleanItem({ id: 'a', t: 'A', with: 'Sam', place: 4, linked: { coffee: { n: 'x' } } })!
  assert.equal(c.with, undefined)
  assert.equal(c.place, undefined)
  assert.equal(c.linked, undefined)
})
test('a coffee on a walk is counted once, and only when the walk is done', () => {
  const coffee = M.counterOf('coffee')!
  const w = it('walk', 'Walk', { linked: { coffee: { n: 1 } }, d: 'had a coffee on the way' })
  const d = day([w])
  assert.equal(M.countedOn(d, coffee).n, 0)
  Object.assign(w, { status: 'done', startAt: 1000, doneAt: 9000 })
  assert.equal(M.countedOn(d, coffee).n, 1)
  // the + button during the walk is that same coffee
  d.coffee = [{ t: 5000, w: 'Nero', p: 3 }]
  assert.equal(M.countedOn(d, coffee).n, 1)
  // and so is a coffee task inside the walk
  d.coffee = []
  d.items.push(it('coffee', 'Coffee', { parent: 'walk', status: 'done', doneAt: 9000 }))
  assert.equal(M.countedOn(d, coffee).n, 1)
  // taken off again, its words no longer count either
  d.items.pop()
  T.setThing(w, coffee, 0, 'walk')
  assert.equal(M.countedOn(d, coffee).n, 0)
})
test('a rename keeps the history, a merge joins it, and a deletion takes the name out of everything', () => {
  const a = U.refOf(T.WHO, 'Sam'),
    b = U.refOf(T.WHO, 'Kim')
  assert.equal(U.refOf(T.WHO, ' sam ').id, a.id)
  const w = it('walk', 'Walk', { with: [a, b] })
  S.set.tags = { [T.WHO]: G.renameTag([{ t: 'Sam', id: a.id }], T.WHO, a.id, 'Sammy') }
  assert.deepEqual(
    U.whoOf(w).map(x => x.t),
    ['Sammy', 'Kim'],
  )
  assert.equal(U.refOf(T.WHO, 'Sam').id, a.id)
  S.set.tags = {
    [T.WHO]: G.mergeTag(
      [
        { t: 'Sammy', id: a.id },
        { t: 'Kim', id: b.id },
      ],
      T.WHO,
      a.id,
      b.id,
    ),
  }
  assert.deepEqual(
    U.whoOf(w).map(x => x.t),
    ['Kim'],
  )
  S.set.tags = {}
  const ev = R.dayEvents(null, day([w])).map((e, i) => ({ ...e, id: 'e' + i, at: 1, v: 1 })) as never[]
  const c = X.cleaner({ ['tag:' + a.id]: 5 }, { days: [day([w])], events: ev })
  assert.deepEqual(
    c.day(day([w]))!.items[0].with?.map(x => x.t),
    ['Kim'],
  )
  assert.ok(!JSON.stringify(c.events(ev)).includes('Sam'))
  assert.ok(JSON.stringify(c.events(ev)).includes('Kim'))
})
test('events say who and what, and an event without it is from before', () => {
  const w = it('walk', 'Walk', { with: [U.refOf(T.WHO, 'Sam')], linked: { coffee: { n: 1 } } }),
    done = { ...w, status: 'done' as const, doneAt: 5 }
  const fin = R.dayEvents(day([w]), day([done])).find(e => e.type === 'finished')!
  assert.equal(fin.data!.with![0].t, 'Sam')
  assert.deepEqual(fin.data!.linked, { coffee: { n: 1 } })
  const plain = R.dayEvents(null, day([it('gym', 'Gym')]))[0]
  assert.deepEqual(plain.data!.with, [])
  // a name is never repeated in the list of what changed
  const ch = R.dayEvents(day([w]), day([{ ...w, with: undefined }]))[0]
  assert.ok(!JSON.stringify(ch).includes('Sam'))
  assert.deepEqual(ch.data!.with, [])
})
test('yesterday and templates copy the plan only; a bundle saved on purpose keeps its company', () => {
  const w = it('walk', 'Walk', { with: [U.refOf(T.WHO, 'Sam')], linked: { coffee: { n: 1 } }, at: 5 }),
    p = it('podcast', 'Podcast', { parent: 'walk' })
  const [t] = P.templatesOf([w, p], [w, p])
  assert.equal(t.with, undefined)
  assert.equal(t.linked, undefined)
  assert.equal(t.inside?.length, 1)
  const b = P.bundleFromItem(w, [w, p], 'Morning walk', [])
  const made = L.fromTpl(P.expandGroupTemplates(b))
  assert.deepEqual(
    made.map(i => i.t),
    ['Walk', 'Podcast'],
  )
  assert.equal(made[1].parent, made[0].id)
  assert.equal(made[0].with?.[0].t, 'Sam')
  assert.equal(made[0].linked?.coffee.n, 1)
  assert.equal(made[0].at, undefined)
  assert.equal(made[0].group, undefined)
})
