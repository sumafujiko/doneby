// The day's plan: building today from the template, card lengths, and when each card will start.
// No DOM here, so it can be tested and reused (play mode, list view, a future app).
import type { CardTpl, Day, Item } from './types'
import { DEF } from './content'
import { S } from './state'
import { atToday, pad, today } from './time'
import { carryOver } from './dayroll'
import { uid } from './util'
import { migrate } from './migrate'
import { isRepCard, minutesLeft, restOf } from './reps'
import { chronoOrder, timelineAnchor } from './timeline'

/**
 * The plan's date: the day this page was opened on, or yesterday's while a plan started then is still under way
 * (nights and late evenings run past midnight; see core/dayroll.ts). The app keeps working on it until reload.
 */
export const DATE = (() => {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  const y = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
  try {
    if (
      typeof localStorage !== 'undefined' &&
      carryOver(JSON.parse(localStorage.getItem('dp-' + y) || 'null'), Date.now())
    )
      return y
  } catch {
    /* unreadable: open today */
  }
  return today()
})()

/** A day item from a template. `used` keeps ids unique within the day. */
export const mkFrom = (t: CardTpl, used: Set<string>): Item => {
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
  if (t.checks && t.checks.length && !it.reps && k !== 'read') {
    const ch = t.checks
      .map(s => s.trim())
      .filter(Boolean)
      .map(s => ({ t: s }))
    if (ch.length) it.checks = ch
  }
  used.add(it.id)
  return it
}
export const fromTpl = (tpl: CardTpl[]) => {
  const used = new Set<string>()
  return tpl.map(t => mkFrom(t, used))
}

/** Today, always ready: created from the template if empty, migrated, with a coffee list. */
/** The day's bedtime: its own, or the usual one from Settings (the next one after the day began). */
export const bedOf = (d: Day): number | undefined => {
  if (d.bed) return d.bed
  if (!S.set.bedtime) return undefined
  let t = atToday(S.set.bedtime)
  const ref = d.wokeAt || d.startedAt || Date.now()
  if (t < ref - 36e5) t += 864e5
  return t
}

export const D = (): Day => {
  if (!S.day) S.day = { date: DATE, brief: {} } as Day
  // a new day (and a reset one) starts empty: the user picks the first task (the saved day is one click away)
  if (!S.day.items) S.day.items = []
  migrate(S.day)
  if (!S.day.coffee) S.day.coffee = []
  return S.day
}

/** Is there a plan to play: at least one non-draft activity on today's plan. */
export const hasPlan = () => D().items.some(i => i.status !== 'dropped' && !i.draft)
/** Play mode: the day has started, there is a plan, and the user hasn't gone back to editing. Edit mode otherwise. */
export const isPlay = () => {
  const d = D()
  return !!d.startedAt && hasPlan() && (d.mode ?? 'play') === 'play'
}
export const lastDone = () => {
  const dn = D().items.filter(i => i.status === 'done')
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
/** Has the card's current rep begun (its timer exists)? Then the rest before it is over. */
export const inRep = (it: Item) => !!S.timer && S.timer.id === tid(it)
/** Minutes this card still needs, including the rests between its reps (none after the last). */
export const dur = (it: Item) => minutesLeft(it, rest(it), inRep(it))
export const title = (it: Item) => it.t || (DEF[it.k] && DEF[it.k].t) || (it.draft ? 'New leaf' : 'Activity')
/** Title and description to show for a card. */
export const info = (it: Item) => {
  if (it.extra || !DEF[it.k]) return { t: title(it), d: it.d || '' }
  if (it.shrunk) return { t: it.t, d: 'Smaller version of: ' + DEF[it.k].t }
  const d = (S.set.desc && S.set.desc[it.k]) || DEF[it.k].d
  return { t: title(it), d }
}
/** Open real tasks still to do (skips unfinished draft placeholders). */
export const todo = () => D().items.filter(i => i.status === 'todo' && !i.draft)
/** The card being done now (only once the day has started; never an unfinished draft). */
export const cur = () => (D().startedAt ? todo()[0] : null)

/** Timer id: card id plus rep number, so each rep has its own timer. */
export const tid = (c: Item | null | undefined) => (c ? c.id + '#' + (isRep(c) ? c.repsDone || 0 : 0) : '')
export const tOf = (it: Item) => !!S.timer && S.timer.id.split('#')[0] === it.id
/** Milliseconds on the running timer. */
export const elapsed = () => (S.timer ? S.timer.acc + (S.timer.run ? Date.now() - S.timer.run : 0) : 0)

/** Start time (ms) of every card still to do, and when the day will finish. */
export function project() {
  const d = D(),
    now = Date.now(),
    anchor = timelineAnchor(d, now),
    c = cur(),
    play = isPlay(),
    out: Record<string, number> = {}
  let t = anchor
  // In Edit mode, unfinished draft leaves reserve their placeholder slot in the timeline; in Play mode, skip them.
  d.items
    .filter(i => i.status === 'todo' && (!play || !i.draft))
    .forEach((it, i) => {
      // a pinned leaf keeps its clock time (until it is the one running)
      const pinned = typeof it.at === 'number' && isFinite(it.at)
      let start = pinned ? it.at! : i === 0 ? anchor : t + (it.gb ?? gap()) * 60000,
        end = start + dur(it) * 60000
      if (c && it.id === c.id && S.timer && S.timer.id === tid(c)) {
        const el = elapsed()
        start = now - el
        end = now + Math.max(0, dur(it) * 60000 - el)
      }
      out[it.id] = start
      t = end
    })
  return { map: out, end: t }
}

/**
 * Keep today's leaves in time order (core/timeline.ts chronoOrder): a pinned leaf moves up past anything still
 * going at its time. The running leaf stays first. Returns true if the order changed (the caller saves).
 */
export function keepChrono(): boolean {
  const d = D(),
    play = isPlay(),
    isOpen = (i: Item) => i.status === 'todo' && (!play || !i.draft),
    td = d.items.filter(isOpen)
  if (td.length < 2) return false
  const ids = chronoOrder(
    td.map(i => ({ id: i.id, min: dur(i), gb: i.gb, at: i.at })),
    timelineAnchor(d, Date.now()),
    gap(),
    !!d.startedAt,
  )
  if (ids.every((id, k) => id === td[k].id)) return false
  const byId = new Map(td.map(i => [i.id, i]))
  let k = 0
  d.items = d.items.map(i => (isOpen(i) ? byId.get(ids[k++])! : i))
  return true
}
