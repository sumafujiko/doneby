// How long things really take, worked out from the history record each time it changes. Nothing here is saved.
import { eventsNow, eventsReady, onErased, onEvent, sessionsFrom, type Session } from './events'

export interface Learned {
  /** the last trusted times, oldest first (KEEP at most), minutes */
  times: number[]
  /** their average without the shortest and the longest (from five on), whole minutes */
  usual: number
  /** how far a time usually is from the average, minutes */
  spread: number
}
/** From how many times on it counts as usual. */
export const ENOUGH = 3
/** More times make it steadier, but what it was like long ago doesn't count. */
const KEEP = 12
let rows: Session[] | null = null,
  byDay: Map<string, Session[]> | null = null,
  known: Map<string, Learned> | null = null
const forget = () => {
  rows = byDay = known = null
}
onEvent(forget)
onErased(forget)
void eventsReady.then(forget)

const sessions = () => (rows ||= sessionsFrom(eventsNow()))
/** The real stretches of time of one day. */
export function daySessions(date: string): Session[] {
  if (!byDay) {
    byDay = new Map()
    for (const r of sessions()) byDay.set(r.date, [...(byDay.get(r.date) || []), r])
  }
  return byDay.get(date) || []
}

/**
 * Averages from stretches: finished tasks whose whole time is sure, without extras, a minute or longer. A task with
 * sets is learned per set, under `activity|set`.
 */
export function learnFrom(list: Session[]): Map<string, Learned> {
  const tasks = new Map<string, Session[]>()
  for (const r of list) {
    const k = r.date + '|' + r.itemId
    tasks.set(k, [...(tasks.get(k) || []), r])
  }
  const done = [...tasks.values()]
    .filter(t => t.every(r => r.status === 'done' && r.trust === 'sure' && !r.extras) && t[0].activity)
    .sort((a, b) => a.at(-1)!.end - b.at(-1)!.end)
  const times = new Map<string, number[]>()
  for (const t of done) {
    const sets = new Set(t.flatMap(r => r.set ?? [])).size,
      m = t.reduce((s, r) => s + r.minutes, 0) / (sets || 1),
      k = t[0].activity! + (sets ? '|set' : '')
    if (m >= 1) times.set(k, [...(times.get(k) || []), m].slice(-KEEP))
  }
  return new Map(
    [...times].map(([k, l]) => {
      const mid =
          l.length < 5
            ? l
            : l
                .slice()
                .sort((a, b) => a - b)
                .slice(1, -1),
        avg = mid.reduce((a, b) => a + b, 0) / mid.length,
        dev = l.reduce((a, b) => a + Math.abs(b - avg), 0) / l.length
      return [k, { times: l, usual: Math.max(1, Math.round(avg)), spread: Math.round(dev) }]
    }),
  )
}
export const learned = () => (known ||= learnFrom(sessions()))
export const usualOf = (activity: string): Learned | undefined => learned().get(activity)
