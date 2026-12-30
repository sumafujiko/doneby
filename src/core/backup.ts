// A full backup (kind "all"): what it holds, how it differs from this device, and putting the two together.
// Nothing on the device is ever thrown away: saved plans, groups and activities only here stay in either case.
import { cleanDay, same } from './apply'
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
    for (const k of ['cafes', 'lib', 'plans', 'groups'] as const)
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
  }
}
const cleanMods = (mods: unknown): Module[] => checkFile({ doneby: 2, modules: mods }).file?.modules || []

/** A day nobody has put anything on. */
export const isBlankDay = (d: Day | undefined | null) =>
  !d || (!d.items.some(i => !i.draft) && !d.coffee?.length && !d.wrap && !d.startedAt && !d.wokeAt)

export function compareBackup(b: Backup, days: Day[], set: Settings): BackupDiff {
  const here = new Map(days.map(d => [d.date, d])),
    out: BackupDiff = { added: [], differ: [], same: 0, settingsDiffer: false }
  for (const d of b.days) {
    const h = here.get(d.date)
    if (isBlankDay(h)) out.added.push(d)
    else if (same(d, cleanDay(h))) out.same++
    else out.differ.push(d)
  }
  out.settingsDiffer = !!b.settings && !same(mergeSettings(set, b.settings, true), set)
  return out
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
  const id = (x: { id: string }) => x.id
  out.mods = union(a.mods, b.mods, id)
  out.plans = union(a.plans, b.plans, id)
  out.groups = union(a.groups, b.groups, id)
  out.lib = union(a.lib, b.lib, x => x.id || x.t) || []
  out.cafes = union(a.cafes, b.cafes, x => x.n) || []
  if (a.tags || b.tags) {
    out.tags = { ...b.tags, ...a.tags }
    for (const k of Object.keys(out.tags))
      out.tags[k] = union(a.tags?.[k], b.tags?.[k], x => (typeof x === 'string' ? x : x.t).toLowerCase())!
  }
  for (const k of ['mods', 'plans', 'groups'] as const) if (!out[k]) delete out[k]
  return JSON.parse(JSON.stringify(out)) as Settings
}
