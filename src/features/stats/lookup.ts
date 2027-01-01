// "Look something up" in Stats: an activity, with or without something, between two dates. "Walks with coffee."
import type { DayEvent } from '../../core/events'
import { choices, findTasks, type DetailKind, type Query } from '../../core/filter'
import { counters } from '../../core/modules'
import { S } from '../../core/state'
import { hmin, parseLocalDate } from '../../core/time'
import type { Day } from '../../core/types'
import { esc } from '../../core/util'
import { shortDay, tx } from '../settings/lang'

const KINDS: [DetailKind, string][] = [
  ['thing', 'With it'],
  ['inside', 'Meanwhile'],
  ['who', 'People'],
  ['place', 'Places'],
]
/** What was asked last, for as long as the app is open. */
let ask: { activity?: string; detail?: string; without?: boolean; from?: string; to?: string } = {}
/** Another range was picked at the top: the dates follow it. */
export const lookupRange = () => {
  delete ask.from
  delete ask.to
}

const opt = (v: string, t: string, on: boolean) =>
  '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(t) + '</option>'
const times = (n: number) => tx(n === 1 ? '{n} time' : '{n} times', { n })

export function lookupHTML(days: Day[], events: DayEvent[], range: { from: string; to: string }): string {
  const data = { days, events, tags: S.set.tags, counters: counters() },
    c = choices(data)
  if (!c.activities.length) return ''
  if (ask.activity === undefined || (ask.activity && !c.activities.some(a => a.id === ask.activity)))
    ask.activity = c.activities[0].id
  if (ask.detail && !c.details.some(d => d.kind + '|' + d.id === ask.detail)) delete ask.detail
  const from = ask.from || range.from,
    to = ask.to || range.to,
    d = c.details.find(x => x.kind + '|' + x.id === ask.detail),
    q: Query = {
      activity: ask.activity,
      from,
      to,
      ...(d ? { detail: { kind: d.kind, id: d.id }, without: ask.without } : {}),
    },
    r = findTasks(q, data),
    act = c.activities.find(a => a.id === ask.activity),
    names = act?.name || tx('Everything'),
    head = d ? names + ' · ' + tx(ask.without ? 'without {name}' : 'with {name}', { name: d.name }) : names,
    cell = (t: string, v: string, s = '') =>
      '<div class="dti"><span>' +
      esc(t) +
      '</span><b>' +
      esc(v) +
      '</b>' +
      (s ? '<small>' + esc(s) + '</small>' : '') +
      '</div>',
    untimed = r.hits.length - r.timed - r.said.n
  return (
    '<section class="stLook" aria-label="' +
    esc(tx('Look something up')) +
    '"><div class="stSub">' +
    esc(tx('Look something up')) +
    '</div><div class="lkForm fg"><label class="fgAll"><span>' +
    esc(tx('activity')) +
    '</span><select id="lkA">' +
    c.activities.map(a => opt(a.id, a.name, a.id === ask.activity)).join('') +
    opt('', tx('Everything'), ask.activity === '') +
    '</select></label><label><span>' +
    esc(tx('with or without')) +
    '</span><select id="lkW">' +
    opt('', tx('with'), !ask.without) +
    opt('1', tx('without'), !!ask.without) +
    '</select></label><label><span>' +
    esc(tx('what')) +
    '</span><select id="lkD">' +
    opt('', '–', !d) +
    KINDS.map(([k, lab]) => {
      const l = c.details.filter(x => x.kind === k)
      return l.length
        ? '<optgroup label="' +
            esc(tx(lab)) +
            '">' +
            l.map(x => opt(k + '|' + x.id, x.name, x === d)).join('') +
            '</optgroup>'
        : ''
    }).join('') +
    '</select></label><label><span>' +
    esc(tx('from')) +
    '</span><input type="date" id="lkF" value="' +
    esc(from) +
    '" max="' +
    esc(to) +
    '"></label><label><span>' +
    esc(tx('to')) +
    '</span><input type="date" id="lkT" value="' +
    esc(to) +
    '" min="' +
    esc(from) +
    '"></label></div><div class="lkOut" role="status"><h3>' +
    esc(head) +
    '</h3>' +
    (r.hits.length
      ? '<div class="dtot fg">' +
        cell(tx('days'), String(r.days)) +
        cell(tx('how often'), times(r.hits.length)) +
        cell(tx('in all'), r.timed ? hmin(r.total) : '–') +
        cell(tx('on average'), r.average === null ? '–' : hmin(r.average)) +
        '</div>'
      : '<p class="hint">' + esc(tx('None in these days.')) + '</p>') +
    (untimed || r.unknown || r.said.n
      ? '<p class="hint">' +
        [
          r.said.n &&
            tx('{n} more not measured: you said {t} in all', { n: r.said.n, t: hmin(r.said.total) }),
          untimed && tx('{n} only ticked, without a time', { n: untimed }),
          r.unknown && tx('{n} not recorded: from before the app wrote this down', { n: r.unknown }),
        ]
          .filter(Boolean)
          .map(s => esc(s as string))
          .join('<br>') +
        '</p>'
      : '') +
    (r.hits.length
      ? '<details class="lkDays"><summary>' +
        esc(tx('Show the days')) +
        '</summary><ul>' +
        r.hits
          .slice(0, 200)
          .map(
            h =>
              '<li><b>' +
              esc(shortDay(parseLocalDate(h.date))) +
              '</b><span>' +
              esc(h.name) +
              '</span><em>' +
              (h.minutes !== undefined
                ? hmin(h.minutes)
                : h.said
                  ? '~' + hmin(h.said) + ' ' + esc(tx('(you said)'))
                  : '–') +
              '</em></li>',
          )
          .join('') +
        '</ul></details>'
      : '') +
    '</div></section>'
  )
}
export function bindLookup(root: HTMLElement, redraw: () => void) {
  const on = (id: string, set: (v: string) => void) => {
    const e = root.querySelector<HTMLInputElement>('#' + id)
    if (e)
      e.onchange = () => {
        set(e.value)
        redraw()
        root.querySelector<HTMLElement>('#' + id)?.focus({ preventScroll: true })
      }
  }
  on('lkA', v => (ask.activity = v))
  on('lkW', v => (ask.without = !!v))
  on('lkD', v => (ask.detail = v || undefined))
  on('lkF', v => (ask.from = v || undefined))
  on('lkT', v => (ask.to = v || undefined))
}
