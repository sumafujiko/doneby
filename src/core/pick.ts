// A part of the data: some dates, one activity, or the coffee. For exports, and for what My data shows. Pure.
import type { DayEvent } from './events'
import { moduleIdOf } from './modules'
import type { Day } from './types'

export interface Part {
  from?: string
  to?: string
  /** an activity id: only its tasks */
  activity?: string
  /** only the cups, and tasks that log coffee */
  coffee?: boolean
  /** only the values of optional trackers */
  trackers?: boolean
  /** only the states */
  states?: boolean
}
export interface Picked {
  days: Day[]
  events: DayEvent[]
  /** is this task in the part? */
  has(date: string, itemId: string): boolean
}

export function pickPart(allDays: Day[], allEvents: DayEvent[], p: Part): Picked {
  const inTime = (x: { date: string }) => (!p.from || x.date >= p.from) && (!p.to || x.date <= p.to),
    days = allDays.filter(inTime),
    events = allEvents.filter(inTime),
    one = p.coffee ? 'coffee' : p.activity
  if (p.trackers) return { days: [], events: events.filter(e => e.type === 'tracked'), has: () => false }
  if (p.states) return { days: [], events: events.filter(e => e.type === 'state'), has: () => false }
  if (!one) return { days, events, has: (date, _id) => inTime({ date }) }
  const tasks = new Set<string>()
  for (const d of days) for (const i of d.items) if (moduleIdOf(i) === one) tasks.add(d.date + '|' + i.id)
  for (const e of events) if (e.itemId && e.activity === one) tasks.add(e.date + '|' + e.itemId)
  const has = (date: string, id: string) => tasks.has(date + '|' + id)
  return {
    days: days
      .map(d => ({
        date: d.date,
        items: d.items.filter(i => !i.draft && has(d.date, i.id)),
        coffee: p.coffee ? d.coffee || [] : [],
        ...(!p.coffee && d.taps?.some(x => x.id === one) ? { taps: d.taps.filter(x => x.id === one) } : {}),
      }))
      .filter(d => d.items.length || d.coffee.length || d.taps?.length),
    events: events.filter(e =>
      e.itemId
        ? has(e.date, e.itemId)
        : e.activity === one || (p.coffee && (e.type === 'coffee' || e.data?.of === 'coffee')),
    ),
    has,
  }
}
