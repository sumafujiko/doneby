// The "Export Day" plan: a self-describing JSON snapshot of the day as planned (wake-up, tasks, finish, bedtime).
// Pure: the caller passes the anchor, gap, bedtime and a duration function, so this has no app state of its own.
import { topLevel } from './inside.ts'
import type { Item } from './types'
import { pinnedStart } from './timeline'
import { pad } from './time'

const hhmm = (t: number) => {
  const d = new Date(t)
  return pad(d.getHours()) + ':' + pad(d.getMinutes())
}

export interface DayPlanInput {
  /** null for the dateless draft plan: then only clock times are written */
  date: string | null
  items: Item[]
  /** Plan start (ms): wake-up / plan start, as the timeline uses it. */
  anchor: number
  /** Default gap between tasks, in minutes. */
  gap: number
  /** Target bedtime (ms), already rolled past midnight where needed. */
  bed?: number
  title: (it: Item) => string
  /** Planned minutes for a task. */
  minutes: (it: Item) => number
  now?: number
}

export function dayPlanExport(p: DayPlanInput) {
  const items = topLevel(p.items).filter(i => i.status !== 'dropped' && !i.draft)
  let t = p.anchor,
    total = 0
  const tasks = items.map((it, i) => {
    const pinned = typeof it.at === 'number' && isFinite(it.at)
    const start = pinned
      ? pinnedStart(it.at!, i === 0 ? null : t)
      : i === 0
        ? p.anchor
        : t + (it.gb ?? p.gap) * 60000
    const m = Math.max(0, Math.round(p.minutes(it)))
    const end = start + m * 60000
    total += m
    t = end
    return {
      id: it.id,
      title: p.title(it),
      plannedDurationMinutes: m,
      plannedStartTime: hhmm(start),
      plannedEndTime: hhmm(end),
      ...(p.date
        ? { plannedStartAt: new Date(start).toISOString(), plannedEndAt: new Date(end).toISOString() }
        : {}),
      status: it.status,
      tag: it.tag ?? null,
      tagUrl: it.tagUrl ?? null,
    }
  })
  const finish = items.length ? t : p.anchor
  return {
    format: 'doneby.dayPlan',
    version: 1,
    exportedAt: new Date(p.now ?? Date.now()).toISOString(),
    date: p.date,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    dayWindow: {
      wakeUpTime: hhmm(p.anchor),
      targetBedtime: p.bed ? hhmm(p.bed) : null,
      calculatedFinishTime: hhmm(finish),
      totalPlannedMinutes: total,
      remainingBufferMinutes: p.bed ? Math.round((p.bed - finish) / 60000) : null,
      ...(p.date
        ? {
            wakeUpAt: new Date(p.anchor).toISOString(),
            targetBedtimeAt: p.bed ? new Date(p.bed).toISOString() : null,
            calculatedFinishAt: new Date(finish).toISOString(),
          }
        : {}),
    },
    tasks,
  }
}
