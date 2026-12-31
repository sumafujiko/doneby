// The quick check after a paste: what is unsure or missing on the day the plan makes, one question at a time, the most
// useful first. Each has a few answers to tap; an answer goes straight onto the day (core/honest.ts). Pure, no DOM.
import { effortOf } from './effort'
import { isGuess, knownBy, tellEnd, tellLength, tellWake, wokeGuess } from './honest'
import { setLength } from './planEdit'
import { atDate } from './time'
import type { Day, Item } from './types'

export const MOST = 4
export interface Ask {
  /** what it is about, once: an answered or skipped one never comes again */
  key: string
  kind: 'start' | 'plan' | 'length' | 'end' | 'wake'
  item?: Item
  /** minutes, or a time in ms */
  choices: number[]
}
const MIN = 60_000
const isClock = (k: Ask['kind']) => k === 'start' || k === 'end' || k === 'wake'
export const asksClock = (a: Ask) => isClock(a.kind)

/** Rounded to the half hour, with the ones around it. */
const around = (t: number, step = 30) => {
  const s = step * MIN
  return [t - s, t, t + s]
}

const STEPS = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480]
/** Four lengths, from half as long to twice as long as it usually takes. */
const lengths = (usual: number) => {
  const near = (n: number) => STEPS.reduce((b, s) => (Math.abs(s - n) < Math.abs(b - n) ? s : b))
  return [...new Set([0.5, 1, 1.5, 2].map(f => near(usual * f)))]
}

/**
 * What to ask. `ids`: the tasks this plan is about. `guessed`: what the AI said it guessed, by task. Nothing is asked
 * about a task that a tick is enough for, unless its neighbour depends on it, nor about how long an open one will take.
 */
export function asksFor(day: Day, ids: Set<string>, guessed: Map<string, string[]>, now: number): Ask[] {
  const items = day.items.filter(i => ids.has(i.id) && !i.draft && !i.parent),
    out: Ask[] = []
  const add = (kind: Ask['kind'], choices: number[], item?: Item) =>
    choices.length > 1 &&
    out.push({ key: kind + ':' + (item?.id ?? ''), kind, choices, ...(item ? { item } : {}) })
  const todo = items.filter(i => i.status === 'todo'),
    done = items.filter(i => i.status === 'done' && i.known)
  // when something fixed is moves everything else
  for (const i of todo)
    if (i.at && guessed.get(i.id)?.includes('start'))
      add(
        'start',
        around(i.at).filter(t => t > now),
        i,
      )
  // how long a task with a set length is decides when the day is done
  for (const i of todo)
    if (
      !i.reps &&
      i.kind !== 'open' &&
      i.kind !== 'fill' &&
      !i.goal &&
      isGuess(i, 'm') &&
      effortOf(i) === 'timed'
    )
      add('plan', lengths(i.m), i)
  const told = new Set<string>()
  const chained = done.filter(i => {
    // it and the next one share a time that is only a guess: one answer settles both
    const next =
      i.doneAt && isGuess(i, 'e') && done.find(x => x !== i && x.startAt === i.doneAt && isGuess(x, 's'))
    if (!next) return false
    told.add(next.id)
    return true
  })
  for (const i of chained) {
    const next = done.find(x => x !== i && x.startAt === i.doneAt)!,
      room = i.startAt && next.doneAt ? (next.doneAt - i.startAt) / MIN : Infinity
    if (isGuess(i, 'm'))
      add(
        'length',
        lengths(i.m).filter(n => n < room),
        i,
      )
  }
  for (const i of done) {
    if (chained.includes(i) || told.has(i.id) || i.reps || !isGuess(i, 'm') || effortOf(i) !== 'timed')
      continue
    if (i.startAt && !isGuess(i, 's') && knownBy(i, 'e') === 'unknown') {
      const from = Math.ceil(i.startAt / (30 * MIN)) * 30 * MIN
      add('end', [...[1, 2, 4].map(n => from + n * 30 * MIN).filter(t => t < now - 5 * MIN), now], i)
    } else add('length', lengths(i.m), i)
  }
  if (wokeGuess(day))
    add(
      'wake',
      around(day.wokeAt!).filter(t => t < now),
    )
  return out
}

/** Put the answer on the day. */
export function answer(day: Day, a: Ask, v: number) {
  const it = a.item && day.items.find(i => i.id === a.item!.id)
  if (a.kind === 'wake') return tellWake(day, v)
  if (!it) return
  if (a.kind === 'length') tellLength(day.items, it, v)
  else if (a.kind === 'end') tellEnd(day.items, it, v)
  else if (a.kind === 'start') it.at = v
  else {
    setLength(day, it.id, v)
    if (it.known) delete it.known.m
  }
}

/** What was typed: "40", "1:20", "1h", or a time such as "13:15" or "1315". Null when it is neither. */
export function typedAnswer(a: Ask, s: string, date: string): number | null {
  s = s.trim().toLowerCase()
  if (isClock(a.kind)) {
    const m = /^(\d{1,2})(?:[:.h ]?(\d{2}))?$/.exec(s)
    if (!m || +m[1] > 23 || +(m[2] || 0) > 59) return null
    return atDate(m[1].padStart(2, '0') + ':' + (m[2] || '00'), date)
  }
  const m = /^(?:(\d+(?:[.,]\d+)?)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*(?:m(?:in(?:utes?)?)?)?)?$/.exec(s),
    c = /^(\d{1,2}):(\d{2})$/.exec(s),
    n = c
      ? +c[1] * 60 + +c[2]
      : m && (m[1] || m[2])
        ? Math.round(+(m[1] || '0').replace(',', '.') * 60) + +(m[2] || 0)
        : 0
  return n >= 1 && n <= 1440 ? n : null
}
