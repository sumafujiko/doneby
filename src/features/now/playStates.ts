// Pure zero-DOM helpers for PLAY MODE edge states (Empty Plan & All Tasks Completed).
// Zero runtime imports so `node --test` can run this file directly without browser globals.
import { isFreeTime } from '../../core/freetime.ts'
import { isOpenCounter } from '../../core/taskType.ts'
import type { Item } from '../../core/types'

export type PlayEdgeKind = 'empty' | 'ready' | 'active' | 'resting' | 'completed'

export type TargetStatus = 'early' | 'ontime' | 'late' | 'none'

export type TargetKind = 'bedtime' | 'planned' | 'none'

/** Within ±5 minutes of bedtime or planned finish counts as "on time". */
export const ON_TIME_TOLERANCE_MIN = 5

export interface PlayStateInput {
  items: readonly Item[]
  startedAt?: number
  hasRest?: boolean
}

export interface CompletedSummaryInput {
  items: readonly Item[]
  /** Default rest between reps in minutes (Settings.rest ?? 5). */
  defaultRestMin?: number
  /** Bedtime epoch ms for the day, preferred target when set. */
  bedMs?: number
  /** Planned finish epoch ms (Day.plannedEnd), fallback target when no bedtime is set. */
  plannedEndMs?: number
  /** How long a finished task really took, where that is known (core/effort.ts). */
  tookMin?: (it: Item) => number | undefined
  /** Fallback finish timestamp when done items lack `doneAt`. */
  nowMs?: number
}

export interface CompletedSummary {
  doneCount: number
  droppedCount: number
  totalMinutes: number
  durationLabel: string
  finishMs: number
  targetKind: TargetKind
  targetMs: number | null
  /** Signed difference in whole minutes: finishMs - targetMs (< 0 early, > 0 past target). */
  deltaMin: number | null
  status: TargetStatus
  badge: string
  /** A text key; `{t}` is the span. */
  statusLabel: string
  span: string
  /** Short delta label for compact stat cells (e.g. "45m early", "on time", "15m past"). */
  shortDelta: string
}

/** Format a whole-minute duration cleanly (e.g. "2h 15m", "1h", "45m", "0m"). */
export function formatPlayDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  if (m >= 60) {
    const h = Math.floor(m / 60)
    const r = m % 60
    return r ? `${h}h ${r}m` : `${h}h`
  }
  return `${m}m`
}

/** Total planned minutes represented by one completed item (including between-rep rests). */
export function itemCompletedMinutes(item: Item, defaultRestMin = 5): number {
  const per = Math.max(0, Number.isFinite(item.m) ? item.m : 0)
  const isRep = item.k === 'read' || (item.reps || 0) > 0
  if (!isRep) return per
  const reps = Math.max(1, Math.round(item.reps || item.repsDone || 1))
  const rest = Math.max(0, item.rest ?? defaultRestMin)
  return reps * per + Math.max(0, reps - 1) * rest
}

/**
 * What a finished task counts for: the time it took where that is known, else what was planned for it, but never more
 * than there was between its start and its end.
 */
export function spentMinutes(item: Item, defaultRestMin = 5, took?: number): number {
  if (took !== undefined) return took
  const plan = itemCompletedMinutes(item, defaultRestMin)
  if (!item.startAt || !item.doneAt || item.doneAt < item.startAt) return plan
  return Math.min(plan, Math.max(1, Math.round((item.doneAt - item.startAt) / 60000)))
}

/**
 * Classify the current PLAY MODE state for Today's `#now` stage:
 * - `'empty'` when zero real (non-draft, non-dropped) tasks exist on the day.
 * - `'completed'` when all real tasks are done (0 open todo tasks, >= 1 done task).
 * - `'ready'` when open tasks exist but the day has not started yet.
 * - `'resting'` when an active rest countdown is running between reps or cards.
 * - `'active'` when a started task is currently in progress.
 */
export function classifyPlayState(input: PlayStateInput): PlayEdgeKind {
  const real = input.items.filter(
    i => i.status !== 'dropped' && !i.draft && (i.status === 'done' || (!isFreeTime(i) && !isOpenCounter(i))),
  )
  if (!real.length) return 'empty'
  const open = real.filter(i => i.status === 'todo')
  const done = real.filter(i => i.status === 'done')
  if (!open.length && done.length > 0) return 'completed'
  if (!input.startedAt) return 'ready'
  if (input.hasRest) return 'resting'
  return 'active'
}

/**
 * Compute the completion summary shown in PLAY MODE once every scheduled task for the day is finished.
 * Compares final finish time against bedtime when configured, else against `plannedEndMs`.
 */
export function summarizeCompletedDay(input: CompletedSummaryInput): CompletedSummary {
  const defaultRest = Math.max(0, input.defaultRestMin ?? 5)
  const doneItems = input.items.filter(i => i.status === 'done' && !i.draft)
  const droppedCount = input.items.filter(i => i.status === 'dropped' && !i.draft).length

  let totalMinutes = 0
  let latestDoneAt = 0
  for (const it of doneItems) {
    totalMinutes += spentMinutes(it, defaultRest, input.tookMin?.(it))
    if (typeof it.doneAt === 'number' && Number.isFinite(it.doneAt) && it.doneAt > latestDoneAt) {
      latestDoneAt = it.doneAt
    }
  }

  const finishMs = latestDoneAt > 0 ? latestDoneAt : (input.nowMs ?? Date.now())
  const hasBed = typeof input.bedMs === 'number' && Number.isFinite(input.bedMs) && input.bedMs > 0
  const hasPlanEnd =
    typeof input.plannedEndMs === 'number' && Number.isFinite(input.plannedEndMs) && input.plannedEndMs > 0

  const targetKind: TargetKind = hasBed ? 'bedtime' : hasPlanEnd ? 'planned' : 'none'
  const targetMs = hasBed ? input.bedMs! : hasPlanEnd ? input.plannedEndMs! : null
  const deltaMin = targetMs != null ? Math.round((finishMs - targetMs) / 60000) : null

  let status: TargetStatus = 'none'
  let badge = 'ALL DONE'
  let statusLabel = 'every planned task finished'
  let shortDelta = 'complete'
  let span = ''

  if (deltaMin != null) {
    const abs = Math.abs(deltaMin)
    span = formatPlayDuration(abs)
    if (deltaMin < -ON_TIME_TOLERANCE_MIN) {
      status = 'early'
      badge = targetKind === 'bedtime' ? 'BEFORE BED' : 'FINISHED EARLY'
      statusLabel = targetKind === 'bedtime' ? '{t} before bedtime' : '{t} ahead of plan'
      shortDelta = '{t} early'
    } else if (deltaMin > ON_TIME_TOLERANCE_MIN) {
      status = 'late'
      badge = targetKind === 'bedtime' ? 'PAST BEDTIME' : 'LATER THAN PLANNED'
      statusLabel = targetKind === 'bedtime' ? '{t} past bedtime' : '{t} past plan'
      shortDelta = '{t} past'
    } else {
      status = 'ontime'
      badge = 'ON TIME'
      statusLabel = targetKind === 'bedtime' ? 'right on bedtime' : 'right on plan'
      shortDelta = 'on time'
    }
  }

  return {
    doneCount: doneItems.length,
    droppedCount,
    totalMinutes,
    durationLabel: formatPlayDuration(totalMinutes),
    finishMs,
    targetKind,
    targetMs,
    deltaMin,
    status,
    badge,
    statusLabel,
    span,
    shortDelta,
  }
}
