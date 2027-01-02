// Moving days in and out of the app in the doneby format: which day an import goes to, what it would change, putting
// it there (and taking it back), and the files the app exports. The conversions are in apply.ts and backup.ts.
import { isGuess, unsureTimes } from './honest'
import { comeAhead, hasCome, pastBed, type Passed } from './ahead'
import { topLevel } from './inside'
import { isOpenCounter } from './taskType'
import { applyPlan, dayToPlan, tappedPlan, unknownModule, type Change } from './apply'
import { dayKey, readJSON, readKey, removeKey, writeJSON, writeKey } from './backend'
import {
  EXTRA_KEYS,
  compareBackup,
  isBlankDay,
  mergeSettings,
  readBackup,
  type Backup,
  type BackupDiff,
} from './backup'
import { KIT } from './content'
import { PLACE, WHO, isNameKey, unique } from './details'
import { rememberNames } from './useDetails'
import { dayPlanExport } from './dayPlan'
import { FORMAT, NOTES, type DonebyFile, type LogEntry, type Module, type Note, type Plan } from './format'
import { builtinModules, findModule, moduleIdOf, saveUserModules, userModules } from './modules'
import {
  decidingNow,
  LIVE_DATE,
  bedOf,
  cur,
  dayAnchor,
  dayEnds,
  doneByOf,
  draftDate,
  dur,
  fillOpts,
  flowsFromNow,
  isRep,
  keepClock,
  liveDay,
  editCopy,
  editOwnsToday,
  putDay,
  rest,
  rounds,
  title,
  viewDate,
} from './plan'
import { isRepCard, minutesLeft, totalMinutes } from './reps'
import { isFreeTime, placeFree } from './freetime'
import { mergeEdit } from './editDraft'
import { cleaner, keepAnyway } from './deleted'
import { readMarks } from './erase'
import { eventsNow, mergeEvents, type DayEvent } from './events'
import { pickPart, type Part } from './pick'
import { withSource } from './record'
import { S } from './state'
import { newGap, setRests } from './rests'
import {
  listDays,
  loadDay,
  save,
  saveSet,
  switchViewDate,
  writeDay,
  writeSettings,
  writeTimer,
} from './store'
import { chronoOrder, flowStart, flowStarts } from './timeline'
import { joinOutings } from './join'
import { breaksLeft, fillLen } from './kind'
import { daySessions } from './learn'
import { guessFree } from './leisure'
import { goalState, pastGoal, planStates, stateKey, stateToPlan, statesOn } from './states'
import { asEntry } from './tags'
import { timeOn } from './time'
import type { Day, Item } from './types'
import { uid } from './util'

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T

// ---- which day ----
/** A day to import into: its date, or the plan without a date. */
export type Target = string | 'draft'

const dateOf = (t: Target) => (t === 'draft' ? draftDate() : t)

/** The day as it is now, without switching to it. */
export function targetDay(t: Target): Day {
  const date = dateOf(t)
  const d =
    t === 'draft'
      ? S.draft
      : t === LIVE_DATE
        ? editOwnsToday()
          ? editCopy()
          : liveDay()
        : S.days.get(t) || loadDay(t)
  return { ...(d ? copy(d) : { items: [], coffee: [], brief: {}, gap: newGap(S.set.gap) }), date } as Day
}

/** The day an import most likely is for: the one the file names, else the one being planned, else today. */
export function likelyTarget(f: DonebyFile): Target {
  const date = f.plan?.date
  if (date && (date >= LIVE_DATE || f.kind === 'day')) return date
  if (S.drafting) return 'draft'
  return viewDate() > LIVE_DATE ? viewDate() : LIVE_DATE
}

// ---- what an import would do ----
export interface Preview {
  day: Day
  changes: Change[]
  /** start time of each task still to do, and when the day ends */
  starts: Record<string, number>
  end: number
  /** when the must-dos are done (the same, on a day without free time) */
  done: number
  /** minutes the filling tasks get; none for one with an open end */
  fills: Record<string, number>
  /** what to look out for */
  warnings: Note[]
  /** the tasks that end after bedtime */
  late: string[]
  /** the tasks whose time is over: they can be left out with one tap */
  over: string[]
  joined: JoinedTask[]
  /** what is on the day and wasn't in the answer; it stays (only when a day is filled in) */
  missing: Item[]
}

/** When the tasks of a day start and end, as the tree would show it. */
export function outlook(day: Day, date: string, now = Date.now()) {
  const live = date === LIVE_DATE,
    running = live && day.startedAt ? cur() : null
  const todo = topLevel(day.items).filter(i => i.status === 'todo' && !i.draft)
  const open = todo
    .filter(i => !isFreeTime(i))
    .map(i => {
      const inRep = live && !!S.timer && S.timer.id === i.id + '#' + (isRepCard(i) ? i.repsDone || 0 : 0)
      const min =
        i.kind === 'fill' ? i.m : live ? dur(i) : minutesLeft(i, rest(i), inRep) + breaksLeft(rounds(i), 0)
      return {
        id: i.id,
        min,
        gb: i.gb,
        at: i.at,
        around: i.around,
        until: i.until,
        kind: i.kind,
        block: i.block,
      }
    })
  const anchor = dayAnchor({ ...day, date }, now),
    gap = day.gap ?? 5,
    fromNow = flowsFromNow({ ...day, date }),
    order = chronoOrder(
      open.map(o => (o.kind === 'fill' ? { ...o, min: 0 } : o)),
      anchor,
      gap,
      !!running,
      fromNow,
    )
  const list = order.map(id => open.find(o => o.id === id)!)
  const lens: Record<string, number> = {},
    fills: Record<string, number> = {}
  let { map, end } = flowStarts(list, anchor, gap, fromNow)
  if (list.some(o => o.kind === 'fill' || o.until)) {
    // one after the other: how long a filling task gets depends on when it starts
    const opts = fillOpts({ ...day, date })
    let prev: number | null = null
    map = {}
    list.forEach((o, i) => {
      const s = flowStart(o, prev, anchor, gap, fromNow, o.min)
      if (o.kind === 'fill') {
        const f = fillLen(list, i, s, opts)
        lens[o.id] = f.min
        if (f.end !== 'open') fills[o.id] = f.min
      }
      // "until about 14:00": what is left until then (as in plan.ts project)
      const room = o.until ? Math.floor((o.until - s) / 60000) : 0
      if (room > 0) fills[o.id] = lens[o.id] = Math.min(lens[o.id] ?? room, room)
      map[o.id] = s
      prev = s + (lens[o.id] ?? o.min) * 60000
    })
    end = prev ?? end
  }
  if (open.length < todo.length) {
    // free time lies over what the tasks leave open
    const at = placeFree(
      todo.map(i => ({
        id: i.id,
        min: open.find(o => o.id === i.id)?.min ?? i.m,
        at: i.at,
        free: isFreeTime(i),
        fill: i.kind === 'fill',
      })),
      map,
      anchor,
      bedOf({ ...day, date }),
    )
    for (const [id, f] of Object.entries(at)) {
      map[id] = f.start
      fills[id] = f.min
    }
  }
  // the must-dos decide when the day is done; free time doesn't. The same calculation as the big number
  const items = order.map(id => day.items.find(i => i.id === id)!),
    minOf = (i: Item) => lens[i.id] ?? open.find(o => o.id === i.id)!.min
  const count = items.filter(i => !isOpenCounter(i))
  const { tasks: done } = doneByOf(
    decidingNow(count, day).open,
    count,
    day.blocks,
    i => ({ start: map[i.id], end: map[i.id] + minOf(i) * 60000 }),
    end,
  )
  const ends = Object.fromEntries(items.map(i => [i.id, map[i.id] + minOf(i) * 60000]))
  return { starts: map, end, order, done, fills, ends }
}

/** "Removed: Ill" on a change card, where Ill is a state and no task: it is the state that goes. */
export function stateChanges(plan: Plan, date: string): Plan {
  if (!plan.change) return plan
  const have = statesOn(date),
    gone = plan.items.filter(
      i =>
        i.change === 'removed' &&
        have.some(s => stateKey(s.name) === stateKey(i.name || '')) &&
        !targetDay(date).items.some(x => title(x).toLowerCase() === i.name!.toLowerCase()),
    )
  return gone.length
    ? {
        ...plan,
        items: plan.items.filter(i => !gone.includes(i)),
        states: [...(plan.states || []), ...gone.map(i => ({ name: i.name!, change: 'removed' as const }))],
      }
    : plan
}

/** An outing and what was done there, made one task (core/join.ts), and how to have them apart again. */
export interface JoinedTask {
  id: string
  place: string
  /** the id the outing gets on its own: once it is on the day, they are apart */
  alone: string
  apart: (day: Day) => void
}

export interface PreviewOpts {
  /** leave an outing and what was done there as two tasks */
  apart?: boolean
  target: Target
  mode: 'update' | 'append' | 'fill'
  startNow?: boolean
}

export function previewImport(f: DonebyFile, o: PreviewOpts, now = Date.now()): Preview {
  const date = dateOf(o.target),
    read = stateChanges(f.plan!, date),
    { items, joined: joins } =
      o.apart || read.app ? { items: read.items, joined: [] } : joinOutings(read.items),
    plan = joins.length ? { ...read, items } : read,
    running = date === LIVE_DATE && S.timer ? S.timer.id.split('#')[0] : undefined
  const src = {
    date,
    mods: f.modules,
    version: f.doneby,
    happened: (!plan.date || plan.date === date) && date <= LIVE_DATE && o.target !== 'draft',
    now,
  }
  const { day, changes, notes, missing } = applyPlan(targetDay(o.target), plan, {
    ...src,
    mode: o.mode,
    running,
    startNow: o.startNow,
  })
  setRests(day, S.set.gap)
  // where done by stands was said by hand in a day that is filled in
  if (!plan.app && o.mode !== 'fill') guessFree(day, plan.items, changes)
  const joined = joins.flatMap((j): JoinedTask[] => {
    const it = changes.find(c => c.from === j.into && (c.kind === 'new' || c.kind === 'changed'))?.item
    if (!it) return []
    const alone = uid()
    return [
      {
        id: it.id,
        place: j.place,
        alone,
        apart: on => {
          const two = previewImport(f, { ...o, apart: true }, now).changes,
            [trip, act] = j.was.map(n => two.find(c => c.from === n)?.item).map(x => x && copy(x)),
            at = on.items.findIndex(i => i.id === it.id)
          if (at < 0 || !trip || !act) return
          if (act.parent === trip.id) act.parent = alone
          on.items.splice(at, 1, { ...trip, id: alone }, { ...act, id: it.id })
        },
      },
    ]
  })
  if (o.target !== 'draft' && o.mode !== 'fill' && !day.startedAt && !plan.app) day.mode = 'edit' // look at the plan before it is locked
  const warnings: Note[] = notes || [],
    gone: string[] = []
  // today a plan starts now: what isn't finished never stands at a time that has gone by
  if (o.target !== 'draft' && !plan.app && date >= LIVE_DATE && hasCome(date, now)) {
    const mine = changes.filter(c => c.from !== undefined && c.kind !== 'kept'),
      before = new Map(targetDay(o.target).items.map(i => [i.id, i])),
      planned = day.planStart,
      over: Passed[] = []
    for (const p of comeAhead(day, {
      now,
      ends: dayEnds(date),
      running,
      only: new Set(mine.map(c => c.item.id)),
    })) {
      const c = mine.find(x => x.item.id === p.item.id)
      if (c?.kind === 'same') Object.assign(c, { kind: 'changed', was: before.get(p.item.id) })
      if (p.kind === 'left')
        warnings.push({
          kind: 'warn',
          text: UNDER_WAY,
          vars: { task: title(p.item), t: hhmm(p.at), n: p.min! },
        })
      else over.push(p)
    }
    gone.push(...over.map(p => p.item.id))
    if (over.length === 1)
      warnings.push({ kind: 'warn', text: OVER, vars: { task: title(over[0].item), t: hhmm(over[0].at) } })
    else if (over.length)
      warnings.push({ kind: 'warn', text: OVERS, vars: { name: over.map(p => title(p.item)).join(', ') } })
    if (planned && !day.planStart && plan.start)
      warnings.push({ kind: 'warn', text: STARTS_NOW, vars: { t: hhmm(planned) } })
  }
  const { starts, end, done, fills, ends, order } = outlook(day, date, now)
  // in the order they will run, so that the tree of the preview says the same as its list
  const sorted = order.map(id => day.items.find(i => i.id === id)!)
  day.items = day.items.map(i => (order.includes(i.id) ? sorted.shift()! : i))

  if (src.happened && date === LIVE_DATE)
    for (const pi of plan.items)
      if (
        pi.status === 'done' &&
        !pi.app &&
        pi.doneAt &&
        pi.doneAt !== 'now' &&
        timeOn(pi.doneAt, date) > now + 60000
      )
        warnings.push({ kind: 'warn', text: NOT_YET, vars: { task: pi.name || pi.module!, t: pi.doneAt } })
  for (const pi of plan.items)
    if (
      unknownModule(pi, src) &&
      changes.some(c => c.kind === 'new' && title(c.item) === (pi.name || pi.module!.replace(/[-_]/g, ' ')))
    )
      warnings.push({
        kind: 'warn',
        text: NOTES.unknown,
        vars: { task: pi.name || pi.module!, from: pi.module! },
      })
  for (const it of day.items)
    if (it.at && starts[it.id] - it.at >= 60000 && changes.some(c => c.item.id === it.id))
      warnings.push({
        kind: 'warn',
        text: LATE,
        vars: { task: title(it), t: hhmm(it.at), to: hhmm(starts[it.id]) },
      })
  const bed = bedOf(day)
  if (bed && bed < now && Object.keys(starts).length)
    warnings.push({ kind: 'warn', text: IS_LATE, vars: { bed: hhmm(bed) } })
  // kept and named, never dropped
  const late = bed && bed >= now ? pastBed(day.items, ends, bed) : []
  if (late.length)
    warnings.push({
      kind: 'warn',
      text: late.length === 1 ? NO_FIT : NO_FITS,
      vars: { name: late.map(title).join(', '), n: late.length },
    })
  // "before that": the must-dos have the start of the state as their goal
  const have = o.target === 'draft' ? [] : statesOn(date),
    { put, take } = planStates(plan.states, date, have),
    goal = goalState([
      ...have.filter(s => ![...put, ...take].some(x => x.id === s.id)),
      ...put.map(s => ({ ...s, id: s.id || '' })),
    ]),
    past = Object.keys(starts).length ? pastGoal(goal, done) : 0
  if (past)
    warnings.push({
      kind: 'warn',
      text: PAST_STATE,
      vars: { t: hhmm(done), n: past, name: goal!.name, s: hhmm(goal!.start) },
    })
  return {
    day,
    changes,
    starts,
    end,
    done,
    fills,
    warnings,
    late: late.map(i => i.id),
    over: gone,
    joined,
    missing: missing || [],
  }
}
export const LATE = '{task} can’t start at {t}: the task before it ends then, so it starts at {to}'
export const NOT_YET = '{task}: {t} is still to come, so it counts as done now'
export const OVER = '{task}: {t} is over, so it comes when it is its turn'
export const OVERS = '{name}: their times are over, so they come when it is their turn'
export const UNDER_WAY = '{task} began at {t}: it comes first, with the {n} minutes that are left'
export const STARTS_NOW = 'The plan starts now: {t} is over'
export const IS_LATE = 'It is after your bedtime ({bed}) already'
export const PAST_STATE = 'The must-dos run until {t}, {n} min past {name} at {s}'
export const NO_FIT = '{name} no longer fits before bed.'
export const NO_FITS = '{n} tasks no longer fit before bed: {name}'
const hhmm = (t: number) => {
  const d = new Date(t)
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
}

// ---- activities in a file ----
const PLAIN: (keyof Module)[] = ['size', 'minutes', 'reps', 'icon']
/** Files from before version 2 listed built-in activities like any other. */
const isBuiltin = (m: Module) => {
  const b = builtinModules().find(x => x.id === m.id)
  return !!b && (m.builtin || (PLAIN.every(k => (m[k] || undefined) === (b[k] || undefined)) && !m.rarity))
}
/** The activities a file brings: new ones, and ones that are different here. */
export function fileActivities(f: DonebyFile) {
  const fresh: Module[] = [],
    differ: Module[] = []
  for (const m of f.modules || []) {
    if (isBuiltin(m)) continue
    const mine = findModule(m.id)
    if (!mine) fresh.push(m)
    else if (JSON.stringify(sorted(mine)) !== JSON.stringify(sorted(m))) differ.push(m)
  }
  return { fresh, differ }
}
const sorted = (m: Module) => Object.fromEntries(Object.entries(copy(m)).sort(([a], [b]) => (a < b ? -1 : 1)))

// ---- doing it ----
/** Put the previewed day in place and show it. Returns a function that puts everything back. */
export function applyImport(
  target: Target,
  p: Pick<Preview, 'day'> | null,
  mods: Module[],
  go: (date: string) => void = switchViewDate,
  why = 'import',
): () => void {
  // from Edit a plan for today goes into its copy: today itself, its timer and its break stay as they are
  const inEdit = target === LIVE_DATE && editOwnsToday(),
    oldMods = copy(userModules()),
    was = p && {
      day: targetDay(target),
      raw: target === 'draft' ? null : readKey(dayKey(target)),
      view: S.viewDate,
      drafting: S.drafting,
      clock: keepClock(),
    }
  let stopped = false
  if (mods.length) {
    saveUserModules(mods)
    saveSet()
  }
  if (p) {
    put(target, p.day, go, why)
    // people and places it names are there to pick next time
    rememberNames(WHO, unique(p.day.items.flatMap(i => i.with || [])).slice(0, 50))
    rememberNames(PLACE, unique(p.day.items.flatMap(i => i.place || [])).slice(0, 50))
    // the file says the task under way is finished: its timer has nothing left to time
    const on = !inEdit && target === LIVE_DATE && S.timer?.id.split('#')[0]
    if (on && p.day.items.some(i => i.id === on && i.status !== 'todo')) {
      S.timer = null
      writeTimer()
      stopped = true
    }
  }
  return () => {
    if (mods.length) {
      S.set.mods = oldMods
      saveSet()
    }
    if (!was) return
    // what was done since stays done
    put(
      target,
      inEdit || target === 'draft' ? was.day : mergeEdit(p!.day, was.day, targetDay(target)),
      go,
      why,
    )
    // a day that wasn't saved before isn't afterwards either
    if (!inEdit && target !== 'draft' && was.raw === null) {
      removeKey(dayKey(target))
      S.days.delete(target)
      if (S.day?.date === target) S.day = null
    }
    if (stopped && !S.timer) {
      S.timer = was.clock?.() ?? null
      writeTimer()
    }
    if (was.drafting) S.drafting = true
    else if (S.drafting || viewDate() !== was.view) show(was.view, go)
    S.rowCache.clear()
  }
}
/** Put a real day on screen. `go` moves the tree there; it may refuse (a day before the first saved one). */
function show(date: string, go: (date: string) => void) {
  S.drafting = false
  if (viewDate() !== date) go(date)
  if (viewDate() !== date || S.day?.date !== date) switchViewDate(date)
}
function put(target: Target, day: Day, go: (date: string) => void, why: string) {
  if (target === 'draft') {
    S.drafting = true
    S.draft = copy(day)
  } else {
    show(target, go)
    putDay(copy(day))
  }
  S.rowCache.clear()
  withSource(why, save)
}

// ---- exports ----
/** What happened on a day, one entry per card. */
export function dayToLog(d: Day): LogEntry[] {
  const iso = (t?: number | null) => (t ? new Date(t).toISOString() : undefined)
  const rows = daySessions(d.date),
    seen = new Set(
      eventsNow(d.date, d.date)
        .filter(e => e.type === 'finished' || e.type === 'started')
        .map(e => e.itemId),
    )
  return (
    d.items
      // free time that was left is not a task that was missed
      .filter(i => !i.draft && !(i.status === 'todo' && isFreeTime(i)))
      .map(it => {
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
        const mine = rows.filter(r => r.itemId === it.id)
        if (mine.length) {
          // the real time, from the history record: pauses and the time between tasks are not in it
          e.actualMinutes = Math.round(mine.reduce((s, r) => s + r.minutes, 0))
          e.trust = mine.some(r => r.trust === 'unsure')
            ? 'unsure'
            : mine.some(r => r.trust === 'outlier')
              ? 'outlier'
              : 'sure'
          e.start = iso(mine[0].start)
          e.end = iso(it.status === 'done' && it.doneAt ? it.doneAt : mine.at(-1)!.end)
        } else if (seen.has(it.id)) {
          // ticked off without play: how long it took isn't known
          if (it.doneAt && !isGuess(it, 'e')) e.end = iso(it.doneAt)
        } else {
          // a day from before the record: what was saved then, never used for averages
          if (it.status === 'done' && it.startAt && it.doneAt && !it.early && !unsureTimes(it)) {
            e.actualMinutes = Math.round((it.doneAt - it.startAt) / 60000)
            e.trust = 'unsure'
          }
          if (it.startAt && !isGuess(it, 's')) e.start = iso(it.startAt)
          if (it.doneAt && !isGuess(it, 'e')) e.end = iso(it.doneAt)
        }
        if (it.reported && e.actualMinutes === undefined) e.reportedMinutes = it.reported
        if (it.kind) e.kind = it.kind
        if (it.block) e.block = it.block
        if (it.values && Object.keys(it.values).length) e.values = it.values
        if (it.shrunk) e.smaller = true
        if (it.reason) e.reason = it.reason
        return e
      })
  )
}

/** An activity as a file has it: marked if it ships with the app, so it is never saved as the user's own. */
const asFile = (m: Module): Module => (userModules().some(u => u.id === m.id) ? m : { ...m, builtin: true })

/** The activities a day uses, so whoever reads the file knows what each task is. */
const modulesUsed = (d: Day): Module[] =>
  [...new Set(d.items.map(moduleIdOf))].flatMap(id => findModule(id) ?? []).map(asFile)

/** One day as a file: everything on it, so importing it brings back exactly this day. */
export function dayFile(d: Day): DonebyFile {
  const draft = S.drafting && d === S.draft
  const plan = dayToPlan(d, true)
  // the plan without a date sits on a made-up one
  if (draft) delete plan.date
  else {
    const states = statesOn(d.date).map(stateToPlan)
    if (states.length) plan.states = states
  }
  return {
    doneby: FORMAT,
    kind: draft ? 'plan' : 'day',
    created: new Date().toISOString(),
    modules: modulesUsed(d),
    plan,
    ...(draft
      ? {}
      : {
          log: dayToLog(d),
          summary: dayPlanExport({
            date: d.date,
            items: d.items,
            anchor: d.startedAt || dayAnchor(d),
            gap: d.gap ?? 5,
            bed: bedOf(d),
            title,
            minutes: it => totalMinutes(it, rest(it)),
          }).dayWindow,
        }),
  }
}

/** The days on this device, with today and any other day as they are in memory. */
export function allDays(): Day[] {
  const by = new Map(listDays().map(d => [d.date, d]))
  for (const [date, d] of S.days) if (!isBlankDay(d) || by.has(date)) by.set(date, copy({ ...d, date }))
  return [...by.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
}

/** Everything: settings, user modules, every day as saved, and the log of every day. */
export function allFile(days: Day[]): DonebyFile {
  const extra: Record<string, unknown> = {}
  for (const k of EXTRA_KEYS) {
    const v = readJSON<unknown>(k)
    if (v != null) extra[k] = v
  }
  return {
    doneby: FORMAT,
    kind: 'all',
    app: 'doneby',
    created: new Date().toISOString(),
    settings: S.set,
    modules: userModules(),
    days,
    events: eventsNow(),
    extra,
    log: days.flatMap(dayToLog),
  }
}

/** A part of the data as a file that can be brought back: some dates, one activity, or the coffee. */
export function partFile(p: Part): DonebyFile {
  const { days, events } = pickPart(allDays(), eventsNow(), p),
    used = new Set(days.flatMap(d => [...d.items.map(moduleIdOf), ...(d.taps || []).map(x => x.id)]))
  return {
    doneby: FORMAT,
    kind: 'all',
    app: 'doneby',
    created: new Date().toISOString(),
    ...(p.activity || p.coffee || p.trackers || p.states ? { part: true } : {}),
    modules: userModules().filter(m => used.has(m.id)),
    days,
    events,
    log: days.flatMap(dayToLog),
  }
}

/** The built-in and user modules as a file. */
export const modulesFile = (): DonebyFile => ({
  doneby: FORMAT,
  kind: 'modules',
  created: new Date().toISOString(),
  modules: planningModules().map(asFile),
})
/** The activities an AI can plan with: the user's version of a built-in one replaces it. */
export const planningModules = (): Module[] =>
  builtinModules()
    .filter(m => !userModules().some(u => u.id === m.id))
    .concat(userModules())

/** My saved tags for the prompt: per activity, labels only (no links), without the links that ship with the app. */
export const tagsForAI = (saved = S.set.tags): { name: string; tags: string[] }[] =>
  Object.entries(saved || {}).flatMap(([key, list]) => {
    // who somebody was with is nobody else's business: the plan itself says who comes along today
    if (isNameKey(key)) return []
    const own = key.startsWith('t:') ? '' : key,
      name = own ? planningModules().find(m => m.id === own)?.name || own : key.slice(2),
      shipped = new Set((KIT[own] || []).map(([t]) => t)),
      tags = list.map(x => asEntry(x).t.trim()).filter(t => t && !shipped.has(t))
    return name && tags.length ? [{ name, tags }] : []
  })

/** What is on the day now, short enough for a prompt. Null when there is nothing. */
/** `tapped`: with the times doneby worked out, marked as guesses. */
export function planForAI(t: Target, tapped = false): Plan | null {
  const plan = tapped ? tappedPlan(targetDay(t)) : dayToPlan(targetDay(t), false)
  if (t === 'draft') delete plan.date
  else {
    const states = statesOn(dateOf(t)).map(stateToPlan)
    if (states.length) plan.states = states
  }
  return plan.items.length || plan.states ? plan : null
}

// ---- backups ----
export { readBackup, type Backup, type BackupDiff }
export const compareWithDevice = (b: Backup) => compareBackup(b, allDays(), S.set)

/**
 * Bring a backup back. `replaceDays`: use the backup for days that are different here; `theirSettings`: likewise for
 * settings. Returns the dates that could not be saved (a full disk); the page must be loaded again afterwards.
 */
export function restoreBackup(b: Backup, o: { replaceDays: boolean; theirSettings: boolean }): string[] {
  const diff = compareWithDevice(b),
    failed: string[] = []
  // the person wants these days back, also where they were deleted before; other deletions still hold
  const marks = readMarks(),
    at = Date.now(),
    list = b.events as DayEvent[],
    chosen = diff.added.concat(o.replaceDays ? diff.differ : []),
    dates = new Set(chosen.map(d => d.date))
  let back = chosen
  const hasMarks = Object.keys(marks).length > 0
  let restoredDraft = b.extra['dp-draft'] as Day | undefined
  let mergedSet = b.settings ? mergeSettings(S.set, b.settings, o.theirSettings) : null
  if (hasMarks) {
    const wanted = keepAnyway(
      marks,
      {
        days: chosen,
        events: list.filter(e => dates.has(e?.date)),
        settings: mergedSet,
        draft: restoredDraft && Array.isArray(restoredDraft.items) ? restoredDraft : null,
      },
      at,
    )
    back = wanted.days
    if (wanted.settings) mergedSet = wanted.settings
    if (wanted.draft) restoredDraft = wanted.draft
    mergeEvents(wanted.events)
    const rest = list.filter(e => !dates.has(e?.date))
    mergeEvents(cleaner(marks, { days: allDays(), events: eventsNow().concat(rest) }).events(rest))
  } else mergeEvents(list) // the history is only ever added to
  for (const d of back) {
    const saved = writeDay(d.date, d)
    if (readKey(dayKey(d.date)) !== JSON.stringify(saved)) failed.push(d.date)
    else
      S.db
        ?.doc('days/' + d.date)
        .set(copy(saved))
        .catch(() => {})
  }
  if (mergedSet) {
    S.set = mergedSet
    writeSettings(S.set)
    if (JSON.stringify(readJSON(SETTINGS)) !== JSON.stringify(S.set)) failed.push(SETTINGS)
    else saveSet()
  }
  for (const [k, v] of Object.entries(b.extra)) {
    // a timer or rest only means something on the day it ran, and never replaces one from here
    if (readKey(k) !== null && !(o.replaceDays && k === 'dp-draft')) continue
    if (k === 'dp-xp-unlock') writeKey(k, String(v))
    else if (k === 'dp-draft' && restoredDraft) writeJSON(k, restoredDraft)
    else writeJSON(k, v)
  }
  return failed
}
const SETTINGS = 'dp-settings'

export const isOpen = (i: Item) => i.status === 'todo' && !i.draft
