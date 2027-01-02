// Between a plan in the doneby format and a day as the app saves it. No storage and no DOM.
//  - itemToPlan / dayToPlan write a day in the format. Whatever the plain fields can't say goes into `app`, found by
//    building the task back and comparing, so a field added to the app later is carried along by itself.
//  - applyPlan puts a plan on a day: new tasks are added, known ones updated, and what was done always stays.
import { changeDay } from './applyChange'
import { ownColour } from './colours'
import { paint } from './doneBy'
import { fillDay } from './fillDay'
import { markLogged } from './logged'
import { setStart, tidyStart } from './start'
import { UNREAD, activityFor, settleNew } from './card'
import { DEF, ownNote } from './content'
import { PLACE, WHO, cleanLinked, cleanRefs, setThing, splitName } from './details'
import {
  cleanKnown,
  isGuess,
  isLaid,
  knownBy,
  unsureTimes,
  wokeGuess,
  workOut,
  type Fact,
  type Known,
  type Past,
} from './honest'
import { known as knownWords, refOf, whereOf, whoOf } from './useDetails'
import { OPEN_MINUTES, cleanBlocks, roleOf, setOptional } from './kind'
import { usualOf } from './learn'
import { withUsual } from './usual'
import type { Check, Module, Note, Plan, PlanItem, TaskType, Value } from './format'
import { isItemId, isWebLink } from './format'
import { reconcileGroups } from './groups'
import { cookOf } from './inside'
import { isMeal, joinMeals, madeOf, makeQuick, setMade } from './meal'
import { movedIn } from './news'
import { shiftDate } from './history'
import {
  allModules,
  builtInNamed,
  counterOf,
  findModule,
  isBuiltinExtra,
  moduleIdOf,
  moduleTemplate,
  oldNamed,
  sizeName,
  sizeOf,
  slug,
  userModule,
} from './modules'
import { LIVE_DATE, mkFrom, setKind, title } from './plan'
import { isRepCard, normalizeReps, totalMinutes } from './reps'
import { typeOf } from './taskType'
import { isRarityId } from './themes'
import { atDate, clockOn, timeOn } from './time'
import type { CardTpl, CheckItem, Day, Item } from './types'
import { uid } from './util'

type Obj = Record<string, unknown>
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x)
/** The same data, whatever the order of the fields. */
export const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]))
  if (!isObj(a) || !isObj(b)) return false
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...keys].every(k => same(a[k], b[k]))
}

// ---- keeping data from outside in shape ----
const NUMBERS = [
  'm',
  'at',
  'around',
  'laid',
  'until',
  'reps',
  'repsDone',
  'doneAt',
  'gb',
  'gbl',
  'aft',
  'rest',
  'droppedAt',
  'goal',
  'count',
  'est',
  'lead',
]
const TEXTS = [
  'k',
  't',
  'ic',
  'd',
  'tag',
  'group',
  'groupId',
  'reason',
  'rar',
  'prio',
  'unit',
  'type',
  'block',
  'parent',
  'doneAbout',
]
/** About when, for a task finished "this morning": only for its place on the day, never as a measured time. */
const ROUGHLY: Record<string, string> = {
  morning: '10:00',
  midday: '12:30',
  afternoon: '15:30',
  evening: '19:30',
  night: '22:30',
}
/** A saved task from a file, without anything that has the wrong shape. Unknown fields are kept as they are. */
export function cleanItem(raw: unknown): Item | null {
  if (!isObj(raw)) return null
  const it = copy(raw)
  for (const k of NUMBERS) if (k in it && !(typeof it[k] === 'number' && isFinite(it[k]))) delete it[k]
  for (const k of TEXTS) if (k in it && typeof it[k] !== 'string') delete it[k]
  if (!isItemId(it.id)) it.id = uid()
  if (typeof it.k !== 'string' || !isItemId(it.k)) it.k = 'c'
  if (typeof it.t !== 'string') it.t = ''
  if (typeof it.m !== 'number' || it.m <= 0) it.m = 30
  if (!['minor', 'mid', 'major', 'xl'].includes(it.w as string)) it.w = 'mid'
  if (!['todo', 'done', 'dropped'].includes(it.status as string)) it.status = 'todo'
  if ('kind' in it && !['clock', 'open', 'fill'].includes(it.kind as string)) delete it.kind
  if ('side' in it && it.side !== 'L' && it.side !== 'R') delete it.side
  if ('doneAbout' in it && !((it.doneAbout as string) in ROUGHLY)) delete it.doneAbout
  if (
    'free' in it &&
    !(Array.isArray(it.free) && typeof it.free[0] === 'boolean' && typeof it.free[1] === 'string')
  )
    delete it.free
  if ('made' in it && !['takeaway', 'out'].includes(it.made as string)) delete it.made
  for (const k of ['nudged', 'prioGuess', 'logged', 'quick']) if (k in it && it[k] !== true) delete it[k]
  if ('gbt' in it && !['break', 'stretch', 'water', 'air', 'eyes'].includes(it.gbt as string)) delete it.gbt
  if ('tagUrl' in it && !isWebLink(it.tagUrl)) delete it.tagUrl
  if ('startAt' in it && it.startAt !== null && typeof it.startAt !== 'number') delete it.startAt
  if ('held' in it) {
    const h = it.held as Record<string, unknown> | undefined
    if (!isObj(h) || !(Number(h.ms) > 0 && Number(h.ms) < 864e5) || typeof h.set !== 'number') delete it.held
  }
  if ('repLog' in it && !(Array.isArray(it.repLog) && it.repLog.every(x => typeof x === 'number')))
    delete it.repLog
  if ('grid' in it && !(Array.isArray(it.grid) && it.grid.length === 2 && it.grid.every(x => Number(x) > 0)))
    delete it.grid
  if ('values' in it && !isObj(it.values)) delete it.values
  if ('orig' in it && !isObj(it.orig)) delete it.orig
  if ('reported' in it && !(typeof it.reported === 'number' && it.reported >= 0 && it.reported <= 1440))
    delete it.reported
  if ('known' in it) {
    const known = cleanKnown(it.known)
    if (known) it.known = known
    else delete it.known
  }
  if ('counted' in it) {
    const ok = Object.entries(isObj(it.counted) ? it.counted : {}).filter(
      ([, v]) => isObj(v) && typeof v.n === 'number' && (v.values === undefined || isObj(v.values)),
    )
    if (ok.length) it.counted = Object.fromEntries(ok)
    else delete it.counted
  }
  if ('with' in it) {
    const who = cleanRefs(it.with)
    if (who.length) it.with = who
    else delete it.with
  }
  if ('place' in it) {
    const [where] = cleanRefs([it.place])
    if (where) it.place = where
    else delete it.place
  }
  if ('linked' in it) {
    const linked = cleanLinked(it.linked)
    if (linked) it.linked = linked
    else delete it.linked
  }
  if ('checks' in it) {
    if (!Array.isArray(it.checks)) delete it.checks
    else it.checks = it.checks.filter(c => isObj(c) && typeof c.t === 'string')
  }
  return it as unknown as Item
}
/** A saved day from a file, or null when it isn't one. */
export function cleanDay(raw: unknown): Day | null {
  if (!isObj(raw) || typeof raw.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) return null
  const d = copy(raw)
  d.items = (Array.isArray(raw.items) ? raw.items : []).map(cleanItem).filter(Boolean)
  if ('blocks' in d) {
    const b = cleanBlocks(d.blocks)
    if (b) d.blocks = b
    else delete d.blocks
  }
  d.coffee = (Array.isArray(raw.coffee) ? raw.coffee : []).filter(c => isObj(c) && typeof c.t === 'number')
  if ('taps' in d) {
    const taps = (Array.isArray(d.taps) ? d.taps : []).filter(
      x => isObj(x) && typeof x.t === 'number' && typeof x.id === 'string',
    )
    if (taps.length) d.taps = taps
    else delete d.taps
  }
  if ('wokeBy' in d) {
    const by = cleanKnown({ s: d.wokeBy })
    if (by) d.wokeBy = by.s
    else delete d.wokeBy
  }
  for (const k of ['gap', 'startedAt', 'plannedEnd', 'endedAt', 'wokeAt', 'planStart', 'bed'])
    if (k in d && typeof d[k] !== 'number') delete d[k]
  return d as unknown as Day
}

// ---- a task from the format ----
/** What happened to a task, as opposed to what was planned. */
const HAPPENED = [
  'status',
  'repsDone',
  'repLog',
  'count',
  'doneAt',
  'early',
  'startAt',
  'held',
  'shrunk',
  'orig',
  'pushed',
  'reason',
  'stoppedEarly',
  'droppedAt',
  'doneAbout',
  'logged',
]

export interface Source {
  /** the day the plan goes on */
  date: string
  /** the parts of the day, to know which are free time */
  blocks?: unknown
  /** activities defined in the file */
  mods?: Module[]
  /** the format version the file was written in */
  version?: number
  /** the file is about this very day, so what it says was done was done */
  happened?: boolean
  now?: number
}

const moduleOf = (id: string | undefined, src: Source) => {
  if (!id) return undefined
  const find = (x: string) => src.mods?.find(m => m.id === x) || findModule(x)
  return (
    find(id) ||
    find(
      id
        .trim()
        .toLowerCase()
        .replace(/[\s_]+/g, '-'),
    ) ||
    byName(id, src)
  )
}
const byName = (name: string, src: Source) => {
  const s = slug(name)
  return (src.mods || []).concat(allModules()).find(m => slug(m.name) === s) || findModule(oldNamed(name))
}
/** The activity somebody means by this name, in whatever language. */
const activityOf = (name: string, src: Source) =>
  byName(name, src)?.id ?? activityFor(name) ?? builtInNamed(name)
/** The activity a task is: the one it names, or else one with exactly its name ("Shower"). */
const modFor = (pi: PlanItem, src: Source) =>
  pi.module ? moduleOf(pi.module, src) : pi.name ? byName(pi.name, src) : undefined

/** The card key: built-in and own activities keep theirs, one-off tasks are 'c'. */
function keyFor(m: Module | undefined, name: string) {
  if (!m) return 'c'
  // older built-in extras (Lunch, Gym…) are found by their name; renamed, they need their id to stay what they are
  if (isBuiltinExtra(m.id) && !moduleTemplate(m).k)
    return moduleIdOf({ k: 'c', t: name } as Item) === m.id ? 'c' : m.id
  return m.id
}

/** Is this module id one the app doesn't know (and not just the id a one-off task gets from its name)? */
export const unknownModule = (pi: PlanItem, src: Source) =>
  !!pi.module && !moduleOf(pi.module, src) && !pi.app && slug(pi.name || pi.module) !== slug(pi.module)

const checkItems = (list: Check[], happened: boolean): CheckItem[] =>
  list.map(c => (c.done && happened ? { t: c.text, ok: true } : { t: c.text }))

/** "coffee: 1" and "coffee: { n: 1, drink: … }" as the app keeps them; what is 0 or null is left out. */
const linkedFrom = (c: PlanItem['counts']) =>
  cleanLinked(
    Object.fromEntries(
      Object.entries(c || {}).flatMap(([id, x]) => {
        if (!x) return []
        if (typeof x === 'number') return [[id, { n: x }]]
        const { n, ...values } = x
        return [[id, { n: n ?? 1, values }]]
      }),
    ),
  )

/** Sets, goal and kind, once everything else is known. */
function settleType(it: Item, type: TaskType | undefined, mod?: Module) {
  if (type === 'sets' && !it.reps) it.reps = mod?.reps || 1
  if (type && type !== 'sets' && isRepCard(it)) {
    it.reps = it.k === 'read' ? 0 : undefined
    delete it.repsDone
  }
  if (type === 'counter') it.goal ??= mod?.goal
  if (type && type !== 'counter') {
    delete it.goal
    delete it.unit
    delete it.count
  }
  if (type) it.type = type
  // the kind is only written down where it can't be seen from the rest
  const is = typeOf(it)
  if (is === 'sets' || is === 'timer') delete it.type
  else it.type = is
  if (is !== 'counter') {
    delete it.goal
    delete it.unit
    delete it.count
  }
  if (is === 'sets') {
    it.repsDone ??= 0
    if (it.w === 'minor') it.w = 'mid'
    delete it.checks
  } else if (!it.reps && it.k !== 'read') {
    delete it.reps
    delete it.repsDone
  }
}

/** On a finished task `start` says when it began, not a time to keep to. (Exports carry both in `app`.) */
const began = (pi: PlanItem, src: Source) => !!src.happened && pi.status === 'done' && !pi.app

function setProgress(it: Item, pi: PlanItem, src: Source) {
  // on a day that is over it wasn't finished now, but by the end of it
  const now = src.date < LIVE_DATE ? atDate('23:59', src.date) : (src.now ?? Date.now())
  if (pi.setsDone != null && isRepCard(it)) it.repsDone = Math.min(it.reps || 0, pi.setsDone)
  if (pi.count != null && it.goal) it.count = pi.count
  if (pi.status === 'done' || pi.status === 'dropped') it.status = pi.status
  if (it.status === 'done') {
    if (isRepCard(it)) it.repsDone = it.reps
    const began = !pi.app && pi.start ? timeOn(pi.start, src.date) : undefined
    let end = pi.doneAt ? timeOn(pi.doneAt, src.date) : began && began + totalMinutes(it, it.rest ?? 5) * 6e4
    if (end) {
      // finished after midnight, or (roughly) a little ahead of the clock
      if (began && end < began) end += 864e5
      if (now) end = Math.min(end, now)
      it.doneAt = end
      if (began) it.startAt = Math.min(began, end)
      delete it.early
    } else if (pi.doneAbout) {
      const at = timeOn(ROUGHLY[pi.doneAbout], src.date)
      it.doneAt = now ? Math.min(at, now) : at
      it.doneAbout = pi.doneAbout
      it.early = true
    } else if (!pi.app) {
      // finished, but the file doesn't say when: like a task ticked before its turn
      it.doneAt = now
      it.early = true
    }
  }
  if (it.status === 'dropped' && !pi.app) it.droppedAt = now
}

/** Nothing says how much it matters, but it only fills time or sits in free time. */
const isFree = (pi: PlanItem, src: Source) =>
  (pi.kind ?? modFor(pi, src)?.kind) === 'fill' ||
  roleOf(cleanBlocks(src.blocks), pi.block ?? undefined) === 'free'

/** What these came with when a file of version 1 was written, which left the usual numbers out: sets, and minutes each. */
const V1_SETS: Record<string, [number, number]> = {
  read: [3, 25],
  study: [2, 25],
  'project-work': [2, 45],
  'deep-work': [2, 45],
}

/** Cooked becomes the cooking inside it once all tasks are there (joinMeals). */
function saidMade(it: Item, pi: PlanItem) {
  if (!isMeal(it)) return
  it.made = pi.made
  if (pi.made === 'cooked' && pi.cook) it.lead = pi.cook
}
/** A new task from the format. */
export function itemFromPlan(pi: PlanItem, src: Source, used: Set<string>): Item {
  const mod = modFor(pi, src)
  const name = pi.name || mod?.name || (pi.module ? pi.module.replace(/[-_]/g, ' ') : 'Activity')
  // sets are only what the plan says, or what somebody chose for an activity of their own; files of version 1 left the
  // usual ones out
  const own =
    src.version === 1 ||
    (pi.minutes == null && !!mod && !!(userModule(mod.id) || src.mods?.includes(mod)) && pi.status !== 'done')
  const was = src.version === 1 && mod && !userModule(mod.id) ? V1_SETS[mod.id] : undefined
  const reps = pi.reps ?? (own && pi.reps !== null ? (was?.[0] ?? mod?.reps) : undefined) ?? 0
  const k = keyFor(mod, name)
  const tpl: CardTpl = {
    k: k === 'c' ? undefined : k,
    t: name,
    m: pi.minutes ?? was?.[1] ?? mod?.minutes ?? 30,
    w: sizeOf(pi.size ?? mod?.size) || 'mid',
    ic: (pi.icon === undefined ? mod?.icon : pi.icon) ?? '',
    d: (pi.description === undefined ? mod?.description : pi.description) ?? '',
    extra: !DEF[k],
  }
  if (reps > 0 || k === 'read') tpl.reps = reps
  if (pi.side) tpl.side = pi.side === 'left' ? 'L' : 'R'
  if (pi.breakBefore != null) tpl.gb = pi.breakBefore
  if (pi.breakKind) tpl.gbt = pi.breakKind
  if (pi.rest != null) tpl.rest = pi.rest
  if (pi.group) tpl.group = pi.group
  const prio = pi.priority ?? (pi.app ? undefined : pi.rarity)
  if (prio) tpl.prio = prio
  else if (isFree(pi, src)) tpl.free = true
  if (pi.optional !== undefined) tpl.free = pi.optional
  const it = mkFrom(tpl, used)
  // from a day of before colours meant priority: it stays as it was
  if (pi.app && !pi.priority) {
    delete it.prio
    delete it.free
    if (pi.rarity) it.rar = pi.rarity
  }
  if (pi.id && !used.has(pi.id)) {
    used.delete(it.id)
    it.id = pi.id
    used.add(it.id)
  }
  if (pi.groupId && pi.group) it.groupId = pi.groupId
  if (pi.values) {
    const v = Object.entries(pi.values).filter((e): e is [string, Value] => e[1] !== null)
    if (v.length) it.values = copy(Object.fromEntries(v))
  }
  if (pi.checks?.length) it.checks = checkItems(pi.checks, !!src.happened)
  if (pi.tag) it.tag = pi.tag
  if (pi.link) it.tagUrl = pi.link
  if (pi.with?.length) it.with = pi.with.map(n => refOf(WHO, n))
  if (pi.place) it.place = refOf(PLACE, pi.place)
  const linked = linkedFrom(pi.counts)
  if (linked) it.linked = linked
  if (pi.start && !began(pi, src)) it.at = timeOn(pi.start, src.date)
  if (pi.around && !it.at) it.around = timeOn(pi.around, src.date)
  if (pi.until) it.until = timeOn(pi.until, src.date)
  if (pi.guessed?.includes('priority')) it.prioGuess = true
  const goal = pi.goal === null ? undefined : (pi.goal ?? (pi.type ? undefined : mod?.goal))
  if (goal) it.goal = goal
  const unit = pi.unit === undefined ? mod?.unit : pi.unit
  if (unit) it.unit = unit
  // sets given for an activity that normally has none (or the other way round) decide what kind it is
  settleType(
    it,
    pi.type ??
      (pi.reps
        ? 'sets'
        : pi.goal
          ? 'counter'
          : reps
            ? undefined
            : mod?.type === 'sets' || (mod?.reps && !mod.type)
              ? 'timer'
              : mod?.type),
    mod,
  )
  if (pi.block) it.block = pi.block
  if (pi.parent) it.parent = pi.parent
  // a kind only this plan gives, or the activity's own
  setKind(it, pi.kind === undefined ? (mod?.kind ?? it.kind) : pi.kind)
  // nobody said how long an open task takes: what it usually takes
  if (it.kind === 'open' && pi.minutes == null)
    it.m = usualOf(moduleIdOf(it))?.usual ?? mod?.minutes ?? OPEN_MINUTES
  else if (pi.minutes != null) it.m = pi.minutes
  // nor any other: the usual, unless the length is one somebody chose
  else if (!src.happened && !pi.app) {
    const u = withUsual({ ...tpl, reps: it.reps, kind: it.kind })
    if (u.est) it.m = it.est = u.est
  }
  // a length nobody gave is a guess, and says so
  if (
    !pi.app &&
    src.version !== 1 &&
    it.status === 'todo' &&
    (pi.minutes == null || pi.guessed?.includes('minutes'))
  )
    if (it.kind !== 'fill' && !it.reps) it.known = { m: ['guess', it.m] }
  if (!pi.app && src.version !== 1) {
    if (pi.made) saidMade(it, pi)
    // brushing teeth is only ticked, unless the plan gives it a length
    if (pi.minutes == null && !pi.reps && !(pi.start && pi.doneAt)) {
      makeQuick(it)
      if (it.quick) delete it.known
    }
  }
  if (src.happened) setProgress(it, pi, src)
  return pi.app ? overlay(it, pi, src) : it
}

/** Put the app's own fields back over a task built from the plain ones. */
function overlay(it: Item, pi: PlanItem, src: Source): Item {
  const { unset, ...app } = pi.app as { unset?: unknown } & Obj
  const out = it as unknown as Obj
  for (const [k, v] of Object.entries(app)) {
    if (k === 'id' || k === '__proto__' || (!src.happened && HAPPENED.includes(k))) continue
    // an exact time only counts while the plain one still says the same
    if (
      k === 'at' &&
      !(src.happened && typeof v === 'number' && pi.start && clockOn(v, src.date) === pi.start)
    )
      if (!(src.happened && !pi.start && typeof v === 'number')) continue
    // the exact time, unless someone changed the plain one
    if (k === 'doneAt' && pi.doneAt && !(typeof v === 'number' && clockOn(v, src.date) === pi.doneAt))
      continue
    out[k] = v
  }
  if (Array.isArray(unset))
    for (const k of unset) if (typeof k === 'string' && (src.happened || !HAPPENED.includes(k))) delete out[k]
  // on another day a shortened task is planned at its full length again
  if (!src.happened && app.shrunk && isObj(app.orig)) Object.assign(out, app.orig)
  const kept = cleanItem(out)!
  kept.id = it.id
  // someone edited the status in the file: the old times no longer say anything
  if (kept.status === 'todo') {
    delete kept.doneAt
    delete kept.early
    delete kept.droppedAt
  }
  return kept
}

/** Activities whose name says little: what it was about comes with the details, "Dentist" for Appointment. */
const VAGUE = new Set([
  'appointment',
  'errands',
  'meeting',
  'call',
  'email',
  'admin',
  'project-work',
  'practice',
])

// ---- a task to the format ----
/** `full`: everything, so it can be put back exactly. Otherwise what an AI needs to change the plan. */
/**
 * A task that was tapped, with what the answer adds: who, where, what, another time. Its name and what the answer leaves
 * out stay. What is done gets details like anything else.
 */
function fillIn(was: Item, pi: PlanItem, src: Source): Item {
  const p: PlanItem = { ...pi },
    done = was.status === 'done',
    clock = (t?: number | null) => (t ? clockOn(t, src.date) : null),
    guess = (k: string) => !!pi.guessed?.includes(k),
    // a book or a film the answer put into the name
    extra = nameKey(pi.name || '') !== nameKey(title(was)) && pi.name && !activityFor(pi.name) ? pi.name : ''
  // no word about how it goes on, how much it matters or how big it is: then that stays
  if (p.kind !== 'open' && p.kind !== 'fill') delete p.kind
  if (p.minutes === was.m || guess('minutes') || (p.kind === 'fill' && was.kind === 'fill')) delete p.minutes
  else if (p.minutes) p.kind = was.kind === 'open' ? 'open' : 'clock'
  if (p.kind === (was.kind ?? 'clock')) delete p.kind
  delete p.size
  delete p.type
  if (p.reps === was.reps) delete p.reps
  for (const k of ['until', 'start'] as const) if (guess(k)) delete p[k]
  if (guess('around') && (done || !isLaid(was))) delete p.around
  if (p.priority === (was.prio ?? 'steady') || (guess('priority') && p.priority !== 'anchor'))
    delete p.priority
  if (p.description && was.d?.includes(p.description)) delete p.description
  else if (p.description && was.d) p.description = was.d + ' · ' + p.description
  // the answer may name only the new ones: nobody who was there is sent home
  if (p.with?.length) p.with = [...new Set([...whoOf(was).map(r => r.t), ...p.with])]
  const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []
  if (extra && words(extra).length > words(title(was)).length && !was.d?.includes(extra))
    p.description = [p.description ?? was.d, extra].filter(Boolean).join(' · ')
  const start = p.start,
    end = guess('doneAt') ? undefined : p.doneAt
  if (!done) return updateChanged(was, p, src)
  for (const k of ['status', 'start', 'around', 'until', 'doneAt', 'doneAbout', 'since'] as const) delete p[k]
  const it = updateChanged({ ...copy(was), status: 'todo' }, p, src)
  it.status = 'done'
  const from = start && start !== clock(was.startAt) ? timeOn(start, src.date) : undefined,
    to = end && end !== 'now' && end !== clock(was.doneAt) ? timeOn(end, src.date) : undefined,
    now = src.now ?? Date.now()
  if ((!from && !to) || (from ?? to!) > now || it.parent) return it
  const a = from ?? to! - it.m * 60_000
  // from when to when says how long it was
  if (from && to && to > from) it.m = Math.round((to - from) / 60_000)
  it.startAt = a
  it.known = { s: ['told', a] }
  return it
}

export function itemToPlan(it: Item, date: string, full: boolean): PlanItem {
  const mod = findModule(moduleIdOf(it)),
    type = typeOf(it),
    p: PlanItem = { id: it.id, module: moduleIdOf(it), name: title(it) }
  if (it.ic) p.icon = it.ic
  else if (mod?.icon) p.icon = null
  if (it.status !== 'todo') p.status = it.status
  const done = it.status === 'done' && it.doneAt && !it.early ? clockOn(it.doneAt, date) : null
  if (done) p.doneAt = done
  else if (it.status === 'done' && it.doneAbout) p.doneAbout = it.doneAbout
  const at = typeof it.at === 'number' ? clockOn(it.at, date) : null
  if (at) p.start = at
  const around = !at && typeof it.around === 'number' && clockOn(it.around, date)
  if (around) p.around = around
  const until = typeof it.until === 'number' && clockOn(it.until, date)
  if (until) p.until = until
  if (it.prioGuess) p.guessed = ['priority']
  if (it.status === 'done' && !full && done && !isGuess(it, 'e') && it.startAt && !isGuess(it, 's')) {
    const began = clockOn(it.startAt, date)
    if (began) p.start = began
  }
  if (it.status !== 'done' || knownBy(it, 'm') !== 'unknown') p.minutes = it.m
  if (knownBy(it, 'm') === 'guess') p.guessed = [...(p.guessed || []), 'minutes']
  if (type === 'sets') {
    p.reps = it.reps
    if (it.repsDone) p.setsDone = it.repsDone
  } else if (type !== 'timer' || (mod?.type && mod.type !== 'timer')) p.type = type
  if (it.quick) {
    delete p.minutes
    delete p.guessed
  }
  if (type === 'counter') {
    p.goal = it.goal
    if (it.unit) p.unit = it.unit
    else if (mod?.unit) p.unit = null
    if (it.count) p.count = it.count
  }
  if (it.kind) p.kind = it.kind
  if (isRarityId(it.prio)) p.priority = it.prio
  if (it.free && it.free[1] === it.prio) p.optional = it.free[0]
  else if (full && isRarityId(it.rar)) p.rarity = it.rar
  if (it.block) p.block = it.block
  if (it.parent) p.parent = it.parent
  if (it.rest != null) p.rest = it.rest
  p.size = sizeName(it.w)
  if (it.gb != null) p.breakBefore = it.gb
  if (it.gbt) p.breakKind = it.gbt
  if (ownNote(it.d) !== ownNote(mod?.description)) p.description = ownNote(it.d) || null
  if (it.values && Object.keys(it.values).length) p.values = copy(it.values)
  if (it.checks?.length) p.checks = it.checks.map(c => (c.ok ? { text: c.t, done: true } : { text: c.t }))
  if (it.tag) p.tag = it.tag
  if (isWebLink(it.tagUrl)) p.link = it.tagUrl
  const who = whoOf(it),
    where = whereOf(it)
  if (who.length) p.with = who.map(r => r.t)
  if (where) p.place = where.t
  if (it.linked)
    p.counts = Object.fromEntries(
      Object.entries(it.linked).map(([id, x]) => [id, x.values ? { ...x.values, n: x.n } : x.n]),
    )
  if (it.group?.trim()) {
    p.group = it.group.trim()
    if (it.groupId?.trim()) p.groupId = it.groupId.trim()
  }
  if (!full) return p
  if (it.side) p.side = it.side === 'L' ? 'left' : 'right'
  // build it back from the plain fields and carry along whatever came out differently
  const back = itemFromPlan(copy(p), { date, happened: true, now: 0 }, new Set()) as unknown as Obj,
    own = copy(it) as unknown as Obj,
    app: Obj = {},
    unset: string[] = []
  for (const k of new Set([...Object.keys(own), ...Object.keys(back)])) {
    if (same(own[k], back[k])) continue
    if (own[k] === undefined) unset.push(k)
    else app[k] = own[k]
  }
  if (unset.length) app.unset = unset
  // with nothing to carry, a finished task still says so: without `app` its time would be made up
  if (Object.keys(app).length || it.status !== 'todo') p.app = app
  return p
}

/** A day in the format. `full` as for itemToPlan; then coffee, notes and the like come along too. */
export function dayToPlan(d: Day, full: boolean): Plan {
  const date = d.date,
    p: Plan = { date, items: [] }
  const clock = (t: number | undefined) => (t ? clockOn(t, date) : null)
  const start = clock(d.planStart),
    wake = clock(d.wokeAt),
    bed = clock(d.bed)
  if (start) p.start = start
  if (wake) p.wake = wake
  if (bed) p.bed = bed
  if (d.gap != null) p.gap = d.gap
  if (d.blocks?.length) p.blocks = copy(d.blocks)
  p.items = d.items
    // for reading, a cooked meal is one line
    .filter(i => !i.draft && (full || (i.status !== 'dropped' && !(i.lead && i.parent))))
    .map(i => {
      const pi = itemToPlan(i, date, full),
        made = full ? undefined : madeOf(i, d.items)
      if (!made) return pi
      const cook = made === 'cooked' ? cookOf(i, d.items)!.lead! : 0
      // said is when it is eaten
      if (cook && i.status === 'todo') {
        if (pi.start && i.at) pi.start = clockOn(i.at + cook * 60_000, date)
        if (pi.around && i.around) pi.around = clockOn(i.around + cook * 60_000, date)
      }
      return { ...pi, made, ...(cook ? { cook } : {}) }
    })
  if (!full) return p
  const back = applyPlan({ date, items: [], coffee: [], brief: {} }, copy(p), {
      date,
      happened: true,
      now: 0,
      mode: 'update',
    }).day as unknown as Obj,
    own = copy(d) as unknown as Obj,
    app: Obj = {}
  for (const k of new Set([...Object.keys(own), ...Object.keys(back)]))
    if (k !== 'items' && k !== 'date' && !same(own[k], back[k])) app[k] = own[k] ?? null
  p.app = app
  return p
}

/**
 * A day that was tapped together, for an AI that fills in the details: every time is there, and one that doneby worked
 * out says so. Only for reading (`start` and `doneAt` of what is done are `guessed`).
 */
export function tappedPlan(d: Day): Plan {
  const p = dayToPlan(d, false)
  p.items = p.items.map(pi => {
    const it = d.items.find(i => i.id === pi.id)!
    // a time the app chose can be changed by anybody
    if (isLaid(it)) return { ...pi, guessed: [...(pi.guessed || []), 'around'] }
    if (it.status !== 'done' || it.parent || !it.startAt || !it.doneAt) return pi
    const out = {
        ...pi,
        start: clockOn(it.startAt, d.date) ?? undefined,
        doneAt: clockOn(it.doneAt, d.date),
      },
      told = knownBy(it, 's') === 'told'
    // from when to when says it all
    delete out.kind
    return { ...out, guessed: [...(pi.guessed || []), ...(told ? [] : ['start'])] } as PlanItem
  })
  if (d.wokeAt && wokeGuess(d)) p.guessed = ['wake']
  return p
}

// ---- a plan onto a day ----
export interface Change {
  kind: 'new' | 'changed' | 'same' | 'kept' | 'removed'
  item: Item
  was?: Item
  /** what the AI said it guessed about this task */
  guessed?: string[]
  /** which task of the plan it is, from 0 */
  from?: number
}
export interface ApplyOpts extends Source {
  /**
   * update: the day becomes the plan. append: the plan's tasks go after what is there. fill: the plan fills in a day
   * that hasn't begun, and everything on it stays (core/fillDay.ts).
   */
  mode: 'update' | 'append' | 'fill'
  /** the task whose timer is running stays, and stays first */
  running?: string
  /** forget the plan's start time: begin now */
  startNow?: boolean
}

export const hasProgress = (it: Item) =>
  it.status !== 'todo' || (it.repsDone || 0) > 0 || (it.count || 0) > 0 || !!it.checks?.some(c => c.ok)

const nameKey = (s: string) => s.trim().toLowerCase()

/** Which task on the day each task in the plan is about. */
function match(day: Day, plan: Plan, src: Source): (Item | undefined)[] {
  const free = new Set(day.items.filter(i => !i.draft)),
    out: (Item | undefined)[] = plan.items.map(() => undefined)
  const mod = (p: PlanItem) => modFor(p, src)
  const nameOf = (p: PlanItem) => nameKey(p.name || mod(p)?.name || p.module || '')
  const kindIs = (p: PlanItem, it: Item) =>
    (mod(p)?.id ?? (p.module ? slug(p.module) : slug(p.name || ''))) === moduleIdOf(it)
  const nameIs = (p: PlanItem, it: Item) => nameOf(p) === nameKey(title(it))
  /** An id the AI gave to something else must not swallow a task that is done or under way. */
  const other = (p: PlanItem, it: Item) =>
    (p.name || p.module) &&
    !nameIs(p, it) &&
    !kindIs(p, it) &&
    (it.status !== 'todo' || (!!p.module && hasProgress(it)))
  const take = (test: (p: PlanItem, it: Item) => boolean) =>
    plan.items.forEach((p, i) => {
      if (out[i]) return
      for (const it of free)
        if (test(p, it)) {
          out[i] = it
          free.delete(it)
          return
        }
    })
  take((p, it) => p.id === it.id && !other(p, it))
  take((p, it) => kindIs(p, it) && nameIs(p, it))
  take((p, it) => !p.module && nameIs(p, it))
  take((p, it) => !p.name && !!p.module && kindIs(p, it))
  // a one-off task called like an activity: a card can't tell them apart, and the name is the same
  take(nameIs)
  // "Dinner with Sam" from before people were a detail of their own is "Dinner · with Sam" now
  const words = knownWords()
  take((p, it) => !!p.name && nameOf(p) === nameKey(splitName(title(it), words).name))
  return out
}

/** `was` with the fields the plan gives; anything it leaves out, and anything already done, stays. */
function updateItem(was: Item, pi: PlanItem, src: Source): Item {
  if (was.status !== 'todo') return was
  const it = copy(was),
    mod = moduleOf(pi.module, src),
    has = (k: keyof PlanItem) => pi[k] !== undefined
  const set = <K extends keyof Item>(k: K, v: Item[K] | null | undefined) => {
    if (v === null || v === undefined || v === '') delete it[k]
    else it[k] = v as Item[K]
  }
  const newKind =
    !!mod &&
    mod.id !== moduleIdOf(was) &&
    !(was.k === 'c' && pi.name && nameKey(pi.name) === nameKey(title(was)))
  if (newKind) {
    it.k = keyFor(mod, pi.name || mod.name)
    if (!DEF[it.k]) it.extra = true
    else delete it.extra
    if (!has('icon')) it.ic = mod.icon || ''
    if (!has('name')) it.t = mod.name
  }
  if (pi.name && pi.name !== title(was)) it.t = pi.name
  if (has('icon')) it.ic = pi.icon || ''
  if (has('description')) it.d = pi.description || ''
  if (pi.minutes) {
    it.m = pi.minutes
    if (pi.guessed?.includes('minutes')) it.known = { ...it.known, m: ['guess', it.m] }
  }
  if (it.shrunk && (it.m !== was.m || it.t !== was.t)) {
    delete it.shrunk
    delete it.orig
  }
  if (pi.size && pi.size !== sizeName(was.w)) {
    it.w = sizeOf(pi.size)!
    delete it.grid
  }
  if (has('start') && !began(pi, src) && !(was.at && pi.start && clockOn(was.at, src.date) === pi.start))
    set('at', pi.start ? timeOn(pi.start, src.date) : null)
  const soft = (k: 'around' | 'until') => {
    if (has(k) && !(was[k] && pi[k] && clockOn(was[k]!, src.date) === pi[k]))
      set(k, pi[k] ? timeOn(pi[k]!, src.date) : null)
  }
  soft('around')
  soft('until')
  // a fixed time and a soft one can't both be true: the one given now counts
  if (pi.around) delete it.at
  else if (pi.start) delete it.around
  if (it.around !== was.around) delete it.nudged
  if (has('breakBefore')) set('gb', pi.breakBefore)
  if (has('breakKind')) set('gbt', pi.breakKind)
  if (has('rest')) set('rest', pi.rest)
  if (has('tag') && pi.tag !== it.tag) {
    set('tag', pi.tag)
    delete it.tagId
  }
  if (has('link')) set('tagUrl', pi.link)
  // who is given is everybody who comes along
  if (has('with')) set('with', pi.with?.length ? pi.with.map(n => refOf(WHO, n)) : null)
  if (has('place')) set('place', pi.place ? refOf(PLACE, pi.place) : null)
  if (pi.counts === null) delete it.linked
  else if (pi.counts) {
    const given = linkedFrom(pi.counts) || {}
    for (const k of Object.keys(pi.counts)) {
      const m = counterOf(k),
        x = given[k]
      if (m) setThing(it, m, x?.n || 0, moduleIdOf(it), x?.values)
      else set('linked', cleanLinked({ ...it.linked, [k]: x }))
    }
  }
  if (pi.priority) {
    it.prio = pi.priority
    setOptional(it, pi.optional ?? pi.priority === 'routine')
    if (pi.guessed?.includes('priority')) it.prioGuess = true
    else delete it.prioGuess
  } else if (pi.optional !== undefined) setOptional(it, pi.optional)
  if (!pi.priority && pi.rarity && !pi.app) it.prio = pi.rarity
  if (has('side')) it.side = pi.side === 'left' ? 'L' : 'R'
  if (has('group')) {
    set('group', pi.group)
    set('groupId', pi.group ? pi.groupId : null)
  }
  if (pi.values === null) delete it.values
  else if (pi.values) {
    const v = { ...it.values }
    for (const [k, x] of Object.entries(pi.values))
      if (x === null) delete v[k]
      else v[k] = x
    set('values', Object.keys(v).length ? v : null)
  }
  if (has('checks')) {
    const list = checkItems(pi.checks || [], !!src.happened),
      find = (c: CheckItem, l: CheckItem[]) => l.find(x => nameKey(x.t) === nameKey(c.t))
    for (const c of list) if (find(c, was.checks || [])?.ok) c.ok = true
    // a step that was ticked stays, even if the plan forgot it
    const kept = (was.checks || []).filter(c => c.ok && !find(c, list))
    set('checks', kept.length || list.length ? kept.concat(list) : null)
  }
  if (has('reps')) {
    const done = was.repsDone || 0
    // sets already done stay, and one is always left to do
    if (pi.reps) it.reps = Math.max(pi.reps, done ? done + 1 : 1)
    else if (!done) it.reps = 0
  }
  if (has('goal')) set('goal', pi.goal)
  if (has('unit')) set('unit', pi.unit)
  const type = has('reps') || (was.repsDone || 0) > 0 ? undefined : pi.type
  settleType(it, type ?? (it.goal && !isRepCard(it) ? 'counter' : undefined), mod)
  if (has('block')) set('block', pi.block)
  if (has('parent')) set('parent', pi.parent)
  // no kind is a set length already
  if (has('kind') && !(pi.kind === 'clock' && !was.kind)) setKind(it, pi.kind)
  if (src.happened) {
    const more: PlanItem = { ...pi }
    if (more.setsDone != null) more.setsDone = Math.max(more.setsDone, it.repsDone || 0)
    if (more.count != null) more.count = Math.max(more.count, it.count || 0)
    const further =
      (pi.status && pi.status !== 'todo') ||
      (more.setsDone || 0) > (it.repsDone || 0) ||
      (more.count || 0) > (it.count || 0)
    if (further) {
      setProgress(it, more, src)
      for (const k of HAPPENED)
        if (pi.app && k in pi.app && k !== 'orig' && k !== 'shrunk' && !(k === 'doneAt' && pi.doneAt))
          (it as unknown as Obj)[k] = pi.app[k]
      const c = cleanItem(it)!
      if (normalizeReps(c) === 'completed') c.repsDone = (c.reps || 1) - 1
      return c
    }
  }
  return it
}

/**
 * "during Walk": the names and ids a plan gives become the id of the task on the day. `mine`: what each task of the plan
 * became. A task that isn't there is kept in the words of the note, and marked for a look.
 */
function putInside(next: Day, plan: Plan, mine: (Item | undefined)[], changes: Change[]) {
  const byPlanId = new Map(plan.items.flatMap((p, i) => (p.id && mine[i] ? [[p.id, mine[i]!] as const] : [])))
  plan.items.forEach((pi, i) => {
    const it = mine[i]
    if (!it) return
    if (!pi.during) {
      const moved = pi.parent && byPlanId.get(pi.parent)
      if (moved) it.parent = moved.id
      return
    }
    const key = nameKey(pi.during),
      others = [...mine.filter((x): x is Item => !!x), ...next.items].filter(
        x => x !== it && x.status !== 'dropped' && !x.draft,
      ),
      by = (test: (n: string) => boolean) => others.find(x => test(nameKey(title(x))))
    let host =
      by(n => n === key) ||
      by(n => n.replace(/^(?:the|my|a) /, '') === key.replace(/^(?:the|my|a) /, '')) ||
      by(n => n.includes(key) || key.includes(n))
    // one level: inside the outermost task
    if (host?.parent) host = others.find(x => x.id === host!.parent) || host
    // two of that name: it is in one of them already
    const has = others.find(x => x.id === it.parent)
    if (has && host && nameKey(title(has)) === nameKey(title(host))) host = has
    if (host && host.parent !== it.id) it.parent = host.id
    else {
      it.d = [it.d, 'during ' + pi.during].filter(Boolean).join(' · ')
      const c = changes.find(x => x.item === it)
      if (c) c.guessed = [...(c.guessed || []), 'during']
    }
  })
}

const lost = (i: Item) => knownBy(i, 'e') === 'unknown'
/**
 * The times of what the plan says was done already: said, worked out from what was said, guessed or unknown
 * (core/honest.ts). Never a default length. What was done on the day before is only something to count from.
 */
function settlePast(next: Day, plan: Plan, mine: (Item | undefined)[], was: Day, src: Source) {
  const before = new Set(was.items.filter(i => i.status === 'done').map(i => i.id)),
    told = plan.items.flatMap((pi, i) => {
      const it = mine[i]
      return it && it.status === 'done' && !before.has(it.id) && began(pi, src) && !it.parent
        ? [{ pi, it }]
        : []
    })
  if (!told.length) return
  const now = src.date < LIVE_DATE ? atDate('23:59', src.date) : (src.now ?? Date.now()),
    others = next.items.filter(i => i.status === 'done' && !i.parent && !told.some(t => t.it === i)),
    all = [...others, ...told.map(t => t.it)]
  const fact = (v: number | undefined, guess: boolean): Fact | undefined =>
    v === undefined ? undefined : { v, by: guess ? 'guess' : 'told' }
  const wake = plan.wake ? timeOn(plan.wake, src.date) : next.wokeAt,
    wakeFact = fact(wake || undefined, !!plan.guessed?.includes('wake'))
  const list: Past[] = [
    ...others.map((i): Past => {
      const end = i.early || lost(i) ? undefined : fact(i.doneAt, isGuess(i, 'e')),
        start = fact(i.startAt ?? undefined, isGuess(i, 's'))
      return { usual: i.m, fixed: true, ...(end ? { end } : {}), ...(start ? { start } : {}) }
    }),
    ...told.map(({ pi, it }, n): Past => {
      const guess = (k: string) => !!pi.guessed?.includes(k),
        mod = moduleIdOf(it),
        // "until about 14:00" on a finished task is when it ended
        ended = pi.doneAt ?? pi.until ?? undefined
      let start = pi.start ? timeOn(pi.start, src.date) : undefined,
        end = ended === 'now' ? now : ended ? timeOn(ended, src.date) : undefined
      // finished after midnight, or (roughly) a little ahead of the clock
      if (start && end && end < start) end += 864e5
      if (end) end = Math.min(end, now)
      if (start && start > now) start = undefined
      const key = nameKey(pi.since || ''),
        named = (x: Item) => nameKey(title(x)).replace(/^(?:the|my|a) /, ''),
        since = !key
          ? -1
          : key === 'previous'
            ? others.length + n - 1
            : all.findIndex(
                x => x !== it && (named(x) === key || named(x).includes(key) || key.includes(named(x))),
              )
      let from = fact(start, guess('start'))
      if (!from && key === 'wake' && wakeFact)
        from = { v: wakeFact.v, by: wakeFact.by === 'guess' ? 'guess' : 'worked' }
      const len = pi.minutes ? (isRepCard(it) ? totalMinutes(it, it.rest ?? 5) : pi.minutes) : undefined,
        upTo = fact(end, guess(pi.doneAt ? 'doneAt' : 'until')),
        long = fact(len, guess('minutes'))
      return {
        usual: usualOf(mod)?.usual ?? findModule(mod)?.minutes ?? OPEN_MINUTES,
        ...(from ? { start: from } : {}),
        ...(upTo ? { end: upTo } : {}),
        // a start and an end say how long it was
        ...(long && !(from && upTo) ? { len: long } : {}),
        ...(since >= 0 && since !== others.length + n ? { since } : {}),
      }
    }),
  ]
  // the first thing after getting up, unless something else was done before it
  const past = workOut(list, others.length ? undefined : wakeFact).slice(others.length)
  told.forEach(({ pi, it }, n) => {
    const { start, end, len } = past[n],
      known: Known = {}
    delete it.startAt
    delete it.early
    delete it.reported
    delete it.until
    if (end) it.doneAt = Math.min(end.v, now)
    else {
      if (!pi.doneAbout) it.doneAt = now
      it.early = true
    }
    known.e = [end ? end.by : 'unknown', it.doneAt!]
    if (start && start.v < (end ? it.doneAt! : now)) known.s = [start.by, (it.startAt = start.v)]
    if (!isRepCard(it)) {
      if (len) it.m = Math.max(1, Math.min(1440, Math.round(len.v)))
      known.m = [len ? len.by : 'unknown', it.m]
    } else if (pi.minutes == null) known.m = ['unknown', it.m]
    // a length without a start is what the person said
    if (len && len.by !== 'guess' && !(start && end)) it.reported = Math.round(len.v)
    it.known = known
    finishKids(next, it)
  })
}
/** What went on inside a finished task was done with it. */
const finishKids = (day: Day, it: Item) => {
  for (const k of day.items) if (k.parent === it.id && k.status === 'done' && k.early) k.doneAt = it.doneAt
}

/** Tasks the file says are already done go before the rest, in the order they were done. */
function doneFirst(day: Day, plan: Plan, src: Source) {
  if (!plan.items.some(pi => began(pi, src))) return
  const done = day.items.filter(i => i.status === 'done')
  // one nobody knows the time of stays after the one before it
  let last = -Infinity
  const at = new Map(done.map(i => [i, (last = lost(i) ? last : i.doneAt || 0)]))
  done.sort((a, b) => at.get(a)! - at.get(b)!)
  day.items = done.concat(day.items.filter(i => i.status !== 'done'))
}

/** One task as a change card describes it: only what it says is different. */
function updateChanged(was: Item, pi: PlanItem, src: Source): Item {
  const p: PlanItem = { ...pi }
  // the name only says which task is meant
  delete p.name
  delete p.module
  // a length makes it a task of that length, "until about 15:00" one that goes on until then
  if (p.kind === undefined && (p.minutes || p.reps)) p.kind = 'clock'
  else if (p.kind === undefined && p.until) p.kind = 'open'
  if (p.kind && p.kind !== 'open' && was.until && p.until === undefined) p.until = null
  // steps are added to the ones it has, and words the app couldn't read to its note
  if (p.checks) {
    const has = (was.checks || []).map(c => ({ text: c.t, ...(c.ok ? { done: true } : {}) })),
      old = new Set(has.map(c => nameKey(c.text)))
    p.checks = has.concat(p.checks.filter(c => !old.has(nameKey(c.text))))
  }
  if (p.description && was.d && p.guessed?.includes(UNREAD)) p.description = was.d + ' · ' + p.description
  return updateItem(was, p, src)
}

export interface Applied {
  day: Day
  changes: Change[]
  notes?: Note[]
  missing?: Item[]
}
export function applyPlan(day: Day, plan: Plan, opts: ApplyOpts): Applied {
  const r = putPlan(day, plan, opts)
  // a plan is somebody's own order
  if (plan.items.length) delete r.day.tapped
  // done by follows the big one it names
  if (plan.items.some(pi => !pi.app && pi.priority === 'anchor')) delete r.day.doneAfter
  if (plan.gap != null && opts.mode === 'fill') r.day.gap = plan.gap
  // "no breaks": not the short ones of the app either
  if (plan.gap === 0 && !plan.items.some(pi => pi.app))
    for (const it of r.day.items) if (it.status === 'todo') it.gb ??= 0
  // what a plan says was done and was never on the day is logged, not planned. An export of the app says it itself
  if (!plan.items.some(pi => pi.app)) markLogged(r.day.items, new Set(day.items.map(i => i.id)))
  return r
}
function putPlan(day: Day, plan: Plan, opts: ApplyOpts): Applied {
  const recheck = (c: Change) => {
    const was = day.items.find(i => i.id === c.item.id)
    if (was && was.parent !== c.item.parent) Object.assign(c, { kind: 'changed', was })
  }
  const o = { ...opts, blocks: plan.blocks ?? opts.blocks ?? day.blocks }
  const next: Day = { ...copy(day), date: o.date },
    changes: Change[] = [],
    used = new Set(next.items.map(i => i.id))
  // these two mark old saves that still need upgrading (core/migrate.ts), which would change lengths and sizes
  next.v3 ??= 1
  next.v4 ??= 1

  const mine: (Item | undefined)[] = []
  if (o.mode === 'append' && !plan.change) {
    const gap = next.gap ?? 5
    for (const pi of plan.items) {
      const it = itemFromPlan({ ...pi, id: undefined }, o, used)
      if (it.gb == null && plan.gap != null && plan.gap !== gap) it.gb = plan.gap
      next.items.push(it)
      mine.push(it)
      changes.push({ kind: 'new', item: it, guessed: pi.guessed, from: plan.items.indexOf(pi) })
    }
    putInside(next, plan, mine, changes)
    settlePast(next, plan, mine, day, o)
    join()
    doneFirst(next, plan, o)
    reconcileGroups(next.items)
    return { day: next, changes }
  }

  let notes: Note[] | undefined
  if (o.mode === 'fill') {
    const free = (pi: PlanItem) => plan.blocks?.find(b => b.name === pi.block)?.role === 'free',
      // parts of the day are the AI's own idea here, except what it puts in free time
      plainly = (pi: PlanItem): PlanItem => ({
        ...pi,
        block: undefined,
        ...(free(pi) ? { optional: true } : {}),
      })
    const r = fillDay(next, plan, {
      make: pi => itemFromPlan(plainly(pi), { ...o, blocks: undefined }, used),
      update: (was, pi) => fillIn(was, plainly(pi), o),
      alike: (name, it) => activityOf(name, o) === moduleIdOf(it),
      same,
      vague: it => VAGUE.has(moduleIdOf(it) ?? ''),
      known: name => !!activityOf(name, o),
      date: o.date,
      ...(o.now ? { now: clockOn(o.now, o.date) ?? undefined } : {}),
    })
    putInside(next, plan, r.mine, r.changes)
    for (const c of r.changes) if (c.kind === 'same') recheck(c)
    settlePast(next, plan, r.mine, day, o)
    for (const c of r.changes) if (c.kind === 'new') changes.push(c)
    join(r.mine)
    // a time that was said holds, and the others go around it
    const now = o.now ?? Date.now(),
      done = (i: Item) => i.status === 'done' && !i.parent
    next.items = [...next.items.filter(done), ...next.items.filter(i => !done(i))]
    // the big one is another one now: the one before has its own colour again
    const gold = r.mine.filter((it, i) => it && plan.items[i].priority === 'anchor')
    if (gold.length)
      for (const it of next.items)
        if (it.prio === 'anchor' && !gold.includes(it)) paint(next, it, ownColour(it))
    // what the app laid out waits for its hour only where it stood
    const open = (d: Day) => d.items.filter(i => i.status === 'todo' && !i.draft && !i.parent).map(i => i.id),
      moved = new Set(movedIn(open(day), open(next)))
    r.mine.forEach((it, i) => {
      const pi = plan.items[i]
      if (!it || it.status !== 'todo') return
      if (pi.around && pi.guessed?.includes('around') && it.around) it.laid = it.around
      else if (pi.around || it.at) delete it.laid
      else if (isLaid(it) && moved.has(it.id)) {
        delete it.around
        delete it.laid
      }
    })
    for (const it of next.items.filter(done)) {
      const was = day.items.find(x => x.id === it.id),
        at = it.startAt
      if (!at || was?.startAt === at) continue
      if ([knownBy(it, 's'), knownBy(it, 'e')].includes('told')) setStart(next, it, at, now)
    }
    if (plan.wake && o.happened && clockOn(next.wokeAt ?? 0, o.date) !== plan.wake) {
      const at = timeOn(plan.wake, o.date)
      if (!plan.guessed?.includes('wake')) Object.assign(next, { wokeAt: at }, { wokeBy: undefined })
      else if (!next.wokeAt) Object.assign(next, { wokeAt: at, wokeBy: ['guess', at] })
      if (!next.wokeBy) delete next.wokeBy
    }
    tidyStart(next, now)
    reconcileGroups(next.items)
    return { day: next, changes: r.changes, missing: r.missing }
  }
  if (plan.change) {
    // a part of the day the card names is the one that is there
    const parts = cleanBlocks(
      [...(next.blocks || []), ...(plan.blocks || [])].filter(
        (b, i, all) => all.findIndex(x => nameKey(x.name) === nameKey(b.name)) === i,
      ),
    )
    for (const b of plan.blocks || []) {
      const it = parts?.find(x => nameKey(x.name) === nameKey(b.name))
      if (it && b.by) it.by = b.by
    }
    const inPart = (pi: PlanItem): PlanItem =>
      pi.block
        ? { ...pi, block: parts?.find(x => nameKey(x.name) === nameKey(pi.block!))?.name ?? pi.block }
        : pi
    const src = { ...o, blocks: parts }
    const r = changeDay(
      next,
      { ...plan, items: plan.items.map(inPart) },
      {
        make: pi =>
          itemFromPlan(
            settleNew({ ...pi }, n => !!byName(n, o)),
            src,
            used,
          ),
        update: (was, pi) => updateChanged(was, pi, src),
        begun: hasProgress,
        alike: (name, it) => activityOf(name, o) === moduleIdOf(it),
        running: o.running,
        now: o.now ?? Date.now(),
      },
    )
    changes.push(...r.changes)
    notes = r.notes
    r.mine.forEach((it, i) => (mine[i] = it))
    if (plan.blocks && parts) next.blocks = parts
  } else fullPlan()
  // the running task stays the first one to do
  const run = next.items.findIndex(i => i.id === o.running && i.status === 'todo'),
    first = next.items.findIndex(i => i.status === 'todo')
  if (run > first) next.items.splice(first, 0, ...next.items.splice(run, 1))
  putInside(next, plan, mine, changes)
  // only now is it known whether the outer task is another one than before
  for (const c of changes) if (c.kind === 'same' && c.from !== undefined) recheck(c)
  // a change that changes nothing
  if (plan.change)
    for (const c of changes) {
      const was = day.items.findIndex(i => i.id === c.item.id),
        prev = (d: Day) =>
          d.items.filter(i => day.items.some(x => x.id === i.id) && next.items.some(x => x.id === i.id)),
        moved = prev(day).findIndex(i => i.id === c.item.id) !== prev(next).findIndex(i => i.id === c.item.id)
      if (c.kind === 'changed' && was >= 0 && same(day.items[was], c.item) && !moved) c.kind = 'same'
    }
  settlePast(next, plan, mine, day, o)
  join()
  doneFirst(next, plan, o)

  /** Cooking right before a meal belongs to it. A file that was saved by doneby stays as it is. */
  function join(of = mine) {
    if (plan.items.some(pi => pi.app) || o.version === 1) return
    // what was there already hears how it was made, too
    plan.items.forEach((pi, n) => {
      const it = of[n]
      if (pi.made && it && !it.made && isMeal(it) && day.items.some(i => i.id === it.id))
        setMade(next, it.id, pi.made, pi.cook)
    })
    joinMeals(next, new Set(changes.flatMap(c => (c.kind === 'new' ? [c.item] : []))))
  }
  function fullPlan() {
    const found = match(next, plan, o),
      known = new Set(found.filter(Boolean)),
      result: Item[] = []
    // what is on the day but not in the plan: anything done stays where it was, the rest goes
    for (const it of next.items) {
      if (known.has(it)) {
        if (it.status !== 'todo') {
          result.push(it)
          changes.push({ kind: 'kept', item: it })
        }
      } else if (it.draft) continue
      else if (hasProgress(it) || it.id === o.running) {
        result.push(it)
        changes.push({ kind: 'kept', item: it })
      } else changes.push({ kind: 'removed', item: it })
    }
    plan.items.forEach((pi, i) => {
      const was = found[i]
      mine[i] = was
      if (was && was.status !== 'todo') return
      const it = was ? updateItem(was, pi, o) : itemFromPlan(pi, o, used)
      mine[i] = it
      result.push(it)
      changes.push(
        !was
          ? { kind: 'new', item: it, guessed: pi.guessed, from: i }
          : same(was, it)
            ? { kind: 'same', item: it, from: i }
            : { kind: 'changed', item: it, was, guessed: pi.guessed, from: i },
      )
    })
    next.items = result
  }

  if (plan.gap === null) delete next.gap
  else if (plan.gap != null) next.gap = plan.gap
  if (plan.blocks === null) delete next.blocks
  else if (plan.blocks && !plan.change) next.blocks = cleanBlocks(plan.blocks)
  const keepTime = (t: number | undefined, clock: string) => !!t && clockOn(t, o.date) === clock
  if (plan.wake === null) delete next.wokeAt
  else if (plan.wake && o.happened && !keepTime(next.wokeAt, plan.wake)) {
    next.wokeAt = timeOn(plan.wake, o.date)
    if (plan.guessed?.includes('wake')) next.wokeBy = ['guess', next.wokeAt]
    else delete next.wokeBy
  }
  if (!next.startedAt) {
    if (plan.start === null || o.startNow) delete next.planStart
    else if (plan.start && !keepTime(next.planStart, plan.start)) next.planStart = timeOn(plan.start, o.date)
  }
  if (plan.bed === null) delete next.bed
  else if (plan.bed && !keepTime(next.bed, plan.bed)) {
    // a bedtime before the day begins means after midnight
    const from = next.wokeAt || next.planStart || next.startedAt || atDate('09:00', o.date)
    let bed = timeOn(plan.bed, o.date)
    if (bed < from - 36e5 && +plan.bed.split(':')[0] < 24) bed = timeOn(plan.bed, shiftDate(o.date, 1))
    next.bed = bed
  }
  if (plan.app && o.happened) restoreDay(next, plan.app, !day.items.length, o)
  reconcileGroups(next.items)
  return { day: next, changes, notes }
}

/** The rest of an exported day: coffee, notes, when it started. What is already on the day wins. */
function restoreDay(next: Day, app: Obj, blank: boolean, o: ApplyOpts) {
  const d = next as unknown as Obj,
    clean = cleanDay({ coffee: [], ...app, date: o.date, items: [] }) as unknown as Obj
  for (const k of Object.keys(app)) {
    if (k === 'items' || k === 'date' || k === '__proto__') continue
    if (k === 'coffee') {
      const has = new Set(next.coffee.map(c => c.t))
      next.coffee = next.coffee.concat((clean.coffee as Day['coffee']).filter(c => !has.has(c.t)))
    } else if (k === 'taps') {
      const has = new Set((next.taps || []).map(x => x.t + '|' + x.id)),
        more = ((clean.taps as Day['taps']) || []).filter(x => !has.has(x.t + '|' + x.id))
      if (more.length) next.taps = (next.taps || []).concat(more)
    } else if (app[k] === null) {
      if (blank) delete d[k]
    } else if (clean[k] === undefined) continue
    else if (k === 'planStart' || k === 'bed' || k === 'wokeAt') {
      // the exact time, as long as the plain field wasn't changed
      const t = d[k]
      if (t === undefined || clockOn(t as number, o.date) === clockOn(clean[k] as number, o.date))
        d[k] = clean[k]
    } else if (d[k] === undefined || (blank && (k === 'v3' || k === 'v4' || k === 'brief'))) d[k] = clean[k]
  }
}
