// A full backup (kind "all"): what it holds, how it differs from this device, and putting the two together.
// Nothing on the device is ever thrown away: saved plans, groups and activities only here stay in either case.
import { cleanDay, same } from './apply'
import { cupKey, tapKey } from './deleted'
import type { DonebyFile, Module } from './format'
import { checkFile } from './format'
import type { Day, Settings } from './types'

/** Saved data outside days and settings that a backup carries. Nothing else is ever written from a file. */
export const EXTRA_KEYS = ['dp-draft', 'dp-timer', 'dp-rest', 'dp-xp-unlock']

export interface Backup {
  days: Day[]
  settings: Partial<Settings> | null
  extra: Record<string, unknown>
  /** the history record (events.ts), joined by id */
  events: unknown[]
  /** only some tasks of its days (one activity, the coffee): they join the day that is here */
  part?: boolean
}
export interface BackupDiff {
  /** days only in the backup */
  added: Day[]
  /** days that are different here */
  differ: Day[]
  same: number
  settingsDiffer: boolean
}

type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x)

export function readBackup(f: DonebyFile): Backup {
  const days = new Map<string, Day>()
  for (const raw of Array.isArray(f.days) ? f.days : []) {
    const d = cleanDay(raw)
    if (d) days.set(d.date, d)
  }
  let settings: Partial<Settings> | null = null
  if (isObj(f.settings)) {
    settings = JSON.parse(JSON.stringify(f.settings)) as Partial<Settings>
    const mods = settings.mods ?? f.modules
    if (mods) settings.mods = cleanMods(mods)
    for (const k of ['cafes', 'lib', 'plans', 'groups', 'favs', 'recent'] as const)
      if (k in settings && !Array.isArray(settings[k])) delete settings[k]
    for (const k of ['widgets', 'tags', 'desc'] as const)
      if (k in settings && !isObj(settings[k])) delete settings[k]
  } else if (f.modules) settings = { mods: f.modules.filter(m => !m.builtin) }
  const extra: Obj = {}
  if (isObj(f.extra)) for (const k of EXTRA_KEYS) if (f.extra[k] != null) extra[k] = f.extra[k]
  return {
    days: [...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1)),
    settings,
    extra,
    events: Array.isArray(f.events) ? f.events : [],
    ...(f.part === true ? { part: true } : {}),
  }
}
const cleanMods = (mods: unknown): Module[] => checkFile({ doneby: 2, modules: mods }).file?.modules || []

/** A day nobody has put anything on. */
export const isBlankDay = (d: Day | undefined | null) =>
  !d ||
  (!d.items.some(i => !i.draft) &&
    !d.coffee?.length &&
    !d.taps?.length &&
    !d.wrap &&
    !d.startedAt &&
    !d.wokeAt)

/** A day without the marks of an earlier deletion: they don't make it a different day. */
const bare = (d: Day): Day => {
  const off = <T extends { since?: number }>({ since: _s, ...x }: T) => x as unknown as T
  return off({
    ...d,
    items: d.items.map(off),
    coffee: (d.coffee || []).map(off),
    ...(d.taps ? { taps: d.taps.map(off) } : {}),
  })
}

export function compareBackup(b: Backup, days: Day[], set: Settings): BackupDiff {
  const here = new Map(days.map(d => [d.date, d])),
    out: BackupDiff = { added: [], differ: [], same: 0, settingsDiffer: false }
  for (const d of b.days) {
    const h = here.get(d.date)
    if (isBlankDay(h)) out.added.push(d)
    else if (b.part) {
      const ids = new Set(h!.items.map(i => i.id)),
        cups = new Set((h!.coffee || []).map(cupKey)),
        taps = new Set((h!.taps || []).map(tapKey))
      if (
        d.items.every(i => ids.has(i.id)) &&
        d.coffee.every(c => cups.has(cupKey(c))) &&
        (d.taps || []).every(x => taps.has(tapKey(x)))
      )
        out.same++
      else out.added.push(joinDay(h!, d))
    } else if (same(bare(d), bare(cleanDay(h)!))) out.same++
    else out.differ.push(d)
  }
  out.settingsDiffer = !!b.settings && !same(mergeSettings(set, b.settings, true), set)
  return out
}

/** `now` plus what only `was` has, at the place it had there. */
export function joinDay(now: Day, was: Day): Day {
  const items = now.items.slice(),
    cups = (now.coffee || []).slice(),
    had = new Set(cups.map(cupKey))
  was.items.forEach((it, i) => {
    const at = items.findIndex(x => x.id === it.id)
    if (at < 0) items.splice(Math.min(i, items.length), 0, it)
    else if (it.tag && !items[at].tag)
      items[at] = { ...items[at], tag: it.tag, tagUrl: it.tagUrl, tagId: it.tagId }
  })
  for (const c of was.coffee || []) if (!had.has(cupKey(c))) cups.push(c)
  const taps = union(now.taps, was.taps, tapKey)?.sort((a, b) => a.t - b.t)
  return { ...was, ...now, items, coffee: cups.sort((a, b) => a.t - b.t), ...(taps ? { taps } : {}) }
}
/** Two lists as one: `first` wins where both have the same entry. */
function union<T>(first: T[] | undefined, second: T[] | undefined, key: (x: T) => string): T[] | undefined {
  if (!first && !second) return undefined
  const has = new Set((first || []).map(key))
  return (first || []).concat((second || []).filter(x => !has.has(key(x))))
}

/** Settings from a backup into this device's. `theirs`: where both have a value, the backup's is used. */
export function mergeSettings(mine: Settings, backup: Partial<Settings>, theirs: boolean): Settings {
  const a = theirs ? backup : mine,
    b = theirs ? mine : backup
  const out = Object.assign({}, b, a) as Settings
  if (mine.since) out.since = mine.since
  const id = (x: { id: string }) => x.id
  out.mods = union(a.mods, b.mods, id)
  out.plans = union(a.plans, b.plans, id)
  out.groups = union(a.groups, b.groups, id)
  out.lib = union(a.lib, b.lib, x => x.id || x.t) || []
  out.cafes = union(a.cafes, b.cafes, x => x.n) || []
  out.favs = union(a.favs, b.favs, x => x)
  out.recent = union(a.recent, b.recent, x => x)?.slice(0, 8)
  if (a.tags || b.tags) {
    out.tags = { ...b.tags, ...a.tags }
    for (const k of Object.keys(out.tags))
      out.tags[k] = union(a.tags?.[k], b.tags?.[k], x => (typeof x === 'string' ? x : x.t).toLowerCase())!
  }
  for (const k of ['mods', 'plans', 'groups', 'favs', 'recent'] as const) if (!out[k]) delete out[k]
  return JSON.parse(JSON.stringify(out)) as Settings
}
