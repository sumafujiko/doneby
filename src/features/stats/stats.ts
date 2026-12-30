// The stats dashboard: a full-screen view over the page, built from the log (core/stats.ts).
// One hue (the theme accent) for magnitude, square marks, hairline grids, a tooltip on every mark,
// and a table of the same numbers for anyone who can't use the charts.
import { coffeeCsv, historyCsv } from '../../core/csv'
import { eventsNow, eventsReady, listEvents } from '../../core/events'
import { allFile } from '../../core/exchange'
import {
  classifyCalendarDay,
  computeNumericTotals,
  computeStreaks,
  monthGrid,
  shiftDate,
} from '../../core/history'
import { computeInsights, type InsightsReport, type RankingItem } from '../../core/insights'
import { valueText } from '../../core/modules'
import { DATE, isRep, liveDay, title } from '../../core/plan'
import { S } from '../../core/state'
import { computeStats, rangeDates, realTime, type DayStat, type Group, type Stats } from '../../core/stats'
import { listDays } from '../../core/store'
import { eur, hm, hmin } from '../../core/time'
import { localeTag } from '../../core/i18n'
import { curLang, t, tx } from '../settings/lang'
import type { Day } from '../../core/types'
import { $, esc, q } from '../../core/util'
import { levelFromXP, totalXP } from '../../core/xp'
import { PX_CHECK } from '../../fx/icons'
import { downloadText } from '../io/io'
import { closePopover } from '../sheets/popover'
import { navigateDay } from '../spine/scale'
import { moduleRarityFor } from '../xp/xp'

export type StatsFocus = 'xp' | 'calendar'

const RANGES: [string, number][] = [
  ['7 days', 7],
  ['30 days', 30],
  ['90 days', 90],
  ['all', 0],
]
let range = 30,
  el: HTMLElement | null = null,
  last: HTMLElement | null = null,
  calYear = +DATE.slice(0, 4),
  calMonth = +DATE.slice(5, 7),
  pickedDate: string | null = DATE

const days = (): Map<string, Day> => {
  const m = new Map(listDays().map(d => [d.date, d] as [string, Day]))
  for (const [dt, day] of S.days.entries()) {
    if (dt) m.set(dt, JSON.parse(JSON.stringify(day)))
  }
  m.set(DATE, JSON.parse(JSON.stringify(liveDay())))
  return m
}

export function openStats(focus?: StatsFocus) {
  closePopover(false)
  last = document.activeElement as HTMLElement | null
  if (!el) {
    el = document.createElement('section')
    el.id = 'stats'
    el.className = 'stats'
    el.setAttribute('role', 'dialog')
    el.setAttribute('aria-modal', 'true')
    el.setAttribute('aria-label', t('statsTitle'))
    document.body.appendChild(el)
    let rt = 0
    addEventListener('resize', () => {
      clearTimeout(rt)
      rt = setTimeout(() => el && !el.hidden && draw(), 150)
    })
    el.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeStats()
    })
  }
  el.hidden = false
  draw()
  void eventsReady.then(() => {
    if (el && !el.hidden) draw()
  })
  document.documentElement.classList.add('statsOn')
  if (focus === 'xp') {
    el.scrollTop = 0
    const xpEl = el.querySelector<HTMLElement>('#xpCard')
    if (xpEl) xpEl.focus({ preventScroll: true })
    else q('#stX', el).focus()
  } else if (focus === 'calendar') {
    const calEl = el.querySelector<HTMLElement>('#calCard')
    if (calEl) {
      const headH = el.querySelector<HTMLElement>('.sth')?.offsetHeight ?? 0
      const top =
        calEl.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - headH - 12
      el.scrollTo({ top: Math.max(0, top), behavior: S.RM ? 'auto' : 'smooth' })
      calEl.focus({ preventScroll: true })
    } else q('#stX', el).focus()
  } else {
    el.scrollTop = 0
    q('#stX', el).focus()
  }
}
export function closeStats() {
  if (!el) return
  el.hidden = true
  document.documentElement.classList.remove('statsOn')
  last?.focus()
}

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
  const hasAnyCoffee = [...map.values()].some(
    d => (d.coffee && d.coffee.length > 0) || d.items?.some(i => i.k === 'coffee' && i.values?.cups),
  )
  el!.innerHTML =
    '<div class="stw"><header class="sth"><h2><span class="acc">//</span> ' +
    esc(t('statsTitle')) +
    '</h2>' +
    '<div class="chips" id="stR">' +
    RANGES.map(
      ([l, n]) => '<button data-n="' + n + '" aria-pressed="' + (n === range) + '">' + tx(l) + '</button>',
    ).join('') +
    '</div><button id="stX" class="stx" aria-label="' +
    tx('Close stats') +
    '">×</button></header>' +
    xpCard(xp) +
    calendarCard(map, streaks) +
    (pickedDate ? snapshotCard(pickedDate, map.get(pickedDate)) : '') +
    (used.length || ins.activities.length
      ? '<div class="tiles4">' +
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
          total ? tx('{p}% of {n} planned', { p: Math.round((st.done / total) * 100), n: total }) : '',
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
            ? tx('finish a day to see this')
            : tx(lates.length === 1 ? 'over {n} finished day' : 'on average, over {n} finished days', {
                n: lates.length,
              }),
        ) +
        '</div>' +
        insightsSection(ins) +
        card(tx('time per day'), perDay(st.days)) +
        (timedModules.length ? card(tx('time by activity'), bars(timedModules, 'mod')) : '') +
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
        (timedDetails.length
          ? card(tx('by detail · the book, the project…'), bars(timedDetails, 'det'))
          : '') +
        (lates.length
          ? card(tx('finished vs planned · minutes late (up) or early (down)'), lateChart(st.days))
          : '') +
        table(st)
      : '<p class="hint stEmpty">' +
        tx('Nothing logged in this range yet. Tick off a few tasks and come back.') +
        '</p>') +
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
  q('#stX', el!).onclick = closeStats
  q('#calPrev', el!).onclick = () => {
    calMonth--
    if (calMonth < 1) {
      calMonth = 12
      calYear--
    }
    draw()
  }
  q('#calNext', el!).onclick = () => {
    calMonth++
    if (calMonth > 12) {
      calMonth = 1
      calYear++
    }
    draw()
  }
  el!.querySelectorAll<HTMLElement>('.calday').forEach(
    b =>
      (b.onclick = () => {
        pickedDate = b.dataset.date!
        const [y, m] = pickedDate.split('-').map(Number)
        calYear = y
        calMonth = m
        draw()
      }),
  )
  el!.querySelectorAll<HTMLElement>('#stR button').forEach(
    b =>
      (b.onclick = () => {
        range = +b.dataset.n!
        draw()
        q<HTMLElement>('#stR button[aria-pressed=true]', el!)?.focus()
      }),
  )
  const so = el!.querySelector<HTMLElement>('#snapOpen')
  if (so)
    so.onclick = () => {
      const dt = so.dataset.date!
      closeStats()
      navigateDay(dt, dt < DATE ? 'up' : 'down')
    }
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

// Local trilingual strings for new Stats insights & CSV exports (keeps core/texts.ts untouched until job 4)
const SL_MAP: Record<string, [string, string]> = {
  'Export history (CSV)': ['履歴をCSVで書き出す', 'Verlauf exportieren (CSV)'],
  'Excel-ready, UTF-8 with Japanese support': [
    'Excel対応・日本語も文字化けしないUTF-8',
    'Excel-fertig, UTF-8 inkl. Japanisch',
  ],
  'Export coffee (CSV)': ['コーヒー記録をCSVで書き出す', 'Kaffee-Log exportieren (CSV)'],
  'all logged cups, cafés and spend': ['記録した杯数・カフェ・金額すべて', 'alle Tassen, Cafés und Ausgaben'],
  patterns: ['傾向と気づき', 'Muster'],
  rankings: ['ランキング', 'Ranglisten'],
  'activity insights': ['アクティビティ別の実績', 'Einblicke pro Aktivität'],
  'Most time': ['時間が多い順', 'Meiste Zeit'],
  'Most consistent': ['継続日数が多い順', 'Am beständigsten'],
  'Runs over plan': ['予定より長くなりがち', 'Dauert oft länger'],
  'Most skipped': ['スキップが多い順', 'Am häufigsten übersprungen'],
  'Not enough timed history yet — press Play on tasks across 3+ days to see patterns.': [
    '計測データがまだ十分ではありません。3日以上タイマーで記録すると傾向が表示されます。',
    'Noch nicht genug gemessene Daten — nutze Play an mindestens 3 Tagen für Muster.',
  ],
  activity: ['アクティビティ', 'Aktivität'],
  timed: ['計測回数', 'Gemessen'],
  'avg real': ['平均実測', 'Ø echt'],
  'avg plan': ['平均予定', 'Ø Plan'],
  diff: ['差', 'Diff.'],
  'done / skip': ['完了 / 飛ばし', 'Erledigt / Skip'],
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
  let out = ''

  // 1. Plain-language pattern lines + reliability caveat
  const patBody =
    (ins.patterns.length
      ? '<ul class="insPats">' + ins.patterns.map(p => '<li>' + esc(p.text) + '</li>').join('') + '</ul>'
      : '<p class="hint insEmpty">' +
        esc(sl('Not enough timed history yet — press Play on tasks across 3+ days to see patterns.')) +
        '</p>') + (ins.reliabilityNote ? '<p class="insNote">' + esc(ins.reliabilityNote) + '</p>' : '')
  out += card(sl('patterns'), patBody)

  // 2. Rankings (only when at least one ranking has trustworthy entries)
  const rankCards = [
    rankBox(sl('Most time'), ins.rankings.mostTime),
    rankBox(sl('Most consistent'), ins.rankings.mostConsistent),
    rankBox(sl('Runs over plan'), ins.rankings.runsOver),
    rankBox(sl('Most skipped'), ins.rankings.mostSkipped),
  ].filter(Boolean)
  if (rankCards.length) {
    out += card(sl('rankings'), '<div class="rkGrid">' + rankCards.join('') + '</div>')
  }

  // 3. Per-activity insights table
  if (ins.activities.length) {
    const rows = ins.activities
      .slice(0, 15)
      .map(a => {
        const diffStr =
          a.avgDiff === null
            ? '–'
            : (a.avgDiff > 0 ? '+' : a.avgDiff < 0 ? '−' : '±') + Math.round(Math.abs(a.avgDiff)) + 'm'
        const diffCls =
          a.avgDiff !== null && a.avgDiff >= 5 ? 'over' : a.avgDiff !== null && a.avgDiff <= -5 ? 'fast' : ''
        return (
          '<tr><td>' +
          esc(a.label) +
          (a.unreliableRuns ? ' <small class="insUnrel">(' + a.unreliableRuns + '?)</small>' : '') +
          '</td><td>' +
          a.reliableRuns +
          '</td><td>' +
          (a.avgReal !== null ? Math.round(a.avgReal) + 'm' : '–') +
          '</td><td>' +
          (a.avgPlanned !== null ? Math.round(a.avgPlanned) + 'm' : '–') +
          '</td><td class="' +
          diffCls +
          '">' +
          diffStr +
          '</td><td>' +
          a.doneCount +
          ' / ' +
          a.skippedCount +
          '</td></tr>'
        )
      })
      .join('')
    out += card(
      sl('activity insights'),
      '<div class="tw insTbl"><table><thead><tr><th>' +
        esc(sl('activity')) +
        '</th><th>' +
        esc(sl('timed')) +
        '</th><th>' +
        esc(sl('avg real')) +
        '</th><th>' +
        esc(sl('avg plan')) +
        '</th><th>' +
        esc(sl('diff')) +
        '</th><th>' +
        esc(sl('done / skip')) +
        '</th></tr></thead><tbody>' +
        rows +
        '</tbody></table></div>',
    )
  }

  return out
}

const tile = (lab: string, v: string, sub: string) =>
  '<div class="stile"><span>' + lab + '</span><b>' + esc(v) + '</b><small>' + esc(sub) + '</small></div>'
const card = (title: string, body: string) =>
  '<section class="scard"><h3>' + esc(title) + '</h3>' + body + '</section>'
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

/** Mon … Sun in the app's language (4 January 2021 was a Monday). */
const weekdays = () =>
  Array.from({ length: 7 }, (_, i) =>
    new Date(2021, 0, 4 + i).toLocaleDateString(localeTag(curLang()), { weekday: 'short' }),
  )

/** Crisp Level & XP pixel card at the top of Stats. */
function xpCard(xp: ReturnType<typeof levelFromXP>) {
  const inLevel = xp.xp - xp.curLevelXp
  const span = xp.nextLevelXp - xp.curLevelXp
  const toNext = Math.max(0, xp.nextLevelXp - xp.xp)
  return (
    '<section class="scard xpCard" id="xpCard" tabindex="-1" aria-label="' +
    tx('Level and XP') +
    '">' +
    '<div class="xpTop">' +
    '<div class="xpBadge">LV ' +
    xp.level +
    '</div>' +
    '<div class="xpMain"><b>' +
    esc(tx(xp.title)) +
    '</b><small>' +
    xp.xp +
    ' XP · ' +
    tx('{n} XP to level {m}', { n: toNext, m: xp.level + 1 }) +
    '</small></div>' +
    '<div class="xpFrac">' +
    inLevel +
    ' / ' +
    span +
    ' XP</div>' +
    '</div>' +
    '<div class="xpTrack" role="progressbar" aria-valuenow="' +
    xp.pct +
    '" aria-valuemin="0" aria-valuemax="100"><i style="width:' +
    xp.pct +
    '%"></i></div>' +
    '</section>'
  )
}

/** Monthly pixel calendar heatmap with streaks and clickable historical days. */
function calendarCard(byDate: Map<string, Day>, streaks: ReturnType<typeof computeStreaks>) {
  const monthLabel = new Date(calYear, calMonth - 1, 1).toLocaleDateString(localeTag(curLang()), {
    month: 'long',
    year: 'numeric',
  })
  const cells = monthGrid(calYear, calMonth)
  return (
    '<section class="scard calCard" id="calCard" tabindex="-1"><div class="calHead"><h3>' +
    esc(t('calendarTitle')) +
    '</h3>' +
    '<div class="calNav"><button id="calPrev" aria-label="' +
    tx('Previous month') +
    '">&#8249;</button><b>' +
    esc(monthLabel) +
    '</b><button id="calNext" aria-label="' +
    tx('Next month') +
    '">&#8250;</button></div>' +
    '<div class="calStreak"><span>' +
    tx('streak') +
    ' <b>' +
    streaks.current +
    'd</b></span><span>' +
    tx('best') +
    ' <b>' +
    streaks.longest +
    'd</b></span></div></div>' +
    '<div class="calDow">' +
    weekdays()
      .map(d => '<span>' + d + '</span>')
      .join('') +
    '</div><div class="calGrid">' +
    cells
      .map(c => {
        const day = byDate.get(c.date)
        const s = classifyCalendarDay(c.date, DATE, day, day && realTime(day).total)
        const h = s.heat
        const isToday = c.date === DATE
        const isPicked = c.date === pickedDate
        const isFuturePlanned = s.kind === 'future-planned'
        const ariaDesc = s.isFuture
          ? isFuturePlanned
            ? ': ' + tx('{n} planned', { n: s.planned })
            : ': ' + tx('nothing planned')
          : h.done
            ? ': ' + tx('{n} done', { n: h.done }) + (h.minutes ? ', ' + hmin(h.minutes) : '')
            : ': ' + tx('no record')
        return (
          '<button class="calday lvl-' +
          h.level +
          (c.inMonth ? '' : ' out') +
          (isToday ? ' today' : '') +
          (s.isFuture ? ' future' : '') +
          (isFuturePlanned ? ' planned' : '') +
          (isPicked ? ' sel' : '') +
          '" data-date="' +
          c.date +
          '" aria-pressed="' +
          isPicked +
          '" aria-label="' +
          esc(dlabel(c.date) + ariaDesc) +
          '"><span>' +
          c.day +
          '</span>' +
          (isFuturePlanned
            ? '<i class="calPlan" aria-hidden="true">' + s.planned + 'p</i>'
            : h.done
              ? '<i>' + h.done + '</i>'
              : '') +
          '</button>'
        )
      })
      .join('') +
    '</div></section>'
  )
}

/** Open the chosen day on the tree: today, any day to come, or a day that is over with something on it (view only). */
const openDayBtn = (date: string, empty: boolean) =>
  empty && date < DATE
    ? ''
    : '<button type="button" class="snapOpen" id="snapOpen" data-date="' +
      esc(date) +
      '">' +
      (date === DATE ? t('backToToday') : tx(empty ? 'plan this day' : 'open this day')) +
      ' ›</button>'

/** Read-only snapshot of one selected day (past record or upcoming plan; never mutates saved data). */
function snapshotCard(date: string, d?: Day) {
  const real = d ? realTime(d) : null
  const s = classifyCalendarDay(date, DATE, d, real?.total)
  const h = s.heat
  const isTomorrow = date === shiftDate(DATE, 1)
  const label =
    dlabel(date) +
    (date === DATE
      ? ' · ' + tx('today')
      : isTomorrow
        ? ' · ' + t('tomorrow')
        : s.isFuture
          ? ' · ' + tx('upcoming')
          : '')
  const visibleItems = (d?.items || []).filter(i => !i.draft && (!s.isFuture || i.status !== 'dropped'))
  const hasRecord =
    !!d &&
    (visibleItems.length > 0 || !!d.coffee?.length || !!d.wrap?.note || !!d.wrap?.raw || !!d.wrap?.tidy)

  if (!hasRecord) {
    return (
      '<section class="scard snapCard' +
      (s.isFuture ? ' future' : '') +
      '" id="snapCard"><div class="snapH"><h3>' +
      esc(label) +
      '</h3><span>' +
      tx(s.isFuture ? 'upcoming' : 'nothing saved') +
      '</span></div><p class="hint">' +
      (s.isFuture || date === DATE
        ? tx('Nothing planned for this day yet.')
        : tx('Nothing was recorded on this day.')) +
      '</p>' +
      openDayBtn(date, true) +
      '</section>'
    )
  }

  const meta = s.isFuture
    ? [
        tx('{n} planned', { n: s.planned }),
        s.plannedMinutes ? hmin(s.plannedMinutes) : '',
        d!.bed ? tx('bed {t}', { t: hm(d!.bed) }) : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : [
        d!.wokeAt ? tx('woke {t}', { t: hm(d!.wokeAt) }) : '',
        d!.startedAt ? t('startedAt', { t: hm(d!.startedAt) }) : '',
        d!.plannedEnd ? tx('planned end {t}', { t: hm(d!.plannedEnd) }) : '',
        h.done
          ? t('doneCount', { n: h.done, m: h.total }) + (h.minutes ? ' · ' + hmin(h.minutes) : '')
          : tx('{n} planned', { n: h.total }),
      ]
        .filter(Boolean)
        .join(' · ')

  const rows = visibleItems
    .map(it => {
      const cls = s.isFuture ? 'sn-planned' : 'sn-' + it.status
      const mark = s.isFuture
        ? '□'
        : it.parent
          ? '↳'
          : it.status === 'done'
            ? PX_CHECK
            : it.status === 'dropped'
              ? '×'
              : '·'
      // what is over shows its real time; a planned length only stands for what is still planned
      const took = real?.byItem.get(it.id)
      const len = it.parent
        ? ''
        : !s.isFuture && it.status === 'done'
          ? took === undefined
            ? tx('not timed')
            : hmin(took)
          : isRep(it)
            ? s.isFuture
              ? it.reps + '×' + it.m + 'm'
              : (it.repsDone || 0) + '/' + it.reps + '×' + it.m + 'm'
            : it.m + 'm'
      const val = valueText(it)
      return (
        '<li class="' +
        cls +
        (it.parent ? ' sn-extra' : '') +
        '"><span class="snm">' +
        mark +
        '</span><span class="snt">' +
        (it.ic ? esc(it.ic) + ' ' : '') +
        esc(title(it)) +
        (val ? ' <em>' + esc(val) + '</em>' : '') +
        (!s.isFuture && it.reason ? ' <em>(' + esc(it.reason) + ')</em>' : '') +
        '</span><span class="snl">' +
        len +
        (!s.isFuture && !it.parent && it.doneAt ? ' · ' + hm(it.doneAt) : '') +
        '</span></li>'
      )
    })
    .join('')
  const cof =
    !s.isFuture && d!.coffee && d!.coffee.length
      ? '<p class="snapMeta">' +
        tx('coffee: {n}', { n: d!.coffee.length }) +
        ' · ' +
        eur(d!.coffee.reduce((a, c) => a + (c.p || 0), 0)) +
        '</p>'
      : ''
  const noteText = d!.wrap?.tidy || d!.wrap?.note || d!.wrap?.raw || ''
  const note = noteText ? '<blockquote class="snapNote">' + esc(noteText) + '</blockquote>' : ''
  return (
    '<section class="scard snapCard' +
    (s.isFuture ? ' future' : '') +
    '" id="snapCard"><div class="snapH"><h3>' +
    esc(label) +
    (s.isFuture ? ' <em class="snapBadge">' + tx('planned') + '</em>' : '') +
    '</h3><span>' +
    esc(meta) +
    '</span></div>' +
    (rows ? '<ul class="snapList">' + rows + '</ul>' : '') +
    cof +
    note +
    openDayBtn(date, false) +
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
function bars(gs: Group[], kind: string) {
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
