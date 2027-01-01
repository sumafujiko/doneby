// How a finished day went, in numbers and one true line: for the end screen and the list of Play.
import { minutesTaken } from '../../core/effort'
import { bedOf, gap, restDef } from '../../core/plan'
import type { Day } from '../../core/types'
import { summarizeCompletedDay } from './playStates'

export const summaryOf = (d: Day) =>
  summarizeCompletedDay({
    items: d.items,
    defaultRestMin: restDef(),
    gapMin: gap(),
    tookMin: i => minutesTaken(d.date, i),
    bedMs: bedOf(d),
    startedAtMs: d.startedAt,
    plannedEndMs: d.plannedEnd,
  })
