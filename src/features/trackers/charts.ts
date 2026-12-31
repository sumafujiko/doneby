// Each tracker's own chart in Stats: a line for a number, bars for a count, a square per day for yes or no. One colour,
// one scale fitted to the values, a quiet trend through a number, and the exact value of a day on hover, focus or tap (stats.ts bindTips).
import type { DayEvent } from '../../core/events'
import { shiftDate } from '../../core/history'
import {
  byDay,
  perWeek,
  runsOf,
  tidyNumber,
  trackerIdOf,
  trackers,
  trackersOn,
  trendOf,
  type DayValue,
} from '../../core/trackers'
import { openLibrary } from '../library/library'
import type { Day, Tracker } from '../../core/types'
import { esc } from '../../core/util'
import { tx } from '../settings/lang'
import { closeSheet } from '../sheets/sheet'
import { bindTrackerTiles, logTracker, trackerTiles, valueWords } from './logIt'
import { bindWeightFile } from './trackerSheet'

interface Look {
  /** the days on show, oldest first */
  dates: string[]
  width: number
  long: (date: string) => string
  short: (date: string) => string
}
const H = 120,
  PAD = 38
/** A number has its own time to look at, whatever the rest of Stats shows; 0 is all of it. */
const SPANS: [string, number][] = [
  ['week', 7],
  ['month', 30],
  ['year', 365],
  ['all', 0],
]
const span = new Map<string, number>()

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

function chart(t: Tracker, vals: DayValue[], k: Look, trend: { date: string; value: number }[] = []): string {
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
    const nums = vals.concat(trend as DayValue[]).map(v => v.value),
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
      const ix = new Map(k.dates.map((d, i) => [d, i])),
        line = (cls: string, l: { date: string; value: number }[]) =>
          '<polyline class="' +
          cls +
          '" points="' +
          l.map(p => mid(ix.get(p.date)!).toFixed(1) + ',' + y(p.value).toFixed(1)).join(' ') +
          '"/>',
        dot = (v: DayValue, r: number) =>
          '<rect class="mk trDot" x="' +
          (mid(ix.get(v.date)!) - r) +
          '" y="' +
          (y(v.value) - r) +
          '" width="' +
          r * 2 +
          '" height="' +
          r * 2 +
          '"/>'
      // a day with nothing is a hole in the line: only days in a row are joined
      const runs = runsOf(vals)
      if (trend.length > 2) g += line('trTrend', trend)
      for (const r of runs) if (r.length > 1) g += line('trLine', r)
      const few = vals.length <= 60 && bw >= 8
      if (few) for (const v of vals) g += dot(v, 4)
      else {
        // a value on its own would be no line at all
        for (const r of runs) if (r.length === 1) g += dot(r[0], bw < 2 ? 1 : 2)
        g += dot(vals.at(-1)!, 4)
      }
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
function sums(t: Tracker, vals: DayValue[], days: number, week: number | null = null): [string, string][] {
  const last = vals.at(-1)!,
    total = vals.reduce((a, v) => a + v.value, 0)
  if (t.type === 'yes') return [[tx('days with a yes'), total + ' / ' + days]]
  if (t.type === 'count')
    return [
      [tx('in all'), valueWords(t, tidyNumber(total))],
      [tx('a day, on days with any'), String(tidyNumber(total / vals.length))],
    ]
  const diff = tidyNumber(last.value - vals[0].value),
    signed = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '±') + valueWords(t, Math.abs(v))
  return [
    [tx('latest'), valueWords(t, last.value)],
    ...(vals.length > 1 ? ([[tx('change in this time'), signed(diff)]] as [string, string][]) : []),
    ...(week === null ? [] : ([[tx('trend'), tx('{v} a week', { v: signed(week) })]] as [string, string][])),
  ]
}

const daysTo = (today: string, n: number) => Array.from({ length: n }, (_, i) => shiftDate(today, i + 1 - n))
const between = (vals: DayValue[], dates: string[]) =>
  vals.filter(v => v.date >= dates[0] && v.date <= dates.at(-1)!)
const listOf = (t: Tracker, vals: DayValue[], k: Look) =>
  '<details class="trList"><summary>' +
  esc(tx('Show the days')) +
  '</summary><ul>' +
  vals
    .slice(-200)
    .reverse()
    .map(v => '<li><b>' + esc(k.long(v.date)) + '</b><span>' + esc(valueWords(t, v.value)) + '</span></li>')
    .join('') +
  '</ul></details>'
const sumHTML = (l: [string, string][]) =>
  '<p class="trSum">' +
  l.map(([a, b]) => '<span>' + esc(a) + ' <b>' + esc(b) + '</b></span>').join('') +
  '</p>'

/** A number: its line with its gaps, the trend through it, and its own time to look at. */
function numberCard(t: Tracker, all: DayValue[], k: Look): string {
  const today = k.dates.at(-1)!
  if (!all.length)
    return (
      '<p class="hint">' +
      esc(tx('Nothing logged yet.')) +
      '</p><div class="trActs"><button type="button" class="p" data-first="' +
      esc(t.id) +
      '">' +
      esc(tx('Log the first one')) +
      '</button>' +
      (t.id === 'weight'
        ? '<button type="button" id="wtIn">' +
          esc(tx('Import from a file')) +
          '</button><input type="file" id="wtFi" accept=".csv,.txt,.tsv,text/csv,text/plain" hidden></div>' +
          '<p class="hint">' +
          esc(tx('A list with a date and a weight on each line. It is read on this device only.')) +
          '</p><div id="wtOut" aria-live="polite"></div>'
        : '</div>')
    )
  const n = span.get(t.id) ?? 30,
    first = Math.round((Date.parse(today) - Date.parse(all[0].date)) / 864e5) + 1,
    dates = daysTo(today, n || Math.min(7300, Math.max(7, first))),
    vals = between(all, dates),
    trend = trendOf(all).filter(v => v.date >= dates[0] && v.date <= today)
  return (
    '<div class="chips trSpan" role="group" aria-label="' +
    esc(tx('Time')) +
    '">' +
    SPANS.map(
      ([l, d]) =>
        '<button type="button" data-span="' +
        esc(t.id) +
        '" data-n="' +
        d +
        '" aria-pressed="' +
        (d === n) +
        '">' +
        esc(tx(l)) +
        '</button>',
    ).join('') +
    '</div>' +
    (vals.length
      ? sumHTML(sums(t, vals, dates.length, perWeek(trend))) +
        chart(t, vals, { ...k, dates }, trend) +
        (trend.length > 2
          ? '<p class="trKey"><span class="kDay">' +
            esc(tx('each day')) +
            '</span><span class="kTrend">' +
            esc(tx('trend')) +
            '</span></p>'
          : '') +
        listOf(t, vals, k)
      : sumHTML([[tx('latest'), valueWords(t, all.at(-1)!.value) + ' · ' + k.long(all.at(-1)!.date)]]) +
        '<p class="hint">' +
        esc(tx('Nothing logged in these days.')) +
        '</p>')
  )
}

export function trackerCharts(events: DayEvent[], days: Day[], k: Look): string {
  const used = new Set(events.map(trackerIdOf)),
    show = trackers().filter(t => t.on || used.has(t.id))
  // switched off with nothing logged: not here. What the app counts itself has its count below already, so only when on
  const cards = show.flatMap(t => {
    if (t.counter && !t.on) return []
    const all = byDay(t, events, days),
      vals = between(all, k.dates)
    // all it had was taken back
    if (!t.on && !all.length) return []
    return [
      '<section class="trCard" aria-label="' +
        esc(tx(t.name)) +
        '"><h3>' +
        (t.icon ? '<span aria-hidden="true">' + esc(t.icon) + '</span> ' : '') +
        esc(tx(t.name)) +
        '</h3>' +
        (t.type === 'number'
          ? numberCard(t, all, k)
          : vals.length
            ? sumHTML(sums(t, vals, k.dates.length)) + chart(t, vals, k) + listOf(t, vals, k)
            : '<p class="hint">' + esc(tx('Nothing logged in these days.')) + '</p>') +
        '</section>',
    ]
  })
  return (
    '<section class="stTr" aria-label="' +
    esc(tx('Trackers')) +
    '"><div class="stSub">' +
    esc(tx('Trackers')) +
    '</div>' +
    (cards.length
      ? cards.join('')
      : '<section class="trCard trNone"><h3>' +
        esc(tx('Add a tracker')) +
        '</h3><p class="hint">' +
        esc(tx('Log one and its chart stands here.')) +
        '</p>' +
        trackerTiles() +
        '</section>') +
    '<button type="button" class="trMore" id="trMore">+ ' +
    esc(tx(trackersOn().length ? 'Add or change trackers' : 'All trackers')) +
    '</button></section>'
  )
}
export function bindTrackerCharts(root: HTMLElement, redraw: () => void) {
  bindTrackerTiles(root, undefined, redraw)
  root.querySelectorAll<HTMLElement>('[data-span]').forEach(b => {
    b.onclick = () => {
      span.set(b.dataset.span!, +b.dataset.n!)
      redraw()
      root
        .querySelector<HTMLElement>(
          '[data-span="' + CSS.escape(b.dataset.span!) + '"][data-n="' + b.dataset.n + '"]',
        )
        ?.focus({ preventScroll: true })
    }
  })
  root.querySelectorAll<HTMLElement>('[data-first]').forEach(b => {
    b.onclick = () => {
      const t = trackers().find(x => x.id === b.dataset.first)
      if (t) logTracker(t, redraw)
    }
  })
  const more = root.querySelector<HTMLElement>('#trMore')
  if (more)
    more.onclick = () =>
      openLibrary('track', () => {
        closeSheet()
        redraw()
      })
  const file = root.querySelector<HTMLInputElement>('#wtFi')
  if (file) {
    root.querySelector<HTMLElement>('#wtIn')!.onclick = () => file.click()
    bindWeightFile(file, root.querySelector<HTMLElement>('#wtOut')!, () => {
      span.set('weight', 0)
      redraw()
    })
  }
}
