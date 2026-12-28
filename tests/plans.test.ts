// Saved reusable plans and tree groups tests (Phase 7).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { Day, Item } from '../src/core/types.ts'
import { checkFile } from '../src/core/format.ts'
import {
  STARTER_GROUPS,
  expandGroupTemplates,
  itemToTemplate,
  planSlug,
  removeById,
  snapshotGroupFromItems,
  snapshotPlanFromDay,
  templateMinutes,
  upsertById,
} from '../src/core/plans.ts'

const mkItem = (p: Partial<Item> = {}): Item => ({
  id: 'i1',
  k: 'walk',
  t: 'Morning walk',
  m: 30,
  w: 'mid',
  ic: '🚶',
  side: 'L',
  status: 'todo',
  ...p,
})

test('built-in starter groups are valid and calculate total duration accurately', () => {
  assert.equal(STARTER_GROUPS.length, 3)
  // Morning routine: 15 + 5 + 10 + 5 + 30 = 65 min
  assert.equal(templateMinutes(STARTER_GROUPS[0].items, 5, 5), 65)
  // Focus block: 15 + 5 + (3*25 + 2*5) = 105 min
  assert.equal(templateMinutes(STARTER_GROUPS[1].items, 5, 5), 105)
})

test('itemToTemplate strips live run state and restores original length if shrunk', () => {
  const pinnedMs = new Date(2026, 11, 13, 14, 30, 0).getTime()
  const it = mkItem({
    status: 'done',
    doneAt: 12345,
    reps: 3,
    repsDone: 3,
    shrunk: true,
    m: 10,
    orig: { m: 25 },
    values: { book: 'Dune' },
    tag: 'Chapter 4',
    tagUrl: 'https://example.com/dune',
    at: pinnedMs,
    rar: 'anchor',
  })
  const tpl = itemToTemplate(it) as ReturnType<typeof itemToTemplate> & {
    tag?: string
    tagUrl?: string
    atHm?: string
  }
  assert.equal(tpl.m, 25)
  assert.equal(tpl.reps, 3)
  assert.deepEqual(tpl.values, { book: 'Dune' })
  assert.equal(tpl.tag, 'Chapter 4')
  assert.equal(tpl.tagUrl, 'https://example.com/dune')
  assert.equal(tpl.atHm, '14:30')
  assert.equal(tpl.rar, 'anchor')
  assert.equal('status' in tpl, false)
  assert.equal('repsDone' in tpl, false)
})

test('snapshotPlanFromDay saves non-dropped items and updates matching plan name in place', () => {
  const day: Day = {
    date: '2026-12-13',
    gap: 5,
    coffee: [],
    items: [
      mkItem({ id: 'a', t: 'Breakfast', k: 'brk', m: 15, w: 'minor' }),
      mkItem({ id: 'b', t: 'Dropped', status: 'dropped' }),
      mkItem({ id: 'c', t: 'Reading', k: 'read', m: 25, reps: 3, w: 'major' }),
    ],
  }
  const p1 = snapshotPlanFromDay('Workday', day, [], '💼', 1000)
  assert.equal(p1.id, 'workday')
  assert.equal(p1.items.length, 2)
  assert.equal(p1.icon, '💼')

  const p2 = snapshotPlanFromDay('workday', day, [p1], '⚡', 2000)
  assert.equal(p2.id, p1.id)
  const list = upsertById([p1], p2)
  assert.equal(list.length, 1)
  assert.equal(list[0].icon, '⚡')
  assert.equal(removeById(list, p1.id).length, 0)
})

test('snapshotGroupFromItems tags items with group name and avoids colliding with starter ids', () => {
  const g = snapshotGroupFromItems(
    'Morning routine',
    [mkItem({ id: 'a', t: 'Stretch', m: 10 })],
    [],
    '🌅',
    1000,
  )
  assert.equal(g.id, 'morning-routine-2')
  assert.equal(g.items[0].group, 'Morning routine')
  assert.equal(planSlug('Deep Work!'), 'deep-work')
})

test('expandGroupTemplates tags every card and alternates sides from the previous leaf', () => {
  const tpls = expandGroupTemplates(STARTER_GROUPS[0], 'L')
  assert.deepEqual(
    tpls.map(t => t.side),
    ['R', 'L', 'R'],
  )
  assert.ok(tpls.every(t => t.group === 'Morning routine'))
})

test('format checkFile and doneby.schema.json stay in parity for anchor, checks, group, and groupId', () => {
  const schema = JSON.parse(readFileSync('schema/doneby.schema.json', 'utf8')) as {
    $defs: {
      size: { enum: string[] }
      planItem: { properties: Record<string, unknown> }
    }
  }
  assert.deepEqual(schema.$defs.size.enum, ['small', 'medium', 'big', 'anchor'])
  assert.ok('checks' in schema.$defs.planItem.properties)
  assert.ok('group' in schema.$defs.planItem.properties)
  assert.ok('groupId' in schema.$defs.planItem.properties)

  const ok = checkFile({
    doneby: 1,
    kind: 'plan',
    plan: {
      items: [
        {
          name: 'Deep work',
          minutes: 60,
          size: 'anchor',
          checks: ['Outline', 'Draft'],
          group: 'Focus block',
          groupId: 'grp-focus-1',
        },
        {
          module: 'read',
          group: 'Focus block',
          groupId: 'grp-focus-1',
        },
      ],
    },
  })
  assert.equal(ok.ok, true)
  assert.deepEqual(ok.errors, [])

  const bad = checkFile({
    doneby: 1,
    plan: {
      items: [{ name: 'Bad group', minutes: 15, group: 123, groupId: true }],
    },
  })
  assert.equal(bad.ok, false)
  assert.ok(bad.errors.some(e => e.includes('.group must be text')))
  assert.ok(bad.errors.some(e => e.includes('.groupId must be text')))
})
