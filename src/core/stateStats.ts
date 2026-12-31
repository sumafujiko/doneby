// Days with a state beside days without it: tasks done, and what was counted once a day (sleep, weight). Only a pattern,
// never a cause, and nothing at all while there are too few days to say it. No DOM.
import { stateKey, type DayState } from './states'
import { tidyNumber } from './trackers'
import type { Day } from './types'

/** Days needed on each side before anything is said. */
export const ENOUGH = 3
export interface Compared {
  /** 'tasks' is the share of the day's tasks that was done, in percent */
  id: string
  name: string
  unit: string
  with: number
  without: number
  /** how many days each average is made of */
  nWith: number
  nWithout: number
}
export interface StateRow {
  name: string
  icon?: string
  days: number
  rows: Compared[]
}
export interface Counted {
  id: string
  name: string
  unit?: string
  /** a value for each day that has one */
  values: { date: string; value: number }[]
}
const avg = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length

export function compareStates(states: DayState[], days: Day[], counted: Counted[]): StateRow[] {
  const by = new Map<string, { s: DayState; dates: Set<string> }>()
  for (const s of states) {
    const k = stateKey(s.name),
      g = by.get(k) || { s, dates: new Set<string>() }
    g.s = s
    g.dates.add(s.date)
    by.set(k, g)
  }
  const tasks: Counted = {
      id: 'tasks',
      name: 'Tasks done',
      unit: '%',
      values: days.flatMap(d => {
        const all = d.items.filter(i => !i.parent && !i.draft)
        return all.length
          ? [{ date: d.date, value: (100 * all.filter(i => i.status === 'done').length) / all.length }]
          : []
      }),
    },
    all = [tasks, ...counted]
  return [...by.values()]
    .map(({ s, dates }) => ({
      name: s.name,
      ...(s.icon ? { icon: s.icon } : {}),
      days: dates.size,
      rows: all.flatMap((c): Compared[] => {
        const a = c.values.filter(v => dates.has(v.date)).map(v => v.value),
          b = c.values.filter(v => !dates.has(v.date)).map(v => v.value)
        if (a.length < ENOUGH || b.length < ENOUGH) return []
        const round = c.id === 'tasks' ? Math.round : tidyNumber
        return [
          {
            id: c.id,
            name: c.name,
            unit: c.unit || '',
            with: round(avg(a)),
            without: round(avg(b)),
            nWith: a.length,
            nWithout: b.length,
          },
        ]
      }),
    }))
    .sort((a, b) => b.days - a.days || (a.name < b.name ? -1 : 1))
}
