// The stats dashboard: inviting summary cards (one thing at a time — tap any card for its detail),
// including a 0 to 24 hour activity heat map and small graphs per activity.
import { restLater } from '../../fx/fill'
import { show } from '../../fx/fold'
import { coffeeCsv, historyCsv, trackersCsv } from '../../core/csv'
import { type DayEvent, aboutTasks, eventsNow, eventsIn, eventsReady, listEvents } from '../../core/events'
import { allFile } from '../../core/exchange'
import { computeNumericTotals, computeStreaks, keepsStreak, shiftDate } from '../../core/history'
import { computeInsights, type InsightsReport, type RankingItem } from '../../core/insights'
import { localeTag } from '../../core/i18n'
import { detailFields } from '../../core/counters'
import { coffeesOn, countedOn, counters, moduleIdOf } from '../../core/modules'
import { DATE, liveDay } from '../../core/plan'
import { S } from '../../core/state'
import {
  activitySeries,
  computeStats,
  hourlyHeatmap,
  plannedVsActual,
  rangeDates,
  type ActivitySpark,
  type DayStat,
  type Group,
  type HourlyHeatmap,
  type PlanVsActualRow,
  type Stats,
} from '../../core/stats'
import { listDays, saveSet } from '../../core/store'
import { hmin, parseLocalDate } from '../../core/time'
import type { Day } from '../../core/types'
import { $, esc, q } from '../../core/util'
import { MAX_LEVEL, levelFromXP, totalXP } from '../../core/xp'
import { PX_CHECK } from '../../fx/icons'
import type { TileArt } from '../../fx/tileArt'
import { slideIn } from '../../fx/slide'
import { downloadText } from '../io/io'
import { addInside } from '../levels'
import { setScreen } from '../screens/screens'
import { curLang, t, tx } from '../settings/lang'
import { buttonSays, tile, tileInfo, toggleTile } from '../sheets/tile'
import { infoIcon } from '../infoTip'
import { statesSection } from '../states/statesStats'
import { bindTrackerCharts, trackerCharts } from '../trackers/charts'
import { bindLookup, lookupHTML, lookupRange } from './lookup'
import { activityBars, partBars, plannedSentence, readPlanned, weekdayBars } from './plannedDone'
import { WEEKS, type PlannedDone } from '../../core/notDone'
import { paintLooks, plateHTML } from '../themes/plate'
import { moduleRarityFor } from '../xp/xp'
import { emptyHTML, soonHTML } from '../../fx/empty'

export type StatsFocus = 'xp' | 'calendar'
export type StatsCardId = 'planned' | 'clock' | 'activity' | 'streaks' | 'accuracy' | 'planVsActual'

const CARD_DEFS: readonly [StatsCardId, string][] = [
  ['planned', 'Planned and done'],
  ['clock', 'When you do things'],
  ['activity', 'Activities'],
  ['streaks', 'Streaks'],
  ['accuracy', 'Done-by accuracy'],
  ['planVsActual', 'Planned and real length'],
]
const CARD_ART: Record<StatsCardId, TileArt> = {
  planned: 'one',
  clock: 'usual',
  activity: 'acts',
  streaks: 'acts',
  accuracy: 'tick',
  planVsActual: 'table',
}
const DEFAULT_CARDS: readonly StatsCardId[] = CARD_DEFS.map(c => c[0])

const RANGES: [string, number][] = [
  ['7 days', 7],
  ['30 days', 30],
  ['90 days', 90],
  ['all', 0],
]
let range = 30
let pickerOpen = false
let activeDetail: StatsCardId | null = null
let detailDir: -1 | 0 | 1 = 0
let el: HTMLElement | null = null

const days = (): Map<string, Day> => {
  const m = new Map(listDays().map(d => [d.date, d] as [string, Day]))
  for (const [dt, day] of S.days.entries()) {
    if (dt) m.set(dt, JSON.parse(JSON.stringify(day)))
  }
  m.set(DATE, JSON.parse(JSON.stringify(liveDay())))
  return m
}

function visibleCards(): Set<StatsCardId> {
  const saved = S.set.statsCards
  if (!Array.isArray(saved)) return new Set(DEFAULT_CARDS)
  const mapped = saved.map(id => (id === 'trends' ? 'clock' : id))
  const valid = mapped.filter((id): id is StatsCardId => DEFAULT_CARDS.includes(id as StatsCardId))
  return new Set(valid)
}

/** Open the Stats screen (or Inventory if calendar was asked). */
export function openStats(focus?: StatsFocus) {
  if (focus === 'calendar') return setScreen('inventory')
  S.focusStats = focus
  activeDetail = null
  if (S.screen === 'stats') return focusCard()
  setScreen('stats')
}
function focusCard() {
  const c = S.focusStats === 'xp' ? el?.querySelector<HTMLElement>('#xpCard') : null
  S.focusStats = undefined
  if (!c) return
  c.scrollIntoView({ block: 'start' })
  c.focus({ preventScroll: true })
}
/** Put the stats on the page (features/screens calls this while Stats is the screen). */
let due = true
/** `frame`: only what was there last time, or the headline; the numbers come with the next picture. */
export function showStats(frame = false) {
  if (el && !el.hidden && !due) return
  if (!el) {
    el = document.createElement('section')
    el.id = 'stats'
    el.className = 'stats'
    el.setAttribute('aria-label', t('statsTitle'))
    q('main').prepend(el)
    let rt = 0
    addEventListener('resize', () => {
      clearTimeout(rt)
      rt = setTimeout(() => el && !el.hidden && draw(), 150)
    })
  }
  el.hidden = false
  due = frame
  if (frame) {
    if (!el.childElementCount)
      el.innerHTML =
        '<div class="stw"><header class="sth"><h2><span class="acc">//</span> ' +
        esc(t('statsTitle')) +
        '</h2></header></div>'
    // asked once the frame has been seen: then it costs nothing, and after the next change a whole layout
    requestAnimationFrame(() => setTimeout(() => (wide = el?.clientWidth || 0)))
    return
  }
  draw()
  if (!eventsIn())
    void eventsReady.then(() => {
      if (el && !el.hidden) draw()
    })
  if (S.focusStats) requestAnimationFrame(focusCard)
}
export function hideStats() {
  if (el) el.hidden = true
  // it stays built for the next time; a single chart isn't what opens then
  if (el && activeDetail) el.innerHTML = ''
  activeDetail = null
}

const notEnough = () => emptyHTML('chart', tx('No data yet'))
const pad2 = (n: number) => String(n).padStart(2, '0')
const fmtHour = (h: number) => pad2(h) + ':00'

interface StatsCtx {
  map: Map<string, Day>
  dates: string[]
  allEvs: ReturnType<typeof eventsNow>
  st: Stats
  used: DayStat[]
  timedDays: number
  lates: DayStat[]
  avgLate: number | null
  streaks: ReturnType<typeof computeStreaks>
  xp: ReturnType<typeof levelFromXP>
  numTotals: ReturnType<typeof computeNumericTotals>
  ins: InsightsReport
  timedModules: Group[]
  timedDetails: Group[]
  pva: PlanVsActualRow[]
  heatmap: HourlyHeatmap
  sparks: ActivitySpark[]
  hasAnyCoffee: boolean
}

function buildCtx(): StatsCtx {
  const map = days(),
    dates = rangeDates(DATE, range, [...map.keys()]),
    allEvs = eventsNow(),
    st = computeStats(dates, map, S.set.tags)
  const used = st.days.filter(d => d.minutes > 0 || d.done > 0)
  const timedDays = st.days.filter(d => d.minutes > 0).length
  const lates = st.days.filter(d => d.late !== undefined)
  const avgLate = lates.length ? Math.round(lates.reduce((a, d) => a + d.late!, 0) / lates.length) : null
  const streaks = computeStreaks(map, DATE)
  const xp = levelFromXP(
    totalXP(
      [...map.values()].filter(d => d.date <= DATE),
      moduleRarityFor,
    ),
  )
  const rangeDays = dates.map(dt => map.get(dt)).filter((d): d is Day => !!d)
  const cs = counters()
  const numTotals = computeNumericTotals(rangeDays, DATE, {
    of: it => cs.some(m => m.id === moduleIdOf(it)),
    on: d =>
      cs.flatMap(m => {
        const c = countedOn(d, m)
        return [
          { id: m.id + '|n', label: m.name, n: c.n },
          ...detailFields(m).flatMap(f => {
            const v = c.values[f.key]
            return typeof v === 'number'
              ? [
                  {
                    id: m.id + '|' + f.key,
                    label: m.name + ' · ' + f.label + (f.unit ? ' (' + f.unit + ')' : ''),
                    n: v,
                  },
                ]
              : []
          }),
        ]
      }),
  })
  const ins = computeInsights(dates, map, allEvs)
  const timedModules = st.modules.filter(g => g.minutes > 0)
  const timedDetails = st.details.filter(g => g.minutes > 0)
  const pva = plannedVsActual(st.log)
  const heatmap = hourlyHeatmap(dates, map, allEvs)
  const sparks = activitySeries(dates, map)
  const hasAnyCoffee = [...map.values()].some(d => coffeesOn(d) > 0)
  return {
    map,
    dates,
    allEvs,
    st,
    used,
    timedDays,
    lates,
    avgLate,
    streaks,
    xp,
    numTotals,
    ins,
    timedModules,
    timedDetails,
    pva,
    heatmap,
    sparks,
    hasAnyCoffee,
  }
}

/** How wide the page is, for the charts that are drawn now. */
let wide = 0
const pageWidth = () => (wide ||= el?.clientWidth || innerWidth)
function draw() {
  drawNow()
  wide = 0
}
function drawNow() {
  const ctx = buildCtx()
  if (activeDetail) {
    drawDetail(ctx, activeDetail)
    return
  }
  drawOverview(ctx)
}

/** The days for the trackers' charts: every one of the range, also when nothing was planned on it. */
function trackerDates(dates: string[], events: DayEvent[]) {
  if (range) return dates
  const first = events
      .filter(e => !aboutTasks(e))
      .reduce((a, e) => (e.date < a ? e.date : a), dates[0] || DATE),
    days = Math.round((parseLocalDate(DATE).getTime() - parseLocalDate(first).getTime()) / 864e5) + 1
  return rangeDates(DATE, Math.min(7300, Math.max(1, days)), [])
}

function rangeChipsHtml() {
  return (
    '<div class="fg chips" id="stR">' +
    RANGES.map(
      ([l, n]) => '<button data-n="' + n + '" aria-pressed="' + (n === range) + '">' + tx(l) + '</button>',
    ).join('') +
    '</div>'
  )
}

function bindRangeChips() {
  el!.querySelectorAll<HTMLElement>('#stR button').forEach(
    b =>
      (b.onclick = () => {
        range = +b.dataset.n!
        lookupRange()
        draw()
        q<HTMLElement>('#stR button[aria-pressed=true]', el!)?.focus()
      }),
  )
}

// =========================================================================
// OVERVIEW: inviting big cards — tap any card for its single detail view
// =========================================================================

/** What the overview was last drawn from, and its page: another view puts another one there. */
let built: { html: string; page: Element | null } | null = null
function drawOverview(ctx: StatsCtx) {
  const shown = visibleCards()
  const cards: string[] = []
  if (shown.has('planned')) cards.push(plannedOverviewCard(readPlanned(ctx.map.values())))
  if (shown.has('clock')) cards.push(clockOverviewCard(ctx.heatmap))
  if (shown.has('activity')) cards.push(activityOverviewCard(ctx.sparks))
  if (shown.has('streaks')) cards.push(streaksOverviewCard(ctx.map, ctx.streaks, ctx.st))
  if (shown.has('accuracy')) cards.push(accuracyOverviewCard(ctx.lates, ctx.avgLate, ctx.st.days))
  if (shown.has('planVsActual')) cards.push(pvaOverviewCard(ctx.pva))

  if (!ctx.allEvs.length && cards.every(c => c.includes('stNone'))) {
    el!.innerHTML =
      '<div class="stw"><header class="sth"><h2><span class="acc">//</span> ' +
      esc(t('statsTitle')) +
      '</h2></header>' +
      soonHTML(
        'chart',
        tx('Finish a few tasks, and you will see here where your time goes.'),
        tx('Plan today'),
      ) +
      '</div>'
    return
  }
  const hasExtras = ctx.used.length || ctx.hasAnyCoffee || ctx.allEvs.length || ctx.numTotals.length

  const html =
    '<div class="stw"><header class="sth"><h2><span class="acc">//</span> ' +
    esc(t('statsTitle')) +
    '</h2>' +
    rangeChipsHtml() +
    '<button type="button" class="stPickBtn" id="stPickBtn" aria-expanded="' +
    pickerOpen +
    '" aria-controls="stPickBar">' +
    esc(tx('Choose charts')) +
    '</button>' +
    '</header>' +
    '<div class="stPickBar fg" id="stPickBar"' +
    (pickerOpen ? '' : ' hidden') +
    '>' +
    CARD_DEFS.map(([id, label]) => toggleTile('stPick-' + id, CARD_ART[id], shown.has(id), tx(label))).join(
      '',
    ) +
    '</div><div class="stBody cols">' +
    xpCard(ctx.xp) +
    trackerCharts(ctx.allEvs, [...ctx.map.values()], {
      dates: trackerDates(ctx.dates, ctx.allEvs),
      width: cw(),
      long: dlabel,
      short,
    }) +
    (cards.length && cards.every(c => c.includes('stNone'))
      ? // nothing at all yet: said once, not once per card
        emptyHTML('chart', tx('Your charts appear here after a few timed tasks'))
      : cards.length
        ? '<div class="colsIn" aria-label="' +
          esc(tx('Tap any card for details')) +
          '">' +
          cards.join('') +
          '</div>'
        : emptyHTML('chart', tx('No charts chosen'))) +
    lookupHTML([...ctx.map.values()], ctx.allEvs, {
      from: ctx.dates[0] || DATE,
      to: ctx.dates.at(-1) || DATE,
    }) +
    (ctx.numTotals.length ? countsSection(ctx) : '') +
    statesSection(ctx.allEvs, [...ctx.map.values()], trackerDates(ctx.dates, ctx.allEvs)) +
    (hasExtras ? quietExtrasSection(ctx) : '') +
    '</div></div><div class="sttip" id="stTip" role="tooltip" hidden></div>'

  // opened again and nothing is different: what stands there stays, and only its buttons get the newest days
  if (built?.html !== html || built.page !== el!.firstElementChild) {
    const first = !built && oneColumn()
    el!.innerHTML = html
    built = { html, page: el!.firstElementChild }
    if (first) restLater(el!.querySelector<HTMLElement>('.cols')!, 130)
  }

  bindRangeChips()
  bindLookup(el!, draw)
  requestAnimationFrame(() => el && paintLooks(el))
  const pickBtn = el!.querySelector<HTMLButtonElement>('#stPickBtn')!
  pickBtn.onclick = () => {
    pickerOpen = !pickerOpen
    pickBtn.setAttribute('aria-expanded', String(pickerOpen))
    const bar = el!.querySelector<HTMLElement>('#stPickBar')
    show(bar, pickerOpen)
  }
  el!.querySelectorAll<HTMLButtonElement>('#stPickBar button').forEach(b => {
    b.onclick = () => {
      const id = b.id.slice(7) as StatsCardId
      const cur = visibleCards()
      if (cur.has(id)) cur.delete(id)
      else cur.add(id)
      S.set.statsCards = DEFAULT_CARDS.filter(c => cur.has(c))
      saveSet()
      draw()
      el!.querySelector<HTMLElement>('#' + b.id)?.focus()
    }
  })
  bindOpen()
  bindTrackerCharts(el!, draw)
  bindExports(ctx)
  bindTips()
  const d = detailDir
  detailDir = 0
  slideIn(el!.querySelector<HTMLElement>('.stw'), d)
}

function bindOpen() {
  el!.querySelectorAll<HTMLButtonElement>('[data-open-detail]').forEach(btn => {
    btn.onclick = () => {
      activeDetail = btn.dataset.openDetail as StatsCardId
      detailDir = 1
      draw()
      window.scrollTo({ top: 0, behavior: S.RM ? 'auto' : 'smooth' })
    }
  })
}

function bigCard(id: StatsCardId, kicker: string, headline: string, sub: string, visual: string): string {
  return (
    '<button type="button" class="stBigCard" data-open-detail="' +
    id +
    '">' +
    '<div class="stCardTop"><span class="stKick">' +
    esc(kicker) +
    '</span><span class="stChev" aria-hidden="true">›</span></div>' +
    '<div class="stBigVal">' +
    esc(headline) +
    '</div>' +
    '<div class="stBigSub">' +
    esc(sub) +
    '</div>' +
    '<div class="stCardViz">' +
    visual +
    '</div>' +
    '</button>'
  )
}

/** A card with nothing to show yet has nothing behind it either: no button. */
const emptyCard = (id: StatsCardId, kicker: string) =>
  '<div class="stBigCard stNone" data-card-none="' +
  id +
  '"><div class="stCardTop"><span class="stKick">' +
  esc(kicker) +
  '</span></div>' +
  emptyHTML('chart', tx('No data yet'), true) +
  '</div>'

function plannedOverviewCard(p: PlannedDone): string {
  const name = tx('Planned and done')
  if (!p.days) return emptyCard('planned', name)
  return bigCard(
    'planned',
    name,
    tx('{n} of {m} done', { n: p.done, m: p.planned }),
    plannedSentence(p),
    partBars(p),
  )
}
function plannedDetail(p: PlannedDone): string {
  if (!p.days) return card(tx('Planned and done'), notEnough())
  return (
    '<p class="pdSay">' +
    esc(plannedSentence(p)) +
    '</p>' +
    card(tx('By time of day'), partBars(p)) +
    card(tx('By weekday'), weekdayBars(p)) +
    card(tx('By activity'), p.activities.length ? activityBars(p) : notEnough()) +
    '<p class="hint">' +
    esc(
      tx('The last {n} weeks, without today. Free and optional tasks and what you skipped are not in it.', {
        n: WEEKS,
      }),
    ) +
    '</p>'
  )
}

function clockOverviewCard(hm: HourlyHeatmap): string {
  if (hm.totalMinutes <= 0 || hm.peakWindow === null) return emptyCard('clock', tx('When you do things'))
  const a = fmtHour(hm.peakWindow.start),
    b = fmtHour(hm.peakWindow.end)
  const headline = a + '–' + b
  const sub = hmin(hm.totalMinutes)
  const strip =
    '<div class="hmMini" aria-hidden="true">' +
    hm.hours.map(b => '<span class="hmCell lvl-' + b.level + '"></span>').join('') +
    '</div><div class="hmAxis" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>'
  return bigCard('clock', tx('When you do things'), headline, sub, strip)
}

function activityOverviewCard(sparks: ActivitySpark[]): string {
  if (!sparks.length) {
    return emptyCard('activity', tx('Activities'))
  }
  const top = sparks[0]
  const headline = top.minutes > 0 ? top.label + ' · ' + hmin(top.minutes) : top.label
  const sub =
    sparks.length === 1 ? tx('1 activity tracked') : tx('Top of {n} activities', { n: sparks.length })
  const preview =
    '<div class="stMiniSparks" aria-hidden="true">' +
    sparks
      .slice(0, 3)
      .map(
        s =>
          '<div class="stMiniSparkRow"><span class="stMiniName">' +
          esc(s.label) +
          '</span>' +
          sparkBarsHtml(s, 14) +
          '<span class="stMiniVal">' +
          esc(s.minutes > 0 ? hmin(s.minutes) : tx('{n} done', { n: s.done })) +
          '</span></div>',
      )
      .join('') +
    '</div>'
  return bigCard('activity', tx('Activities'), headline, sub, preview)
}

function streaksOverviewCard(
  byDate: Map<string, Day>,
  streaks: ReturnType<typeof computeStreaks>,
  st: Stats,
): string {
  if (streaks.activeDays === 0) {
    return emptyCard('streaks', tx('Streaks'))
  }
  const headline = tx(streaks.current === 1 ? '{n} day' : '{n} days', { n: streaks.current })
  const sub =
    tx(streaks.activeDays === 1 ? 'Best {n}d · 1 active day' : 'Best {n}d · {m} active days', {
      n: streaks.longest,
      m: streaks.activeDays,
    }) + (st.minutes > 0 ? ' · ' + hmin(st.minutes) : '')
  const last14 = Array.from({ length: 14 }, (_, i) => shiftDate(DATE, i - 13))
  const strip =
    '<div class="stStkMini" aria-hidden="true">' +
    last14
      .map(dt => {
        const on = keepsStreak(byDate.get(dt))
        return '<span class="stStkDot' + (on ? ' on' : '') + (dt === DATE ? ' today' : '') + '"></span>'
      })
      .join('') +
    '</div>'
  return bigCard('streaks', tx('Streaks'), headline, sub, strip)
}

function accuracyOverviewCard(lates: DayStat[], avgLate: number | null, daysArr: DayStat[]): string {
  if (lates.length < 2 || avgLate === null) {
    return emptyCard('accuracy', tx('Done-by accuracy'))
  }
  const onTime = lates.filter(d => Math.abs(d.late!) <= 10).length
  const headline =
    Math.abs(avgLate) <= 5
      ? // early on some days and late on others also makes an average of zero
        onTime * 2 > lates.length
        ? tx('Right on plan')
        : tx('Sometimes early, sometimes late')
      : avgLate < 0
        ? tx('Usually {n}m early', { n: Math.abs(avgLate) })
        : tx('Usually {n}m late', { n: avgLate })
  const sub = tx('{n} of {m} days on plan', { n: onTime, m: lates.length })
  const recent = daysArr.filter(d => d.late !== undefined).slice(-12)
  const maxAbs = Math.max(15, ...recent.map(d => Math.abs(d.late!)))
  const preview =
    '<div class="stAccMini" aria-hidden="true">' +
    recent
      .map(d => {
        const pct = Math.max(12, Math.round((Math.abs(d.late!) / maxAbs) * 50))
        const cls = d.late! > 0 ? 'late' : 'early'
        return '<span class="stAccCol"><i class="' + cls + '" style="height:' + pct + '%"></i></span>'
      })
      .join('') +
    '</div>'
  return bigCard('accuracy', tx('Done-by accuracy'), headline, sub, preview)
}

function pvaOverviewCard(rows: PlanVsActualRow[]): string {
  if (!rows.length) {
    return emptyCard('planVsActual', tx('Planned and real length'))
  }
  const biggest = [...rows].sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))[0]
  const diffStr = (biggest.diff > 0 ? '+' : biggest.diff < 0 ? '−' : '±') + Math.abs(biggest.diff) + 'm'
  const headline = biggest.label + ' ' + diffStr
  const sub =
    Math.abs(biggest.diff) <= 5
      ? tx('On track with your estimates')
      : tx('Usually {d} against the plan', { d: diffStr })
  const top = rows.slice(0, 2)
  const max = Math.max(1, ...top.flatMap(r => [r.planned, r.actual]))
  const preview =
    '<div class="stPvaMini" aria-hidden="true">' +
    top
      .map(r => {
        const pW = Math.max(6, Math.round((r.planned / max) * 100))
        const aW = Math.max(6, Math.round((r.actual / max) * 100))
        return (
          '<div class="stPvaMiniRow"><span>' +
          esc(r.label) +
          '</span><span class="pvaBars"><span class="pvaTrack"><i class="pvaPl" style="width:' +
          pW +
          '%"></i></span><span class="pvaTrack"><i class="pvaAc" style="width:' +
          aW +
          '%"></i></span></span></div>'
        )
      })
      .join('') +
    '</div>'
  return bigCard('planVsActual', tx('Planned and real length'), headline, sub, preview)
}

function countsSection(ctx: StatsCtx): string {
  return (
    '<section class="stCounts" aria-label="' +
    esc(tx('Counts')) +
    '"><div class="stSub">' +
    esc(tx('Counts')) +
    '</div><div class="dtot fg">' +
    ctx.numTotals
      .map(
        nt =>
          '<div class="dti"><span>' +
          esc(nt.label) +
          '</span><b>' +
          nt.total +
          '</b><small>' +
          esc(tx(nt.entries === 1 ? '{n} time' : '{n} times', { n: nt.entries })) +
          '</small></div>',
      )
      .join('') +
    '</div></section>'
  )
}

function quietExtrasSection(ctx: StatsCtx): string {
  const parts: string[] = []
  if (ctx.used.length) parts.push(table(ctx.st))
  if (ctx.used.length || ctx.hasAnyCoffee || ctx.allEvs.length) {
    parts.push(
      '<div class="stExports fg">' +
        tileInfo(
          'stCsv',
          'table',
          sl('Export history (CSV)'),
          sl('Excel-ready, UTF-8 with Japanese support'),
        ) +
        tileInfo('stCofCsv', 'coffee', sl('Export coffee (CSV)'), sl('all logged cups, cafés and spend')) +
        (ctx.allEvs.some(e => !aboutTasks(e))
          ? tileInfo('stTrCsv', 'table', tx('Export trackers (CSV)'), tx('one line per value'))
          : '') +
        (ctx.used.length
          ? tileInfo(
              'stOut',
              'file',
              tx('Export these days (.doneby.json)'),
              tx('plan, log and activities, for an AI or a backup'),
            )
          : '') +
        '</div>',
    )
  }
  return (
    '<details class="stMore wide"><summary>' +
    esc(tx('Details and export')) +
    '</summary><div class="stMoreBody">' +
    parts.join('') +
    '</div></details>'
  )
}

// =========================================================================
// DETAIL VIEW: one thing at a time — focused chart & breakdown
// =========================================================================

function drawDetail(ctx: StatsCtx, id: StatsCardId) {
  const titleKey = CARD_DEFS.find(c => c[0] === id)?.[1] || 'Stats'
  let body = ''
  if (id === 'planned') body = plannedDetail(readPlanned(ctx.map.values()))
  else if (id === 'clock') body = clockDetail(ctx.heatmap)
  else if (id === 'activity') body = activityDetail(ctx.sparks, ctx.timedDetails)
  else if (id === 'streaks') body = streaksDetail(ctx)
  else if (id === 'accuracy') body = accuracyDetail(ctx.lates, ctx.st.days)
  else if (id === 'planVsActual') body = pvaDetail(ctx.pva)

  el!.innerHTML =
    '<div class="stw"><header class="sth stDetHead">' +
    '<button type="button" class="stBackBtn" id="stBackBtn">‹ ' +
    esc(tx('Back to Stats')) +
    '</button><h3>' +
    esc(tx(titleKey)) +
    '</h3>' +
    // it always looks at the last weeks
    (id === 'planned' ? '' : rangeChipsHtml()) +
    '</header><div class="stDet"><div class="stMain">' +
    body +
    '</div><nav class="stOthers" aria-label="' +
    esc(tx('Choose charts')) +
    '">' +
    CARD_DEFS.map(([c, label]) =>
      tile(
        '',
        CARD_ART[c],
        tx(label),
        '',
        '',
        ' data-open-detail="' + c + '"' + (c === id ? ' aria-current="true"' : ''),
      ),
    ).join('') +
    '</nav></div></div><div class="sttip" id="stTip" role="tooltip" hidden></div>'

  const back = el!.querySelector<HTMLButtonElement>('#stBackBtn')
  if (back) back.onclick = up
  bindOpen()
  bindRangeChips()
  bindTips()
  const d = detailDir
  detailDir = 0
  slideIn(el!.querySelector<HTMLElement>('.stw'), d)
}

/** From one chart back to the overview. */
function up() {
  activeDetail = null
  detailDir = -1
  draw()
}
addInside('stats', { depth: () => (activeDetail ? 1 : 0), up, name: () => tx('Stats') })

function clockDetail(hm: HourlyHeatmap): string {
  if (hm.totalMinutes <= 0) return card(tx('0 to 24 hour heat map'), notEnough())
  const partLabel: Record<HourlyHeatmap['parts'][number]['key'], string> = {
    morning: tx('Morning'),
    afternoon: tx('Afternoon'),
    evening: tx('Evening'),
    night: tx('Night'),
  }
  const partRange: Record<HourlyHeatmap['parts'][number]['key'], string> = {
    morning: '06–12',
    afternoon: '12–18',
    evening: '18–24',
    night: '00–06',
  }
  const grid =
    '<div class="hmGrid" role="list" aria-label="' +
    esc(tx('0 to 24 hour heat map')) +
    '">' +
    hm.hours
      .map(b => {
        const tip =
          b.minutes > 0
            ? tx('{h}:00 · {t}', { h: pad2(b.hour), t: hmin(b.minutes) })
            : tx('{h}:00 · quiet', { h: pad2(b.hour) })
        const peak = hm.peakHour === b.hour ? ' peak' : ''
        return (
          '<div class="hmTile lvl-' +
          b.level +
          peak +
          '" role="listitem" tabindex="0" data-tip="' +
          esc(fmtHour(b.hour) + '|' + (b.minutes > 0 ? hmin(b.minutes) : tx('nothing'))) +
          '" aria-label="' +
          esc(tip) +
          '"><b>' +
          pad2(b.hour) +
          '</b><i>' +
          (b.minutes > 0 ? hmin(b.minutes) : '·') +
          '</i></div>'
        )
      })
      .join('') +
    '</div>'
  const legend =
    '<div class="hmLeg"><span>' +
    esc(tx('less')) +
    '</span><i class="lvl-0"></i><i class="lvl-1"></i><i class="lvl-2"></i><i class="lvl-3"></i><i class="lvl-4"></i><span>' +
    esc(tx('high')) +
    '</span></div>'
  const peakBanner = hm.peakWindow
    ? '<div class="stHeroLine"><b>' +
      fmtHour(hm.peakWindow.start) +
      '–' +
      fmtHour(hm.peakWindow.end) +
      '</b><span>' +
      esc(tx('Your peak hours')) +
      ' · ' +
      hmin(hm.peakWindow.minutes) +
      '</span></div>'
    : ''
  const blocks =
    '<div class="hmParts">' +
    hm.parts
      .map(
        p =>
          '<div class="hmPart"><span>' +
          esc(partLabel[p.key]) +
          ' <small>' +
          partRange[p.key] +
          '</small></span><b>' +
          p.pct +
          '%</b><em>' +
          (p.minutes > 0 ? hmin(p.minutes) : '–') +
          '</em></div>',
      )
      .join('') +
    '</div>'
  return card(tx('0 to 24 hour heat map'), peakBanner + grid + legend + blocks)
}

function sparkBarsHtml(s: ActivitySpark, maxSlots: number): string {
  const pts = bucketPoints(s.points, maxSlots)
  const maxV = Math.max(1, ...pts.map(p => (p.minutes > 0 ? p.minutes : p.done)))
  return (
    '<span class="spBars">' +
    pts
      .map(p => {
        const val = p.minutes > 0 ? p.minutes : p.done
        const h = val > 0 ? Math.max(18, Math.round((val / maxV) * 100)) : 8
        const cls = val > 0 ? 'spBar on' : 'spBar'
        return '<i class="' + cls + '" style="height:' + h + '%"></i>'
      })
      .join('') +
    '</span>'
  )
}

function bucketPoints(
  points: ActivitySpark['points'],
  maxSlots: number,
): { label: string; minutes: number; done: number }[] {
  if (!points.length) return []
  if (points.length <= maxSlots) {
    return points.map(p => ({ label: short(p.date), minutes: p.minutes, done: p.done }))
  }
  const size = Math.ceil(points.length / maxSlots)
  const out: { label: string; minutes: number; done: number }[] = []
  for (let i = 0; i < points.length; i += size) {
    const slice = points.slice(i, i + size)
    const label =
      slice.length > 1
        ? short(slice[0].date) + '–' + short(slice[slice.length - 1].date)
        : short(slice[0].date)
    out.push({
      label,
      minutes: slice.reduce((a, x) => a + x.minutes, 0),
      done: slice.reduce((a, x) => a + x.done, 0),
    })
  }
  return out
}

function activityDetail(sparks: ActivitySpark[], timedDetails: Group[]): string {
  if (!sparks.length) return card(tx('Small graphs per activity'), notEnough())
  const grid =
    '<div class="spGrid">' +
    sparks
      .slice(0, 16)
      .map(s => {
        const pts = bucketPoints(s.points, 20)
        const maxV = Math.max(1, ...pts.map(p => (p.minutes > 0 ? p.minutes : p.done)))
        const cols = pts
          .map(p => {
            const val = p.minutes > 0 ? p.minutes : p.done
            const h = val > 0 ? Math.max(14, Math.round((val / maxV) * 100)) : 6
            const tip =
              s.label +
              ' · ' +
              p.label +
              '|' +
              (p.minutes > 0 ? hmin(p.minutes) : p.done > 0 ? tx('{n} done', { n: p.done }) : tx('nothing'))
            return (
              '<span class="spCol" tabindex="0" data-tip="' +
              esc(tip) +
              '"><i class="' +
              (val > 0 ? 'on' : '') +
              '" style="height:' +
              h +
              '%"></i></span>'
            )
          })
          .join('')
        const meta =
          (s.minutes > 0 ? hmin(s.minutes) + ' · ' : '') +
          tx('{n} done', { n: s.done }) +
          ' · ' +
          tx(s.days === 1 ? '{n} day' : '{n} days', { n: s.days })
        return (
          '<article class="spCard">' +
          '<div class="spHead"><b>' +
          esc(s.label) +
          '</b><span>' +
          esc(meta) +
          '</span></div>' +
          '<div class="spChart" aria-label="' +
          esc(s.label) +
          '">' +
          cols +
          '</div>' +
          '</article>'
        )
      })
      .join('') +
    '</div>'
  const detailsBlock = timedDetails.length
    ? card(tx('By detail'), bars(timedDetails), tx('by detail · the book, the project…'))
    : ''
  return card(tx('Small graphs per activity'), grid) + detailsBlock
}

function streaksDetail(ctx: StatsCtx): string {
  const streakPart = ctx.streaks.activeDays > 0 ? streaksBody(ctx.map, ctx.streaks) : notEnough()
  const dailyPart =
    ctx.timedDays > 0
      ? card(
          tx('Daily time'),
          perDay(ctx.st.days) + (ctx.ins.patterns.length ? insightsSection(ctx.ins) : ''),
        )
      : ''
  return card(tx('Streaks'), streakPart) + dailyPart
}

function accuracyDetail(lates: DayStat[], daysArr: DayStat[]): string {
  if (lates.length < 2) return card(tx('Done-by accuracy'), notEnough())
  const onTime = lates.filter(d => Math.abs(d.late!) <= 10).length
  const early = lates.filter(d => d.late! < -10).length
  const over = lates.filter(d => d.late! > 10).length
  const body =
    '<div class="stAccSum">' +
    '<span>' +
    esc(tx('On time')) +
    ': <b>' +
    onTime +
    '</b></span><span>' +
    esc(tx('Early')) +
    ': <b>' +
    early +
    '</b></span><span>' +
    esc(tx('Late')) +
    ': <b>' +
    over +
    '</b></span></div>' +
    lateChart(daysArr)
  return card(tx('Done-by accuracy'), body)
}

function pvaDetail(rows: PlanVsActualRow[]): string {
  if (!rows.length) return card(tx('Planned and real length'), notEnough())
  return card(tx('Planned and real length'), planVsActualChart(rows))
}

function bindExports(ctx: StatsCtx) {
  const out = el!.querySelector<HTMLElement>('#stOut')
  if (out)
    out.onclick = async () => {
      await eventsReady
      const ds = ctx.dates.map(d => ctx.map.get(d)).filter((d): d is Day => !!d)
      if (
        await downloadText(
          'doneby ' + (ctx.dates[0] || DATE) + ' to ' + DATE + '.doneby.json',
          JSON.stringify(allFile(ds), null, 2),
        )
      )
        buttonSays(out, esc(tx('Exported')) + ' ' + PX_CHECK)
    }
  const csvBtn = el!.querySelector<HTMLElement>('#stCsv')
  if (csvBtn)
    csvBtn.onclick = async () => {
      const ds = ctx.dates.map(d => ctx.map.get(d)).filter((d): d is Day => !!d)
      const evs = await listEvents(ctx.dates[0], ctx.dates[ctx.dates.length - 1])
      if (
        await downloadText('doneby-history-' + DATE + '.csv', historyCsv(ds, evs), 'text/csv;charset=utf-8')
      )
        buttonSays(csvBtn, esc(tx('Exported')) + ' ' + PX_CHECK)
    }
  const trBtn = el!.querySelector<HTMLElement>('#stTrCsv')
  if (trBtn)
    trBtn.onclick = async () => {
      const evs = (await listEvents()).filter(e => !range || e.date >= ctx.dates[0]),
        ds = ctx.dates.map(d => ctx.map.get(d)).filter((d): d is Day => !!d)
      if (
        await downloadText('doneby-trackers-' + DATE + '.csv', trackersCsv(evs, ds), 'text/csv;charset=utf-8')
      )
        buttonSays(trBtn, esc(tx('Exported')) + ' ' + PX_CHECK)
    }
  const cofBtn = el!.querySelector<HTMLElement>('#stCofCsv')
  if (cofBtn)
    cofBtn.onclick = async () => {
      const ds = ctx.dates.map(d => ctx.map.get(d)).filter((d): d is Day => !!d)
      const evs = await listEvents(ctx.dates[0], ctx.dates[ctx.dates.length - 1])
      if (await downloadText('doneby-coffee-' + DATE + '.csv', coffeeCsv(ds, evs), 'text/csv;charset=utf-8'))
        buttonSays(cofBtn, esc(tx('Exported')) + ' ' + PX_CHECK)
    }
}

// Local trilingual strings for CSV exports & insights
const SL_MAP: Record<string, [string, string]> = {
  'Export history (CSV)': ['履歴をCSVで書き出す', 'Verlauf exportieren (CSV)'],
  'Excel-ready, UTF-8 with Japanese support': [
    'Excel対応・日本語も文字化けしないUTF-8',
    'Excel-fertig, UTF-8 inkl. Japanisch',
  ],
  'Export coffee (CSV)': ['コーヒー記録をCSVで書き出す', 'Kaffee-Log exportieren (CSV)'],
  'all logged cups, cafés and spend': ['記録した杯数・カフェ・金額すべて', 'alle Tassen, Cafés und Ausgaben'],
  'Most time': ['時間が多い順', 'Meiste Zeit'],
  'Most consistent': ['継続日数が多い順', 'Am beständigsten'],
  'Runs over plan': ['予定より長くなりがち', 'Dauert oft länger'],
  'Most skipped': ['スキップが多い順', 'Am häufigsten übersprungen'],
}

function sl(en: string): string {
  const lang = curLang()
  if (lang === 'ja') return SL_MAP[en]?.[0] || en
  if (lang === 'de') return SL_MAP[en]?.[1] || en
  return en
}

function rankBox(titleText: string, list: RankingItem[]): string {
  if (!list.length) return ''
  return (
    '<div class="rkBox"><h4>' +
    esc(titleText) +
    '</h4><ol>' +
    list
      .map(
        (r, idx) =>
          '<li><span class="rkN">' +
          (idx + 1) +
          '</span><span class="rkL">' +
          esc(r.label) +
          '</span><small>' +
          esc(r.detail) +
          '</small></li>',
      )
      .join('') +
    '</ol></div>'
  )
}

function insightsSection(ins: InsightsReport): string {
  const pats = ins.patterns.length
    ? '<ul class="insPats">' + ins.patterns.map(p => '<li>' + esc(p.text) + '</li>').join('') + '</ul>'
    : ''
  const rankCards = [
    rankBox(sl('Most time'), ins.rankings.mostTime),
    rankBox(sl('Most consistent'), ins.rankings.mostConsistent),
    rankBox(sl('Runs over plan'), ins.rankings.runsOver),
    rankBox(sl('Most skipped'), ins.rankings.mostSkipped),
  ].filter(Boolean)
  const ranks = rankCards.length ? '<div class="rkGrid">' + rankCards.join('') + '</div>' : ''
  const note = ins.reliabilityNote ? infoIcon(ins.reliabilityNote) : ''
  return '<div class="stInsWrap">' + pats + ranks + note + '</div>'
}

function streaksBody(byDate: Map<string, Day>, streaks: ReturnType<typeof computeStreaks>): string {
  const last14 = Array.from({ length: 14 }, (_, i) => shiftDate(DATE, i - 13))
  return (
    '<div class="stStreakRow">' +
    '<div class="stStkStat"><span>' +
    esc(tx('Current streak')) +
    '</span><b>' +
    esc(tx(streaks.current === 1 ? '{n} day' : '{n} days', { n: streaks.current })) +
    '</b></div>' +
    '<div class="stStkStat"><span>' +
    esc(tx('Best streak')) +
    '</span><b>' +
    esc(tx(streaks.longest === 1 ? '{n} day' : '{n} days', { n: streaks.longest })) +
    '</b></div>' +
    '<div class="stStkStat"><span>' +
    esc(tx('Active days')) +
    '</span><b>' +
    streaks.activeDays +
    '</b></div>' +
    '</div>' +
    '<div class="stStkStrip" aria-label="' +
    esc(tx('Last 14 days')) +
    '">' +
    last14
      .map(dt => {
        const on = keepsStreak(byDate.get(dt))
        return (
          '<span class="stStkCell' +
          (on ? ' on' : '') +
          (dt === DATE ? ' today' : '') +
          '" data-tip="' +
          esc(dlabel(dt) + '|' + tx(on ? 'Active' : 'No activity')) +
          '" tabindex="0"><i>' +
          dt.slice(8) +
          '</i></span>'
        )
      })
      .join('') +
    '</div>'
  )
}

function planVsActualChart(rows: PlanVsActualRow[]): string {
  const top = rows.slice(0, 10)
  const max = Math.max(1, ...top.flatMap(r => [r.planned, r.actual]))
  return (
    '<div class="pvaLeg"><span><i class="pvaPl"></i> ' +
    esc(tx('planned')) +
    '</span><span><i class="pvaAc"></i> ' +
    esc(tx('actual')) +
    '</span></div>' +
    '<ol class="pvaList">' +
    top
      .map(r => {
        const pW = Math.max(2, (r.planned / max) * 100).toFixed(1)
        const aW = Math.max(2, (r.actual / max) * 100).toFixed(1)
        const diffStr = (r.diff > 0 ? '+' : r.diff < 0 ? '−' : '±') + Math.abs(r.diff) + 'm'
        const diffCls = r.diff > 5 ? 'over' : r.diff < -5 ? 'fast' : ''
        return (
          '<li data-tip="' +
          esc(
            r.label +
              '|' +
              tx('plan {t}', { t: hmin(r.planned) }) +
              ' · ' +
              tx('actual {t}', { t: hmin(r.actual) }) +
              '|' +
              diffStr,
          ) +
          '" tabindex="0">' +
          '<span class="pvaLbl">' +
          esc(r.label) +
          '</span>' +
          '<span class="pvaBars">' +
          '<span class="pvaTrack"><i class="pvaPl" style="width:' +
          pW +
          '%"></i></span>' +
          '<span class="pvaTrack"><i class="pvaAc" style="width:' +
          aW +
          '%"></i></span>' +
          '</span>' +
          '<span class="pvaDiff ' +
          diffCls +
          '">' +
          esc(diffStr) +
          '</span></li>'
        )
      })
      .join('') +
    '</ol>'
  )
}

const card = (titleText: string, body: string, tip = '') =>
  '<section class="scard"><h3>' + esc(titleText) + infoIcon(tip) + '</h3>' + body + '</section>'
const dlabel = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(localeTag(curLang()), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}
const short = (date: string) => {
  const [, m, d] = date.split('-').map(Number)
  return d + '/' + m
}

/** Crisp Level & XP pixel card at the top of Stats (Levels 1-50). */
function xpCard(xp: ReturnType<typeof levelFromXP>) {
  const inLevel = xp.xp - xp.curLevelXp
  const span = xp.nextLevelXp - xp.curLevelXp
  const toNext = Math.max(0, xp.nextLevelXp - xp.xp)
  return (
    '<section class="xpCard" id="xpCard" tabindex="-1" aria-label="' +
    tx('Level and XP') +
    '">' +
    plateHTML() +
    '<p><span>' +
    (xp.level >= MAX_LEVEL
      ? esc(tx('MAX LEVEL'))
      : tx('{n} XP to level {m}', { n: toNext, m: xp.level + 1 }) +
        '</span><span>' +
        inLevel +
        ' / ' +
        span +
        ' XP') +
    '</span></p>' +
    '</section>'
  )
}

/** Vertical bars, one per day. Square pixel tops; tooltip on a full-height hit column. */
function perDay(ds: DayStat[]) {
  const W = cw(),
    H = 160,
    pad = 28,
    max = Math.max(60, ...ds.map(d => d.minutes)),
    step = niceStep(max),
    top = Math.ceil(max / step) * step,
    bw = (W - pad) / ds.length,
    y = (v: number) => H - (v / top) * H
  let g = ''
  for (let v = 0; v <= top; v += step)
    g +=
      '<line class="gl" x1="' +
      pad +
      '" x2="' +
      W +
      '" y1="' +
      y(v) +
      '" y2="' +
      y(v) +
      '"/>' +
      '<text class="ax" x="' +
      (pad - 6) +
      '" y="' +
      (y(v) + 4) +
      '" text-anchor="end">' +
      (v % 60 ? hmin(v) : v / 60 + 'h') +
      '</text>'
  const every = Math.max(1, Math.ceil(ds.length / 8))
  ds.forEach((d, i) => {
    const x = pad + i * bw,
      w = Math.max(1, bw - Math.min(4, bw * 0.25)),
      h = (d.minutes / top) * H
    if (h > 0)
      g +=
        '<rect class="mk" x="' +
        (x + (bw - w) / 2) +
        '" y="' +
        (H - h) +
        '" width="' +
        w +
        '" height="' +
        h +
        '"/>'
    if ((ds.length - 1 - i) % every === 0)
      g +=
        '<text class="ax" x="' +
        (x + bw / 2) +
        '" y="' +
        (H + 16) +
        '" text-anchor="middle">' +
        short(d.date) +
        '</text>'
    g +=
      '<rect class="hit" x="' +
      x +
      '" y="0" width="' +
      bw +
      '" height="' +
      H +
      '" data-tip="' +
      esc(
        dlabel(d.date) +
          '|' +
          (d.minutes ? hmin(d.minutes) : tx('nothing')) +
          '|' +
          tx('{n} done', { n: d.done }) +
          (d.dropped ? ', ' + tx('{n} skipped', { n: d.dropped }) : ''),
      ) +
      '"/>'
  })
  return svg(W, H + 22, g, tx('time per day'))
}

/** Finished minus planned, per finished day: accent up for late, muted down for early, zero line in ink. */
function lateChart(ds: DayStat[]) {
  const W = cw(),
    H = 120,
    pad = 28,
    m = Math.max(15, ...ds.map(d => Math.abs(d.late ?? 0))),
    bw = (W - pad) / ds.length,
    mid = H / 2,
    s = (v: number) => (v / m) * (H / 2 - 4)
  let g =
    '<line class="zl" x1="' +
    pad +
    '" x2="' +
    W +
    '" y1="' +
    mid +
    '" y2="' +
    mid +
    '"/>' +
    '<text class="ax" x="' +
    (pad - 6) +
    '" y="10" text-anchor="end">+' +
    m +
    '</text>' +
    '<text class="ax" x="' +
    (pad - 6) +
    '" y="' +
    H +
    '" text-anchor="end">−' +
    m +
    '</text>'
  ds.forEach((d, i) => {
    if (d.late === undefined) return
    const x = pad + i * bw,
      w = Math.max(1, bw - Math.min(4, bw * 0.25)),
      h = Math.max(1, Math.abs(s(d.late)))
    g +=
      '<rect class="' +
      (d.late > 0 ? 'mk' : 'mk2') +
      '" x="' +
      (x + (bw - w) / 2) +
      '" y="' +
      (d.late > 0 ? mid - h : mid) +
      '" width="' +
      w +
      '" height="' +
      h +
      '"/>' +
      '<rect class="hit" x="' +
      x +
      '" y="0" width="' +
      bw +
      '" height="' +
      H +
      '" data-tip="' +
      esc(
        dlabel(d.date) +
          '|' +
          (d.late > 0
            ? tx('{n} min later than planned', { n: d.late })
            : d.late < 0
              ? tx('{n} min earlier than planned', { n: -d.late })
              : tx('right on plan')),
      ) +
      '"/>'
  })
  return svg(W, H + 4, g, tx('finish vs plan'))
}

/** Horizontal bars, longest first; the label and value sit outside the bar so they never clip. */
function bars(gs: Group[]) {
  const top = gs.slice(0, 12),
    max = Math.max(1, ...top.map(g => g.minutes))
  return (
    '<ol class="hbars">' +
    top
      .map(
        g =>
          '<li data-tip="' +
          esc(
            g.label +
              '|' +
              hmin(g.minutes) +
              '|' +
              tx('{n} done', { n: g.done }) +
              (g.reps ? ' · ' + tx('{n} rounds', { n: g.reps }) : '') +
              ' · ' +
              tx(g.days === 1 ? '{n} day' : '{n} days', { n: g.days }),
          ) +
          '" tabindex="0"><span class="hl">' +
          esc(g.label) +
          '</span><span class="hb"><i style="width:' +
          Math.max(1, (g.minutes / max) * 100).toFixed(1) +
          '%"></i></span><span class="hv">' +
          hmin(g.minutes) +
          (g.said
            ? '<small class="saidT">+ ~' + hmin(g.said) + ' ' + esc(tx('(you said)')) + '</small>'
            : '') +
          '</span></li>',
      )
      .join('') +
    '</ol>' +
    (gs.length > top.length
      ? '<p class="hint">+ ' + tx('{n} more in the table below', { n: gs.length - top.length }) + '</p>'
      : '')
  )
}

/** Chart width in CSS pixels, so text in the SVG stays at its real size. */
const GAP = 16
const columnsIn = (w: number) => Math.max(1, Math.min(3, Math.floor((w + GAP) / (380 + GAP))))
const oneColumn = () => columnsIn(pageWidth()) === 1
const cw = () => {
  const w = pageWidth(),
    EDGES = 42
  // one chart alone has the page, less the column beside it (stats.css); the others stand in the columns of .cols
  if (activeDetail) return Math.max(240, w - (matchMedia('(min-width: 900px)').matches ? 392 : 0) - EDGES)
  const cols = columnsIn(w)
  return Math.max(240, Math.floor((w - GAP * (cols - 1)) / cols) - EDGES)
}

const svg = (w: number, h: number, body: string, label: string) =>
  '<svg class="sch" width="' +
  w +
  '" height="' +
  h +
  '" viewBox="0 0 ' +
  w +
  ' ' +
  h +
  '" role="img" aria-label="' +
  esc(label) +
  '">' +
  body +
  '</svg>'

function niceStep(max: number) {
  for (const s of [30, 60, 120, 180, 240, 360, 480, 720]) if (max / s <= 4) return s
  return 1440
}

function table(st: Stats) {
  const rows = st.log.filter(e => e.status === 'done' || (e.repsDone || 0) > 0)
  return (
    '<details class="stbl"><summary class="stblBtn">' +
    esc(tx('View all records ({n})', { n: rows.length })) +
    '</summary><div class="tw"><table><thead><tr><th>' +
    tx('date') +
    '</th><th>' +
    tx('task') +
    '</th><th>' +
    tx('details') +
    '</th><th>' +
    tx('status') +
    '</th><th>' +
    tx('planned') +
    '</th><th>' +
    tx('took') +
    '</th></tr></thead><tbody>' +
    rows
      .map(
        e =>
          '<tr><td>' +
          e.date +
          '</td><td>' +
          esc(e.name) +
          '</td><td>' +
          esc(
            Object.entries(e.values || {})
              .map(([k, v]) => k + ': ' + (Array.isArray(v) ? v.join(', ') : v))
              .join(' · '),
          ) +
          '</td><td>' +
          e.status +
          (e.reps ? ' ' + (e.repsDone || 0) + '/' + e.reps : '') +
          '</td><td>' +
          e.plannedMinutes +
          'm</td><td>' +
          (e.actualMinutes !== undefined
            ? e.actualMinutes + 'm'
            : e.reportedMinutes
              ? '~' + e.reportedMinutes + 'm ' + esc(tx('(you said)'))
              : '–') +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table></div></details>'
  )
}

/** One tooltip for every mark: follows the pointer, and shows on keyboard focus for list bars. */
function bindTips() {
  const tip = $('stTip')
  const show = (t: HTMLElement, x: number, y: number) => {
    const [a, b, c] = (t.dataset.tip || '').split('|')
    tip.innerHTML =
      '<b>' + esc(a) + '</b><span>' + esc(b) + '</span>' + (c ? '<small>' + esc(c) + '</small>' : '')
    tip.hidden = false
    const r = tip.getBoundingClientRect()
    tip.style.left = Math.min(innerWidth - r.width - 8, Math.max(8, x - r.width / 2)) + 'px'
    tip.style.top = Math.max(8, y - r.height - 12) + 'px'
    el!.querySelectorAll('.on-tip').forEach(n => n.classList.remove('on-tip'))
    t.classList.add('on-tip')
  }
  const hide = () => {
    tip.hidden = true
    el!.querySelectorAll('.on-tip').forEach(n => n.classList.remove('on-tip'))
  }
  el!.querySelectorAll<HTMLElement>('[data-tip]').forEach(t => {
    t.onpointermove = e => show(t, e.clientX, e.clientY)
    t.onpointerleave = hide
    t.onfocus = () => {
      const r = t.getBoundingClientRect()
      show(t, r.left + r.width / 2, r.top)
    }
    t.onblur = hide
  })
  if (S.RM) el!.classList.add('calm')
}
