// Stats: the days with a state beside the days without it (core/stateStats.ts).
import type { DayEvent } from '../../core/events'
import { ENOUGH, compareStates } from '../../core/stateStats'
import { statesFrom } from '../../core/states'
import { byDay, trackers } from '../../core/trackers'
import type { Day } from '../../core/types'
import { esc } from '../../core/util'
import { tx } from '../settings/lang'

export function statesSection(events: DayEvent[], days: Day[], dates: string[]): string {
  const inRange = new Set(dates),
    states = statesFrom(events).filter(s => inRange.has(s.date))
  if (!states.length) return ''
  const counted = trackers()
      .filter(t => t.type === 'number' && t.per === 'day')
      .map(t => ({
        id: t.id,
        name: t.name,
        unit: t.unit,
        values: byDay(t, events, days).filter(v => inRange.has(v.date)),
      })),
    rows = compareStates(
      states,
      days.filter(d => inRange.has(d.date)),
      counted,
    ),
    val = (n: number, unit: string) => n + (unit === '%' ? '%' : unit ? ' ' + tx(unit) : '')
  return (
    '<section class="stStates" aria-label="' +
    esc(tx('States')) +
    '"><div class="stSub">' +
    esc(tx('States')) +
    '</div>' +
    rows
      .map(
        r =>
          '<div class="stSt"><h4>' +
          (r.icon ? '<span aria-hidden="true">' + esc(r.icon) + '</span> ' : '') +
          esc(tx(r.name)) +
          ' <small>' +
          esc(tx(r.days === 1 ? '1 day' : '{n} days', { n: r.days })) +
          '</small></h4>' +
          (r.rows.length
            ? '<table><thead><tr><th></th><th>' +
              esc(tx('with')) +
              '</th><th>' +
              esc(tx('without')) +
              '</th></tr></thead><tbody>' +
              r.rows
                .map(
                  c =>
                    '<tr><th>' +
                    esc(tx(c.name)) +
                    '</th><td>' +
                    esc(val(c.with, c.unit)) +
                    '</td><td>' +
                    esc(val(c.without, c.unit)) +
                    '</td></tr>',
                )
                .join('') +
              '</tbody></table>'
            : '<p class="hint">' +
              esc(tx('Compares once there are {n} days with it and {n} without.', { n: ENOUGH })) +
              '</p>') +
          '</div>',
      )
      .join('') +
    (rows.some(r => r.rows.length)
      ? '<p class="hint">' + esc(tx('A pattern in your days, not a cause.')) + '</p>'
      : '') +
    '</section>'
  )
}
