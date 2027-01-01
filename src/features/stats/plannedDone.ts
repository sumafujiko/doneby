// "Planned and done" in Stats, its one sentence, and the same sentence once while planning a full evening
// (core/notDone.ts). It says what happened, never why.
import { readKey, writeKey } from '../../core/backend'
import { eventsNow } from '../../core/events'
import { moduleIdOf } from '../../core/modules'
import { EVENING, partOf, plannedDone, type PlannedDone, type Tally } from '../../core/notDone'
import { DATE, title } from '../../core/plan'
import { isFreeTime } from '../../core/freetime'
import { isOptional } from '../../core/kind'
import { listDays } from '../../core/store'
import { parseLocalDate } from '../../core/time'
import type { Day } from '../../core/types'
import { esc } from '../../core/util'
import { curLang, tx } from '../settings/lang'
import { localeTag } from '../../core/i18n'

/** From everything saved. The order things were planned in is in the record of each day. */
export function readPlanned(days: Iterable<Day> = listDays()): PlannedDone {
  const orders = new Map<string, Map<string, number>>()
  for (const e of eventsNow()) {
    if (e.type !== 'planned' || !e.itemId) continue
    let o = orders.get(e.date)
    if (!o) orders.set(e.date, (o = new Map()))
    if (!o.has(e.itemId)) o.set(e.itemId, o.size)
  }
  return plannedDone(
    days,
    DATE,
    it => ({ key: moduleIdOf(it), label: title(it) }),
    d => orders.get(d) || new Map(),
  )
}

const h = (n: number) => String(n).padStart(2, '0') + ':00'
/** One plain sentence; '' with too little to go by. */
export function plannedSentence(p: PlannedDone): string {
  if (p.missing)
    return tx(
      p.missing === 1
        ? 'One more planned day, and you see it here.'
        : '{n} more planned days, and you see it here.',
      {
        n: p.missing,
      },
    )
  const x = p.pattern
  if (!x)
    return tx('You finish about {n} of 10 things you plan.', {
      n: Math.round((p.done / Math.max(1, p.planned)) * 10),
    })
  const v = { n: x.n, m: x.m || tx('none'), t: h(x.part === 'evening' ? EVENING : 12), u: h(EVENING) }
  return x.part === 'evening'
    ? tx('You plan about {n} things after {t} and finish {m}.', v)
    : x.part === 'morning'
      ? tx('You plan about {n} things before {t} and finish {m}.', v)
      : tx('You plan about {n} things from {t} to {u} and finish {m}.', v)
}

const bar = (label: string, x: Tally) =>
  '<div class="pdRow"><span class="pdName">' +
  esc(label) +
  '</span><span class="pdBar" aria-hidden="true">' +
  (x.planned ? '<i style="--d:' + (x.done / x.planned).toFixed(3) + '"></i>' : '') +
  '</span><span class="pdN">' +
  (x.planned ? x.done + '/' + x.planned : '–') +
  '</span></div>'
export const PART_WORDS = {
  morning: 'before 12:00',
  midday: '12:00 to 19:00',
  evening: 'after 19:00',
} as const
export const partBars = (p: PlannedDone) =>
  '<div class="pdRows">' +
  p.parts.map(x => bar(tx(PART_WORDS[x.key as keyof typeof PART_WORDS]), x)).join('') +
  '</div>'
export const weekdayBars = (p: PlannedDone) =>
  '<div class="pdRows">' +
  p.weekdays
    .map((x, i) =>
      bar(
        // 4 January 2027 is a Monday
        new Date(2027, 0, 4 + i).toLocaleDateString(localeTag(curLang()), {
          weekday: 'long',
        }),
        x,
      ),
    )
    .join('') +
  '</div>'
export const activityBars = (p: PlannedDone) =>
  '<div class="pdRows">' + p.activities.map(x => bar(x.label, x)).join('') + '</div>'

// ---- once while planning ----
const SAID = 'doneby.eveningSaid'
let known: PlannedDone | null = null
/** What is said in this visit stays until the plan is left. */
let now = ''
/**
 * One quiet line for a plan with a full evening, when the evenings before went otherwise. Once per day that is planned.
 * `starts`: when each task of the plan begins, as far as that is known.
 */
export function eveningLine(day: Day, starts: Record<string, number | undefined>): string {
  known ??= readPlanned()
  const p = known.pattern
  if (p?.part !== 'evening') return ''
  const zero = parseLocalDate(day.date).getTime(),
    k = day.items.filter(
      i =>
        i.status === 'todo' &&
        !i.draft &&
        !i.parent &&
        !isFreeTime(i) &&
        !isOptional(i, day.blocks) &&
        starts[i.id] !== undefined &&
        partOf((starts[i.id]! - zero) / 3_600_000) === 'evening',
    ).length
  if (k < Math.max(3, p.n)) return ''
  if (now !== day.date) {
    if (readKey(SAID) === day.date) return ''
    now = day.date
    writeKey(SAID, day.date)
  }
  return tx('After {t} you usually finish about {m} of {n} things. This plan has {k}.', {
    t: h(EVENING),
    m: p.m,
    n: p.n,
    k,
  })
}
