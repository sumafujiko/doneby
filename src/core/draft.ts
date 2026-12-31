// The draft plan (Edit mode's plan creator) and applying it to a real day. Pure: no storage, no DOM.
// A draft is a Day kept on a stand-in date; its clock times are rebased whenever it moves to another date.
import type { Day, Item } from './types'
import { atDate, hm } from './time'
import { shiftDate } from './history'
import { keepInside } from './inside'

/** Move a timestamp from `from` to the same wall-clock time on `to`, keeping its day offset (00:30 next day stays next day). */
export function rebaseTime(t: number, from: string, to: string): number {
  const k = Math.floor((t - atDate('00:00', from)) / 864e5)
  return atDate(hm(t), shiftDate(to, k))
}

const TIME_KEYS = ['planStart', 'bed', 'wokeAt'] as const

/** A copy of `d` whose clock times (plan start, bedtime, pinned leaves) sit on `to` instead of its own date. */
export function rebaseDay(d: Day, to: string): Day {
  const from = d.date || to
  const out = JSON.parse(JSON.stringify(d)) as Day
  out.date = to
  if (from === to) return out
  for (const k of TIME_KEYS) if (typeof out[k] === 'number') out[k] = rebaseTime(out[k] as number, from, to)
  for (const it of out.items || [])
    for (const k of ['at', 'around', 'until'] as const)
      if (typeof it[k] === 'number') it[k] = rebaseTime(it[k], from, to)
  return out
}

export interface ApplyOpts {
  /** replace today's open tasks, or add the plan after them */
  how: 'replace' | 'append'
  /** keep the plan's clock times, or slide the whole plan so it starts at `now` */
  timing: 'keep' | 'now'
  now: number
  newId: () => string
}

/** Today after applying the draft plan to it. Done tasks on today are always kept. */
export function applyDraft(draft: Day, today: Day, o: ApplyOpts): Day {
  const date = today.date!
  const plan = rebaseDay(draft, date)
  const shift = o.timing === 'now' && typeof plan.planStart === 'number' ? o.now - plan.planStart : 0
  const ids = new Set(today.items.map(i => i.id)),
    idOf = new Map<string, string>()
  const fresh: Item[] = plan.items
    .filter(i => i.status !== 'dropped' && !i.draft)
    .map(i => {
      const it = { ...i, status: 'todo' as const }
      it.prio ??= it.rar ?? (it.kind === 'fill' ? 'routine' : 'steady')
      if (ids.has(it.id)) it.id = o.newId()
      ids.add(it.id)
      idOf.set(i.id, it.id)
      if (typeof it.at === 'number') it.at += shift
      return it
    })
  keepInside(fresh, idOf)
  const kept = o.how === 'replace' ? today.items.filter(i => i.status === 'done') : today.items
  const out: Day = { ...today, items: [...kept, ...fresh] }
  if (!today.startedAt) {
    if (o.timing === 'now') delete out.planStart
    else if (typeof plan.planStart === 'number') out.planStart = plan.planStart
  }
  if (typeof plan.bed === 'number') out.bed = plan.bed
  if (typeof plan.gap === 'number') out.gap = plan.gap
  if (plan.blocks?.length)
    out.blocks = [
      ...(o.how === 'append' ? out.blocks || [] : []),
      ...plan.blocks.filter(b => o.how === 'replace' || !out.blocks?.some(x => x.name === b.name)),
    ]
  delete out.mode
  return out
}
