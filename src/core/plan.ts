// The day's plan: building today from the template, card lengths, and when each card will start.
// No DOM here, so it can be tested and reused (play mode, list view, a future app).
import { isInside, leadOf, topLevel } from './inside'
import { isOpenCounter } from './taskType'
import type { CardTpl, Day, Item, Timer } from './types'
import { DEF, ownNote } from './content'
import { S } from './state'
import { langId } from './i18n'
import { txt } from './txt'
import {
  OPEN_MINUTES,
  breaksLeft,
  countsUp,
  fillLen,
  isOptional,
  setOptional,
  mustOf,
  roleOf,
  roundsOf,
  type FillEnd,
  type FillOpts,
  type Flow,
} from './kind'
import { pomoLens } from './pomodoro'
import { ENOUGH, usualOf } from './learn'
import { bedTimeFor, wakeTimeFor } from './usual'
import { builtinKind, builtinModules, findModule, freeByNature, moduleIdOf } from './modules'
import { colourOf } from './colours'
import { deciding } from './doneBy'
import { kindOf } from './filter'
import { atDate, pad, resolveClockForDay, today, timeOn, hm } from './time'
import { dayKey, readJSON, storedKeys } from './backend'
import { shiftDate } from './history'
import { newGap } from './rests'
import { restRemaining } from './play'
import { DAY_CHOICE, dayNow, nightEnds, type DayChoice, type RollDay, type RollInfo } from './dayroll'
import { goesOn } from './logged'
import { isRarityId } from './themes'
import { uid } from './util'
import { migrate } from './migrate'
import { isRepCard, minutesLeft, repsDoneOf, restOf } from './reps'
import { isLaid, knownBy } from './honest'
import { isFreeTime, orderFree, placeFree, type PlanEntry } from './freetime'
import {
  chronoOrder,
  clampPin,
  dayWakeBedBounds,
  flowStart,
  freeWindows,
  pinIssue,
  resolveBedtimeMs,
  splitFinish,
  timelineAnchor,
  type FreeTime,
  type PinIssue,
  type TimeSpan,
} from './timeline'

/** What decides which day the app is on (core/dayroll.ts), read afresh. */
export function rollInfo(): RollInfo {
  const now = new Date(),
    date = today(),
    y = shiftDate(date, -1),
    day = (d: string) => readJSON<RollDay>(dayKey(d)),
    clock = readJSON<Timer>('dp-timer')
  return {
    today: date,
    yesterday: y,
    newDay: day(date),
    oldDay: day(y),
    used: storedKeys().some(k => /^dp-\d{4}-\d{2}-\d{2}$/.test(k) && k < dayKey(date)),
    now: now.getTime(),
    clock: now.getHours() * 60 + now.getMinutes(),
    wake: S.set.wakeTime,
    choice: readJSON<DayChoice>(DAY_CHOICE),
    running: clock?.date === y && clock.run ? clock.run : undefined,
  }
}
/**
 * Today's live date. It goes on past midnight until you wake up or start a new day (core/dayroll.ts). The app keeps
 * working on it until reload; app.ts reloads an idle page once this day is over, so a tab left open overnight wakes up
 * on the new day.
 */
export const openingDate = (): string => {
  try {
    return dayNow(rollInfo())
  } catch {
    /* unreadable: open today */
  }
  return today()
}
/** After midnight, before the usual morning: "today" may mean tonight or the day that comes after sleeping. */
export const isNight = () => LIVE_DATE < today() && rollInfo().clock < nightEnds(S.set.wakeTime)
/** When this day is over at the latest: the end of the night after it. */
export const dayEnds = (date: string) =>
  atDate('00:00', shiftDate(date, 1)) + nightEnds(wakeTimeFor(date)) * 60_000
export const LIVE_DATE = openingDate()

/** Backwards-compatible alias for today's live date. */
export const DATE = LIVE_DATE

if (!S.viewDate) S.viewDate = LIVE_DATE

/** The day after LIVE_DATE: the draft plan sits on it internally, so it plans like a fresh future day. */
export const draftDate = () => shiftDate(LIVE_DATE, 1)

/** The date currently displayed on the spine (defaults to LIVE_DATE; the draft plan's internal date while drafting). */
export const viewDate = () => (S.drafting ? draftDate() : S.viewDate || LIVE_DATE)
/** Tomorrow's calendar date relative to LIVE_DATE. */
export const tomorrowDate = () => shiftDate(LIVE_DATE, 1)
/** True when the spine is showing today's live day (LIVE_DATE). */
export const isViewingToday = () => viewDate() === LIVE_DATE
/** True when the spine is showing tomorrow. */
/** The day on screen in a sentence: "add to …", "remove from …". */
export const dayWord = () =>
  S.drafting ? 'this plan' : isViewingToday() ? 'today' : isViewingTomorrow() ? 'tomorrow' : 'this day'
export const isViewingTomorrow = () => viewDate() === tomorrowDate()
/** True when the spine is showing a day before today (view-only on the tree; fixes go through the list). */
export const isViewingPast = () => viewDate() < LIVE_DATE

/** A day item from a template. `used` keeps ids unique within the day. */
/** A task from a template. Its fixed time needs a `date` to land on. */
export const mkFrom = (t: CardTpl, used: Set<string>, date?: string): Item => {
  const k = t.k || 'c'
  const it: Item = {
    id: t.k && !used.has(t.k) ? t.k : uid(),
    k,
    t: k === 'read' && t.t === 'Japanese reading' ? 'Reading' : t.t,
    m: t.m,
    w: t.w || 'major',
    ic: t.ic || '',
    d: t.d || '',
    status: 'todo',
  }
  // a template without words of its own: what its activity says
  if (t.d === undefined && !DEF[k]) it.d = findModule(moduleIdOf(it))?.description || ''
  if (t.side) it.side = t.side
  if (!DEF[k] || t.extra) it.extra = !DEF[k]
  if (k === 'read' || t.reps != null) {
    it.reps = t.reps ?? 3
    it.repsDone = 0
  }
  if (t.values && Object.keys(t.values).length) it.values = JSON.parse(JSON.stringify(t.values))
  if (t.gb != null) it.gb = t.gb
  if (t.gbt) it.gbt = t.gbt
  if (t.rest != null) it.rest = t.rest
  if (t.group) it.group = t.group
  if (t.tag) it.tag = t.tag
  if (t.tagUrl) it.tagUrl = t.tagUrl
  if (t.tag && t.tagId) it.tagId = t.tagId
  if (t.atHm && date) it.at = timeOn(t.atHm, date)
  else if (t.aroundHm && date) it.around = timeOn(t.aroundHm, date)
  if (t.untilHm && date) it.until = timeOn(t.untilHm, date)
  if (t.type && t.type !== 'timer') it.type = t.type
  if (t.goal) {
    it.goal = t.goal
    if (t.unit) it.unit = t.unit
  }
  if (t.checks && t.checks.length && !it.reps && k !== 'read') {
    const ch = t.checks
      .map(s => s.trim())
      .filter(Boolean)
      .map(s => ({ t: s }))
    if (ch.length) it.checks = ch
  }
  if (t.block) it.block = t.block
  if (t.with?.length) it.with = JSON.parse(JSON.stringify(t.with))
  if (t.place) it.place = { ...t.place }
  if (t.linked) it.linked = JSON.parse(JSON.stringify(t.linked))
  setKind(it, t.kind ?? builtinKind(moduleIdOf(it)))
  const free = freeByNature(it),
    rar = t.rar !== builtinRarity(moduleIdOf(it)) ? t.rar : undefined
  // its colour: the template's, else the activity's own (core/colours.ts), else blue
  it.prio = [t.prio, rar, colourOf(kindOf(it))].find(isRarityId) ?? (free || t.free ? 'routine' : 'steady')
  // a grey one from a time when grey was free or optional stays that
  setOptional(it, t.free ?? (free || (t.prio ?? rar) === 'routine'))
  if (it.kind === 'open') {
    const u = usualOf(moduleIdOf(it))
    it.m = u?.usual ?? (t.m || OPEN_MINUTES)
    if (u && u.times.length >= ENOUGH) it.est = it.m
  }
  if (t.est !== undefined && t.est === it.m) it.est = t.est
  used.add(it.id)
  return it
}
const builtinRarity = (id: string) => builtinModules().find(m => m.id === id)?.rarity
/** Give a task a kind of time. Open and filling tasks have no sets, so a task with sets keeps to the clock. */
export function setKind(it: Item, kind: Item['kind'] | null) {
  if (!kind) delete it.kind
  else it.kind = isRepCard(it) ? 'clock' : kind
}
/** A template as tasks: itself, then what is inside it. */
export const mkAll = (t: CardTpl, used: Set<string>, date?: string): Item[] => {
  const host = mkFrom(t, used, date)
  return [host, ...(t.inside || []).map(k => ({ ...mkFrom(k, used, date), parent: host.id }))]
}
export const fromTpl = (tpl: CardTpl[], date?: string, used = new Set<string>()) =>
  tpl.flatMap(t => mkAll(t, used, date))

/** The day's bedtime: its own, or the usual one from Settings (supporting past-midnight bedtimes like 01:00/02:00). */
export const bedOf = (d: Day): number | undefined => {
  const date = d.date || viewDate()
  let bed = resolveBedtimeMs({
    dayStartMs: atDate('00:00', date),
    bedMs: d.bed || undefined,
    bedtime: bedTimeFor(date),
    wokeAt: d.wokeAt,
    wakeTime: wakeTimeFor(date),
  })
  // a plan that starts late (say 11:30, or a night shift) has its bedtime after that start, never before it
  if (bed && !d.wokeAt && d.planStart && bed < d.planStart - 36e5) bed += 864e5
  return bed
}

/** Nothing is open on today, but it was only logged and goes on (core/logged.ts). It is over at bedtime, or at midnight. */
export const dayGoesOn = (d = D()) => {
  const bed = bedOf(d)
  return isViewingToday() && !todo().length && goesOn(d, bed ? Date.now() >= bed : LIVE_DATE < today())
}

/** The day has begun, but no clock ran on it yet: the first task is ready and waits for Start. */
export const waitsForStart = (d = D()) =>
  !!d.startedAt &&
  isViewingToday() &&
  !S.timer &&
  !d.items.some(i => (i.startAt ?? 0) >= d.startedAt! || (i.doneAt ?? 0) > d.startedAt!)

/** When the day begins for framing it. In the plan creator the wake-up node sets the plan's start, so that is it. */
export const wokeOf = (d: Day) => d.wokeAt || (S.drafting ? d.planStart : undefined)

/** Turn a typed "HH:MM" clock time into a timestamp on the viewed day, rolling 00:00–04:59 to tonight when appropriate. */
export function clockAtForDay(clock: string, excludeId?: string): number {
  const d = D(),
    date = viewDate()
  let latestItemMs: number | undefined
  for (const it of d.items) {
    if (it.id === excludeId || it.status === 'dropped' || it.draft) continue
    const t = it.at ?? it.doneAt
    if (typeof t === 'number' && isFinite(t) && (latestItemMs == null || t > latestItemMs)) latestItemMs = t
  }
  return resolveClockForDay(clock, date, {
    now: isViewingToday() && !S.drafting ? Date.now() : undefined,
    bedMs: bedOf(d),
    wakeMs: wokeOf(d),
    latestItemMs,
  })
}

/** Is free time lit up on the tree (the `free` switch)? Off until switched on: it stays in the background. */
export const freeShown = () => S.set.freeView === true
/**
 * Free time of any kind: "Free time" itself, and what one does in it (gaming, a film, whatever fills a gap or sits in
 * a free part of the day). The tree draws it as a faint band. Said to be a must-do, it is a task.
 */
export const isLeisure = (it: Item, blocks = D().blocks) =>
  !it.draft &&
  !isRep(it) &&
  (!it.prio || isOptional(it)) &&
  (freeByNature(it) || roleOf(blocks, it.block) === 'free')

/** A day nobody has touched. Breaks are off by themselves (core/rests.ts); a day from before keeps what it had. */
const emptyDay = (date: string): Day => ({
  date,
  items: [],
  coffee: [],
  brief: {},
  ...(date >= LIVE_DATE ? { gap: newGap(S.set.gap) } : {}),
})

/** What was made ready in the drawing that is going on: the day, its list of tasks and how long that was. */
let drawn: Map<Day, [Item[], number]> | null = null
/**
 * Everything `fn` draws looks at the same day, so the day is made ready once, not for each of the hundreds of times it is
 * asked for. Only for drawing: what changes tasks runs outside it.
 */
export function inOneDrawing<T>(fn: () => T): T {
  if (drawn) return fn()
  drawn = new Map()
  try {
    return fn()
  } finally {
    drawn = null
  }
}
function normalizeDay(d: Day, date: string): Day {
  const was = drawn?.get(d)
  if (was && was[0] === d.items && was[1] === d.items.length) return d
  if (!d.date) d.date = date
  if (!d.items) d.items = []
  migrate(d)
  if (!d.coffee) d.coffee = []
  drawn?.set(d, [d.items, d.items.length])
  return d
}

/** Is Edit open on today? */
export const onEditToday = () =>
  S.screen === 'edit' && !S.drafting && !S.preview && !S.onboardingReplay && isViewingToday()
/** Is what happens now a change to Edit's copy of today (core/editDraft.ts), not to today itself? */
export const editing = () => !S.live && onEditToday()

/** The currently viewed day (S.viewDate), always ready: migrated, with items and coffee lists. In Edit, today is a copy. */
export const D = (): Day => {
  if (S.drafting) {
    if (!S.draft) S.draft = { date: draftDate(), brief: {} } as Day
    return normalizeDay(S.draft, draftDate())
  }
  return editing() ? editCopy() : viewedDay()
}
/** Edit's copy of today, made now if there is none yet. */
export const editCopy = (): Day => {
  if (S.edit?.date !== LIVE_DATE) {
    const live = JSON.stringify(liveDay())
    S.edit = { date: LIVE_DATE, base: JSON.parse(live), day: JSON.parse(live), undo: [] }
  }
  return normalizeDay(S.edit.day, LIVE_DATE)
}
/** Is a change to today that is made now (a pasted plan, a new activity) one for Edit's copy, whatever day is open? */
export const editOwnsToday = () => !S.live && S.screen === 'edit' && !S.preview && !S.onboardingReplay
/** The day on screen itself, never Edit's copy of it. */
const viewedDay = (): Day => {
  const vd = viewDate()
  if (!S.day) {
    S.day = S.days.get(vd) || emptyDay(vd)
  }
  normalizeDay(S.day, vd)
  S.days.set(S.day.date || vd, S.day)
  return S.day
}

/** Put another day in the place of the one on screen (in Edit: of the copy of today). */
export function putDay(day: Day) {
  if (S.drafting) S.draft = day
  else if (editing()) {
    D()
    S.edit!.day = day
  } else {
    S.day = day
    S.days.set(day.date || viewDate(), day)
  }
  D()
}

/** Today's live day (LIVE_DATE) itself, whatever is on screen: never Edit's copy of it. */
export const liveDay = (): Day => {
  if (isViewingToday()) return viewedDay()
  let d = S.days.get(LIVE_DATE)
  if (!d) {
    d = normalizeDay(emptyDay(LIVE_DATE), LIVE_DATE)
    S.days.set(LIVE_DATE, d)
  } else {
    normalizeDay(d, LIVE_DATE)
  }
  return d
}

/** Switch the in-memory viewed day to `date`, preserving the previous day in `S.days`. */
export function setViewedDay(date: string, loaded?: Day | null): Day {
  const prev = viewDate()
  if (S.day && (!S.day.date || S.day.date === prev)) {
    S.days.set(prev, S.day)
  }
  S.viewDate = date
  let next = S.days.get(date)
  if (!next) {
    next = normalizeDay(loaded || emptyDay(date), date)
    S.days.set(date, next)
  } else {
    normalizeDay(next, date)
  }
  S.day = next
  return next
}

/**
 * Resolve presentation mode for a day:
 * - Non-live days (past/future) always stay in Plan Editor ('edit').
 * - Explicit `d.mode === 'edit'` stays in 'edit'.
 * - Explicit `d.mode === 'play'` enters 'play' even on an empty/draft-only today (Empty Plan State).
 * - Unconfigured empty days (no real non-draft activities) default to 'edit'.
 * - Started today (`d.startedAt`) defaults to 'play'.
 * - Play-first: an onboarded user with a plan on an unstarted today opens directly in 'play'
 *   (without auto-stamping `startedAt`).
 */
export function resolveMode(
  d: Pick<Day, 'date' | 'items' | 'startedAt' | 'mode'>,
  opts: { viewDate?: string; liveDate?: string; onboarded?: boolean } = {},
): 'play' | 'edit' {
  const live = opts.liveDate ?? LIVE_DATE
  const vd = opts.viewDate ?? (d.date || live)
  if (vd !== live) return 'edit'
  if (d.mode === 'edit') return 'edit'
  if (d.mode === 'play') return 'play'
  const has = Array.isArray(d.items) && d.items.some(i => i.status !== 'dropped' && !i.draft)
  if (!has) return 'edit'
  if (d.startedAt) return 'play'
  return opts.onboarded ? 'play' : 'edit'
}

/** Is there a plan to play: at least one non-draft activity on the viewed day. */
export const hasPlan = () => D().items.some(i => i.status !== 'dropped' && !i.draft)
/** Is there anything to play: a plan of only free time has nothing. */
export const hasTasks = () => D().items.some(i => i.status !== 'dropped' && !i.draft && !isFreeTime(i))
/** Is today being lived rather than planned: today, on Play. */
export const isPlay = () => {
  if (S.drafting) return false
  if (S.preview) return true
  if (S.screen) return viewDate() === LIVE_DATE && S.screen === 'play'
  return (
    resolveMode(D(), { viewDate: viewDate(), liveDate: LIVE_DATE, onboarded: S.set.onboarded }) === 'play'
  )
}
/** Play-first ready state: Play mode on today before `startedAt` has been stamped. */
export const isPlayReady = () => isPlay() && !D().startedAt
export const lastDone = () => {
  const dn = topLevel(D().items).filter(i => i.status === 'done')
  return dn[dn.length - 1]
}
/** Break between cards, minutes. */
export const gap = () => D().gap ?? 5
export const isRep = isRepCard
/** Reps (or 1) still to do. */
export const left = (it: Item) => (isRep(it) ? (it.reps || 0) - (it.repsDone || 0) : 1)
/** Default rest between a card's reps, minutes (Settings → rest between reps). */
export const restDef = () => S.set.rest ?? 5
/** Rest between this card's reps, minutes. */
export const rest = (it: Item) => restOf(it, restDef())
/** Has the card's current rep begun (its timer exists on today)? Then the rest before it is over. */
export const inRep = (it: Item) => isViewingToday() && !!S.timer && S.timer.id === tid(it)
/** Minutes this card still needs, including the rests between its reps (none after the last). */
export const dur = (it: Item) =>
  (it.kind === 'fill' || it.until || isFreeTime(it)) && it.status === 'todo' && fills.has(it.id)
    ? fills.get(it.id)!.min
    : it.quick
      ? 0
      : Math.max(
          it.status === 'todo' ? 1 : 0,
          minutesLeft(it, rest(it), inRep(it)) +
            leadLeft(it) +
            roundBreaks(it) -
            Math.floor(heldMs(it) / 60000),
        )
/** What of the cooking before a meal is still to come. */
const leadLeft = (it: Item) =>
  it.status !== 'todo'
    ? 0
    : Math.max(0, leadOf(it, D().items) - (it.startAt ? (Date.now() - it.startAt) / 60_000 : 0))

/**
 * Long enough for focus rounds, and something one concentrates on. Lunch or a walk with a set length is one countdown,
 * and something nobody knows with a fixed time is an appointment: the dentist makes no break after 25 minutes.
 */
export const canRound = (it: Item) =>
  !countsUp(it) &&
  !it.until &&
  !it.parent &&
  (it.type === undefined || (it.type as string) === 'timer') &&
  (builtinKind(moduleIdOf(it)) ?? (typeof it.at === 'number' ? 'open' : 'clock')) === 'clock' &&
  roundsOf({ ...it, kind: 'clock' }, pomoLens(S.set.pomo)).n > 1
/** Did the person choose rounds for this activity? One that has finished a round already goes on that way. */
export const inRounds = (it: Item) => roundsDone(it) > 0 || S.set.inRounds?.[moduleIdOf(it)] === true
/** From this many minutes on it is worth asking how it goes on. */
const LONG = 50
/** A long task that never said whether it goes on in one go or in rounds. One that was begun before isn't asked about. */
export const roundsOpen = (it: Item) =>
  it.m >= LONG && canRound(it) && S.set.inRounds?.[moduleIdOf(it)] === undefined && !it.held
/** The focus rounds of a task: one, unless somebody chose rounds for it. A long task is never cut up by itself. */
export const rounds = (it: Item) =>
  roundsOf({ ...it, kind: inRounds(it) && canRound(it) ? 'clock' : 'open' }, pomoLens(S.set.pomo))
/** Focus rounds of the task under way that are over. */
export const roundsDone = (it: Item) => (inRep(it) ? S.timer!.rounds : heldOf(it)?.rounds) || 0
/** Minutes of break between the rounds still to come, with what is left of the one going on. */
function roundBreaks(it: Item) {
  const r = rounds(it)
  if (r.n < 2 || it.status !== 'todo') return 0
  const on = S.rest?.itemId === it.id && S.rest.kind === 'rep' && isViewingToday()
  return breaksLeft(r, roundsDone(it)) + (on ? Math.max(0, Math.ceil(restRemaining(S.rest!) / 60000)) : 0)
}
/** What the timer of the task under way shows, ms: counting up (open, filling), or down to the end of the round. */
export function shownMs(it: Item) {
  const el = S.timer && S.timer.id === tid(it) ? elapsed() : heldMs(it)
  if (countsUp(it)) return el
  const r = rounds(it)
  const at = roundsDone(it) + 1
  return (at < r.n ? at * r.focus : it.m) * 60000 - el
}
/** How much room each filling task has right now, as project() last worked it out. */
const fills = new Map<string, { min: number; end: FillEnd }>()
/** What a filling task has: its minutes, and what ends it. */
export const fillOf = (it: Item) => fills.get(it.id)
const flowOf = (i: Item): Flow => ({
  id: i.id,
  min: i.kind === 'fill' ? i.m : dur(i),
  gb: i.gb,
  at: i.at,
  around: i.around,
  kind: i.kind,
  block: i.block,
})
/** What decides the length of a day's filling tasks. */
export const fillOpts = (d: Day): FillOpts => ({
  gap: d.gap ?? 5,
  bed: bedOf(d),
  blocks: d.blocks,
  time: by => timeOn(by, d.date || viewDate()),
})
/** Minutes a task holds its place with when tasks are put in time order: a filling one gives way. */
const holds = (it: Item) => (it.kind === 'fill' ? 0 : dur(it))
export const title = (it: Item) =>
  it.t || (DEF[it.k] && DEF[it.k].t) || txt(langId(S.set.lang), it.draft ? 'New task' : 'Activity')
/** Title and description to show for a card. */
export const info = (it: Item) => {
  if (it.extra || !DEF[it.k]) return { t: title(it), d: ownNote(it.d) }
  if (it.shrunk) return { t: it.t, d: DEF[it.k].t + ' → ' + it.t }
  // a description of the card's own (from an edited module or an imported plan) wins over the built-in one
  const own = ownNote(it.d)
  const d = own || ownNote(S.set.desc?.[it.k])
  return { t: title(it), d }
}
/** A real task still to do: not an unfinished draft, not free time, not an open counter, and not inside another one. */
export const isOpenTask = (i: Item, _n?: number, all = D().items) =>
  i.status === 'todo' && !i.draft && !isFreeTime(i) && !isOpenCounter(i) && !isInside(i, all)
/** Open real tasks still to do. */
export const todo = () => D().items.filter(isOpenTask)
/** The card being done now (only on today once the day has started; never an unfinished draft). */
export const cur = () => (isViewingToday() && D().startedAt ? todo()[0] : null)

/** Timer id: card id plus rep number, so each rep has its own timer. */
export const tid = (c: Item | null | undefined) => (c ? c.id + '#' + (isRep(c) ? c.repsDone || 0 : 0) : '')
export const tOf = (it: Item) => isViewingToday() && !!S.timer && S.timer.id.split('#')[0] === it.id
/** The fixed time of a task that isn't begun and is more than 5 minutes off: until then there is nothing to do, so it isn't "now". */
export const freeUntil = (it: Item | null | undefined, now = Date.now(), least = 5 * 60_000) => {
  // dinner that waits for the evening is not "now" either
  const at = it && (it.at ?? (isLaid(it) ? it.around : undefined))
  return it?.status === 'todo' &&
    typeof at === 'number' &&
    at - now > least &&
    !it.startAt &&
    !it.repsDone &&
    !tOf(it)
    ? at
    : undefined
}
/** Milliseconds on the running timer. */
export const elapsed = () => (S.timer ? S.timer.acc + (S.timer.run ? Date.now() - S.timer.run : 0) : 0)
/** What was put aside of the set it is at now; an earlier set's is over. */
const heldOf = (it: Item) =>
  it.held && !inRep(it) && it.status === 'todo' && it.held.set === (it.repsDone || 0) ? it.held : undefined
/** How long its clock had run when it was put aside for something else, ms. */
export const heldMs = (it: Item) => heldOf(it)?.ms || 0
/** A running clock for this task: from nothing, or from where it was when something came in between. */
export function clockFor(it: Item): Timer {
  const h = heldOf(it)
  return {
    date: LIVE_DATE,
    id: tid(it),
    acc: h?.ms || 0,
    run: Date.now(),
    warned: false,
    rang: false,
    ...(h?.rounds ? { rounds: h.rounds } : {}),
  }
}
/** The clock as it is now, to go on with later (an undo): the time in between isn't counted, and none is lost. */
export function keepClock(): (() => Timer) | null {
  const t = S.timer && { ...S.timer, acc: elapsed() }
  return t && (() => ({ ...t, run: t.run ? Date.now() : null }))
}

/** Date-safe timeline anchor for a day (past & future days default to that day's own date, never today's clock). */
export const dayAnchor = (d: Day, now = Date.now()) => {
  const date = d.date || viewDate()
  const def = date !== LIVE_DATE ? d.wokeAt || atDate('09:00', date) : undefined
  return timelineAnchor(d, now, LIVE_DATE, def)
}

/** Is the plan told from the present moment (today, once started or with no planned start)? See flowStarts `live`. */
export const flowsFromNow = (d: Day) =>
  (d.date || viewDate()) === LIVE_DATE && (!!d.startedAt || !d.planStart)

const entryOf = (i: Item): PlanEntry => ({
  id: i.id,
  min: isFreeTime(i) ? i.m : isOpenCounter(i) ? 0 : holds(i),
  at: i.at,
  free: isFreeTime(i) || isOpenCounter(i),
  fill: i.kind === 'fill',
})
/** Start time (ms) of every card still to do, and when the tasks will be finished (free time doesn't count). */
export function project() {
  const d = D(),
    now = Date.now(),
    anchor = dayAnchor(d, now),
    c = cur(),
    play = isPlay(),
    onToday = isViewingToday(),
    live = flowsFromNow(d),
    r = S.rest,
    resting =
      onToday && r?.kind === 'break' && !r.waiting && r.date === LIVE_DATE
        ? { itemId: r.itemId, end: r.startedAt + r.minutes * 60000 }
        : null,
    out: Record<string, number> = {}
  let t = anchor
  // In Edit mode, unfinished draft leaves reserve their placeholder slot in the timeline; in Play mode, skip them.
  const all = topLevel(d.items).filter(i => i.status === 'todo' && (!play || !i.draft)),
    // free time takes no room: the tasks flow as if it weren't there
    open = all.filter(i => !isFreeTime(i)),
    flow = open.some(i => i.kind === 'fill') ? open.map(flowOf) : [],
    fo = fillOpts(d)
  fills.clear()
  open.forEach((it, i) => {
    const timed = onToday && !!c && it.id === c.id && !!S.timer && S.timer.id === tid(c)
    if (it.kind === 'fill') {
      const at = timed ? now - elapsed() : flowStart(it, i === 0 ? null : t, anchor, gap(), live, dur(it))
      fills.set(it.id, fillLen(flow, i, at, fo))
    }
    if (it.until) {
      // "until about 14:00": the time from its start until then, or its usual length once that is over
      const at = timed ? now - elapsed() : flowStart(it, i === 0 ? null : t, anchor, gap(), live, dur(it)),
        room = Math.floor((it.until - at) / 60000),
        own = fills.get(it.id)
      if (room > 0) fills.set(it.id, { min: own ? Math.min(own.min, room) : room, end: 'by' })
      else if (own && it.kind !== 'fill') fills.delete(it.id)
    }
    // a pinned leaf keeps its clock time (until it is the one running)
    let start = flowStart(it, i === 0 ? null : t, anchor, gap(), live, dur(it)),
      end = start + dur(it) * 60000
    if (timed) {
      const el = elapsed()
      start = now - el
      end = now + Math.max(0, dur(it) * 60000 - el)
    } else if (resting && it.id === resting.itemId && start < resting.end) {
      // the break before it is still running
      start = resting.end
      end = start + dur(it) * 60000
    }
    out[it.id] = start
    t = end
  })
  if (open.length < all.length) {
    const free = placeFree(all.map(entryOf), out, anchor, fo.bed)
    for (const [id, f] of Object.entries(free)) {
      out[id] = f.start
      fills.set(id, { min: f.min, end: 'own' })
    }
  }
  return { map: out, end: live ? Math.max(t, anchor) : t }
}

/** When a task ends if the plan is followed (the one being timed: when its time is up). */
export const endOf = (it: Item, p = project()) => {
  const e = p.map[it.id] + dur(it) * 60000
  return cur()?.id === it.id && S.timer?.id === tid(it) ? Math.max(Date.now(), e) : e
}
/** When this task alone would be finished, started now (or already under way). */
export const soloEnd = (it: Item) =>
  cur()?.id === it.id && S.timer?.id === tid(it) ? endOf(it) : Date.now() + dur(it) * 60000

/**
 * When what the day is about is done (core/doneBy.ts), and the fixed items that come after that. `end`: when everything that isn't free time is over. `over`: the must-dos are done already.
 */
export function finish(p = project()): { tasks: number; later: Item[]; end: number; over: boolean } {
  const d = D(),
    all = d.items.filter(i => isOpenTask(i) && p.map[i.id] !== undefined),
    free = d.items.some(i => i.status === 'todo' && isFreeTime(i)),
    real = all.filter(i => !isOptional(i, d.blocks)),
    end = real.length === all.length ? p.end : Math.max(0, ...real.map(i => endOf(i, p)))
  const by = decidingNow(all, d)
  let open = by.open
  if (!open.length && (all.length || free)) {
    // only free time is left, or what comes after: the number stays at the last thing done
    const last = by.at || Math.max(0, ...d.items.filter(i => i.status === 'done').map(i => i.doneAt || 0))
    if (last) return { tasks: last, later: [], end: last, over: true }
    open = all
  }
  return {
    ...doneByOf(open, all, d.blocks, i => ({ start: p.map[i.id], end: endOf(i, p) }), p.end),
    end: end || p.end,
    over: false,
  }
}
/** The open tasks done by is about. A day from before tasks had colours that say something is read as it was then. */
export const decidingNow = (open: Item[], d = D()): ReturnType<typeof deciding> =>
  open.length && !open.some(i => i.prio)
    ? { open: mustOf(open, d.blocks), over: false }
    : deciding(d.items, open, d)
/** What the day was done with, once it is: the big one, or where the mark was put. */
export const finishedWith = (d = D()): string | undefined =>
  d.items.find(i => i.id === d.doneAfter && i.status === 'done')?.id ??
  d.items.filter(i => i.prio === 'anchor' && i.status === 'done' && !i.logged).at(-1)?.id
/** What comes after done by: it is no part of the progress, and not doing it is never a miss. */
export function afterDone(p = project()): Set<string> {
  const d = D(),
    open = onPlan(p),
    { open: counts, over } = decidingNow(open, d),
    out = new Set<string>()
  if (!over && !counts.length) return out
  for (const i of open) if (!counts.includes(i)) out.add(i.id)
  for (const i of d.items) if (i.status === 'done' && i.aft) out.add(i.id)
  for (const i of d.items) if (i.parent && out.has(i.parent)) out.add(i.id)
  return out
}
/** Before it is ticked: finished tasks stand on top, so it keeps that it came after done by. */
export const keepAfter = (it: Item) => {
  if (afterDone().has(it.id)) it.aft = 1
}
/** The tasks that are still to do and have a place on the plan. */
const onPlan = (p: ReturnType<typeof project>) =>
  D().items.filter(i => isOpenTask(i) && p.map[i.id] !== undefined)

/** The task whose end is the done-by time. None when nothing is left to do. */
export function decides(p = project()): Item | undefined {
  const f = finish(p)
  if (f.over) return
  const l = decidingNow(onPlan(p)).open
  return l.find(i => endOf(i, p) === f.tasks) ?? l.at(-1)
}

/**
 * The one done-by calculation. Every "done by" in the app comes from here: the big number, the Play card, the end of
 * the tree, the list, the notification and the import preview. `open`: the tasks that decide it, in plan order
 * (core/doneBy.ts); `all`: every task still to do. `later`: the fixed ones that come after it.
 */
export function doneByOf(
  open: Item[],
  all: Item[],
  blocks: Day['blocks'],
  span: (i: Item) => TaskSpan,
  planEnd: number,
): { tasks: number; later: Item[] } {
  const last = Math.max(0, ...open.map(i => span(i).end)) || planEnd
  // what has a fixed time later is only named
  if (open.some(i => i.prio))
    return {
      tasks: last,
      later: all.filter(i => !open.includes(i) && typeof i.at === 'number' && span(i).start >= last),
    }
  // with named blocks every must-do counts, a late fixed one too: that is what "must-dos done by" says
  if (blocks?.length) return { tasks: last, later: [] }
  const f = splitFinish(open.map(i => ({ id: i.id, ...span(i), fixed: typeof i.at === 'number' })))
  return { tasks: f.tasks ?? planEnd, later: open.filter(i => f.later.includes(i.id)) }
}
interface TaskSpan {
  start: number
  end: number
}

/** When the tasks would be done, and when the last one of all ends, if the day's tasks were these. Changes nothing. */
export function finishIf(items?: Item[]): { tasks: number; last: number; by: string } {
  const d = D(),
    was = d.items
  try {
    if (items) d.items = items
    const p = project()
    return { tasks: finish(p).tasks, last: p.end, by: doneByAt(p) }
  } finally {
    d.items = was
    project()
  }
}

/** The fixed times of the viewed day that can't be kept: over already, or something else is still going then. */
export function pinIssues(p = project()): Record<string, PinIssue & { by?: Item }> {
  const out: Record<string, PinIssue & { by?: Item }> = {}
  if (isViewingPast()) return out
  const c = cur(),
    now = isViewingToday() ? Date.now() : null
  let prev: Item | undefined
  for (const it of D().items) {
    if (p.map[it.id] === undefined || it.status !== 'todo' || isFreeTime(it)) continue
    const under = !!c && c.id === it.id && inRep(it) // being done right now
    const w = typeof it.at === 'number' && !under ? pinIssue(it.at, p.map[it.id], now) : null
    if (w) out[it.id] = { ...w, ...(prev ? { by: prev } : {}) }
    prev = it
  }
  return out
}

/**
 * When leaf `id` would start if the plan were in this order (and pinned to `at`, if given). Nothing is changed: used
 * to show the time on a leaf while it is dragged.
 */
export function startIf(order: string[], id: string, at?: number): number | undefined {
  const d = D(),
    was = d.items,
    byId = new Map(was.map(i => [i.id, i]))
  const { at: _pin, ...free } = byId.get(id) ?? ({} as Item)
  byId.set(id, (at === undefined ? free : { ...free, at }) as Item)
  try {
    d.items = order.map(x => byId.get(x)).filter((i): i is Item => !!i)
    return project().map[id]
  } finally {
    d.items = was
  }
}

/** When task `id` would start with these tasks on the day. Nothing is changed. */
export function startWith(items: Item[], id: string): number | undefined {
  const d = D(),
    was = d.items
  try {
    d.items = items
    return project().map[id]
  } finally {
    d.items = was
  }
}

/**
 * Keep the viewed day's leaves in time order (core/timeline.ts chronoOrder): a pinned leaf moves up past anything still
 * going at its time. The running leaf stays first. Its fixed time itself never changes: when the plan can't hold it,
 * pinIssues says so. Returns true if the order changed (the caller saves).
 */
export function keepChrono(): boolean {
  const d = D(),
    play = isPlay(),
    inner = new Set(d.items.filter(i => isInside(i, d.items))),
    isOpen = (i: Item) => i.status === 'todo' && (!play || !i.draft) && !inner.has(i),
    td = d.items.filter(isOpen)
  if (td.length < 2) return false
  let ids = chronoOrder(
    td
      .filter(i => !isFreeTime(i))
      .map(i => ({ id: i.id, min: holds(i), gb: i.gb, at: i.at, around: i.around })),
    dayAnchor(d, Date.now()),
    gap(),
    isViewingToday() && !!d.startedAt,
    flowsFromNow(d),
  )
  if (ids.length < td.length) ids = orderFree(td.map(entryOf), ids, project().map)
  if (ids.every((id, k) => id === td[k].id)) return false
  const byId = new Map(td.map(i => [i.id, i]))
  let k = 0
  d.items = d.items.map(i => (isOpen(i) ? byId.get(ids[k++])! : i))
  return true
}

/**
 * A pin the plan can really hold: leaf `id` placed at `order` (ids in plan order) and pinned to `at` can't start
 * before the open leaf above it ends. Returns the time to save (rounded up to the minute).
 */
export function validPin(id: string, at: number, order: string[]): number {
  const d = D(),
    play = isPlay(),
    byId = new Map(d.items.map(i => [i.id, i])),
    k = order.indexOf(id)
  const before = (k < 0 ? [] : order.slice(0, k))
    .map(x => byId.get(x))
    .filter((i): i is Item => !!i && i.status === 'todo' && (!play || !i.draft) && !isFreeTime(i))
    .map(i => ({ id: i.id, min: holds(i), gb: i.gb, at: i.at }))
  const t = clampPin(before, at, dayAnchor(d, Date.now()), gap())
  return t === at ? at : Math.ceil(t / 6e4) * 6e4
}

/**
 * The viewed day's real free time (core/timeline.ts freeWindows): the gaps between the open activities (each from
 * the start of its break to its end), clipped to wake → bedtime, plus any "Free time" leaves. On today it only counts
 * what is still ahead (from now). One source for the tree's finish line, the bedtime node and the free-time filter.
 */
export function dayFree(): FreeTime & { wakeMs: number; bedMs: number } {
  const d = D(),
    now = Date.now(),
    p = project(),
    play = isPlay()
  const bounds = dayWakeBedBounds({
    dayStartMs: atDate('00:00', d.date || viewDate()),
    wokeAt: wokeOf(d),
    wakeTime: wakeTimeFor(d.date || viewDate()),
    bedMs: bedOf(d),
    bedtime: bedTimeFor(d.date || viewDate()),
  })
  const busy: TimeSpan[] = [],
    free: TimeSpan[] = []
  d.items
    .filter(i => i.status === 'todo' && (!play || !i.draft) && p.map[i.id] !== undefined)
    .forEach(it => {
      const s = p.map[it.id],
        e = s + dur(it) * 60000
      if (isFreeTime(it) || it.kind === 'fill') return free.push({ t0: s, t1: e })
      const brk = !busy.length || typeof it.at === 'number' ? 0 : (it.gb ?? gap()) * 60000
      busy.push({ t0: s - brk, t1: e })
    })
  // free time starts when the day does. Without a usual wake-up time that is the start shown on the tree, not a guess
  // hours before it
  const up =
      wokeOf(d) || wakeTimeFor(d.date || viewDate())
        ? bounds.wakeMs
        : Math.max(bounds.wakeMs, d.planStart ?? dayAnchor(d, now)),
    from = isViewingToday() ? Math.max(bounds.wakeMs, now) : up
  return { ...freeWindows(busy, from, bounds.bedMs, free), wakeMs: bounds.wakeMs, bedMs: bounds.bedMs }
}

/**
 * How far off the finish time may be, minutes: from how much the open tasks still to come vary. 0: nothing is open, or
 * a fixed task comes later and there is time enough before it.
 */
export function fuzz(p = project()): number {
  const d = D()
  const list = decidingNow(onPlan(p), d).open.sort((a, b) => p.map[a.id] - p.map[b.id])
  let sum = 0,
    before = 0
  for (const i of list) {
    if (typeof i.at === 'number' && before)
      sum = Math.max(0, Math.sqrt(sum) - Math.max(0, (p.map[i.id] - before) / 60000)) ** 2
    // a length somebody said is no guess
    if (i.kind === 'open' && knownBy(i, 'm') !== 'told') {
      const u = usualOf(moduleIdOf(i)),
        off = u && u.times.length > 2 ? Math.max(1, u.spread) : (u?.usual ?? i.m) * 0.4
      sum += off * off
    }
    before = Math.max(before, endOf(i, p))
  }
  return sum ? Math.max(1, Math.round(Math.sqrt(sum))) : 0
}

/** How unsure the done-by time still is, minutes either way. 0: certain, or the day is over. */
/** Once the day has begun Play says plain times. What was only a guess is still kept with the day. */
const plainTimes = () => S.screen === 'play' && isPlay() && !!D().startedAt
/** The "~" in front of a guess, where there is one. */
export const rough = () => (plainTimes() ? '' : '~')
export const unsureBy = (p = project()) => (plainTimes() || isViewingPast() || finish(p).over ? 0 : fuzz(p))

/** The done-by time in words: "~16:02" while a length is uncertain, "16:02" once it isn't. The same sign everywhere. */
export const doneByAt = (p = project()) => (unsureBy(p) ? '~' : '') + hm(finish(p).tasks)

/** The tasks that make it uncertain: open ones still to come, whose length nobody can say. */
export const unsure = (p = project()): Item[] =>
  decidingNow(onPlan(p)).open.filter(i => i.kind === 'open' && knownBy(i, 'm') !== 'told')
