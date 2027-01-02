// Saved reusable plans and tree groups (Phase 7).
// Pure and zero-DOM, and imports only what plain Node can load, so node --test can run it directly.
import type { Block, CardTpl, Day, Item, Side } from './types'
import { isLaid } from './honest.ts'
import { hostOf } from './inside.ts'
import { clockOn, hm } from './time.ts'

export interface SavedPlan {
  id: string
  name: string
  icon?: string
  gap?: number
  items: CardTpl[]
  /** the parts of the day its tasks are in (Day.blocks) */
  blocks?: Block[]
  createdAt: number
}

export interface TreeGroup {
  id: string
  name: string
  icon?: string
  items: CardTpl[]
  createdAt: number
  builtin?: boolean
  /** one activity with things inside it, saved to be used again; its one entry holds them in `inside` */
  bundle?: boolean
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
      { t: 'Cooking', m: 45, w: 'minor', ic: '🍲', extra: true },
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

/** Fields of an activity that say what happened, not what was planned: how many coffees, where, what they cost. */
const LOGGED = ['cups', 'where', 'spend']

/**
 * Copy a live Item into a clean reusable CardTpl: what was planned (length, fixed times, the book, the link, the steps),
 * not what was recorded (ticks, times, counts, coffees, people, places, notes). What is inside it: templatesOf.
 * `company`: a bundle saved on purpose keeps its people, place and coffee.
 */
export function itemToTemplate(it: Item, groupOverride?: string, date?: string, company = false): CardTpl {
  const t: CardTpl = {
    k: it.k,
    t: it.shrunk && it.orig && it.orig.t ? it.orig.t : it.t,
    m: it.shrunk && it.orig && it.orig.m ? it.orig.m : it.m,
    w: it.w,
    ic: it.ic || '',
    side: it.side,
  }
  const reps = it.shrunk && it.orig && it.orig.reps ? it.orig.reps : it.reps
  if (reps && reps > 0) t.reps = reps
  if (it.rest != null) t.rest = it.rest
  if (it.gb != null) t.gb = it.gb
  if (it.gbt) t.gbt = it.gbt
  if (it.extra) t.extra = true
  if (it.prio) t.prio = it.prio
  if (it.free && it.free[1] === it.prio) t.free = it.free[0]
  else if (it.rar) t.rar = it.rar
  if (it.tag) t.tag = it.tag
  if (it.tagUrl) t.tagUrl = it.tagUrl
  if (it.tag && it.tagId) t.tagId = it.tagId
  const clock = (x: number) => (date && clockOn(x, date)) || hm(x)
  if (typeof it.at === 'number' && isFinite(it.at)) t.atHm = clock(it.at)
  else if (it.around && !isLaid(it)) t.aroundHm = clock(it.around)
  if (it.until) t.untilHm = clock(it.until)
  if (it.checks && it.checks.length) t.checks = it.checks.map(c => c.t)
  const values = Object.entries(it.values || {}).filter(([k]) => !LOGGED.includes(k))
  if (values.length) t.values = JSON.parse(JSON.stringify(Object.fromEntries(values)))
  if (it.kind) t.kind = it.kind
  if (it.block) t.block = it.block
  if (it.est !== undefined && it.est === it.m) t.est = it.est
  if (it.type) t.type = it.type
  if (it.goal && it.goal > 0) t.goal = it.goal
  if (it.unit) t.unit = it.unit
  const grp = groupOverride !== undefined ? groupOverride : it.group
  if (grp) t.group = grp
  if (company) {
    if (it.with?.length) t.with = JSON.parse(JSON.stringify(it.with))
    if (it.place) t.place = { ...it.place }
    if (it.linked) t.linked = JSON.parse(JSON.stringify(it.linked))
  }
  return t
}

/**
 * Tasks of a day as templates, each with what is done during it nested inside. `items`: which ones, `all`: the day they
 * are from. One whose outer task isn't among them stands on its own, as it does on a day.
 */
export function templatesOf(
  items: Item[],
  all: Item[],
  group?: string,
  date?: string,
  company = false,
): CardTpl[] {
  const on = (i: Item) => i.status !== 'dropped' && !i.draft,
    picked = items.filter(on),
    outer = (i: Item) => picked.find(h => h === hostOf(i, all))
  return picked
    .filter(i => !outer(i))
    .map(i => {
      const t = itemToTemplate(i, group, date, company),
        kids = all.filter(k => on(k) && hostOf(k, all) === i)
      if (kids.length) t.inside = kids.map(k => itemToTemplate(k, '', date, company))
      return t
    })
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
  const items = templatesOf(day.items, day.items, undefined, day.date)
  const match = existing.find(p => p.name.toLowerCase() === cleanName.toLowerCase())
  return {
    id: match ? match.id : uniqueEntryId(cleanName, existing),
    name: cleanName,
    icon: icon?.trim() || undefined,
    gap: day.gap,
    items,
    ...(day.blocks?.length ? { blocks: JSON.parse(JSON.stringify(day.blocks)) as Block[] } : {}),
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
  all = items,
): TreeGroup {
  const cleanName = name.trim() || 'Routine'
  const match = existing.find(g => !g.builtin && g.name.toLowerCase() === cleanName.toLowerCase())
  return {
    id: match ? match.id : uniqueEntryId(cleanName, existing.concat(STARTER_GROUPS)),
    name: cleanName,
    icon: icon?.trim() || undefined,
    items: templatesOf(items, all, cleanName, date),
    createdAt: now,
  }
}

/** One activity with what is inside it, its people, place and coffee, as a bundle to use again. */
export function bundleFromItem(
  host: Item,
  all: Item[],
  name: string,
  existing: TreeGroup[],
  now = Date.now(),
): TreeGroup {
  const clean = name.trim() || host.t || 'Bundle',
    match = existing.find(g => g.bundle && g.name.toLowerCase() === clean.toLowerCase()),
    {
      atHm: _a,
      aroundHm: _r,
      untilHm: _u,
      block: _b,
      side: _s,
      ...t
    } = templatesOf([host], all, '', undefined, true)[0]
  return {
    id: match ? match.id : uniqueEntryId(clean, existing.concat(STARTER_GROUPS)),
    name: clean,
    icon: host.ic || undefined,
    items: [t],
    createdAt: now,
    bundle: true,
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
  if (group.bundle) return JSON.parse(JSON.stringify(group.items)) as CardTpl[]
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
