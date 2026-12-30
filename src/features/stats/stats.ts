// The stats dashboard: configurable graphs & trends (time per activity, done-by accuracy, streaks,
// planned vs actual, daily time), with "Not enough data yet" instead of empty charts.
import { coffeeCsv, historyCsv } from '../../core/csv'
import { eventsNow, eventsReady, listEvents } from '../../core/events'
import { allFile } from '../../core/exchange'
import { computeNumericTotals, computeStreaks, isActiveDay, shiftDate } from '../../core/history'
import { computeInsights, type InsightsReport, type RankingItem } from '../../core/insights'
import { localeTag } from '../../core/i18n'
import { DATE, liveDay } from '../../core/plan'
import { S } from '../../core/state'
import {
  computeStats,
  plannedVsActual,
  rangeDates,
  type DayStat,
  type Group,
  type PlanVsActualRow,
  type Stats,
} from '../../core/stats'
import { listDays, saveSet } from '../../core/store'
import { hmin } from '../../core/time'
import type { Day } from '../../core/types'
import { $, esc, q } from '../../core/util'
import { MAX_LEVEL, effectiveRankTitle, levelFromXP, totalXP } from '../../core/xp'
import { PX_CHECK } from '../../fx/icons'
import { downloadText } from '../io/io'
import { setScreen } from '../screens/screens'
import { curLang, t, tx } from '../settings/lang'
import { isUnlockAll, moduleRarityFor } from '../xp/xp'

export type StatsFocus = 'xp' | 'calendar'
export type StatsCardId = 'activity' | 'accuracy' | 'streaks' | 'planVsActual' | 'trends'

const CARD_DEFS: readonly [StatsCardId, string][] = [
  ['activity', 'Time per activity'],
  ['accuracy', 'Done-by accuracy'],
  ['streaks', 'Streaks'],
  ['planVsActual', 'Planned vs actual'],
  ['trends', 'Daily time'],
]
const DEFAULT_CARDS: readonly StatsCardId[] = CARD_DEFS.map(c => c[0])

const RANGES: [string, number][] = [
  ['7 days', 7],
  ['30 days', 30],
  ['90 days', 90],
  ['all', 0],
]
let range = 30
let pickerOpen = false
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
  const valid = saved.filter((id): id is StatsCardId => DEFAULT_CARDS.includes(id as StatsCardId))
  return new Set(valid)
}

/** Open the Stats screen (or Inventory if calendar was asked). */
export function openStats(focus?: StatsFocus) {
  if (focus === 'calendar') return setScreen('inventory')
  S.focusStats = focus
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
export function showStats() {
  if (el && !el.hidden) return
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
  draw()
  void eventsReady.then(() => {
    if (el && !el.hidden) draw()
  })
  if (S.focusStats) requestAnimationFrame(focusCard)
}
export function hideStats() {
  if (el) el.hidden = true
}

const notEnough = () => '<p class="stNeed">' + esc(tx('Not enough data yet')) + '</p>'

function draw() {
  const map = days(),
    dates = rangeDates(DATE, range, [...map.keys()]),
    allEvs = eventsNow(),
    st = computeStats(dates, map, S.set.tags)
  const used = st.days.filter(d => d.minutes > 0 || d.done > 0)
  const timedDays = st.days.filter(d => d.minutes > 0).length
  const total = st.done + st.dropped + st.notReached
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
  const numTotals = computeNumericTotals(rangeDays, DATE)
  const ins = computeInsights(dates, map, allEvs)
  const timedModules = st.modules.filter(g => g.minutes > 0)
  const timedDetails = st.details.filter(g => g.minutes > 0)
  const pva = plannedVsActual(st.log)
  const shown = visibleCards()
  const hasAnyCoffee = [...map.values()].some(
    d => (d.coffee && d.coffee.length > 0) || d.items?.some(i => i.k === 'coffee' && i.values?.cups),
  )

  const chartSections: string[] = []

  if (shown.has('activity')) {
    const body = timedModules.length
      ? bars(timedModules) +
        (timedDetails.length
          ? '<div class="stSub">' +
            esc(tx('by detail · the book, the project…')) +
            '</div>' +
            bars(timedDetails)
          : '')
      : notEnough()
    chartSections.push(card(tx('Time per activity'), body))
  }

  if (shown.has('accuracy')) {
    const onTime = lates.filter(d => Math.abs(d.late!) <= 10).length
    const early = lates.filter(d => d.late! < -10).length
    const over = lates.filter(d => d.late! > 10).length
    const body =
      lates.length >= 2
        ? '<div class="stAccSum">' +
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
          '</b></span>' +
          '</div>' +
          lateChart(st.days)
        : notEnough()
    chartSections.push(card(tx('Done-by accuracy'), body))
  }

  if (shown.has('streaks')) {
    const body = streaks.activeDays > 0 ? streaksBody(map, streaks) : notEnough()
    chartSections.push(card(tx('Streaks'), body))
  }

  if (shown.has('planVsActual')) {
    const body = pva.length ? planVsActualChart(pva) : notEnough()
    chartSections.push(card(tx('Planned vs actual'), body))
  }

  if (shown.has('trends')) {
    const body =
      timedDays > 0 ? perDay(st.days) + (ins.patterns.length ? insightsSection(ins) : '') : notEnough()
    chartSections.push(card(tx('Daily time'), body))
  }

  el!.innerHTML =
    '<div class="stw"><header class="sth"><h2><span class="acc">//</span> ' +
    esc(t('statsTitle')) +
    '</h2>' +
    '<div class="chips" id="stR">' +
    RANGES.map(
      ([l, n]) => '<button data-n="' + n + '" aria-pressed="' + (n === range) + '">' + tx(l) + '</button>',
    ).join('') +
    '</div>' +
    '<button type="button" class="stPickBtn" id="stPickBtn" aria-expanded="' +
    pickerOpen +
    '" aria-controls="stPickBar">' +
    esc(tx('Choose charts')) +
    '</button>' +
    '</header>' +
    '<div class="stPickBar" id="stPickBar"' +
    (pickerOpen ? '' : ' hidden') +
    '>' +
    CARD_DEFS.map(
      ([id, label]) =>
        '<button type="button" data-card="' +
        id +
        '" aria-pressed="' +
        shown.has(id) +
        '">' +
        esc(tx(label)) +
        '</button>',
    ).join('') +
    '</div>' +
    xpCard(xp) +
    '<div class="tiles4">' +
    tile(
      tx('time spent'),
      st.minutes > 0 ? hmin(st.minutes) : '–',
      (timedDays > 0
        ? tx(timedDays === 1 ? 'on {n} day' : 'on {n} days', { n: timedDays })
        : tx('no timed sessions yet')) +
        (st.untimed
          ? ' · ' + tx(st.untimed === 1 ? '{n} task not timed' : '{n} tasks not timed', { n: st.untimed })
          : ''),
    ) +
    tile(
      tx('tasks done'),
      String(st.done),
      total
        ? tx('{p}% of {n} planned', { p: Math.round((st.done / total) * 100), n: total })
        : tx('Not enough data yet'),
    ) +
    tile(
      tx('streak'),
      tx(streaks.current === 1 ? '{n} day' : '{n} days', { n: streaks.current }),
      tx('best {n}d · {m} days with something done', { n: streaks.longest, m: streaks.activeDays }),
    ) +
    tile(
      tx('finish vs plan'),
      avgLate === null
        ? '–'
        : (avgLate > 0 ? '+' : avgLate < 0 ? '−' : '±') + tx('{n} min', { n: Math.abs(avgLate) }),
      avgLate === null
        ? tx('Not enough data yet')
        : tx(lates.length === 1 ? 'over {n} finished day' : 'on average, over {n} finished days', {
            n: lates.length,
          }),
    ) +
    '</div>' +
    (chartSections.length
      ? chartSections.join('')
      : '<p class="hint stEmpty">' +
        esc(tx('No charts selected. Tap Choose charts above to turn them on.')) +
        '</p>') +
    (numTotals.length
      ? card(
          tx('totals of your details'),
          '<div class="dtot">' +
            numTotals
              .map(
                t =>
                  '<div class="dti"><span>' +
                  esc(t.label) +
                  '</span><b>' +
                  t.total +
                  '</b><small>' +
                  t.entries +
                  ' ' +
                  (t.entries === 1 ? 'entry' : 'entries') +
                  '</small></div>',
              )
              .join('') +
            '</div>',
        )
      : '') +
    (used.length ? table(st) : '') +
    (used.length || hasAnyCoffee || allEvs.length
      ? '<div class="opts stExports">' +
        '<button type="button" id="stCsv">' +
        esc(sl('Export history (CSV)')) +
        '<small>' +
        esc(sl('Excel-ready, UTF-8 with Japanese support')) +
        '</small></button>' +
        '<button type="button" id="stCofCsv">' +
        esc(sl('Export coffee (CSV)')) +
        '<small>' +
        esc(sl('all logged cups, cafés and spend')) +
        '</small></button>' +
        (used.length
          ? '<button type="button" id="stOut">' +
            tx('Export these days (.doneby.json)') +
            '<small>' +
            tx('plan, log and activities, for an AI or a backup') +
            '</small></button>'
          : '') +
        '</div>'
      : '') +
    '</div><div class="sttip" id="stTip" role="tooltip" hidden></div>'

  el!.querySelectorAll<HTMLElement>('#stR button').forEach(
    b =>
      (b.onclick = () => {
        range = +b.dataset.n!
        draw()
        q<HTMLElement>('#stR button[aria-pressed=true]', el!)?.focus()
      }),
  )
  const pickBtn = el!.querySelector<HTMLButtonElement>('#stPickBtn')!
  pickBtn.onclick = () => {
    pickerOpen = !pickerOpen
    pickBtn.setAttribute('aria-expanded', String(pickerOpen))
    const bar = el!.querySelector<HTMLElement>('#stPickBar')
    if (bar) bar.hidden = !pickerOpen
  }
  el!.querySelectorAll<HTMLButtonElement>('#stPickBar button').forEach(b => {
    b.onclick = () => {
      const id = b.dataset.card as StatsCardId
      const cur = visibleCards()
      if (cur.has(id)) cur.delete(id)
      else cur.add(id)
      S.set.statsCards = DEFAULT_CARDS.filter(c => cur.has(c))
      saveSet()
      draw()
    }
  })

  const out = el!.querySelector<HTMLElement>('#stOut')
  if (out)
    out.onclick = async () => {
      const ds = dates.map(d => map.get(d)).filter((d): d is Day => !!d)
      if (
        await downloadText(
          'doneby ' + (dates[0] || DATE) + ' to ' + DATE + '.doneby.json',
          JSON.stringify(allFile(ds), null, 2),
        )
      )
        out.innerHTML = tx('Exported') + ' ' + PX_CHECK
    }
  const csvBtn = el!.querySelector<HTMLElement>('#stCsv')
  if (csvBtn)
    csvBtn.onclick = async () => {
      const ds = dates.map(d => map.get(d)).filter((d): d is Day => !!d)
      const evs = await listEvents(dates[0], dates[dates.length - 1])
      if (
        await downloadText('doneby-history-' + DATE + '.csv', historyCsv(ds, evs), 'text/csv;charset=utf-8')
      )
        csvBtn.innerHTML = tx('Exported') + ' ' + PX_CHECK
    }
  const cofBtn = el!.querySelector<HTMLElement>('#stCofCsv')
  if (cofBtn)
    cofBtn.onclick = async () => {
      const ds = dates.map(d => map.get(d)).filter((d): d is Day => !!d)
      const evs = await listEvents(dates[0], dates[dates.length - 1])
      if (await downloadText('doneby-coffee-' + DATE + '.csv', coffeeCsv(ds, evs), 'text/csv;charset=utf-8'))
        cofBtn.innerHTML = tx('Exported') + ' ' + PX_CHECK
    }
  bindTips()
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
  const note = ins.reliabilityNote ? '<p class="insNote">' + esc(ins.reliabilityNote) + '</p>' : ''
  return '<div class="stInsWrap">' + pats + ranks + note + '</div>'
}

function streaksBody(byDate: Map<string, Day>, streaks: ReturnType<typeof computeStreaks>): string {
  const last14 = Array.from({ length: 14 }, (_, i) => shiftDate(DATE, i - 13))
  return (
    '<div class="stStreakRow">' +
    '<div class="stStkStat"><span>' +
    esc(tx('Current streak')) +
    '</span><b>' +
    streaks.current +
    'd</b></div>' +
    '<div class="stStkStat"><span>' +
    esc(tx('Best streak')) +
    '</span><b>' +
    streaks.longest +
    'd</b></div>' +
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
        const on = isActiveDay(byDate.get(dt))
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

const tile = (lab: string, v: string, sub: string) =>
  '<div class="stile"><span>' + lab + '</span><b>' + esc(v) + '</b><small>' + esc(sub) + '</small></div>'
const card = (titleText: string, body: string) =>
  '<section class="scard"><h3>' + esc(titleText) + '</h3>' + body + '</section>'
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
  const rTitle = effectiveRankTitle(S.set.rankTitle, xp.level, isUnlockAll())
  return (
    '<section class="scard xpCard" id="xpCard" tabindex="-1" aria-label="' +
    tx('Level and XP') +
    '">' +
    '<div class="xpTop">' +
    '<div class="xpBadge">LV ' +
    xp.level +
    '/' +
    MAX_LEVEL +
    '</div>' +
    '<div class="xpMain"><b>' +
    esc(tx(rTitle)) +
    '</b><small>' +
    xp.xp +
    ' XP · ' +
    (xp.level >= MAX_LEVEL
      ? esc(tx('MAX LEVEL'))
      : tx('{n} XP to level {m}', { n: toNext, m: xp.level + 1 })) +
    '</small></div>' +
    '<div class="xpFrac">' +
    (xp.level >= MAX_LEVEL ? esc(tx('MAX LEVEL')) : inLevel + ' / ' + span + ' XP') +
    '</div>' +
    '</div>' +
    '<div class="xpTrack" role="progressbar" aria-valuenow="' +
    xp.pct +
    '" aria-valuemin="0" aria-valuemax="100"><i style="width:' +
    xp.pct +
    '%"></i></div>' +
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
              (g.reps ? ' · ' + tx('{n} sets', { n: g.reps }) : '') +
              ' · ' +
              tx(g.days === 1 ? '{n} day' : '{n} days', { n: g.days }),
          ) +
          '" tabindex="0"><span class="hl">' +
          esc(g.label) +
          '</span><span class="hb"><i style="width:' +
          Math.max(1, (g.minutes / max) * 100).toFixed(1) +
          '%"></i></span><span class="hv">' +
          hmin(g.minutes) +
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
const cw = () => Math.max(240, Math.min(880, innerWidth) - 40 - 34)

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
    '<details class="stbl"><summary>' +
    tx('Show as a table ({n})', { n: rows.length }) +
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
          (e.actualMinutes !== undefined ? e.actualMinutes + 'm' : '–') +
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
    el!.querySelectorAll('.on').forEach(n => n.classList.remove('on'))
    t.classList.add('on')
  }
  const hide = () => {
    tip.hidden = true
    el!.querySelectorAll('.on').forEach(n => n.classList.remove('on'))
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
