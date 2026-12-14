// Reusable groups engine tests (src/core/groups.ts, plans.ts groupId, sections.ts groupId).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Item } from '../src/core/types.ts'
import { STARTER_GROUPS, expandGroupTemplates } from '../src/core/plans.ts'
import { computeSections } from '../src/core/sections.ts'
import {
  addTemplateToGroup,
  createEmptyGroup,
  detachItemFromGroup,
  groupConsecutiveItems,
  groupPositions,
  isFlatActivityTemplate,
  moveTemplateInGroup,
  reconcileGroups,
  removeTemplateFromGroup,
  ungroupRun,
  validateConsecutiveSelection,
} from '../src/core/groups.ts'

const MIN = 60_000
const T0 = Date.UTC(2026, 0, 1, 9, 0, 0)

const mkItem = (id: string, extra: Partial<Item> = {}): Item => ({
  id,
  k: 'c',
  t: 'Task ' + id,
  m: 20,
  w: 'mid',
  ic: '✦',
  status: 'todo',
  ...extra,
})

test('createEmptyGroup creates a valid empty TreeGroup and avoids id collisions', () => {
  const g1 = createEmptyGroup('Morning routine', STARTER_GROUPS, '🌅', 1000)
  assert.equal(g1.id, 'morning-routine-2')
  assert.equal(g1.name, 'Morning routine')
  assert.equal(g1.icon, '🌅')
  assert.deepEqual(g1.items, [])
  assert.equal(g1.createdAt, 1000)

  // Expanding an empty group produces an empty list safely
  assert.deepEqual(expandGroupTemplates(g1), [])

  // Editing activities inside the group: add, reorder, remove
  const g2 = addTemplateToGroup(g1, { t: 'Stretch', m: 10, w: 'minor', ic: '🧘' })
  const g3 = addTemplateToGroup(g2, { t: 'Journal', m: 15, w: 'mid', ic: '📓' })
  assert.equal(g3.items.length, 2)
  assert.equal(g3.items[0].group, 'Morning routine')

  const g4 = moveTemplateInGroup(g3, 0, 1)
  assert.deepEqual(
    g4.items.map(i => i.t),
    ['Journal', 'Stretch'],
  )

  const g5 = removeTemplateFromGroup(g4, 0)
  assert.deepEqual(
    g5.items.map(i => i.t),
    ['Stretch'],
  )
})

test('v1 groups accept flat activities only and reject nested group objects', () => {
  const g = createEmptyGroup('Sprint', [], '⚡', 1000)
  const nestedGroupLike = { id: 'inner', name: 'Inner', items: [{ t: 'Read', m: 25 }], createdAt: 0 }
  assert.equal(isFlatActivityTemplate(nestedGroupLike), false)
  let threw = false
  try {
    addTemplateToGroup(g, nestedGroupLike as unknown as { t: string; m: number })
  } catch {
    threw = true
  }
  assert.ok(threw)
})

test('validateConsecutiveSelection enforces >= 2 contiguous active items', () => {
  const items = [
    mkItem('a'),
    mkItem('b'),
    mkItem('d', { status: 'dropped' }),
    mkItem('c'),
    mkItem('e', { draft: true }),
    mkItem('f'),
  ]

  // Too few
  const single = validateConsecutiveSelection(items, ['a'])
  assert.equal(single.ok, false)
  assert.equal(single.reason, 'too-few')

  // Non-consecutive (gap at b)
  const gap = validateConsecutiveSelection(items, ['a', 'c'])
  assert.equal(gap.ok, false)
  assert.equal(gap.reason, 'non-consecutive')

  // Dropped/draft items cannot be selected directly
  const badDraft = validateConsecutiveSelection(items, ['c', 'e'])
  assert.equal(badDraft.ok, false)
  assert.equal(badDraft.reason, 'invalid-item')

  // Contiguous across a dropped item (b and c are adjacent on the visible spine)
  const valid = validateConsecutiveSelection(items, ['b', 'c'])
  assert.equal(valid.ok, true)
  assert.deepEqual(
    valid.items.map(i => i.id),
    ['b', 'c'],
  )
  assert.equal(valid.startIndex, 1)
  assert.equal(valid.endIndex, 2)
})

test('groupConsecutiveItems stamps shared group + groupId and detaches orphaned neighbor singleton', () => {
  const items = [
    mkItem('a', { group: 'Old', groupId: 'g-old' }),
    mkItem('b', { group: 'Old', groupId: 'g-old' }),
    mkItem('c', { group: 'Old', groupId: 'g-old' }),
  ]

  const res = groupConsecutiveItems(items, ['b', 'c'], 'Focus block')
  assert.equal(res.ok, true)
  assert.ok(res.groupId)
  assert.equal(items[1].group, 'Focus block')
  assert.equal(items[2].group, 'Focus block')
  assert.equal(items[1].groupId, res.groupId)
  assert.equal(items[2].groupId, res.groupId)

  // 'a' was left isolated from 'Old' and automatically detached
  assert.equal(items[0].group, undefined)
  assert.equal(items[0].groupId, undefined)
  assert.deepEqual(res.detachedIds, ['a'])
})

test('reconcileGroups splits a 4-member group into two distinct 2-member groups when interrupted', () => {
  const items = [
    mkItem('a', { group: 'Routine', groupId: 'g1' }),
    mkItem('b', { group: 'Routine', groupId: 'g1' }),
    mkItem('x'),
    mkItem('c', { group: 'Routine', groupId: 'g1' }),
    mkItem('d', { group: 'Routine', groupId: 'g1' }),
  ]

  const r1 = reconcileGroups(items)
  assert.equal(r1.changed, true)
  assert.deepEqual(r1.detachedIds, [])
  assert.equal(r1.splitGroupIds.length, 1)
  assert.equal(items[0].groupId, 'g1')
  assert.equal(items[1].groupId, 'g1')
  assert.equal(items[3].groupId, items[4].groupId)
  assert.ok(items[3].groupId !== 'g1')
  assert.equal(items[3].group, 'Routine')
  assert.equal(items[4].group, 'Routine')

  // Idempotent on second pass
  const r2 = reconcileGroups(items)
  assert.equal(r2.changed, false)
  assert.deepEqual(r2.detachedIds, [])
  assert.deepEqual(r2.splitGroupIds, [])
})

test('reconcileGroups splits 2+1 by keeping the 2-run grouped and detaching the isolated singleton', () => {
  const items = [
    mkItem('a', { group: 'Morning', groupId: 'g1' }),
    mkItem('b', { group: 'Morning', groupId: 'g1' }),
    mkItem('x'),
    mkItem('c', { group: 'Morning', groupId: 'g1' }),
  ]

  const res = reconcileGroups(items)
  assert.equal(res.changed, true)
  assert.deepEqual(res.detachedIds, ['c'])
  assert.equal(items[0].group, 'Morning')
  assert.equal(items[1].group, 'Morning')
  assert.equal(items[0].groupId, 'g1')
  assert.equal(items[1].groupId, 'g1')
  assert.equal(items[3].group, undefined)
  assert.equal(items[3].groupId, undefined)
})

test('reconcileGroups detaches both singletons when a 2-member group is interrupted (1+1)', () => {
  const items = [
    mkItem('a', { group: 'Pair', groupId: 'g1' }),
    mkItem('x'),
    mkItem('b', { group: 'Pair', groupId: 'g1' }),
  ]

  const res = reconcileGroups(items)
  assert.equal(res.changed, true)
  assert.deepEqual(res.detachedIds, ['a', 'b'])
  assert.equal(items[0].group, undefined)
  assert.equal(items[2].group, undefined)
})

test('detachItemFromGroup separates one member and reconciles remaining members cleanly', () => {
  // 3-member group detaching first leaves 2-member group intact
  const three = [
    mkItem('a', { group: 'Study', groupId: 'g1' }),
    mkItem('b', { group: 'Study', groupId: 'g1' }),
    mkItem('c', { group: 'Study', groupId: 'g1' }),
  ]
  const d1 = detachItemFromGroup(three, 'a')
  assert.equal(d1.changed, true)
  assert.deepEqual(d1.detachedIds, ['a'])
  assert.equal(three[0].group, undefined)
  assert.equal(three[1].group, 'Study')
  assert.equal(three[2].group, 'Study')

  // 2-member group detaching one also detaches the remaining singleton
  const d2 = detachItemFromGroup(three, 'b')
  assert.equal(d2.changed, true)
  assert.deepEqual(d2.detachedIds, ['b', 'c'])
  assert.equal(three[1].group, undefined)
  assert.equal(three[2].group, undefined)

  // 5-member group detaching middle splits into two distinct 2-member groups
  const five = ['a', 'b', 'c', 'd', 'e'].map(id => mkItem(id, { group: 'Deep', groupId: 'g5' }))
  const d3 = detachItemFromGroup(five, 'c')
  assert.equal(d3.changed, true)
  assert.deepEqual(d3.detachedIds, ['c'])
  assert.equal(d3.splitGroupIds.length, 1)
  assert.equal(five[0].groupId, 'g5')
  assert.equal(five[1].groupId, 'g5')
  assert.equal(five[2].groupId, undefined)
  assert.equal(five[3].groupId, five[4].groupId)
  assert.ok(five[3].groupId !== 'g5')
})

test('ungroupRun dissolves a full group run by groupId or by member item id', () => {
  const items = [
    mkItem('a', { group: 'Focus', groupId: 'g1' }),
    mkItem('b', { group: 'Focus', groupId: 'g1' }),
    mkItem('c', { group: 'Focus', groupId: 'g2' }),
    mkItem('d', { group: 'Focus', groupId: 'g2' }),
  ]

  const u1 = ungroupRun(items, 'g1')
  assert.equal(u1.changed, true)
  assert.deepEqual(u1.detachedIds, ['a', 'b'])
  assert.equal(items[0].group, undefined)
  assert.equal(items[1].group, undefined)
  // Second run with g2 is untouched
  assert.equal(items[2].group, 'Focus')
  assert.equal(items[3].groupId, 'g2')

  // Ungroup by member id (also works for legacy groups without groupId)
  const legacy = [mkItem('l1', { group: 'Legacy' }), mkItem('l2', { group: 'Legacy' })]
  const u2 = ungroupRun(legacy, 'l2')
  assert.equal(u2.changed, true)
  assert.deepEqual(u2.detachedIds, ['l1', 'l2'])
  assert.equal(legacy[0].group, undefined)
  assert.equal(legacy[1].group, undefined)
})

test('breaking, detaching, or ungrouping preserves all activity data intact', () => {
  const rich = mkItem('r1', {
    k: 'read',
    t: 'Reading',
    m: 25,
    w: 'major',
    ic: '📖',
    reps: 3,
    repsDone: 1,
    repLog: [T0],
    rest: 5,
    checks: [{ t: 'Chapter 1', ok: true }],
    values: { book: 'Sample Book' },
    status: 'todo',
    group: 'Focus',
    groupId: 'g1',
  })
  const mate = mkItem('r2', {
    t: 'Notes',
    m: 15,
    status: 'done',
    doneAt: T0 + 30 * MIN,
    group: 'Focus',
    groupId: 'g1',
  })
  const items = [rich, mate]

  detachItemFromGroup(items, 'r1')
  assert.equal(rich.group, undefined)
  assert.equal(rich.groupId, undefined)
  assert.equal(rich.t, 'Reading')
  assert.equal(rich.m, 25)
  assert.equal(rich.reps, 3)
  assert.equal(rich.repsDone, 1)
  assert.deepEqual(rich.repLog, [T0])
  assert.deepEqual(rich.checks, [{ t: 'Chapter 1', ok: true }])
  assert.deepEqual(rich.values, { book: 'Sample Book' })
  assert.equal(mate.status, 'done')
  assert.equal(mate.doneAt, T0 + 30 * MIN)
})

test('legacy items with Item.group and no groupId stay grouped, position cleanly, and split safely', () => {
  const items = [
    mkItem('a', { group: 'Morning' }),
    mkItem('b', { group: 'Morning' }),
    mkItem('c', { group: 'Morning' }),
  ]

  // Contiguous legacy run stays untouched (no forced mutation)
  const rec = reconcileGroups(items)
  assert.equal(rec.changed, false)
  assert.equal(items[0].groupId, undefined)

  const pos = groupPositions(items)
  assert.equal(pos.get('a'), 'start')
  assert.equal(pos.get('b'), 'mid')
  assert.equal(pos.get('c'), 'end')

  // Inserting an item between two 2-item legacy sub-runs splits them into distinct groupIds
  const legacySplit = [
    mkItem('a', { group: 'Morning' }),
    mkItem('b', { group: 'Morning' }),
    mkItem('x'),
    mkItem('c', { group: 'Morning' }),
    mkItem('d', { group: 'Morning' }),
  ]
  const recSplit = reconcileGroups(legacySplit)
  assert.equal(recSplit.changed, true)
  assert.ok(legacySplit[0].groupId)
  assert.equal(legacySplit[0].groupId, legacySplit[1].groupId)
  assert.ok(legacySplit[3].groupId)
  assert.equal(legacySplit[3].groupId, legacySplit[4].groupId)
  assert.ok(legacySplit[0].groupId !== legacySplit[3].groupId)
})

test('groupPositions returns start/mid/end per distinct run and omits singletons/ungrouped', () => {
  const items = [
    mkItem('solo'),
    mkItem('a1', { group: 'Focus', groupId: 'g1' }),
    mkItem('a2', { group: 'Focus', groupId: 'g1' }),
    mkItem('b1', { group: 'Focus', groupId: 'g2' }),
    mkItem('b2', { group: 'Focus', groupId: 'g2' }),
    mkItem('b3', { group: 'Focus', groupId: 'g2' }),
    mkItem('orphan', { group: 'Lonely' }),
  ]

  const pos = groupPositions(items)
  assert.equal(pos.has('solo'), false)
  assert.equal(pos.get('a1'), 'start')
  assert.equal(pos.get('a2'), 'end')
  assert.equal(pos.get('b1'), 'start')
  assert.equal(pos.get('b2'), 'mid')
  assert.equal(pos.get('b3'), 'end')
  assert.equal(pos.has('orphan'), false)
})

test('expandGroupTemplates stamps distinct groupIds per drop and computeSections keeps them separate', () => {
  const drop1 = expandGroupTemplates(STARTER_GROUPS[1], 'L')
  const drop2 = expandGroupTemplates(STARTER_GROUPS[1], 'R')
  assert.ok(drop1[0].groupId)
  assert.equal(drop1[0].groupId, drop1[1].groupId)
  assert.ok(drop2[0].groupId)
  assert.equal(drop2[0].groupId, drop2[1].groupId)
  assert.ok(drop1[0].groupId !== drop2[0].groupId)

  // Even when placed back-to-back with identical group names, computeSections separates them by groupId
  const items = [
    mkItem('d1a', { m: 15, group: drop1[0].group, groupId: drop1[0].groupId }),
    mkItem('d1b', { m: 25, group: drop1[1].group, groupId: drop1[1].groupId }),
    mkItem('d2a', { m: 15, group: drop2[0].group, groupId: drop2[0].groupId }),
    mkItem('d2b', { m: 25, group: drop2[1].group, groupId: drop2[1].groupId }),
  ]
  const proj = { d1a: T0, d1b: T0 + 20 * MIN, d2a: T0 + 50 * MIN, d2b: T0 + 70 * MIN }
  const secs = computeSections(items, proj, i => i.m)
  assert.equal(secs.length, 2)
  assert.equal(secs[0].groupId, drop1[0].groupId)
  assert.equal(secs[0].lastId, 'd1b')
  assert.equal(secs[1].groupId, drop2[0].groupId)
  assert.equal(secs[1].lastId, 'd2b')
})

test('groupByDrop: dropping onto an ungrouped leaf makes a new group of the two, dragged one after', async () => {
  const { groupByDrop } = await import('../src/core/groups.ts')
  const mk = (id: string, extra: Partial<Item> = {}): Item =>
    ({ id, k: 'c', t: id, m: 10, w: 'mid', ic: '', status: 'todo', ...extra }) as Item
  const items = [mk('a'), mk('b'), mk('c'), mk('d')]
  const r = groupByDrop(items, 'd', 'a')
  assert.equal(r.ok, true)
  assert.equal(r.joined, false)
  assert.deepEqual(
    items.map(i => i.id),
    ['a', 'd', 'b', 'c'],
  )
  assert.equal(items[0].groupId, items[1].groupId)
  assert.ok(items[0].groupId)
  assert.equal(items[2].groupId, undefined)
})

test('groupByDrop: dropping onto a grouped leaf joins its group; leaving a pair dissolves the old one', async () => {
  const { groupByDrop } = await import('../src/core/groups.ts')
  const mk = (id: string, extra: Partial<Item> = {}): Item =>
    ({ id, k: 'c', t: id, m: 10, w: 'mid', ic: '', status: 'todo', ...extra }) as Item
  const items = [
    mk('a', { group: 'Morning', groupId: 'g1' }),
    mk('b', { group: 'Morning', groupId: 'g1' }),
    mk('c', { group: 'Gym', groupId: 'g2' }),
    mk('d', { group: 'Gym', groupId: 'g2' }),
  ]
  const r = groupByDrop(items, 'd', 'b')
  assert.equal(r.ok, true)
  assert.equal(r.joined, true)
  assert.deepEqual(
    items.map(i => i.id),
    ['a', 'b', 'd', 'c'],
  )
  assert.equal(items[2].groupId, 'g1')
  // c is now alone: its group dissolves
  assert.equal(items[3].groupId, undefined)
  assert.equal(items[3].group, undefined)
})

test('groupByDrop: a leaf onto itself, or a done leaf, does nothing', async () => {
  const { groupByDrop } = await import('../src/core/groups.ts')
  const mk = (id: string, extra: Partial<Item> = {}): Item =>
    ({ id, k: 'c', t: id, m: 10, w: 'mid', ic: '', status: 'todo', ...extra }) as Item
  const items = [mk('a'), mk('b', { status: 'done' })]
  assert.equal(groupByDrop(items, 'a', 'a').ok, false)
  assert.equal(groupByDrop(items, 'b', 'a').ok, false)
  assert.deepEqual(
    items.map(i => i.id),
    ['a', 'b'],
  )
})
