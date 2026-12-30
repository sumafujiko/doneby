// Saved reusable plans and tree groups (Phase 7).
// Pure and zero-DOM, and imports only what plain Node can load, so node --test can run it directly.
import type { CardTpl, Day, Item, Side } from './types'
import { clockOn, hm } from './time.ts'

export interface SavedPlan {
  id: string
  name: string
  icon?: string
  gap?: number
  items: CardTpl[]
  createdAt: number
}

export interface TreeGroup {
  id: string
  name: string
  icon?: string
  items: CardTpl[]
  createdAt: number
  builtin?: boolean
  /** additive metadata reserved for future nested-group support (v1 groups hold flat activities only) */
  parentGroupId?: string
}

/** Expanded template emitted when dropping a reusable TreeGroup onto a day. */
export type ExpandedGroupTpl = CardTpl & { groupId?: string }

let groupInstSeq = 0

/** Generate a unique per-drop group instance id so identical group names stay distinct on a day. */
export function makeGroupInstanceId(seed = 'group'): string {
  groupInstSeq++
  const slug = planSlug(seed)
  return 'grp-' + slug + '-' + Date.now().toString(36) + '-' + groupInstSeq.toString(36)
}

/** Built-in starter tree groups so anyone can drop a routine onto today immediately. */
export const STARTER_GROUPS: TreeGroup[] = [
  {
    id: 'morning-routine',
    name: 'Morning routine',
    icon: '☀',
    builtin: true,
    createdAt: 0,
    items: [
      { k: 'brk', t: 'Breakfast', m: 15, w: 'minor', ic: '🍳' },
      { k: 'shower', t: 'Shower', m: 10, w: 'minor', ic: '🚿' },
      { k: 'walk', t: 'Morning walk', m: 30, w: 'mid', ic: '🚶' },
    ],
  },
  {
    id: 'focus-block',
    name: 'Focus block',
    icon: '◈',
    builtin: true,
    createdAt: 0,
    items: [
      { k: 'med', t: 'Meditation', m: 15, w: 'minor', ic: '🧘' },
      { k: 'read', t: 'Reading', m: 25, reps: 3, w: 'major', ic: '📖' },
    ],
  },
  {
    id: 'evening-wind-down',
    name: 'Evening wind-down',
    icon: '☾',
    builtin: true,
    createdAt: 0,
    items: [
      { t: 'Cooking & shopping', m: 45, w: 'minor', ic: '🛒', extra: true },
      { t: 'Dinner', m: 30, w: 'minor', ic: '🍝', extra: true },
    ],
  },
]

/** Turn a display name into a clean lowercase slug id. */
export function planSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'plan'
  )
}

/** Generate a unique id against an existing list of plans or groups. */
export function uniqueEntryId(name: string, existing: { id: string }[]): string {
  const base = planSlug(name)
  let id = base,
    n = 2
  while (existing.some(e => e.id === id)) id = base + '-' + n++
  return id
}

/** Copy a live Item into a clean reusable CardTpl (drops run state like status/doneAt/repsDone, preserves fixed times & tags). */
export function itemToTemplate(it: Item, groupOverride?: string, date?: string): CardTpl {
  const t: CardTpl = {
    k: it.k,
    t: it.shrunk && it.orig && it.orig.t ? it.orig.t : it.t,
    m: it.shrunk && it.orig && it.orig.m ? it.orig.m : it.m,
    w: it.w,
    ic: it.ic || '',
    side: it.side,
  }
  if (it.d) t.d = it.d
  const reps = it.shrunk && it.orig && it.orig.reps ? it.orig.reps : it.reps
  if (reps && reps > 0) t.reps = reps
  if (it.rest != null) t.rest = it.rest
  if (it.gb != null) t.gb = it.gb
  if (it.gbt) t.gbt = it.gbt
  if (it.extra) t.extra = true
  if (it.prio) t.prio = it.prio
  else if (it.rar) t.rar = it.rar
  if (it.tag) t.tag = it.tag
  if (it.tagUrl) t.tagUrl = it.tagUrl
  if (it.tag && it.tagId) t.tagId = it.tagId
  if (typeof it.at === 'number' && isFinite(it.at)) t.atHm = (date && clockOn(it.at, date)) || hm(it.at)
  if (it.checks && it.checks.length) t.checks = it.checks.map(c => c.t)
  if (it.values && Object.keys(it.values).length) t.values = JSON.parse(JSON.stringify(it.values))
  if (it.type) t.type = it.type
  if (it.goal && it.goal > 0) t.goal = it.goal
  if (it.unit) t.unit = it.unit
  const grp = groupOverride !== undefined ? groupOverride : it.group
  if (grp) t.group = grp
  return t
}

/** Snapshot today's non-dropped items as a named reusable SavedPlan. */
export function snapshotPlanFromDay(
  name: string,
  day: Day,
  existing: SavedPlan[],
  icon?: string,
  now = Date.now(),
): SavedPlan {
  const cleanName = name.trim() || 'Saved plan'
  const items = day.items.filter(i => i.status !== 'dropped').map(i => itemToTemplate(i, undefined, day.date))
  const match = existing.find(p => p.name.toLowerCase() === cleanName.toLowerCase())
  return {
    id: match ? match.id : uniqueEntryId(cleanName, existing),
    name: cleanName,
    icon: icon?.trim() || undefined,
    gap: day.gap,
    items,
    createdAt: now,
  }
}

/** Snapshot selected items as a named reusable TreeGroup, tagging each template with the group's name. */
export function snapshotGroupFromItems(
  name: string,
  items: Item[],
  existing: TreeGroup[],
  icon?: string,
  now = Date.now(),
  date?: string,
): TreeGroup {
  const cleanName = name.trim() || 'Routine'
  const match = existing.find(g => !g.builtin && g.name.toLowerCase() === cleanName.toLowerCase())
  return {
    id: match ? match.id : uniqueEntryId(cleanName, existing.concat(STARTER_GROUPS)),
    name: cleanName,
    icon: icon?.trim() || undefined,
    items: items.filter(i => i.status !== 'dropped' && !i.draft).map(i => itemToTemplate(i, cleanName, date)),
    createdAt: now,
  }
}

/** Approximate total minutes of a plan or group (including rests between reps and breaks between cards). */
export function templateMinutes(items: CardTpl[], gapMin = 5, restMin = 5): number {
  let total = 0
  items.forEach((t, idx) => {
    if (idx > 0) total += t.gb ?? gapMin
    const reps = t.reps && t.reps > 0 ? t.reps : 0
    if (reps) {
      const r = t.rest ?? restMin
      total += reps * t.m + Math.max(0, reps - 1) * r
    } else {
      total += t.m
    }
  })
  return total
}

/** Add or replace an entry by id (returns a new array). */
export function upsertById<T extends { id: string }>(list: T[], entry: T): T[] {
  const i = list.findIndex(x => x.id === entry.id)
  if (i < 0) return list.concat([entry])
  const copy = list.slice()
  copy[i] = entry
  return copy
}

/** Remove an entry by id (returns a new array). */
export function removeById<T extends { id: string }>(list: T[], id: string): T[] {
  return list.filter(x => x.id !== id)
}

/** Return copies of a group's templates tagged with the group name, a unique groupId, and alternating sides starting after `prevSide`. */
export function expandGroupTemplates(
  group: TreeGroup,
  prevSide?: Side,
  groupId?: string,
): ExpandedGroupTpl[] {
  if (!group.items.length) return []
  const gid = (groupId && groupId.trim()) || makeGroupInstanceId(group.id || group.name)
  let last: Side | undefined = prevSide
  return group.items.map((raw, i) => {
    const side: Side = last ? (last === 'L' ? 'R' : 'L') : i % 2 ? 'R' : 'L'
    last = side
    return Object.assign({}, JSON.parse(JSON.stringify(raw)) as CardTpl, {
      group: group.name,
      groupId: gid,
      side,
    })
  })
}
