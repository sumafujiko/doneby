// Play mode rules: rest countdowns (between reps and between cards), spontaneous card placement,
// and a clean read-only split between plan structure and live run state.
// Pure, zero-DOM and zero runtime imports so node --test can run it directly.
import type { BreakKind } from './breaks'
import type { Day, Item, Side, Size, Status } from './types'

export interface RestState {
  date: string
  kind: 'rep' | 'break'
  /** The card this rest leads into (the same card for a rep rest, or the next card for a card break). */
  itemId: string
  /** Planned rest length in minutes (> 0). */
  minutes: number
  /** Optional recovery type for card breaks (stretch, water, air, eyes). */
  breakKind?: BreakKind
  startedAt: number
  /** Not running: the person is being asked whether to start this break or go on (core/ending.ts). */
  waiting?: boolean
  /** True once the 1-minute warning alert has fired. */
  warned?: boolean
  /** True once the countdown reached 0 and played its chime. */
  rang?: boolean
}

export interface PlanSnapshotItem {
  id: string
  k: string
  t: string
  m: number
  w: Size
  side?: Side
  reps?: number
  rest?: number
  gb?: number
}

export interface RunSnapshotItem {
  id: string
  status: Status
  repsDone: number
  startAt?: number | null
  doneAt?: number
  early?: boolean
  shrunk?: boolean
}

/** Milliseconds remaining in a rest countdown (<= 0 once time is up). */
export function restRemaining(r: RestState, now = Date.now()): number {
  if (r.waiting) return r.minutes * 60000
  return r.minutes * 60000 - Math.max(0, now - r.startedAt)
}

/** True once a rest countdown has finished (user still taps Go; never auto-starts). */
export function isRestOver(r: RestState, now = Date.now()): boolean {
  return restRemaining(r, now) <= 0
}

/**
 * Decide whether finishing a rep should open a rep rest countdown.
 * Returns null when the card is finished or when rest minutes are 0.
 */
export function makeRepRest(date: string, it: Item, restMinutes: number, now = Date.now()): RestState | null {
  if (it.status === 'done' || restMinutes <= 0) return null
  const total = it.reps || 0,
    done = it.repsDone || 0
  if (total <= 1 || done <= 0 || done >= total) return null
  return {
    date,
    kind: 'rep',
    itemId: it.id,
    minutes: restMinutes,
    startedAt: now,
    warned: false,
    rang: false,
  }
}

/** The break between two focus rounds of the same task. */
export const makeRoundRest = (date: string, it: Item, minutes: number, now = Date.now()): RestState => ({
  date,
  kind: 'rep',
  itemId: it.id,
  minutes,
  startedAt: now,
  warned: false,
  rang: false,
})

/**
 * Decide whether finishing a card should open a card-break countdown before the next card.
 * Returns null when there is no next card or when the break length is 0.
 */
export function makeBreakRest(
  date: string,
  nextItem: Item | null | undefined,
  defaultGapMinutes: number,
  now = Date.now(),
): RestState | null {
  if (!nextItem || nextItem.status !== 'todo') return null
  const mins = nextItem.gb ?? defaultGapMinutes
  if (mins <= 0) return null
  return {
    date,
    kind: 'break',
    itemId: nextItem.id,
    minutes: mins,
    breakKind: nextItem.gbt,
    startedAt: now,
    warned: false,
    rang: false,
  }
}

/**
 * Where a spontaneous card added during Play mode goes: right after the current NOW activity,
 * or undefined (append to end) when there is no active card.
 */
export function spontaneousAfterId(items: Item[], currentId?: string): string | undefined {
  if (!currentId) return undefined
  const hit = items.find(i => i.id === currentId && i.status === 'todo')
  return hit ? hit.id : undefined
}

/** The same break, asked about first instead of started. */
export const asked = (r: RestState | null): RestState | null => r && { ...r, waiting: true }

/** Reset today's start/plan clock back to "not started", keeping all tasks, done items, and completed reps. */
export function resetDayClock(
  d: Pick<Day, 'startedAt' | 'plannedEnd' | 'endedAt' | 'planStart' | 'items'>,
): void {
  delete d.startedAt
  delete d.plannedEnd
  delete d.endedAt
  delete d.planStart
  for (const it of d.items) {
    if (it.status === 'todo') {
      it.startAt = null
      delete it.held
    }
  }
}

/** Clean read-only separation of plan structure vs live run state (keeps Item storage untouched). */
export function splitPlanAndRun(items: Item[]): { plan: PlanSnapshotItem[]; run: RunSnapshotItem[] } {
  return {
    plan: items.map(i => ({
      id: i.id,
      k: i.k,
      t: i.t,
      m: i.m,
      w: i.w,
      side: i.side,
      reps: i.reps,
      rest: i.rest,
      gb: i.gb,
    })),
    run: items.map(i => ({
      id: i.id,
      status: i.status,
      repsDone: i.repsDone || 0,
      startAt: i.startAt,
      doneAt: i.doneAt,
      early: i.early,
      shrunk: i.shrunk,
    })),
  }
}
