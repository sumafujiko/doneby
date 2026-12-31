// Reusable group rules: empty groups, consecutive membership, automatic split/singleton-detach,
// manual separation/ungrouping, and spine connector positions.
// Pure and zero-DOM; imports only what plain Node can load, so `node --test` runs directly on it.
import { topLevel } from './inside.ts'
import type { TreeGroup } from './plans'
import type { CardTpl, Item } from './types'

/** Minimum consecutive members required to stay a connected group on the spine (Decision #5). */
export const MIN_GROUP_SIZE = 2

/** Position of a grouped leaf within its contiguous group run on the spine. */
export type GroupPos = 'start' | 'mid' | 'end'

/**
 * Additive metadata contract reserved for future nested-group support.
 * V1 groups strictly hold flat activity templates (`CardTpl[]`, no nested groups).
 */
export interface GroupNestingMeta {
  version?: 1
  parentGroupId?: string
}

export interface ConsecutiveValidation {
  ok: boolean
  reason?: 'too-few' | 'non-consecutive' | 'invalid-item'
  message?: string
  /** Matched active items in spine order. */
  items: Item[]
  /** Indices within the active (non-dropped, non-draft) spine list. */
  startIndex: number
  endIndex: number
}

export interface GroupRunInfo {
  name: string
  groupId?: string
  itemIds: string[]
}

export interface ReconcileResult {
  changed: boolean
  /** Item ids detached into independent activities (isolated singletons or stray invalid tags). */
  detachedIds: string[]
  /** New distinct groupIds minted when a group split into multiple runs of length >= 2. */
  splitGroupIds: string[]
  /** Active connected runs (length >= 2) remaining after reconciliation. */
  runs: GroupRunInfo[]
}

export interface GroupConsecutiveResult {
  ok: boolean
  validation: ConsecutiveValidation
  groupId: string
  name: string
  items: Item[]
  detachedIds: string[]
}

export interface DetachResult {
  changed: boolean
  detachedIds: string[]
  splitGroupIds: string[]
}

interface InternalRun {
  key: string
  name: string
  groupId: string
  items: Item[]
}

let gidSeq = 0

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'group'
  )
}

function uniqueId(name: string, existing: readonly { id: string }[]): string {
  const base = slugify(name)
  let id = base
  let n = 2
  while (existing.some(e => e.id === id)) id = base + '-' + n++
  return id
}

/** Generate a unique group instance id not colliding with `used`. */
export function nextGroupId(seed = 'group', used?: ReadonlySet<string>): string {
  const base = slugify(seed)
  let id = ''
  do {
    gidSeq++
    id = 'grp-' + base + '-' + gidSeq.toString(36)
  } while (used && used.has(id))
  return id
}

const isEligible = (it: Item): boolean => it.status !== 'dropped' && !it.draft

const trimmedGroup = (it: Item): string => (typeof it.group === 'string' ? it.group.trim() : '')

const trimmedGroupId = (it: Item): string => (typeof it.groupId === 'string' ? it.groupId.trim() : '')

const runKeyOf = (grp: string, gid: string): string => (gid ? 'id:' + gid : 'name:' + grp)

function collectRuns(items: readonly Item[]): InternalRun[] {
  const runs: InternalRun[] = []
  let cur: InternalRun | null = null

  // what is done during a task has no place of its own, so it is never between two others
  for (const it of topLevel(items as Item[])) {
    if (!isEligible(it)) continue
    const grp = trimmedGroup(it)
    if (!grp) {
      cur = null
      continue
    }
    const gid = trimmedGroupId(it)
    const key = runKeyOf(grp, gid)
    if (!cur || cur.key !== key) {
      cur = { key, name: grp, groupId: gid, items: [] }
      runs.push(cur)
    }
    cur.items.push(it)
  }
  return runs
}

/**
 * Create a new empty reusable TreeGroup (items: []).
 * V1 groups contain flat activities only (no nested groups).
 */
export function createEmptyGroup(
  name: string,
  existing: readonly TreeGroup[],
  icon?: string,
  now = Date.now(),
): TreeGroup {
  const cleanName = name.trim() || 'New group'
  return {
    id: uniqueId(cleanName, existing),
    name: cleanName,
    icon: icon?.trim() || undefined,
    items: [],
    createdAt: now,
  }
}

/** Guard: v1 groups accept flat activity templates only (never nested TreeGroup objects). */
export function isFlatActivityTemplate(entry: unknown): entry is CardTpl {
  if (!entry || typeof entry !== 'object') return false
  const o = entry as Record<string, unknown>
  if ('items' in o && Array.isArray(o.items)) return false
  return typeof o.t === 'string' && o.t.trim().length > 0 && typeof o.m === 'number' && Number.isFinite(o.m)
}

/** Return a copy of `group` with a new flat activity template appended (rejecting nested groups). */
export function addTemplateToGroup(group: TreeGroup, tpl: CardTpl): TreeGroup {
  if (!isFlatActivityTemplate(tpl)) {
    throw new Error('Groups can only contain activities (nested groups are not supported).')
  }
  const clean: CardTpl = Object.assign({}, JSON.parse(JSON.stringify(tpl)) as CardTpl, {
    t: tpl.t.trim(),
    m: Math.max(1, Math.round(tpl.m)),
    group: group.name,
  })
  return {
    ...group,
    items: group.items.concat([clean]),
  }
}

/** Return a copy of `group` with the activity at `index` removed. */
export function removeTemplateFromGroup(group: TreeGroup, index: number): TreeGroup {
  if (index < 0 || index >= group.items.length) return group
  return {
    ...group,
    items: group.items.filter((_, i) => i !== index),
  }
}

/** Return a copy of `group` with the activity at `fromIndex` moved to `toIndex`. */
export function moveTemplateInGroup(group: TreeGroup, fromIndex: number, toIndex: number): TreeGroup {
  if (
    fromIndex < 0 ||
    fromIndex >= group.items.length ||
    toIndex < 0 ||
    toIndex >= group.items.length ||
    fromIndex === toIndex
  ) {
    return group
  }
  const next = group.items.slice()
  const [moved] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, moved)
  return { ...group, items: next }
}

/**
 * Validate that `selectedIds` refers to a single contiguous run of >= 2 active
 * (non-dropped, non-draft) activities on the spine.
 */
export function validateConsecutiveSelection(
  items: readonly Item[],
  selectedIds: readonly string[] | ReadonlySet<string>,
): ConsecutiveValidation {
  const idSet = selectedIds instanceof Set ? new Set(selectedIds) : new Set(selectedIds)
  if (!idSet.size) {
    return {
      ok: false,
      reason: 'too-few',
      message: 'Pick at least 2 tasks next to each other.',
      items: [],
      startIndex: -1,
      endIndex: -1,
    }
  }

  const vis = items.filter(isEligible)
  const visIndexById = new Map<string, number>()
  vis.forEach((it, idx) => visIndexById.set(it.id, idx))

  const indices: number[] = []
  for (const id of idSet) {
    const idx = visIndexById.get(id)
    if (idx === undefined) {
      return {
        ok: false,
        reason: 'invalid-item',
        message: 'Only tasks still to do can be grouped.',
        items: [],
        startIndex: -1,
        endIndex: -1,
      }
    }
    indices.push(idx)
  }

  indices.sort((a, b) => a - b)
  const picked = indices.map(i => vis[i])
  const startIndex = indices[0]
  const endIndex = indices[indices.length - 1]

  if (picked.length < MIN_GROUP_SIZE) {
    return {
      ok: false,
      reason: 'too-few',
      message: 'Pick at least 2 tasks next to each other.',
      items: picked,
      startIndex,
      endIndex,
    }
  }

  if (endIndex - startIndex + 1 !== picked.length) {
    return {
      ok: false,
      reason: 'non-consecutive',
      message: 'Grouped tasks must be next to each other.',
      items: picked,
      startIndex,
      endIndex,
    }
  }

  return {
    ok: true,
    items: picked,
    startIndex,
    endIndex,
  }
}

/**
 * Group a validated contiguous selection of >= 2 live day items under `name` and a shared `groupId`.
 * Runs `reconcileGroups` afterwards so any neighbour left as an isolated singleton detaches cleanly.
 */
export function groupConsecutiveItems(
  items: Item[],
  selectedIds: readonly string[] | ReadonlySet<string>,
  name: string,
  groupId?: string,
): GroupConsecutiveResult {
  const validation = validateConsecutiveSelection(items, selectedIds)
  if (!validation.ok) {
    return { ok: false, validation, groupId: '', name: '', items: [], detachedIds: [] }
  }

  const cleanName = name.trim() || 'Group'
  const usedIds = new Set(items.map(i => trimmedGroupId(i)).filter(Boolean))
  const gid = (groupId && groupId.trim()) || nextGroupId(cleanName, usedIds)

  for (const it of validation.items) {
    it.group = cleanName
    it.groupId = gid
  }

  const rec = reconcileGroups(items)
  return {
    ok: true,
    validation,
    groupId: gid,
    name: cleanName,
    items: validation.items,
    detachedIds: rec.detachedIds,
  }
}

/**
 * Normalize group membership across `items` after any insert, reorder, drop, or detach (Decision #5):
 * - Contiguous sub-runs of length >= 2 stay groups.
 * - If a group was split into multiple runs of length >= 2, each split sub-run receives a distinct `groupId`.
 * - Any isolated singleton (length === 1) automatically detaches (`delete it.group; delete it.groupId`).
 * - Legacy items with `Item.group` and no `groupId` stay grouped when contiguous (>= 2) and get distinct
 *   `groupId`s only if split into multiple runs.
 * - Every activity's own data (title, duration, reps, checklist, values, status) stays untouched.
 */
export function reconcileGroups(items: Item[]): ReconcileResult {
  let changed = false
  const detachedIds: string[] = []
  const splitGroupIds: string[] = []

  // Clear stray groupId when group label is missing/blank on eligible items.
  for (const it of items) {
    if (!isEligible(it)) continue
    const grp = trimmedGroup(it)
    if (!grp && (it.group !== undefined || it.groupId !== undefined)) {
      delete it.group
      delete it.groupId
      detachedIds.push(it.id)
      changed = true
    }
  }

  const runs = collectRuns(items)
  const usedIds = new Set<string>()
  for (const r of runs) {
    if (r.groupId) usedIds.add(r.groupId)
  }

  // Count how many >=2 runs share each key so split legacy groups also get distinct groupIds.
  const multiRunCount = new Map<string, number>()
  for (const r of runs) {
    if (r.items.length >= MIN_GROUP_SIZE) {
      multiRunCount.set(r.key, (multiRunCount.get(r.key) || 0) + 1)
    }
  }

  const seenMultiKey = new Set<string>()
  const activeRuns: GroupRunInfo[] = []

  for (const run of runs) {
    if (run.items.length < MIN_GROUP_SIZE) {
      for (const only of run.items) {
        delete only.group
        delete only.groupId
        detachedIds.push(only.id)
        changed = true
      }
      continue
    }

    const totalForKey = multiRunCount.get(run.key) || 0
    const alreadySeen = seenMultiKey.has(run.key)
    seenMultiKey.add(run.key)

    let effectiveGid = run.groupId

    if (alreadySeen) {
      // Split sub-run #2+: always mint a new distinct groupId.
      effectiveGid = nextGroupId(run.name, usedIds)
      usedIds.add(effectiveGid)
      splitGroupIds.push(effectiveGid)
      changed = true
    } else if (!effectiveGid && totalForKey > 1) {
      // First sub-run of a split legacy group (no groupId yet): stamp a distinct groupId too
      // so the two split legacy runs cannot accidentally merge back together later.
      effectiveGid = nextGroupId(run.name, usedIds)
      usedIds.add(effectiveGid)
      changed = true
    }

    for (const it of run.items) {
      if (it.group !== run.name) {
        it.group = run.name
        changed = true
      }
      if (effectiveGid && it.groupId !== effectiveGid) {
        it.groupId = effectiveGid
        changed = true
      }
    }

    const info: GroupRunInfo = {
      name: run.name,
      itemIds: run.items.map(i => i.id),
    }
    if (effectiveGid) info.groupId = effectiveGid
    activeRuns.push(info)
  }

  return { changed, detachedIds, splitGroupIds, runs: activeRuns }
}

/**
 * Manually detach a single activity from its group, leaving the activity itself intact.
 * Reconciles remaining members so any resulting isolated singleton also detaches cleanly,
 * and any split into two >=2 sub-runs gets distinct `groupId`s.
 */
export function detachItemFromGroup(items: Item[], itemId: string): DetachResult {
  const target = items.find(i => i.id === itemId)
  if (!target || (!target.group && !target.groupId)) {
    return { changed: false, detachedIds: [], splitGroupIds: [] }
  }
  delete target.group
  delete target.groupId

  const rec = reconcileGroups(items)
  return {
    changed: true,
    detachedIds: [itemId, ...rec.detachedIds],
    splitGroupIds: rec.splitGroupIds,
  }
}

/**
 * Dissolve an entire group run without altering or deleting any activity inside it.
 * Accepts either a `groupId` or any member `item.id` belonging to that contiguous run
 * (so legacy groups without a `groupId` can also be ungrouped cleanly).
 */
export function ungroupRun(items: Item[], groupIdOrItemId: string): DetachResult {
  const target = groupIdOrItemId.trim()
  if (!target) return { changed: false, detachedIds: [], splitGroupIds: [] }

  const detachedIds: string[] = []

  // First try matching by explicit groupId across eligible items.
  for (const it of items) {
    if (!isEligible(it)) continue
    if (trimmedGroupId(it) === target) {
      delete it.group
      delete it.groupId
      detachedIds.push(it.id)
    }
  }

  // Fallback: match the contiguous run containing an item with id === target.
  if (!detachedIds.length) {
    const runs = collectRuns(items)
    const match = runs.find(r => r.items.some(i => i.id === target))
    if (match) {
      for (const it of match.items) {
        delete it.group
        delete it.groupId
        detachedIds.push(it.id)
      }
    }
  }

  if (!detachedIds.length) return { changed: false, detachedIds: [], splitGroupIds: [] }
  const rec = reconcileGroups(items)
  return {
    changed: true,
    detachedIds: detachedIds.concat(rec.detachedIds),
    splitGroupIds: rec.splitGroupIds,
  }
}

/**
 * Compute spine connector positions (`'start' | 'mid' | 'end'`) for every member of a
 * connected contiguous group run (length >= 2). Singletons and ungrouped items are omitted.
 */
export function groupPositions(items: readonly Item[]): Map<string, GroupPos> {
  const out = new Map<string, GroupPos>()
  for (const run of collectRuns(items)) {
    const n = run.items.length
    if (n < MIN_GROUP_SIZE) continue
    out.set(run.items[0].id, 'start')
    for (let i = 1; i < n - 1; i++) out.set(run.items[i].id, 'mid')
    out.set(run.items[n - 1].id, 'end')
  }
  return out
}

export interface GroupByDropResult {
  ok: boolean
  /** the group the two now share */
  groupId: string
  name: string
  /** true when the dragged leaf joined an existing group (false: a new group was made) */
  joined: boolean
}

/**
 * Drag a leaf onto another leaf (Edit mode): the dragged leaf moves right after the target and the two are grouped.
 * - Target already in a group: the dragged leaf joins that group.
 * - Target not grouped: both form a new group named `name` (default "Group").
 * The dragged leaf leaves its old group (a group left with one member dissolves, as `reconcileGroups` does).
 * Done leaves are not moved. Mutates `items` in place.
 */
export function groupByDrop(
  items: Item[],
  dragId: string,
  targetId: string,
  name = 'Group',
): GroupByDropResult {
  const fail: GroupByDropResult = { ok: false, groupId: '', name: '', joined: false }
  if (dragId === targetId) return fail
  const from = items.findIndex(i => i.id === dragId)
  if (from < 0) return fail
  const drag = items[from]
  const target = items.find(i => i.id === targetId)
  if (!target || !isEligible(drag) || !isEligible(target) || drag.status === 'done') return fail
  // leave the old group, then sit directly after the target
  delete drag.group
  delete drag.groupId
  items.splice(from, 1)
  const at = items.indexOf(target)
  items.splice(at + 1, 0, drag)
  const tg = trimmedGroup(target)
  if (tg) {
    drag.group = tg
    if (target.groupId) drag.groupId = target.groupId
    reconcileGroups(items)
    return { ok: true, groupId: drag.groupId || '', name: tg, joined: true }
  }
  const r = groupConsecutiveItems(items, [target.id, drag.id], name)
  return r.ok ? { ok: true, groupId: r.groupId, name: r.name, joined: false } : fail
}
