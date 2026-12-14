// Converting between doneby files and the app's own data: import a plan into today, export today or everything.
import type { DonebyFile, LogEntry, Module, Plan, PlanItem } from './format'
import { FORMAT } from './format'
import type { CardTpl, Day, Item } from './types'
import { DEF } from './content'
import { reconcileGroups } from './groups'
import { isRarityId } from './themes'
import { S } from './state'
import { D, isRep, isViewingToday, mkFrom, rest, title, viewDate } from './plan'
import { totalMinutes } from './reps'
import { atDate, hm } from './time'
import { clearTimer } from './store'
import {
  findModule,
  isBuiltinExtra,
  moduleIdOf,
  saveUserModules,
  sizeName,
  sizeOf,
  userModules,
  builtinModules,
} from './modules'

export type ImportedPlanTpl = CardTpl & { groupId?: string }

/** Card templates from a plan. Modules come from the file first, then the user's, then built-in. */
export function planTemplates(plan: Plan, fileMods: Module[] = []): ImportedPlanTpl[] {
  return plan.items.map((pi: PlanItem) => {
    const mod = fileMods.find(m => m.id === pi.module) || findModule(pi.module)
    // built-in library cards keep their key; built-in extras stay custom cards ('c'); user modules use their id
    const k =
      pi.module && DEF[pi.module]
        ? pi.module
        : mod && !isBuiltinExtra(mod.id) && !DEF[mod.id]
          ? mod.id
          : undefined
    const reps = pi.reps ?? mod?.reps
    const t: ImportedPlanTpl = {
      k,
      t: pi.name || mod?.name || (pi.module ? pi.module.replace(/-/g, ' ') : 'Activity'),
      m: pi.minutes ?? mod?.minutes ?? 30,
      w: sizeOf(pi.size ?? mod?.size) || (k && DEF[k] ? DEF[k].w : 'mid'),
      ic: pi.icon ?? mod?.icon ?? '',
      d: pi.description ?? mod?.description ?? '',
    }
    if (reps && reps > 0) t.reps = reps
    if (pi.side) t.side = pi.side === 'left' ? 'L' : 'R'
    if (pi.values) t.values = pi.values
    if (pi.breakBefore != null) t.gb = pi.breakBefore
    if (pi.rest != null) t.rest = pi.rest
    if (pi.checks && pi.checks.length) t.checks = pi.checks.slice()
    if (pi.group && pi.group.trim()) t.group = pi.group.trim()
    if (pi.groupId && pi.groupId.trim()) t.groupId = pi.groupId.trim()
    if (pi.rarity) t.rar = pi.rarity
    if (!k) t.extra = true
    return t
  })
}

/** Rough finish time if the plan started now (for the import preview). */
export function previewEnd(items: Item[], gapMin: number) {
  let t = Date.now()
  items.forEach((it, i) => {
    if (i) t += (it.gb ?? gapMin) * 60000
    t += totalMinutes(it, rest(it)) * 60000
  })
  return t
}

/** Put a checked file's plan into the viewed day. `replace` keeps coffee and notes; `append` adds to the end. */
export function importFile(f: DonebyFile, mode: 'replace' | 'append') {
  if (f.modules && f.modules.length) saveUserModules(f.modules)
  if (!f.plan) return 0
  const tpl = planTemplates(f.plan, f.modules)
  const vd = viewDate()
  const instantiate = (t: ImportedPlanTpl, used: Set<string>): Item => {
    const it = mkFrom(t, used)
    if (t.groupId) it.groupId = t.groupId
    return it
  }
  if (mode === 'replace') {
    const d = D(),
      keep = { coffee: d.coffee, wrap: d.wrap, brief: d.brief }
    S.day = Object.assign({ date: vd }, keep) as Day
    if (f.plan.gap != null) S.day.gap = f.plan.gap
    const used = new Set<string>()
    S.day.items = tpl.map(t => instantiate(t, used))
    reconcileGroups(S.day.items)
    S.days.set(vd, S.day)
    if (isViewingToday()) {
      S.timer = null
      clearTimer()
    }
    S.rowCache.clear()
  } else {
    const d = D(),
      used = new Set(d.items.map(i => i.id))
    tpl.forEach(t => d.items.push(instantiate(t, used)))
    reconcileGroups(d.items)
  }
  const d = D()
  if (f.plan.bed) {
    let t = atDate(f.plan.bed, vd)
    const ref = d.wokeAt || d.startedAt || (isViewingToday() ? Date.now() : atDate('09:00', vd))
    if (t < ref - 36e5) t += 864e5
    d.bed = t
  }
  return tpl.length
}

/** Today (or any day) as a plan that can be imported again. */
export function dayToPlan(d: Day): Plan {
  const p: Plan = {
    date: d.date,
    items: d.items.filter(i => i.status !== 'dropped' && !i.draft).map(itemToPlan),
  }
  if (d.gap != null) p.gap = d.gap
  if (d.bed) p.bed = hm(d.bed)
  return p
}
function itemToPlan(it: Item): PlanItem {
  const o = it.shrunk && it.orig ? (Object.assign({}, it, it.orig) as Item) : it
  const p: PlanItem = {
    module: moduleIdOf(it),
    name: title(o),
    icon: o.ic || undefined,
    size: sizeName(o.w),
    minutes: o.m,
  }
  if (isRep(o)) p.reps = o.reps
  if (it.side) p.side = it.side === 'L' ? 'left' : 'right'
  if (it.gb != null) p.breakBefore = it.gb
  if (it.rest != null) p.rest = it.rest
  if (it.values && Object.keys(it.values).length) p.values = it.values
  if (it.checks && it.checks.length) p.checks = it.checks.map(c => c.t)
  if (it.group && it.group.trim()) p.group = it.group.trim()
  if (it.groupId && it.groupId.trim()) p.groupId = it.groupId.trim()
  if (isRarityId(it.rar)) p.rarity = it.rar
  if (!p.icon) delete p.icon
  return p
}

/** What happened on a day, one entry per card. */
export function dayToLog(d: Day): LogEntry[] {
  const iso = (t?: number | null) => (t ? new Date(t).toISOString() : undefined)
  return d.items.map(it => {
    const rep = isRep(it)
    const e: LogEntry = {
      date: d.date,
      module: moduleIdOf(it),
      name: title(it),
      status: it.status === 'done' ? 'done' : it.status === 'dropped' ? 'dropped' : 'not reached',
      plannedMinutes: rep ? (it.reps || 0) * it.m : it.m,
    }
    if (rep) {
      e.reps = it.reps
      e.repsDone = it.repsDone || 0
    }
    if (it.status === 'done' && it.startAt && it.doneAt && !it.early)
      e.actualMinutes = Math.round((it.doneAt - it.startAt) / 60000)
    if (it.startAt) e.start = iso(it.startAt)
    if (it.doneAt) e.end = iso(it.doneAt)
    if (it.values && Object.keys(it.values).length) e.values = it.values
    if (it.shrunk) e.smaller = true
    if (it.reason) e.reason = it.reason
    return e
  })
}

/** The modules a day uses (full definitions, so an AI reading the file knows what each card is). */
function modulesUsed(d: Day): Module[] {
  const ids = [...new Set(d.items.map(moduleIdOf))]
  return ids.map(id => findModule(id)).filter((m): m is Module => !!m)
}

/** Today as one file: its modules, its plan and its log. */
export function dayFile(d: Day = D()): DonebyFile {
  return {
    doneby: FORMAT,
    kind: 'day',
    created: new Date().toISOString(),
    modules: modulesUsed(d),
    plan: dayToPlan(d),
    log: dayToLog(d),
  }
}

/** Everything: settings, user modules, every day as saved, and the log of every day. */
export function allFile(days: Day[]): DonebyFile {
  return {
    doneby: FORMAT,
    kind: 'all',
    app: 'doneby',
    created: new Date().toISOString(),
    settings: S.set,
    modules: userModules(),
    days,
    log: days.flatMap(dayToLog),
  }
}

/** The built-in and user modules, for an AI to plan with. */
export const modulesFile = (): DonebyFile => ({
  doneby: FORMAT,
  kind: 'modules',
  created: new Date().toISOString(),
  modules: builtinModules()
    .filter(m => !userModules().some(u => u.id === m.id))
    .concat(userModules()),
})
