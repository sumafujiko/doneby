import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types.ts'

const { buildMagicEditPrompt, diffMagicEdit } =
  (await import('../src/core/magicEdit.ts')) as typeof import('../src/core/magicEdit')

const DATE = '2026-06-15'
const at = (h: number, m = 0) => new Date(2026, 5, 15, h, m).getTime()

const makeDay = (): Day => ({
  date: DATE,
  startedAt: at(8, 0),
  coffee: [],
  items: [
    {
      id: 'done-1',
      k: 'brk',
      t: 'Breakfast',
      m: 20,
      w: 'minor',
      ic: '🍳',
      status: 'done',
      startAt: at(8, 0),
      doneAt: at(8, 22),
      checks: [{ t: 'Coffee', ok: true }],
    } as Item,
    {
      id: 'open-read',
      k: 'read',
      t: 'Reading',
      m: 30,
      w: 'mid',
      ic: '📖',
      status: 'todo',
    } as Item,
    {
      id: 'open-walk',
      k: 'walk',
      t: 'Walk',
      m: 25,
      w: 'mid',
      ic: '🚶',
      status: 'todo',
    } as Item,
    {
      id: 'open-meet',
      k: 'c',
      t: 'Dentist',
      m: 45,
      w: 'major',
      ic: '🦷',
      at: at(14, 0),
      status: 'todo',
    } as Item,
  ],
})

test('buildMagicEditPrompt includes the change request, plan JSON with IDs, and safety rules', () => {
  const day = makeDay()
  const prompt = buildMagicEditPrompt(day, 'Move Dentist to 16:00 and skip Walk', at(10, 30))
  assert.match(prompt, /2026-06-15/)
  assert.match(prompt, /10:30/)
  assert.match(prompt, /Move Dentist to 16:00 and skip Walk/)
  assert.match(prompt, /"id": "open-read"/)
  assert.match(prompt, /"id": "done-1"/)
  assert.match(prompt, /NEVER change, move, or remove/)
})

test('diffMagicEdit detects added, moved, removed, and length changes while keeping task IDs', () => {
  const before = makeDay()
  const reply = [
    'Here is your updated plan:',
    '```json',
    JSON.stringify({
      doneby: 2,
      kind: 'plan',
      plan: {
        date: DATE,
        items: [
          { id: 'done-1', name: 'Breakfast', minutes: 20, status: 'done' },
          { id: 'open-meet', name: 'Dentist', minutes: 45, start: '16:00' },
          { id: 'open-read', module: 'read', name: 'Reading', minutes: 40 },
          { name: 'Groceries', minutes: 20 },
        ],
      },
    }),
    '```',
  ].join('\n')

  const res = diffMagicEdit(before, reply)
  assert.equal(res.ok, true)
  if (!res.ok) return

  assert.equal(res.hasChanges, true)
  assert.deepEqual(
    res.added.map(a => a.name),
    ['Groceries'],
  )
  assert.deepEqual(
    res.removed.map(r => r.name),
    ['Walk'],
  )
  assert.equal(res.length.length, 1)
  assert.equal(res.length[0].id, 'open-read')
  assert.equal(res.length[0].fromMin, 30)
  assert.equal(res.length[0].toMin, 40)

  const dentistMoved = res.moved.find(m => m.id === 'open-meet')
  assert.ok(dentistMoved, 'Dentist should be flagged as moved')
  assert.equal(dentistMoved!.fromStart, '14:00')
  assert.equal(dentistMoved!.toStart, '16:00')

  // Task IDs preserved on surviving tasks
  assert.ok(res.nextDay.items.some(i => i.id === 'open-read' && i.m === 40))
  assert.ok(res.nextDay.items.some(i => i.id === 'open-meet'))
  assert.ok(res.nextDay.items.some(i => i.id === 'done-1'))
})

test('diffMagicEdit never alters or deletes finished tasks even when the AI reply omits or edits them', () => {
  const before = makeDay()
  const reply = JSON.stringify({
    doneby: 2,
    kind: 'plan',
    plan: {
      date: DATE,
      items: [
        // AI tries to drop done-1 and change Reading to done!
        { id: 'open-read', module: 'read', name: 'Reading', minutes: 50, status: 'done' },
        { id: 'open-walk', module: 'walk', name: 'Walk', minutes: 25 },
        { id: 'open-meet', name: 'Dentist', minutes: 45, start: '14:00' },
      ],
    },
  })

  const res = diffMagicEdit(before, reply)
  assert.equal(res.ok, true)
  if (!res.ok) return

  const doneAfter = res.nextDay.items.find(i => i.id === 'done-1')
  assert.ok(doneAfter, 'finished task must still exist')
  assert.equal(doneAfter!.status, 'done')
  assert.equal(doneAfter!.doneAt, at(8, 22))
  assert.equal(doneAfter!.startAt, at(8, 0))
  assert.deepEqual(doneAfter!.checks, [{ t: 'Coffee', ok: true }])

  // Open task must NOT be silently marked done by Magic Edit
  const readAfter = res.nextDay.items.find(i => i.id === 'open-read')
  assert.equal(readAfter?.status, 'todo')
  assert.equal(readAfter?.m, 50)
})

test('diffMagicEdit returns a clear error on invalid text', () => {
  const res = diffMagicEdit(makeDay(), 'sorry I could not write JSON')
  assert.equal(res.ok, false)
})
