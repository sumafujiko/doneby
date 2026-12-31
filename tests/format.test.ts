// Reading what an AI sends back: repairs, what is left out, and that the docs, the schema and the prompt agree.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ITEM_KEYS, MODULE_KEYS, NOTES, PLAN_KEYS, checkFile, noteText } from '../src/core/format.ts'
import { readText } from '../src/core/repair.ts'
import { TEXTS } from '../src/core/texts.ts'
import type { Item } from '../src/core/types.ts'
import { addCount, typeOf } from '../src/core/taskType.ts'

const { UNREAD, readCard } = (await import('../src/core/card.ts')) as typeof import('../src/core/card')
const { PLAN_RULES, planningPrompt } =
  (await import('../src/core/prompt.ts')) as typeof import('../src/core/prompt')
const M = (await import('../src/core/modules.ts')) as typeof import('../src/core/modules')
const X = (await import('../src/core/exchange.ts')) as typeof import('../src/core/exchange')
const U = (await import('../src/core/useDetails.ts')) as typeof import('../src/core/useDetails')
const { CORE_IDS, CATS, EXTRAS } =
  (await import('../src/core/content.ts')) as typeof import('../src/core/content')

const read = (s: string) => {
  const r = readText(s)
  return { ...r, ...checkFile(r.value) }
}
const names = (s: string) => read(s).file?.plan?.items.map(i => i.name ?? i.module)

test('a plan is found inside an AI’s whole answer', () => {
  assert.deepEqual(
    names('Here {you} go:\n```json\n{"doneby":2,"plan":{"items":[{"name":"A"}]}}\n```\nEnjoy {it}!'),
    ['A'],
  )
  assert.deepEqual(names('{"plan":{"items":[{"name":"A"}]}} and that is all'), ['A'])
})
test('with several plans the last one counts, and it says so', () => {
  const r = read(
    '```json\n{"plan":{"items":[{"name":"A"}]}}\n```\nBetter:\n```json\n{"plan":{"items":[{"name":"B"}]}}\n```',
  )
  assert.equal(r.several, true)
  assert.equal(r.file!.plan!.items[0].name, 'B')
})
test('activities in their own block come along', () => {
  const r = read(
    '```json\n{"modules":[{"id":"x","name":"X","minutes":5}]}\n```\n```json\n{"plan":{"items":[{"module":"x"}]}}\n```',
  )
  assert.equal(r.file!.modules![0].id, 'x')
})
test('small JSON mistakes are repaired', () => {
  for (const s of [
    '{"plan":{"items":[{"name":"A","minutes":5,},]}}',
    '{“plan”:{“items”:[{“name”:“A”,“minutes”:5}]}}',
    "{plan: {items: [{name: 'A', minutes: 5}]}} // done",
    '{"plan":{"items":[{"name":"A"\n"minutes":5}]}}',
    '{"plan":{"items":[{"name":"A", /* short */ "minutes":5}]}',
  ]) {
    const r = read(s)
    assert.deepEqual(r.file?.plan?.items, [{ name: 'A', minutes: 5 }], s)
  }
})
test('an answer that was cut off keeps what arrived', () => {
  const r = read('```json\n{"plan":{"items":[{"name":"A","minutes":5},{"name":"B","minutes":4')
  assert.equal(r.cut, true)
  assert.deepEqual(r.file!.plan!.items, [{ name: 'A', minutes: 5 }, { name: 'B' }])
})
test('other names and ways to write things are understood', () => {
  const r = checkFile([
    { title: 'A', duration: '1h 30m', time: '2pm' },
    { task: 'B', time: '09:30 - 10:15', Notes: 'x' },
    { name: 'C', durationMinutes: '30 min', start_time: '2026-12-28T14:00', done: true },
    'D',
  ])
  assert.deepEqual(r.file!.plan!.items, [
    { name: 'A', start: '14:00', minutes: 90 },
    { name: 'B', start: '09:30', minutes: 45, description: 'x' },
    { name: 'C', start: '14:00', minutes: 30, status: 'done' },
    { name: 'D' },
  ])
  const compact = checkFile({
    doneby: 1,
    items: [
      { t: 'Morning tea', m: 15 },
      { t: 'Walk dog', m: 30, ic: '🐕', w: 'mid' },
    ],
  })
  assert.equal(compact.ok, true)
  assert.deepEqual(compact.file!.plan!.items, [
    { name: 'Morning tea', minutes: 15 },
    { name: 'Walk dog', minutes: 30, icon: '🐕', size: 'medium' },
  ])
})
test('a finished task and its time are read however they are written', () => {
  const r = checkFile([
    { name: 'A', status: 'done', doneAt: '8:20' },
    { name: 'B', done: '09:10' },
    { name: 'C', status: 'finished', start: '10:00', end: '10:45' },
    { name: 'D', completed: true, finished_at: '11:30' },
    { name: 'E', status: 'todo', doneAt: '12:00' },
    { name: 'F', status: 'done', start: '08:00' },
  ])
  assert.deepEqual(r.file!.plan!.items, [
    { name: 'A', status: 'done', doneAt: '08:20' },
    { name: 'B', status: 'done', doneAt: '09:10' },
    { name: 'C', start: '10:00', minutes: 45, status: 'done', doneAt: '10:45' },
    { name: 'D', status: 'done', doneAt: '11:30' },
    { name: 'E', status: 'todo' },
    { name: 'F', start: '08:00', status: 'done' },
  ])
})
test('the prompt gives the card in the first answer, keeps what was said, and never talks about computers', () => {
  for (const w of [
    'in your first answer',
    'only if the answer would really change the day',
    'Add nothing I didn',
    'means one',
    'Never fill them in',
    'the main or the big thing',
    'If I say the rest of the day is free',
    'give it the same word',
    'just tell me',
    'https://sumafujiko.github.io/doneby/',
  ])
    assert.ok(PLAN_RULES.includes(w), w)
  assert.equal(PLAN_RULES.match(/JSON/g)!.length, 1, 'only where it says never to say it')
})
test('what can’t be used is left out and named; the rest stays', () => {
  const r = checkFile({
    doneby: 2,
    plan: {
      date: '2026-99-99',
      items: [
        { minutes: 5 },
        {
          name: 'A',
          minutes: 'soon',
          link: 'javascript:alert(1)',
          colour: 'red',
          size: 'small',
          reps: 2,
          checks: ['x'],
        },
      ],
    },
  })
  assert.deepEqual(r.file!.plan, { items: [{ name: 'A', size: 'medium', reps: 2 }] })
  const said = r.notes.map(noteText).join('\n')
  for (const w of ['2026-99-99', 'Task 1', 'soon', 'javascript', 'colour', 'medium now', 'steps'])
    assert.ok(said.includes(w), w)
})
test('nothing usable, or a newer version, is refused with a reason', () => {
  for (const [x, why] of [
    [{}, NOTES.notAFile],
    [undefined, NOTES.notAFile],
    [{ plan: { items: [] } }, NOTES.noItems],
    [{ doneby: 3, plan: { items: [{ name: 'A' }] } }, NOTES.newer],
  ] as const) {
    const r = checkFile(x)
    assert.equal(r.ok, false)
    assert.deepEqual(r.errors, [why])
  }
})
test('activity ids and detail names work in any language', () => {
  for (const id of ['本を読む', 'größe-1', 'чтение', 'u-bung']) {
    const r = checkFile({
      doneby: 2,
      modules: [{ id, name: id, minutes: 5, fields: [{ key: '本の名前', label: '本の名前', type: 'text' }] }],
    })
    assert.deepEqual(r.notes, [])
    assert.equal(r.file!.modules![0].id, id)
  }
})
test('the older Export day file imports', () => {
  const r = checkFile({
    format: 'doneby.dayPlan',
    version: 1,
    date: '2026-12-01',
    dayWindow: { wakeUpTime: '08:00', targetBedtime: '23:00' },
    tasks: [
      { id: 'brk', title: 'Breakfast', plannedDurationMinutes: 15, status: 'done', tag: null, tagUrl: null },
    ],
  })
  assert.deepEqual(r.file!.plan, {
    date: '2026-12-01',
    start: '08:00',
    bed: '23:00',
    items: [{ id: 'brk', name: 'Breakfast', minutes: 15, status: 'done' }],
  })
})

test('every note is translated', () => {
  assert.deepEqual(
    Object.values(NOTES).filter(t => !TEXTS[t]),
    [],
  )
})
/** As it is in git, also where Windows checks it out with its own line ends. */
const schemaMd = () => readFileSync('SCHEMA.md', 'utf8').replace(/\r\n/g, '\n')
test('every example in SCHEMA.md and the prompt imports without a single note', () => {
  const md = schemaMd()
  const blocks = [...md.matchAll(/```json\n([\s\S]*?)```/g)].map(m => m[1])
  assert.ok(blocks.length >= 5)
  const card = readCard(/```\n([\s\S]*?)```/.exec(PLAN_RULES)![1], { words: U.known() })!
  assert.ok(!card.plan.items.some(i => i.guessed?.includes(UNREAD)))
  assert.equal(card.plan.items.length, 10)
  for (const b of blocks.concat(JSON.stringify({ doneby: 2, plan: card.plan }))) {
    const r = checkFile(JSON.parse(b))
    assert.deepEqual([r.errors, r.notes.map(noteText)], [[], []], b)
  }
})
test('SCHEMA.md prints the prompt the app copies', () => {
  assert.ok(schemaMd().includes(PLAN_RULES))
})
test('the JSON schema and SCHEMA.md know the same fields as the app', () => {
  const s = JSON.parse(readFileSync('schema/doneby.schema.json', 'utf8')),
    md = readFileSync('SCHEMA.md', 'utf8')
  for (const [def, keys] of [
    ['planItem', ITEM_KEYS],
    ['plan', PLAN_KEYS],
    ['module', MODULE_KEYS],
  ] as const) {
    assert.deepEqual(Object.keys(s.$defs[def].properties).sort(), [...keys].sort(), def)
    for (const k of keys) assert.ok(md.includes('`' + k + '`'), 'SCHEMA.md: ' + k)
  }
})
test('the prompt carries the day, the activities and the plan so far', () => {
  const p = planningPrompt({
    day: 'Monday 2026-12-28',
    now: '10:15',
    bed: '23:00',
    modules: M.builtinModules(),
    plan: { items: [{ id: 'a1', name: 'Dentist', start: '14:00' }] },
    usual: [{ name: 'Shower', minutes: 25 }],
    skipped: ['Gym'],
  })
  for (const w of [
    'Monday 2026-12-28',
    '10:15',
    '23:00',
    '- Dentist · at 14:00',
    '(guess)',
    '- Anki · ',
    'details: book',
    '- Shower: 25 min',
    'make them optional unless I say otherwise: Gym',
  ])
    assert.ok(p.includes(w), w)
  assert.ok(p.trimEnd().endsWith('My day, in my own words:'))
})
test('the prompt carries my saved tags as confirmed titles, without links or the ones that ship with the app', () => {
  const tags = X.tagsForAI({
    read: [{ t: 'Example Book', u: 'https://example.com/private' }, 'Second · Book', { t: 'Goodreads' }],
    't:guitar': ['Scales'],
    gym: [],
  })
  assert.deepEqual(tags, [
    { name: 'Reading', tags: ['Example Book', 'Second · Book'] },
    { name: 'guitar', tags: ['Scales'] },
  ])
  const p = planningPrompt({ modules: [], tags })
  assert.ok(p.includes('- Reading: "Example Book", "Second, Book"\n- guitar: "Scales"'))
  assert.ok(!p.includes('example.com/private'))
  assert.ok(!planningPrompt({ modules: [], tags: [] }).includes('These titles are confirmed'))
  for (const w of ['Never guess one, complete it', '(unconfirmed)', 'my saved tags'])
    assert.ok(PLAN_RULES.includes(w), w)
})
test('the core activities exist, have a group and match SCHEMA.md', () => {
  const md = readFileSync('SCHEMA.md', 'utf8')
  for (const id of CORE_IDS) {
    const m = M.builtinModules().find(x => x.id === id)!
    assert.ok(m, id)
    assert.ok(
      CATS.some(([, ids]) => ids.includes(id)),
      id + ' has a group',
    )
    assert.ok(md.includes('| `' + id + '` | ' + m.name + ' |'), id)
  }
  assert.deepEqual(
    EXTRAS.filter(x => x.k && x.k !== x.id),
    [],
  )
  for (const f of Object.values(M.FIELDS).flat()) assert.ok(TEXTS[f.label] || f.label === 'Book', f.label)
})
test('a counter counts, finishes and reopens', () => {
  const it = {
    id: 'a',
    k: 'anki',
    t: 'Anki',
    m: 20,
    w: 'mid',
    ic: '',
    status: 'todo',
    type: 'counter',
    goal: 10,
  } as Item
  assert.equal(typeOf(it), 'counter')
  assert.equal(addCount(it, 4), 'changed')
  assert.equal(addCount(it, 6), 'completed')
  it.status = 'done'
  assert.equal(addCount(it, -1), 'reopened')
  assert.deepEqual([it.count, it.status], [9, 'todo'])
  assert.equal(typeOf({ ...it, goal: undefined, type: undefined }), 'timer')
  assert.equal(addCount({ ...it, goal: undefined, type: 'tick' }, 1), 'none')
})
