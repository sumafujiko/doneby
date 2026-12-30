// How long things really take, worked out from the history record each time it changes. Nothing here is saved.
import { eventsNow, eventsReady, onErased, onEvent, sessionsFrom, type Session } from './events'

export interface Learned {
  /** the last trusted times, oldest first (five at most), minutes */
  times: number[]
  /** their average, whole minutes */
  usual: number
  /** how far a time usually is from the average, minutes */
  spread: number
}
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

/** Averages from stretches: finished tasks whose whole time is sure, without extras, a minute or longer. */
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
    const m = t.reduce((s, r) => s + r.minutes, 0)
    if (m >= 1) times.set(t[0].activity!, [...(times.get(t[0].activity!) || []), m].slice(-5))
  }
  return new Map(
    [...times].map(([k, l]) => {
      const avg = l.reduce((a, b) => a + b, 0) / l.length,
        dev = l.reduce((a, b) => a + Math.abs(b - avg), 0) / l.length
      return [k, { times: l, usual: Math.max(1, Math.round(avg)), spread: Math.round(dev) }]
    }),
  )
}
export const learned = () => (known ||= learnFrom(sessions()))
export const usualOf = (activity: string): Learned | undefined => learned().get(activity)
