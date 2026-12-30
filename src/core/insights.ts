// Activity insights, rankings, and plain-language pattern lines from the event history (zero DOM).
// Strictly treats data from before event history (and unsure/outlier sessions) as unreliable so timing insights
// are only computed from trustworthy measured sessions and patterns only appear when there is enough data.
import { type DayEvent, type Session, gapsOf, sessionsFrom } from './events'
import { usedDay } from './stats'
import type { Day } from './types'

export interface ActivityInsight {
  key: string
  label: string
  /** Number of distinct reliable timed task runs (grouped per date+itemId). */
  reliableRuns: number
  /** Distinct days with reliable timed sessions. */
  reliableDays: number
  /** Total measured real minutes across reliable runs. */
  realMinutes: number
  /** Total planned minutes across reliable runs (where planned was recorded). */
  plannedMinutes: number
  /** Number of reliable runs that also had a planned length. */
  plannedRuns: number
  /** Average real minutes per reliable run, or null if no reliable runs. */
  avgReal: number | null
  /** Average planned minutes across reliable runs with a plan, or null. */
  avgPlanned: number | null
  /** avgReal - avgPlanned (positive = runs over, negative = finishes early), or null. */
  avgDiff: number | null
  /** Ratio (avgReal - avgPlanned) / avgPlanned, or null. */
  diffRatio: number | null
  /** Finished count from event history. */
  doneCount: number
  /** Skipped count from event history. */
  skippedCount: number
  /** Consecutive distinct days skipped most recently (from event history). */
  skipStreak: number
  /** Unreliable runs (unsure/outlier sessions or pre-event legacy completions). */
  unreliableRuns: number
  /** Average local start hour (0-23) across reliable runs, or null. */
  typicalHour: number | null
}

export interface RankingItem {
  key: string
  label: string
  value: number
  detail: string
}

export interface Rankings {
  mostTime: RankingItem[]
  mostConsistent: RankingItem[]
  runsOver: RankingItem[]
  mostSkipped: RankingItem[]
}

export interface PatternLine {
  kind: 'overrun' | 'faster' | 'skipped' | 'sidetracked' | 'time-of-day'
  activity?: string
  text: string
}

export interface InsightsReport {
  /** Earliest YYYY-MM-DD present in the event log, or null if no event history exists. */
  eventHistorySince: string | null
  /** Number of used days saved before eventHistorySince (excluded from timing averages). */
  preEventDays: number
  /** Number of days with at least one reliable timed session. */
  reliableDays: number
  /** Total reliable timed sessions (runs). */
  reliableRuns: number
  /** Count of unsure or outlier sessions excluded from timing averages. */
  unreliableSessions: number
  /** Per-activity breakdown, sorted by reliable real minutes then done count. */
  activities: ActivityInsight[]
  rankings: Rankings
  /** Plain-language pattern lines; empty until enough reliable data exists. */
  patterns: PatternLine[]
  /** Plain-language reliability caveat when pre-event or unsure/outlier data exists. */
  reliabilityNote: string | null
}

interface TaskRun {
  date: string
  itemId: string
  key: string
  label: string
  minutes: number
  planned: number | null
  startHour: number
  trust: Session['trust']
  status: Session['status']
}

const round1 = (n: number) => Math.round(n * 10) / 10
const round0 = (n: number) => Math.round(n)

function localHourOf(ms: number, tzOffsetMin?: number): number {
  if (typeof tzOffsetMin === 'number') {
    const d = new Date(ms + tzOffsetMin * 60000)
    return d.getUTCHours()
  }
  return new Date(ms).getHours()
}

function dayGap(a: string, b: string): number {
  const pa = a.split('-').map(Number)
  const pb = b.split('-').map(Number)
  const da = Date.UTC(pa[0], pa[1] - 1, pa[2])
  const db = Date.UTC(pb[0], pb[1] - 1, pb[2])
  return Math.round((db - da) / 86400000)
}

/**
 * Compute per-activity insights, rankings, and plain-language pattern lines.
 * `dates` limits the window (YYYY-MM-DD); `days` are saved Day objects; `events` are DayEvents from events.ts.
 */
export function computeInsights(
  dates: string[],
  days: Map<string, Day>,
  allEvents: DayEvent[],
  now?: number,
): InsightsReport {
  const dateSet = new Set(dates)
  let eventHistorySince: string | null = null
  for (const e of allEvents) {
    if (e.date && (!eventHistorySince || e.date < eventHistorySince)) eventHistorySince = e.date
  }

  // Count legacy/pre-event days inside the requested window
  let preEventDays = 0
  for (const dt of dates) {
    const d = days.get(dt)
    if (!d || !usedDay(d)) continue
    if (!eventHistorySince || dt < eventHistorySince) preEventDays++
  }

  // Filter events to the requested window (using allEvents for outlier baseline in sessionsFrom)
  const allSessions = sessionsFrom(allEvents, now)
  // a task done inside another one is already in that one's time
  const windowSessions = allSessions.filter(s => dateSet.has(s.date) && !s.parent)
  const windowEvents = allEvents.filter(e => dateSet.has(e.date))

  // Map date+itemId -> tz offset for accurate local-hour calculation
  const tzByItem = new Map<string, number>()
  for (const e of windowEvents) {
    if (e.itemId && typeof e.tz === 'number') tzByItem.set(e.date + '|' + e.itemId, e.tz)
  }

  // Collapse stretches into per-task runs (leave tasks with a parent out of totals)
  const runsMap = new Map<string, TaskRun>()
  for (const s of windowSessions) {
    if (s.parent) continue
    const runKey = s.date + '|' + s.itemId
    const actKey = s.activity || (s.name || s.itemId).toLowerCase()
    const label = s.name || s.activity || s.itemId
    const existing = runsMap.get(runKey)
    if (!existing) {
      runsMap.set(runKey, {
        date: s.date,
        itemId: s.itemId,
        key: actKey,
        label,
        minutes: s.minutes,
        planned: typeof s.planned === 'number' ? s.planned : null,
        startHour: localHourOf(s.start, tzByItem.get(runKey)),
        trust: s.trust,
        status: s.status,
      })
    } else {
      existing.minutes = round1(existing.minutes + s.minutes)
      if (typeof s.planned === 'number') existing.planned = (existing.planned ?? 0) + s.planned
      if (s.trust !== 'sure') existing.trust = s.trust
      existing.status = s.status
    }
  }

  // Aggregate per activity from reliable runs + event outcomes (finished/skipped)
  interface Acc {
    key: string
    label: string
    reliableRuns: number
    reliableDays: Set<string>
    realMinutes: number
    plannedMinutes: number
    plannedRuns: number
    hours: number[]
    doneCount: number
    skippedCount: number
    unreliableRuns: number
    outcomesByDate: Map<string, 'done' | 'skipped'>
  }

  const accMap = new Map<string, Acc>()
  const getAcc = (key: string, label: string): Acc => {
    let a = accMap.get(key)
    if (!a) {
      a = {
        key,
        label,
        reliableRuns: 0,
        reliableDays: new Set(),
        realMinutes: 0,
        plannedMinutes: 0,
        plannedRuns: 0,
        hours: [],
        doneCount: 0,
        skippedCount: 0,
        unreliableRuns: 0,
        outcomesByDate: new Map(),
      }
      accMap.set(key, a)
    } else if (label && a.label === a.key && label !== key) {
      a.label = label
    }
    return a
  }

  const reliableDaySet = new Set<string>()
  let totalReliableRuns = 0
  let unreliableSessions = 0

  for (const run of runsMap.values()) {
    const a = getAcc(run.key, run.label)
    if (run.trust === 'sure' && run.status !== 'running') {
      a.reliableRuns++
      a.reliableDays.add(run.date)
      a.realMinutes = round1(a.realMinutes + run.minutes)
      if (run.planned !== null && run.planned > 0) {
        a.plannedMinutes = round1(a.plannedMinutes + run.planned)
        a.plannedRuns++
      }
      a.hours.push(run.startHour)
      reliableDaySet.add(run.date)
      totalReliableRuns++
    } else if (run.trust !== 'sure') {
      a.unreliableRuns++
      unreliableSessions++
    }
  }

  // Track final status per date+itemId from event history (finished vs skipped)
  const itemOutcome = new Map<
    string,
    { date: string; key: string; label: string; outcome: 'done' | 'skipped' }
  >()
  for (const e of windowEvents.slice().sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))) {
    if (!e.itemId || e.data?.parent) continue
    const k = e.date + '|' + e.itemId
    const actKey = e.activity || (e.name || e.itemId).toLowerCase()
    const label = e.name || e.activity || e.itemId
    if (e.type === 'finished') itemOutcome.set(k, { date: e.date, key: actKey, label, outcome: 'done' })
    else if (e.type === 'skipped')
      itemOutcome.set(k, { date: e.date, key: actKey, label, outcome: 'skipped' })
    else if (e.type === 'reopened') itemOutcome.delete(k)
  }

  for (const o of itemOutcome.values()) {
    const a = getAcc(o.key, o.label)
    if (o.outcome === 'done') a.doneCount++
    else a.skippedCount++
    const prev = a.outcomesByDate.get(o.date)
    if (prev !== 'done') a.outcomesByDate.set(o.date, o.outcome)
  }

  // Finalise per-activity insight rows
  const activities: ActivityInsight[] = [...accMap.values()]
    .map(a => {
      const avgReal = a.reliableRuns > 0 ? round1(a.realMinutes / a.reliableRuns) : null
      const avgPlanned = a.plannedRuns > 0 ? round1(a.plannedMinutes / a.plannedRuns) : null
      const avgDiff = avgReal !== null && avgPlanned !== null ? round1(avgReal - avgPlanned) : null
      const diffRatio =
        avgDiff !== null && avgPlanned && avgPlanned > 0 ? round1((avgDiff / avgPlanned) * 100) / 100 : null

      // Trailing skip streak across sorted dates for this activity
      const sortedDates = [...a.outcomesByDate.keys()].sort()
      let skipStreak = 0
      for (let i = sortedDates.length - 1; i >= 0; i--) {
        const dt = sortedDates[i]
        if (a.outcomesByDate.get(dt) !== 'skipped') break
        if (skipStreak > 0 && dayGap(dt, sortedDates[i + 1]) > 2) break
        skipStreak++
      }

      const typicalHour = a.hours.length
        ? Math.round(a.hours.reduce((s, h) => s + h, 0) / a.hours.length)
        : null

      return {
        key: a.key,
        label: a.label,
        reliableRuns: a.reliableRuns,
        reliableDays: a.reliableDays.size,
        realMinutes: round1(a.realMinutes),
        plannedMinutes: round1(a.plannedMinutes),
        plannedRuns: a.plannedRuns,
        avgReal,
        avgPlanned,
        avgDiff,
        diffRatio,
        doneCount: a.doneCount,
        skippedCount: a.skippedCount,
        skipStreak,
        unreliableRuns: a.unreliableRuns,
        typicalHour,
      }
    })
    .filter(a => a.reliableRuns > 0 || a.doneCount > 0 || a.skippedCount > 0 || a.unreliableRuns > 0)
    .sort(
      (a, b) => b.realMinutes - a.realMinutes || b.doneCount - a.doneCount || a.label.localeCompare(b.label),
    )

  // Rankings (only populated when there is trustworthy data)
  const withTime = activities.filter(a => a.realMinutes > 0)
  const mostTime: RankingItem[] =
    withTime.length >= 2
      ? withTime.slice(0, 5).map(a => ({
          key: a.key,
          label: a.label,
          value: round0(a.realMinutes),
          detail: `${round0(a.realMinutes)} min across ${a.reliableRuns} ${a.reliableRuns === 1 ? 'run' : 'runs'}`,
        }))
      : []

  const consistentPool = activities.filter(a => a.reliableDays >= 2)
  const mostConsistent: RankingItem[] =
    consistentPool.length >= 2
      ? consistentPool
          .slice()
          .sort((a, b) => b.reliableDays - a.reliableDays || b.doneCount - a.doneCount)
          .slice(0, 5)
          .map(a => ({
            key: a.key,
            label: a.label,
            value: a.reliableDays,
            detail: `${a.reliableDays} days · ${a.doneCount} done`,
          }))
      : []

  const runsOver: RankingItem[] = activities
    .filter(a => a.plannedRuns >= 3 && a.avgDiff !== null && a.avgDiff >= 5)
    .sort((a, b) => (b.avgDiff ?? 0) - (a.avgDiff ?? 0))
    .slice(0, 5)
    .map(a => ({
      key: a.key,
      label: a.label,
      value: round0(a.avgDiff!),
      detail: `+${round0(a.avgDiff!)} min avg (${round0(a.avgReal!)}m vs ${round0(a.avgPlanned!)}m planned)`,
    }))

  const mostSkipped: RankingItem[] = activities
    .filter(a => a.skippedCount >= 2)
    .sort((a, b) => b.skippedCount - a.skippedCount)
    .slice(0, 5)
    .map(a => {
      const total = a.doneCount + a.skippedCount
      const pct = total ? Math.round((a.skippedCount / total) * 100) : 100
      return {
        key: a.key,
        label: a.label,
        value: a.skippedCount,
        detail: `${a.skippedCount} skipped (${pct}%)`,
      }
    })

  // Plain-language pattern lines — ONLY emitted when there is enough reliable data!
  const patterns: PatternLine[] = []

  // 1. Biggest consistent overrun (needs >= 3 reliable planned runs, >= 5m and >= 15% over)
  const topOver = activities
    .filter(
      a =>
        a.plannedRuns >= 3 &&
        a.avgDiff !== null &&
        a.avgDiff >= 5 &&
        a.diffRatio !== null &&
        a.diffRatio >= 0.15,
    )
    .sort((a, b) => (b.avgDiff ?? 0) - (a.avgDiff ?? 0))[0]
  if (topOver) {
    patterns.push({
      kind: 'overrun',
      activity: topOver.key,
      text: `${topOver.label} usually takes ${round0(topOver.avgReal!)} min instead of the ${round0(topOver.avgPlanned!)} min you plan (+${round0(topOver.avgDiff!)} min across ${topOver.plannedRuns} runs).`,
    })
  }

  // 2. Consistently faster than planned (needs >= 3 reliable planned runs, <= -5m and <= -15%)
  const topFast = activities
    .filter(
      a =>
        a.plannedRuns >= 3 &&
        a.avgDiff !== null &&
        a.avgDiff <= -5 &&
        a.diffRatio !== null &&
        a.diffRatio <= -0.15,
    )
    .sort((a, b) => (a.avgDiff ?? 0) - (b.avgDiff ?? 0))[0]
  if (topFast) {
    patterns.push({
      kind: 'faster',
      activity: topFast.key,
      text: `${topFast.label} usually finishes faster than planned: ${round0(topFast.avgReal!)} min instead of ${round0(topFast.avgPlanned!)} min (across ${topFast.plannedRuns} runs).`,
    })
  }

  // 3. Repeated skips (3+ consecutive days skipped OR skipped >= 3 times and >= 50% of the time)
  const topSkip = activities
    .filter(a => a.skipStreak >= 3 || (a.skippedCount >= 3 && a.skippedCount >= a.doneCount))
    .sort((a, b) => b.skipStreak - a.skipStreak || b.skippedCount - a.skippedCount)[0]
  if (topSkip) {
    if (topSkip.skipStreak >= 3) {
      patterns.push({
        kind: 'skipped',
        activity: topSkip.key,
        text: `${topSkip.label} was skipped ${topSkip.skipStreak} days in a row — try a smaller version or a different time of day.`,
      })
    } else {
      const total = topSkip.doneCount + topSkip.skippedCount
      const pct = Math.round((topSkip.skippedCount / total) * 100)
      patterns.push({
        kind: 'skipped',
        activity: topSkip.key,
        text: `${topSkip.label} is skipped ${pct}% of the time (${topSkip.skippedCount} of ${total} times).`,
      })
    }
  }

  // 4. Sidetracked / unplanned gap time (needs >= 3 days with >= 2 reliable sessions each, avg >= 20 min)
  const sessionsByDate = new Map<string, Session[]>()
  for (const s of windowSessions) {
    if (s.parent || s.trust !== 'sure' || s.status === 'running') continue
    const arr = sessionsByDate.get(s.date) || []
    arr.push(s)
    sessionsByDate.set(s.date, arr)
  }
  const multiSessionDays = [...sessionsByDate.values()].filter(arr => arr.length >= 2)
  if (multiSessionDays.length >= 3) {
    const totalSide = multiSessionDays.reduce((sum, arr) => sum + gapsOf(arr).sidetracked, 0)
    const avgSide = Math.round(totalSide / multiSessionDays.length)
    if (avgSide >= 20) {
      patterns.push({
        kind: 'sidetracked',
        text: `You average ${avgSide} min of unplanned gaps between tasks across ${multiSessionDays.length} timed days.`,
      })
    }
  }

  // 5. Peak time-of-day pattern (needs >= 5 reliable runs across >= 3 days and one bucket >= 55%)
  if (totalReliableRuns >= 5 && reliableDaySet.size >= 3) {
    const buckets = { morning: 0, afternoon: 0, evening: 0, night: 0 }
    let totalMin = 0
    for (const run of runsMap.values()) {
      if (run.trust !== 'sure' || run.status === 'running') continue
      const h = run.startHour
      if (h >= 5 && h < 12) buckets.morning += run.minutes
      else if (h >= 12 && h < 17) buckets.afternoon += run.minutes
      else if (h >= 17 && h < 22) buckets.evening += run.minutes
      else buckets.night += run.minutes
      totalMin += run.minutes
    }
    if (totalMin > 0) {
      const top = (Object.entries(buckets) as [keyof typeof buckets, number][]).sort((a, b) => b[1] - a[1])[0]
      const share = top[1] / totalMin
      if (share >= 0.55) {
        const label = top[0] === 'night' ? 'late at night' : `in the ${top[0]}`
        patterns.push({
          kind: 'time-of-day',
          text: `Most of your timed work happens ${label} (${Math.round(share * 100)}% of measured time).`,
        })
      }
    }
  }

  // Reliability note
  const noteParts: string[] = []
  if (preEventDays > 0) {
    noteParts.push(
      `${preEventDays} ${preEventDays === 1 ? 'day' : 'days'} from before event history ${preEventDays === 1 ? 'is' : 'are'} treated as unreliable and excluded from timing averages.`,
    )
  }
  if (unreliableSessions > 0) {
    noteParts.push(
      `${unreliableSessions} ${unreliableSessions === 1 ? 'session' : 'sessions'} marked unsure or outlier ${unreliableSessions === 1 ? 'is' : 'are'} excluded from averages.`,
    )
  }

  return {
    eventHistorySince,
    preEventDays,
    reliableDays: reliableDaySet.size,
    reliableRuns: totalReliableRuns,
    unreliableSessions,
    activities,
    rankings: { mostTime, mostConsistent, runsOver, mostSkipped },
    patterns,
    reliabilityNote: noteParts.length ? noteParts.join(' ') : null,
  }
}
