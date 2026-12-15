// Draft leaf rules in src/core/plan.ts: hasPlan, isPlay, todo, cur, project, keepChrono, title.
// Run: node --test tests/draft.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types.ts'

// Resolve extensionless relative imports inside src/core/* when running directly under Node.
const nodeMod: string = 'node:module'
const { registerHooks } = await import(nodeMod)
registerHooks({
  resolve(specifier: string, context: unknown, nextResolve: (s: string, c: unknown) => unknown) {
    try {
      return nextResolve(specifier, context)
    } catch (err) {
      if (specifier.startsWith('.') && !specifier.endsWith('.ts')) {
        return nextResolve(specifier + '.ts', context)
      }
      throw err
    }
  },
})

const { S } = (await import('../src/core/state.ts')) as typeof import('../src/core/state')
const { cur, hasPlan, isPlay, keepChrono, project, title, todo } =
  (await import('../src/core/plan.ts')) as typeof import('../src/core/plan')

const mkItem = (p: Partial<Item> = {}): Item => ({
  id: 'i1',
  k: 'work',
  t: 'Deep work',
  m: 30,
  w: 'major',
  ic: '💻',
  status: 'todo',
  ...p,
})

const mkDraft = (p: Partial<Item> = {}): Item => ({
  id: 'd1',
  k: 'draft',
  t: '',
  m: 15,
  w: 'minor',
  ic: '+',
  side: 'L',
  status: 'todo',
  draft: true,
  ...p,
})

function setDay(items: Item[], extra: Partial<Day> = {}) {
  S.timer = null
  S.day = {
    date: '2026-12-14',
    items,
    coffee: [],
    gap: 5,
    ...extra,
  }
}

test('hasPlan requires at least one non-dropped, non-draft item', () => {
  setDay([])
  assert.equal(hasPlan(), false)

  setDay([mkDraft()])
  assert.equal(hasPlan(), false)

  setDay([mkDraft({ id: 'd1' }), mkDraft({ id: 'd2' }), mkItem({ id: 'x', status: 'dropped' })])
  assert.equal(hasPlan(), false)

  setDay([mkDraft(), mkItem({ id: 'real', status: 'todo' })])
  assert.equal(hasPlan(), true)

  setDay([mkDraft(), mkItem({ id: 'done1', status: 'done', doneAt: 1000 })])
  assert.equal(hasPlan(), true)
})

test('isPlay stays false by default when only draft items exist, while explicit mode:"play" enters Play mode cleanly', () => {
  setDay([mkDraft()], { startedAt: 1000 })
  assert.equal(isPlay(), false)

  setDay([mkDraft()], { startedAt: 1000, mode: 'play' })
  assert.equal(isPlay(), true)
  assert.deepEqual(todo(), [])
  assert.equal(cur(), undefined)

  setDay([mkDraft(), mkItem()], { startedAt: 1000, mode: 'play' })
  assert.equal(isPlay(), true)
})

test('todo and cur skip draft items so Play mode never targets an unfinished placeholder', () => {
  const d1 = mkDraft({ id: 'd1' })
  const d2 = mkDraft({ id: 'd2' })
  const r1 = mkItem({ id: 'r1', t: 'Walk' })
  const r2 = mkItem({ id: 'r2', t: 'Read' })

  setDay([d1, r1, d2, r2], { startedAt: 1000, mode: 'play' })
  assert.deepEqual(
    todo().map(i => i.id),
    ['r1', 'r2'],
  )
  assert.equal(cur()?.id, 'r1')

  // When all real items are done, cur() is null even if drafts remain
  r1.status = 'done'
  r2.status = 'done'
  assert.deepEqual(todo(), [])
  assert.equal(cur(), undefined)
})

test('project counts draft placeholder slots in Edit mode and skips drafts in Play mode', () => {
  const anchor = 1_700_000_000_000
  const d1 = mkDraft({ id: 'd1', m: 15 })
  const r1 = mkItem({ id: 'r1', m: 30 })

  // Edit mode (not started): draft gets a start time and reserves its 15m slot + 5m gap before r1
  setDay([d1, r1], { planStart: anchor, mode: 'edit' })
  const editProj = project()
  assert.equal(editProj.map.d1, anchor)
  assert.equal(editProj.map.r1, anchor + (15 + 5) * 60000)
  assert.equal(editProj.end, anchor + (15 + 5 + 30) * 60000)

  // Play mode: draft is skipped from projection so r1 starts immediately at now without draft time
  setDay([d1, r1], { startedAt: anchor, mode: 'play' })
  const playProj = project()
  assert.equal('d1' in playProj.map, false)
  assert.equal(typeof playProj.map.r1, 'number')
  assert.equal(playProj.end - playProj.map.r1, 30 * 60000)
})

test('keepChrono preserves draft items cleanly without dropping or corrupting the list', () => {
  const base = 1_700_000_000_000
  const d1 = mkDraft({ id: 'd1', m: 15 })
  const r1 = mkItem({ id: 'r1', m: 30 })
  const r2 = mkItem({ id: 'r2', m: 20, at: base })

  // Edit mode: pinned r2 moves before unpinned d1 and r1, all 3 remain intact
  setDay([d1, r1, r2], { planStart: base, mode: 'edit' })
  const changed = keepChrono()
  assert.equal(changed, true)
  assert.deepEqual(
    S.day!.items.map(i => i.id),
    ['r2', 'd1', 'r1'],
  )

  // Play mode: draft stays untouched in items while real items remain intact
  setDay([d1, mkItem({ id: 'a', m: 30 }), mkItem({ id: 'b', m: 20 })], { startedAt: base, mode: 'play' })
  keepChrono()
  assert.equal(S.day!.items.length, 3)
  assert.ok(S.day!.items.some(i => i.id === 'd1' && i.draft))
})

test('title returns friendly fallback for untitled draft leaves', () => {
  assert.equal(title(mkDraft()), 'New leaf')
  assert.equal(title(mkItem({ t: 'Write' })), 'Write')
})
