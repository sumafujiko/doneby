// The "doneby change" card: only what is new, changed or removed is on it, and everything else stays.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const C = await load<typeof import('../src/core/card')>('../src/core/card.ts')
const F = await load<typeof import('../src/core/format')>('../src/core/format.ts')
const A = await load<typeof import('../src/core/apply')>('../src/core/apply.ts')
const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const R = await load<typeof import('../src/core/prompt')>('../src/core/prompt.ts')
const { atDate, hm } = await load<typeof import('../src/core/time')>('../src/core/time.ts')

const D = P.LIVE_DATE
const at = (t: string) => atDate(t, D)
const it = (id: string, t: string, o = {}): Item =>
  ({ id, k: 'c', t, m: 30, w: 'mid', ic: '', status: 'todo', prio: 'steady', ...o }) as unknown as Item
const day = (): Day =>
  ({
    date: D,
    coffee: [],
    brief: {},
    v3: 1,
    v4: 1,
    startedAt: at('09:00'),
    wokeAt: at('08:30'),
    items: [
      it('done', 'Breakfast', {
        status: 'done',
        startAt: at('09:00'),
        doneAt: at('09:40'),
        checks: [{ t: 'Tea', ok: true }],
      }),
      it('read', 'Reading', {
        k: 'read',
        reps: 2,
        repsDone: 1,
        m: 25,
        prio: 'anchor',
        values: { book: 'Example Book' },
      }),
      it('walk', 'Walk', { kind: 'open', d: 'by the water' }),
      it('dent', 'Dentist', { at: at('16:00'), m: 45 }),
      it('shop', 'Food shopping', { kind: 'open', checks: [{ t: 'milk', ok: true }, { t: 'rice' }] }),
      it('game', 'Gaming', { kind: 'fill', prio: 'routine' }),
    ],
  }) as unknown as Day
/** A card as it is pasted, all the way onto the day. */
const put = (card: string, on = day(), o = {}) => {
  const read = C.readCard('doneby change\n' + card, { today: D })
  assert.ok(read, card)

  const c = F.checkFile({ doneby: 2, plan: read!.plan })
  assert.ok(c.ok, JSON.stringify(c.errors))
  assert.deepEqual(c.notes, [])
  const r = A.applyPlan(on, c.file!.plan!, {
    date: D,
    mode: 'update',
    happened: true,
    now: at('12:00'),
    ...o,
  })
  const names = r.day.items.map(i => P.title(i)),
    get = (t: string) => r.day.items.find(i => P.title(i) === t)!,
    of = (kind: string) => r.changes.filter(x => x.kind === kind).map(x => P.title(x.item))
  return { ...r, names, get, of, notes: (r.notes || []).map(F.noteText) }
}

test('a small change: the lines it has, and nothing else', () => {
  const was = day(),
    r = put('New: Pharmacy · 15 min · after Walk\nChanged: Dentist · at 17:00\nRemoved: Food shopping', was)
  assert.deepEqual(r.names, [
    'Breakfast',
    'Reading',
    'Walk',
    'Pharmacy',
    'Dentist',
    'Food shopping',
    'Gaming',
  ])
  assert.deepEqual(
    [r.of('new'), r.of('changed'), r.of('removed')],
    [['Pharmacy'], ['Dentist'], ['Food shopping']],
  )
  // some of the shopping was ticked already: it stays in the day as skipped
  assert.equal(r.get('Food shopping').status, 'dropped')
  assert.equal(hm(r.get('Dentist').at!), '17:00')
  assert.equal(r.get('Dentist').m, 45)
  for (const n of ['Breakfast', 'Reading', 'Walk', 'Gaming'])
    assert.deepEqual(
      r.get(n),
      was.items.find(i => i.t === n),
      n,
    )
  assert.deepEqual([r.day.wokeAt, r.day.startedAt], [was.wokeAt, was.startedAt])
  assert.deepEqual(r.notes, [])
})
test('what goes away with nothing done is gone, with sets done it is kept as skipped', () => {
  const r = put('✗ Walk\nRemoved: Reading')
  assert.ok(!r.names.includes('Walk'))
  assert.deepEqual([r.get('Reading').status, r.get('Reading').repsDone], ['dropped', 1])
})
test('finished things are never changed or lost', () => {
  const was = day()
  for (const card of ['Removed: Breakfast', 'Changed: Breakfast · 5 min', '✓ Breakfast · finished 07:00']) {
    const r = put(card, was)
    assert.deepEqual(r.day.items, was.items, card)
  }
  assert.deepEqual(put('Removed: Breakfast').notes, ['“Breakfast” is finished, so it stays as it is'])
})
test('only what a line says is different: length, note, steps, book, importance, time', () => {
  const r = put(
    'Changed: Walk · 40 min\nChanged: Food shopping · steps: onions\nChanged: Reading · book: Second Book\nChanged: Dentist · no fixed time · important (guess)',
  )
  assert.deepEqual([r.get('Walk').m, r.get('Walk').kind, r.get('Walk').d], [40, 'clock', 'by the water'])
  assert.deepEqual(
    r.get('Food shopping').checks!.map(c => [c.t, !!c.ok]),
    [
      ['milk', true],
      ['rice', false],
      ['onions', false],
    ],
  )
  assert.equal(r.get('Food shopping').kind, 'open')
  assert.deepEqual(
    [r.get('Reading').values!.book, r.get('Reading').reps, r.get('Reading').m],
    ['Second Book', 2, 25],
  )
  assert.deepEqual(
    [r.get('Dentist').at, r.get('Dentist').prio, r.get('Dentist').prioGuess],
    [undefined, 'keystone', true],
  )
  assert.deepEqual(r.of('changed').length, 4)
})
test('where it goes: after, before, first, last, by its time, else after the must-dos', () => {
  const spot = (line: string) => {
    const n = put(line).names
    return [n[n.indexOf('Call') - 1], n[n.indexOf('Call') + 1]]
  }
  assert.deepEqual(spot('New: Call · 10 min · after the Walk'), ['Walk', 'Dentist'])
  assert.deepEqual(spot('New: Call · 10 min · before Dentist'), ['Walk', 'Dentist'])
  assert.deepEqual(spot('New: Call · 10 min · first'), ['Breakfast', 'Reading'])
  assert.deepEqual(spot('New: Call · 10 min · last'), ['Gaming', undefined])
  assert.deepEqual(spot('New: Call · 10 min · at 15:00'), ['Walk', 'Dentist'])
  assert.deepEqual(spot('New: Call · 10 min'), ['Food shopping', 'Gaming'])
  assert.deepEqual(spot('New: Call · optional'), ['Gaming', undefined])
  assert.deepEqual(put('Changed: Food shopping · before Walk').names.slice(1, 4), [
    'Reading',
    'Food shopping',
    'Walk',
  ])
  // next to another new one, whichever is written first
  assert.deepEqual(put('New: Bath · after Call\nNew: Call · after Reading').names.slice(1, 4), [
    'Reading',
    'Call',
    'Bath',
  ])
  // never in front of the one that is running
  assert.deepEqual(put('New: Call · first', day(), { running: 'read' }).names.slice(1, 3), [
    'Reading',
    'Call',
  ])
})
test('a line without a word: a task that is there changes, another is new, ✓ finishes it', () => {
  const r = put('- Walk · 20 min\n- Tidy the hall\n✓ Reading · finished 11:30')
  assert.deepEqual([r.of('changed').sort(), r.of('new')], [['Reading', 'Walk'], ['Tidy the hall']])
  assert.deepEqual([r.get('Reading').status, hm(r.get('Reading').doneAt!)], ['done', '11:30'])
  assert.equal(r.get('Tidy the hall').kind, 'open')
})
test('a name that isn’t quite right, and one that isn’t there', () => {
  const r = put('Changed: Shopping · 20 min\nRemoved: Yoga\nChanged: Stretch · 10 min')
  assert.equal(r.get('Food shopping').m, 20)
  assert.deepEqual(r.changes.find(c => c.item.id === 'shop')!.guessed, ['name'])
  assert.deepEqual(r.notes, [
    '“Yoga” isn’t on this day, so there is nothing to remove',
    '“Stretch” wasn’t on this day yet, so it is new',
  ])
  // a short name inside another word is not that task
  assert.deepEqual(put('Removed: Den').of('removed'), [])
})
test('headings, several names, plus signs, Japanese and German', () => {
  assert.deepEqual(put('NEW\n- Call · 10 min\nREMOVED\n- Walk\n- Dentist').of('removed'), ['Walk', 'Dentist'])
  assert.deepEqual(put('Removed: Walk, Dentist').of('removed'), ['Walk', 'Dentist'])
  assert.deepEqual(put('+ Call · 10 min\n~ Walk · 20 min').of('new'), ['Call'])
  const jp = put('追加：電話・10分・Walkの後\n変更：Dentist・17:00\n削除：Gaming')
  assert.deepEqual([jp.of('new'), jp.of('changed'), jp.of('removed')], [['電話'], ['Dentist'], ['Gaming']])
  assert.equal(jp.names[jp.names.indexOf('Walk') + 1], '電話')
  const de = put('Neu: Anruf · 10 min · nach Walk\nGeändert: Dentist · um 17:00\nEntfernt: Gaming')
  assert.deepEqual([de.of('new'), de.of('changed'), de.of('removed')], [['Anruf'], ['Dentist'], ['Gaming']])
})
test('during another task, on its own again, and the day itself', () => {
  const r = put('New: Podcast · during Walk\nBed 23:00')
  assert.equal(r.get('Podcast').parent, 'walk')
  assert.equal(hm(r.day.bed!), '23:00')
  assert.equal(put('Changed: Podcast · on its own', r.day).get('Podcast').parent, undefined)
  // the walk is off, what went on during it isn't
  const off = put('Removed: Walk', r.day)
  assert.equal(off.get('Podcast').parent, undefined)
  // a finished walk takes it along
  assert.equal(put('✓ Walk', r.day).get('Podcast').status, 'done')
  assert.equal(hm(put('Bed 22:30').day.bed!), '22:30')
})
test('the parts of the day stay, and a new task joins the one it is put in', () => {
  const was = day()
  was.blocks = [
    { name: 'Must-dos', role: 'must', by: '18:00' },
    { name: 'Free time', role: 'free' },
  ] as Day['blocks']
  for (const i of was.items) i.block = i.id === 'game' ? 'Free time' : 'Must-dos'
  assert.equal(put('New: Call · after Walk', was).get('Call').block, 'Must-dos')
  const r = put('FREE TIME\nNew: Film · 90 min', was)
  assert.deepEqual(
    [r.get('Film').block, r.get('Film').prio, r.day.blocks!.length],
    ['Free time', 'routine', 2],
  )
})
test('a change card is seen as one, an ordinary card is not, and nothing said twice is a change', () => {
  assert.ok(C.looksLikeCard('Sure!\n```\ndoneby change · 2026-12-30\nRemoved: Walk\n```'))
  assert.equal(C.readCard('doneby plan\n- Walk · open')!.plan.change, undefined)
  assert.deepEqual(put('Changed: Dentist · at 16:00').of('changed'), [])
  assert.equal(C.readCard('doneby change'), null)
})
test('“Update my day” hands over the card with ticks and times, the short card’s rules, and ends with my words', () => {
  const p = R.changePrompt({
    day: 'Wednesday ' + D,
    now: '12:00',
    done: '18:20',
    doing: 'Reading',
    modules: [],
    plan: A.dayToPlan(day(), false),
  })
  for (const w of [
    'Help me change my day in done/by',
    'done/by change',
    "Everything you don't mention stays as it is",
    'most of the day is different: a whole new plan card',
    "Never remove or change something I've finished",
    'It is 12:00 now.',
    'I am doing this right now: Reading.',
    '✓ Breakfast · finished 09:40',
    '1 of 2 done',
    '- Dentist · at 16:00 · 45 min',
    '    ✓ milk',
  ])
    assert.ok(p.includes(w), w)
  assert.ok(p.endsWith(R.OWN_WORDS[1] + '\n'))
  assert.ok(p.startsWith(R.STARTS[1]))
  assert.equal(p.match(/JSON/g)!.length, 1)
  // the card in it says nothing new: pasted back, the day stays as it is
  const card = C.readCard(p.slice(p.indexOf('My card now')), { today: D })!,
    back = A.applyPlan(day(), F.checkFile({ doneby: 2, plan: card.plan }).file!.plan!, {
      date: D,
      mode: 'update',
      happened: true,
    })
  assert.deepEqual(
    back.changes.filter(c => c.kind !== 'same' && c.kind !== 'kept').map(c => [c.kind, P.title(c.item)]),
    [],
  )
  // both ways to answer are in the first instructions too
  assert.ok(R.PLAN_RULES.includes('done/by change · '))
})
