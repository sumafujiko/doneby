// Each tracker's own chart in Stats: a line for a number, bars for a count, a square per day for yes or no. One colour,
// one scale, and the exact value of a day on hover, focus or tap (stats.ts bindTips).
import type { DayEvent } from '../../core/events'
import { byDay, tidyNumber, trackerIdOf, trackers, type DayValue } from '../../core/trackers'
import type { Day, Tracker } from '../../core/types'
import { esc } from '../../core/util'
import { tx } from '../settings/lang'
import { valueWords } from './quickLog'

interface Look {
  /** the days on show, oldest first */
  dates: string[]
  width: number
  long: (date: string) => string
  short: (date: string) => string
}
const H = 120,
  PAD = 34

/** Round steps that fit a scale from lo to hi in about three. */
function scale(lo: number, hi: number, whole: boolean) {
  const span = Math.max(hi - lo, whole ? 1 : 0.4),
    raw = span / 3,
    p = 10 ** Math.floor(Math.log10(raw)),
    step = Math.max(
      whole ? 1 : 0,
      [1, 2, 5, 10].map(x => x * p).find(x => x >= raw)!,
    ),
    from = Math.floor(lo / step + 1e-9) * step,
    to = Math.max(from + step, Math.ceil(hi / step - 1e-9) * step)
  return {
    from,
    to,
    ticks: Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step),
  }
}

function chart(t: Tracker, vals: DayValue[], k: Look): string {
  const at = new Map(vals.map(v => [v.date, v])),
    W = k.width,
    n = k.dates.length,
    bw = (W - PAD) / n,
    mid = (i: number) => PAD + (i + 0.5) * bw,
    every = Math.max(1, Math.ceil(n / Math.max(3, Math.floor(W / 90)))),
    tip = (d: string) =>
      esc(k.long(d) + '|' + (at.has(d) ? valueWords(t, at.get(d)!.value) : tx('nothing logged')))
  let g = '',
    h = H
  if (t.type === 'yes') {
    h = 28
    k.dates.forEach((d, i) => {
      const v = at.get(d),
        s = Math.max(2, Math.min(18, bw - 2))
      if (v)
        g +=
          '<rect class="' +
          (v.value ? 'mk' : 'trNo') +
          '" x="' +
          (mid(i) - s / 2) +
          '" y="' +
          (14 - s / 2) +
          '" width="' +
          s +
          '" height="' +
          s +
          '"/>'
    })
  } else {
    const nums = vals.map(v => v.value),
      { from, to, ticks } = scale(
        t.type === 'count' ? 0 : Math.min(...nums) - (nums.length > 1 ? 0 : 1),
        Math.max(...nums) + (t.type === 'count' || nums.length > 1 ? 0 : 1),
        t.type === 'count',
      ),
      y = (v: number) => H - ((v - from) / (to - from)) * (H - 8)
    for (const v of ticks)
      g +=
        '<line class="gl" x1="' +
        PAD +
        '" x2="' +
        W +
        '" y1="' +
        y(v) +
        '" y2="' +
        y(v) +
        '"/><text class="ax" x="' +
        (PAD - 6) +
        '" y="' +
        (y(v) + 4) +
        '" text-anchor="end">' +
        tidyNumber(v) +
        '</text>'
    const pts = k.dates.flatMap((d, i) => (at.has(d) ? [{ x: mid(i), y: y(at.get(d)!.value) }] : []))
    if (t.type === 'count') {
      const w = Math.max(1, Math.min(24, bw - Math.min(4, bw * 0.25)))
      for (const p of pts)
        g +=
          '<rect class="mk" x="' +
          (p.x - w / 2) +
          '" y="' +
          p.y +
          '" width="' +
          w +
          '" height="' +
          (H - p.y) +
          '"/>'
    } else {
      if (pts.length > 1)
        g +=
          '<polyline class="trLine" points="' +
          pts.map(p => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ') +
          '"/>'
      const s = pts.length > 60 ? 0 : 8
      const shown = s ? pts : pts.slice(-1)
      for (const p of shown)
        g += '<rect class="mk trDot" x="' + (p.x - 4) + '" y="' + (p.y - 4) + '" width="8" height="8"/>'
    }
  }
  k.dates.forEach((d, i) => {
    if ((n - 1 - i) % every === 0)
      g +=
        '<text class="ax" x="' +
        mid(i) +
        '" y="' +
        (h + 16) +
        '" text-anchor="' +
        (n > 1 && i === n - 1 && bw < 30 ? 'end' : 'middle') +
        '">' +
        (n > 370 ? d.slice(0, 7) : k.short(d)) +
        '</text>'
    // over years only the days with a value answer; those can be reached with the keyboard too when there are few
    if (n > 370 && !at.has(d)) return
    g +=
      '<rect class="hit" x="' +
      (PAD + i * bw) +
      '" y="0" width="' +
      bw +
      '" height="' +
      h +
      '" data-tip="' +
      tip(d) +
      '"' +
      (at.has(d) && vals.length <= 40 ? ' tabindex="0"' : '') +
      '/>'
  })
  return (
    '<svg class="sch" width="' +
    W +
    '" height="' +
    (h + 22) +
    '" viewBox="0 0 ' +
    W +
    ' ' +
    (h + 22) +
    '" role="img" aria-label="' +
    esc(tx(t.name)) +
    '">' +
    g +
    '</svg>'
  )
}

/** What the days on show come to, in one line. */
function sums(t: Tracker, vals: DayValue[], days: number): [string, string][] {
  const last = vals.at(-1)!,
    total = vals.reduce((a, v) => a + v.value, 0)
  if (t.type === 'yes') return [[tx('days with a yes'), total + ' / ' + days]]
  if (t.type === 'count')
    return [
      [tx('in all'), valueWords(t, tidyNumber(total))],
      [tx('a day, on days with any'), String(tidyNumber(total / vals.length))],
    ]
  const diff = tidyNumber(last.value - vals[0].value)
  return [
    [tx('latest'), valueWords(t, last.value)],
    ...(vals.length > 1
      ? ([
          [
            tx('since the first here'),
            (diff > 0 ? '+' : diff < 0 ? '−' : '±') + valueWords(t, Math.abs(diff)),
          ],
        ] as [string, string][])
      : []),
  ]
}

export function trackerCharts(events: DayEvent[], days: Day[], k: Look): string {
  const used = new Set(events.map(trackerIdOf)),
    show = trackers().filter(t => t.on || used.has(t.id))
  // switched off with nothing logged: not here. Coffee has its count below already, so only when it is on
  const cards = show.flatMap(t => {
    if (t.counter && !t.on) return []
    const vals = byDay(t, events, days).filter(v => v.date >= k.dates[0] && v.date <= k.dates.at(-1)!)
    return [
      '<section class="trCard" aria-label="' +
        esc(tx(t.name)) +
        '"><h3>' +
        (t.icon ? '<span aria-hidden="true">' + esc(t.icon) + '</span> ' : '') +
        esc(tx(t.name)) +
        '</h3>' +
        (vals.length
          ? '<p class="trSum">' +
            sums(t, vals, k.dates.length)
              .map(([l, v]) => '<span>' + esc(l) + ' <b>' + esc(v) + '</b></span>')
              .join('') +
            '</p>' +
            chart(t, vals, k) +
            '<details class="trList"><summary>' +
            esc(tx('Show the days')) +
            '</summary><ul>' +
            vals
              .slice(-200)
              .reverse()
              .map(
                v =>
                  '<li><b>' +
                  esc(k.long(v.date)) +
                  '</b><span>' +
                  esc(valueWords(t, v.value)) +
                  '</span></li>',
              )
              .join('') +
            '</ul></details>'
          : '<p class="hint">' + esc(tx('Nothing logged in these days.')) + '</p>') +
        '</section>',
    ]
  })
  return cards.length
    ? '<section class="stTr" aria-label="' +
        esc(tx('Trackers')) +
        '"><div class="stSub">' +
        esc(tx('Trackers')) +
        '</div>' +
        cards.join('') +
        '</section>'
    : ''
}
