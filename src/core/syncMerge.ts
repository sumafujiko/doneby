// Pure three-way merge logic for cross-device sync (zero DOM, zero Firebase).
// Every merge preserves unknown fields so newer versions of doneby never lose data on an older device.
import type { DayEvent } from './events'
import { asEntry, entryId } from './tags'
import type { CheckItem, Cup, Day, Item, Settings, TagEntry, Tap } from './types'

export const SYNC_VERSION = 1

/** Explicit sync policy for every dp-* localStorage key in doneby. */
export type KeySyncMode = 'day' | 'settings' | 'draft' | 'live' | 'deleted' | 'local-only'

export const DP_KEY_POLICY: Record<string, { mode: KeySyncMode; why: string }> = {
  'dp-YYYY-MM-DD': { mode: 'day', why: 'Whole day stored as JSON; three-way merge per task.' },
  'dp-settings': {
    mode: 'settings',
    why: 'Settings, activities (mods/lib), saved plans, groups, cafés and tags; three-way merge.',
  },
  'dp-draft': { mode: 'draft', why: 'Dateless draft plan; three-way day merge with deletion propagation.' },
  'dp-timer': { mode: 'live', why: 'Active/paused task timer; carries across devices in real time.' },
  'dp-rest': { mode: 'live', why: 'Active Play-mode rest countdown; carries across devices.' },
  'dp-pomo': { mode: 'live', why: 'Active Pomodoro countdown; carries across devices.' },
  'dp-deleted': {
    mode: 'deleted',
    why: 'What the person deleted, and when; cleans every copy (deleted.ts).',
  },
  'dp-xp-unlock': { mode: 'local-only', why: 'Local developer testing toggle; never synced.' },
  'dp-edit-old': {
    mode: 'local-only',
    why: 'Changes from a day that is over, until they are used or thrown away.',
  },
  'dp-day': { mode: 'local-only', why: 'Which day it is after midnight, as chosen on this device.' },
  'dp-edit': { mode: 'local-only', why: 'Changes to today that are not saved yet stay on this device.' },
  'dp-notify': { mode: 'local-only', why: 'The notification is switched on per device.' },
  'dp-device': {
    mode: 'local-only',
    why: 'Random per-browser device identifier; must stay unique per device.',
  },
  'dp-sync-*': { mode: 'local-only', why: 'Local sync base snapshots, status metadata and pre-sync backup.' },
}

export function classifyKey(key: string): KeySyncMode {
  if (/^dp-\d{4}-\d{2}-\d{2}$/.test(key)) return 'day'
  if (key === 'dp-settings') return 'settings'
  if (key === 'dp-draft') return 'draft'
  if (key === 'dp-deleted') return 'deleted'
  if (key === 'dp-timer' || key === 'dp-rest' || key === 'dp-pomo') return 'live'
  return 'local-only'
}

/** True when a cross-tab `storage` event for `key` means this tab should reload its live in-memory state. */
export function shouldReloadOnStorageEvent(key: string | null): boolean {
  if (key === null) return true
  return classifyKey(key) !== 'local-only'
}

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T))

/** Canonical JSON comparison that is insensitive to object key ordering. */
export function canonical(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v)
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']'
  const o = v as Obj
  const keys = Object.keys(o)
    .filter(k => o[k] !== undefined)
    .sort()
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonical(o[k])).join(',') + '}'
}

export const deepEqual = (a: unknown, b: unknown): boolean => canonical(a) === canonical(b)

/** True when a day has no meaningful user content (matches core/backup.ts isBlankDay). */
export function isBlankDay(d: Day | null | undefined): boolean {
  if (!d) return true
  const hasItems = Array.isArray(d.items) && d.items.some(i => !i.draft)
  const hasCoffee = Array.isArray(d.coffee) && d.coffee.length > 0
  const hasWrap = !!(d.wrap && (d.wrap.raw || d.wrap.tidy || d.wrap.note))
  const hasBrief = !!(d.brief && d.brief.note)
  return !hasItems && !hasCoffee && !d.taps?.length && !hasWrap && !hasBrief && !d.startedAt && !d.wokeAt
}

export interface MergeMeta {
  localAt: number
  remoteAt: number
  localDev: string
  remoteDev: string
}

/** Deterministic tie-breaker when both sides changed the exact same scalar field. */
function pickWinner<T>(localVal: T, remoteVal: T, meta: MergeMeta): T {
  if (meta.remoteAt > meta.localAt) return clone(remoteVal)
  if (meta.localAt > meta.remoteAt) return clone(localVal)
  return meta.remoteDev > meta.localDev ? clone(remoteVal) : clone(localVal)
}

/** What tells the entries of a list apart: an id, or the word itself. */
const listKey = (x: unknown) => (isObj(x) ? String(x.id) : typeof x + ':' + String(x))
const listed = (v: unknown): v is unknown[] =>
  Array.isArray(v) &&
  v.every(x => (isObj(x) ? typeof x.id === 'string' : typeof x === 'string')) &&
  new Set(v.map(listKey)).size === v.length

/** Free text somebody wrote. Changed on two devices, neither version is thrown away. */
const PROSE = new Set(['note', 'raw', 'tidy', 'd'])
function bothTexts(l: string, r: string, meta: MergeMeta) {
  const newer = pickWinner(l, r, meta),
    older = newer === l ? r : l
  if (newer.includes(older) || !older.trim()) return newer
  return older.includes(newer) ? older : newer + '\n' + older
}

/** Generic three-way merge for plain JSON objects, preserving all unknown keys. */
export function mergeObject3Way(
  base: Obj | null | undefined,
  local: Obj | null | undefined,
  remote: Obj | null | undefined,
  meta: MergeMeta,
  custom?: Record<string, (b: unknown, l: unknown, r: unknown) => unknown>,
): Obj {
  const b = base || {}
  const l = local || {}
  const r = remote || {}
  const keys = new Set([...Object.keys(b), ...Object.keys(l), ...Object.keys(r)])
  const out: Obj = {}
  for (const k of keys) {
    const bv = b[k],
      lv = l[k],
      rv = r[k]
    const lHas = k in l && lv !== undefined
    const rHas = k in r && rv !== undefined
    if (deepEqual(lv, rv)) {
      if (lHas) out[k] = clone(lv)
      continue
    }
    const lChanged = !deepEqual(lv, bv)
    const rChanged = !deepEqual(rv, bv)
    if (lChanged && !rChanged) {
      if (lHas) out[k] = clone(lv)
    } else if (rChanged && !lChanged) {
      if (rHas) out[k] = clone(rv)
    } else if (custom?.[k]) {
      const merged = custom[k](bv, lv, rv)
      if (merged !== undefined) out[k] = clone(merged)
    } else if (isObj(lv) && isObj(rv)) {
      out[k] = mergeObject3Way(isObj(bv) ? bv : null, lv, rv, meta)
    } else if (listed(lv) && listed(rv) && (bv === undefined || listed(bv))) {
      // a list this version may not know yet: what was added on either side stays
      out[k] = mergeKeyedList3Way(
        bv as unknown[] | undefined,
        lv as unknown[],
        rv as unknown[],
        listKey,
        (b1, l1, r1) =>
          isObj(l1) && isObj(r1)
            ? mergeObject3Way(isObj(b1) ? b1 : null, l1, r1, meta)
            : pickWinner(l1, r1, meta),
        meta,
      )
    } else if (typeof lv === 'string' && typeof rv === 'string' && PROSE.has(k)) {
      out[k] = bothTexts(lv, rv, meta)
    } else {
      const picked = pickWinner(lHas ? lv : undefined, rHas ? rv : undefined, meta)
      if (picked !== undefined) out[k] = picked
    }
  }
  return out
}

const STATUS_RANK: Record<string, number> = { todo: 0, dropped: 1, done: 2 }

/** The steps of a task: one added, taken off, ticked or unticked on either side counts; a tick wins only when unsure. */
function mergeChecks(
  base: CheckItem[] | undefined,
  l: CheckItem[] | undefined,
  r: CheckItem[] | undefined,
  meta: MergeMeta,
): CheckItem[] | undefined {
  if (!l && !r) return undefined
  return mergeKeyedList3Way<CheckItem>(
    base,
    l,
    r,
    c => c.t,
    (b, x, y) => {
      const ok = !b ? !!(x.ok || y.ok) : !!x.ok !== !!b.ok ? !!x.ok : !!y.ok
      return {
        ...mergeObject3Way(b as unknown as Obj, x as unknown as Obj, y as unknown as Obj, meta),
        ok,
      } as CheckItem
    },
    meta,
  )
}
/** Counted on both sides since they last met: all of it counts. */
const bothCounts = (b: unknown, l: unknown, r: unknown) =>
  typeof b === 'number'
    ? Math.max(0, Number(l || 0) + Number(r || 0) - b)
    : Math.max(Number(l || 0), Number(r || 0))

/** Three-way merge for a single task (Item), preserving unknown fields and favouring progress on conflicts. */
export function mergeItem3Way(base: Item | null, local: Item, remote: Item, meta: MergeMeta): Item {
  if (deepEqual(local, remote)) return clone(local)
  if (base && deepEqual(base, local)) return clone(remote)
  if (base && deepEqual(base, remote)) return clone(local)

  const merged = mergeObject3Way(
    base as unknown as Obj | null,
    local as unknown as Obj,
    remote as unknown as Obj,
    meta,
    {
      status: (_b, l, r) => {
        const ls = String(l || 'todo'),
          rs = String(r || 'todo')
        const lr = STATUS_RANK[ls] ?? 0,
          rr = STATUS_RANK[rs] ?? 0
        if (lr !== rr) return lr > rr ? ls : rs
        return pickWinner(ls, rs, meta)
      },
      repsDone: bothCounts,
      count: bothCounts,
      repLog: (_b, l, r) => {
        const a = Array.isArray(l) ? (l as number[]) : []
        const c = Array.isArray(r) ? (r as number[]) : []
        return [...new Set([...a, ...c])].sort((x, y) => x - y)
      },
      checks: (b, l, r) =>
        mergeChecks(
          b as CheckItem[] | undefined,
          l as CheckItem[] | undefined,
          r as CheckItem[] | undefined,
          meta,
        ),
      doneAt: (_b, l, r) => {
        if (typeof l === 'number' && typeof r === 'number') return Math.max(l, r)
        return typeof l === 'number' ? l : r
      },
    },
  ) as unknown as Item
  return merged
}

/** Three-way merge for an ordered list of keyed records (tasks, modules, saved plans, groups, cafés). */
export function mergeKeyedList3Way<T>(
  base: T[] | undefined,
  local: T[] | undefined,
  remote: T[] | undefined,
  keyOf: (x: T) => string,
  mergeEntry: (b: T | null, l: T, r: T) => T,
  meta: MergeMeta,
): T[] {
  const bList = base || []
  const lList = local || []
  const rList = remote || []
  const bMap = new Map(bList.map(x => [keyOf(x), x]))
  const lMap = new Map(lList.map(x => [keyOf(x), x]))
  const rMap = new Map(rList.map(x => [keyOf(x), x]))

  // Decide surviving entries and their merged values
  const kept = new Map<string, T>()
  const allKeys = new Set([...bMap.keys(), ...lMap.keys(), ...rMap.keys()])

  for (const k of allKeys) {
    const b = bMap.get(k) ?? null
    const l = lMap.get(k)
    const r = rMap.get(k)

    if (l && r) {
      kept.set(k, mergeEntry(b, l, r))
    } else if (l && !r) {
      if (!b) {
        // Added on local
        kept.set(k, clone(l))
      } else if (!deepEqual(b, l)) {
        // Deleted on remote, but modified on local -> keep modified entry so edits aren't lost
        kept.set(k, clone(l))
      }
      // else: deleted on remote and unchanged on local -> deletion carries across
    } else if (!l && r) {
      if (!b) {
        // Added on remote
        kept.set(k, clone(r))
      } else if (!deepEqual(b, r)) {
        // Deleted on local, but modified on remote -> keep modified entry so edits aren't lost
        kept.set(k, clone(r))
      }
      // else: deleted on local and unchanged on remote -> deletion carries across
    }
  }

  // Decide ordering: if only one side reordered relative to base, use that side's order; else newer side's order.
  const bOrder = bList.map(keyOf).filter(k => kept.has(k))
  const lOrder = lList.map(keyOf).filter(k => kept.has(k))
  const rOrder = rList.map(keyOf).filter(k => kept.has(k))

  const commonOf = (order: string[], subset: Set<string>) => order.filter(k => subset.has(k))
  const bSet = new Set(bOrder)
  const lReordered = !deepEqual(commonOf(lOrder, bSet), bOrder)
  const rReordered = !deepEqual(commonOf(rOrder, bSet), bOrder)

  let primary: string[]
  let secondary: string[]
  if (lReordered && !rReordered) {
    primary = lOrder
    secondary = rOrder
  } else if (rReordered && !lReordered) {
    primary = rOrder
    secondary = lOrder
  } else if (
    meta.remoteAt > meta.localAt ||
    (meta.remoteAt === meta.localAt && meta.remoteDev > meta.localDev)
  ) {
    primary = rOrder
    secondary = lOrder
  } else {
    primary = lOrder
    secondary = rOrder
  }

  const resultKeys: string[] = [...primary]
  const seen = new Set(resultKeys)
  for (let i = 0; i < secondary.length; i++) {
    const k = secondary[i]
    if (seen.has(k)) continue
    // Insert right after the nearest preceding item from secondary that already exists in resultKeys
    let insertAt = resultKeys.length
    for (let j = i - 1; j >= 0; j--) {
      const idx = resultKeys.indexOf(secondary[j])
      if (idx >= 0) {
        insertAt = idx + 1
        break
      }
    }
    resultKeys.splice(insertAt, 0, k)
    seen.add(k)
  }

  return resultKeys.map(k => kept.get(k)!)
}

const tapKey = (x: Tap) => `${x.t}|${x.id}`
const cupKey = (c: Cup) => `${c.t}|${c.w}|${c.dr || ''}|${c.p || 0}`

/**
 * Three-way merge for a whole Day (stored as JSON, preserving all unknown fields).
 * Safety rule: an empty device without a prior base NEVER overwrites a populated day on the other device.
 */
export function mergeDay3Way(
  base: Day | null,
  local: Day | null,
  remote: Day | null,
  meta: MergeMeta,
): Day | null {
  if (!local && !remote) return null
  if (local && !remote) {
    // If base existed and remote was explicitly cleared, propagate deletion unless local was edited
    if (base && deepEqual(base, local)) return null
    return clone(local)
  }
  if (!local && remote) {
    if (base && deepEqual(base, remote)) return null
    return clone(remote)
  }

  // Both local and remote exist
  const l = local!
  const r = remote!
  if (deepEqual(l, r)) return clone(l)

  // Empty phone must never overwrite a full PC on first sync (no base yet)
  if (!base) {
    const lBlank = isBlankDay(l)
    const rBlank = isBlankDay(r)
    if (lBlank && !rBlank) return clone(r)
    if (!lBlank && rBlank) return clone(l)
  }

  if (base && deepEqual(base, l)) return clone(r)
  if (base && deepEqual(base, r)) return clone(l)

  const mergedObj = mergeObject3Way(
    base as unknown as Obj | null,
    l as unknown as Obj,
    r as unknown as Obj,
    meta,
    {
      items: (bv, lv, rv) =>
        mergeKeyedList3Way<Item>(
          Array.isArray(bv) ? (bv as Item[]) : undefined,
          Array.isArray(lv) ? (lv as Item[]) : [],
          Array.isArray(rv) ? (rv as Item[]) : [],
          it => it.id,
          (bItem, lItem, rItem) => mergeItem3Way(bItem, lItem, rItem, meta),
          meta,
        ),
      coffee: (bv, lv, rv) =>
        mergeKeyedList3Way<Cup>(
          Array.isArray(bv) ? (bv as Cup[]) : undefined,
          Array.isArray(lv) ? (lv as Cup[]) : [],
          Array.isArray(rv) ? (rv as Cup[]) : [],
          cupKey,
          (_bCup, lCup, rCup) => pickWinner(lCup, rCup, meta),
          meta,
        ),
      taps: (bv, lv, rv) => {
        const all = mergeKeyedList3Way<Tap>(
          Array.isArray(bv) ? (bv as Tap[]) : undefined,
          Array.isArray(lv) ? (lv as Tap[]) : [],
          Array.isArray(rv) ? (rv as Tap[]) : [],
          tapKey,
          (_b, l, r) => pickWinner(l, r, meta),
          meta,
        )
        return all.length ? all : undefined
      },
    },
  ) as unknown as Day

  if (!Array.isArray(mergedObj.items)) mergedObj.items = []
  if (!Array.isArray(mergedObj.coffee)) mergedObj.coffee = []
  return mergedObj
}

/** Three-way merge for Settings, including activities (mods/lib), saved plans, groups, cafés and tags. */
export function mergeSettings3Way(
  base: Settings | null,
  local: Settings | null,
  remote: Settings | null,
  meta: MergeMeta,
  localIsFresh: boolean,
): Settings | null {
  if (!local && !remote) return null
  if (!local) return clone(remote)
  if (!remote) return clone(local)
  if (deepEqual(local, remote)) return clone(local)

  // Empty/fresh phone on first sync adopts full PC settings cleanly
  if (!base && localIsFresh) return clone(remote)
  if (base && deepEqual(base, local)) return clone(remote)
  if (base && deepEqual(base, remote)) return clone(local)

  const mergeEntry = <T>(b: T | null, l: T, r: T): T => {
    if (deepEqual(l, r)) return clone(l)
    if (b && deepEqual(b, l)) return clone(r)
    if (b && deepEqual(b, r)) return clone(l)
    if (isObj(l) && isObj(r)) return mergeObject3Way(isObj(b) ? b : null, l, r, meta) as unknown as T
    return pickWinner(l, r, meta)
  }

  const mergeTags = (bv: unknown, lv: unknown, rv: unknown) => {
    const b = isObj(bv) ? bv : {}
    const l = isObj(lv) ? lv : {}
    const r = isObj(rv) ? rv : {}
    const keys = new Set([...Object.keys(b), ...Object.keys(l), ...Object.keys(r)])
    const out: Record<string, unknown[]> = {}
    for (const k of keys) {
      const mergedList = mergeKeyedList3Way<unknown>(
        Array.isArray(b[k]) ? (b[k] as unknown[]) : undefined,
        Array.isArray(l[k]) ? (l[k] as unknown[]) : undefined,
        Array.isArray(r[k]) ? (r[k] as unknown[]) : undefined,
        x => entryId(k, x as string | TagEntry),
        (bt, lt, rt) => {
          const m = mergeEntry(bt, lt, rt) as string | TagEntry
          // tags merged into this one on either device stay part of it
          const ids = [...new Set([lt, rt].flatMap(x => asEntry(x as string | TagEntry).ids || []))]
          return ids.length ? { ...asEntry(m), ids } : m
        },
        meta,
      ) as (string | TagEntry)[]
      const merged = new Set(mergedList.flatMap(x => asEntry(x).ids || []))
      const kept = mergedList.filter(x => !merged.has(entryId(k, x)))
      if (kept.length || Array.isArray(l[k]) || Array.isArray(r[k])) out[k] = kept
    }
    return Object.keys(out).length ? out : undefined
  }

  return mergeObject3Way(
    base as unknown as Obj | null,
    local as unknown as Obj,
    remote as unknown as Obj,
    meta,
    {
      mods: (b, l, r) =>
        mergeKeyedList3Way(
          Array.isArray(b) ? b : undefined,
          Array.isArray(l) ? l : undefined,
          Array.isArray(r) ? r : undefined,
          (x: { id: string }) => x.id,
          mergeEntry,
          meta,
        ),
      plans: (b, l, r) =>
        mergeKeyedList3Way(
          Array.isArray(b) ? b : undefined,
          Array.isArray(l) ? l : undefined,
          Array.isArray(r) ? r : undefined,
          (x: { id: string }) => x.id,
          mergeEntry,
          meta,
        ),
      groups: (b, l, r) =>
        mergeKeyedList3Way(
          Array.isArray(b) ? b : undefined,
          Array.isArray(l) ? l : undefined,
          Array.isArray(r) ? r : undefined,
          (x: { id: string }) => x.id,
          mergeEntry,
          meta,
        ),
      lib: (b, l, r) =>
        mergeKeyedList3Way(
          Array.isArray(b) ? b : undefined,
          Array.isArray(l) ? l : undefined,
          Array.isArray(r) ? r : undefined,
          (x: { id?: string; t: string }) => x.id || x.t,
          mergeEntry,
          meta,
        ),
      cafes: (b, l, r) =>
        mergeKeyedList3Way(
          Array.isArray(b) ? b : undefined,
          Array.isArray(l) ? l : undefined,
          Array.isArray(r) ? r : undefined,
          (x: { n: string }) => x.n,
          mergeEntry,
          meta,
        ),
      favs: (b, l, r) =>
        mergeKeyedList3Way(
          Array.isArray(b) ? b : undefined,
          Array.isArray(l) ? l : undefined,
          Array.isArray(r) ? r : undefined,
          (x: string) => x,
          mergeEntry,
          meta,
        ),
      tags: mergeTags,
    },
  ) as unknown as Settings
}

/** Three-way merge for a nullable live state (dp-timer, dp-rest, dp-pomo). */
export function mergeLive3Way<T>(
  base: T | null,
  local: T | null,
  remote: T | null,
  meta: MergeMeta,
  localIsFresh: boolean,
): T | null {
  if (deepEqual(local, remote)) return clone(local)
  if (!base && localIsFresh && remote !== null) return clone(remote)
  if (deepEqual(base, local)) return clone(remote)
  if (deepEqual(base, remote)) return clone(local)
  return pickWinner(local, remote, meta)
}

/** Merge two append-only event lists by event id, keeping all unknown fields and types. */
export function mergeEventLists(local: DayEvent[], remote: DayEvent[]): DayEvent[] {
  const byId = new Map<string, DayEvent>()
  for (const e of local) if (e && typeof e.id === 'string' && e.id) byId.set(e.id, clone(e))
  for (const e of remote)
    if (e && typeof e.id === 'string' && e.id && !byId.has(e.id)) byId.set(e.id, clone(e))
  return [...byId.values()].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}
