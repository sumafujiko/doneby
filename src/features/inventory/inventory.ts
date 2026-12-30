// Inventory screen: calendar heat map of recorded history (full drilldown, raw records & export added in Item 5).
import { classifyCalendarDay, monthGrid, shiftDate } from '../../core/history'
import { localeTag } from '../../core/i18n'
import { DATE, liveDay } from '../../core/plan'
import { S } from '../../core/state'
import { listDays } from '../../core/store'
import type { Day } from '../../core/types'
import { esc, q } from '../../core/util'
import { curLang, tx } from '../settings/lang'
import { navigateDay } from '../spine/scale'

let el: HTMLElement | null = null
let calYear = +DATE.slice(0, 4)
let calMonth = +DATE.slice(5, 7)

function allSavedDays(): Map<string, Day> {
  const m = new Map(listDays().map(d => [d.date, d] as [string, Day]))
  for (const [dt, day] of S.days.entries()) {
    if (dt) m.set(dt, JSON.parse(JSON.stringify(day)))
  }
  m.set(DATE, JSON.parse(JSON.stringify(liveDay())))
  return m
}

export function showInventory() {
  if (!el) {
    el = document.createElement('section')
    el.id = 'inventory'
    el.className = 'inv'
    el.setAttribute('aria-label', tx('Inventory'))
    q('main').prepend(el)
  }
  el.hidden = false
  renderInventory()
}

export function hideInventory() {
  if (el) el.hidden = true
}

export function renderInventory() {
  if (!el || el.hidden) return
  const map = allSavedDays()
  const grid = monthGrid(calYear, calMonth)
  const locale = localeTag(curLang())
  const monthLabel = new Date(calYear, calMonth - 1, 1).toLocaleDateString(locale, {
    year: 'numeric',
    month: 'long',
  })
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date(2026, 0, 5 + i).toLocaleDateString(locale, { weekday: 'short' }),
  )
  el.innerHTML =
    '<div class="invHead">' +
    '<h2><span class="sl2">//</span> ' +
    esc(tx('Inventory')) +
    '</h2>' +
    '<div class="invNav">' +
    '<button type="button" id="invPrev" aria-label="' +
    esc(tx('Previous month')) +
    '">‹</button>' +
    '<b>' +
    esc(monthLabel) +
    '</b>' +
    '<button type="button" id="invNext" aria-label="' +
    esc(tx('Next month')) +
    '">›</button>' +
    '</div>' +
    '</div>' +
    '<div class="invGrid" role="grid" aria-label="' +
    esc(tx('Calendar & history')) +
    '">' +
    weekdays.map(w => '<span class="invWd">' + esc(w) + '</span>').join('') +
    grid
      .map(cell => {
        const day = map.get(cell.date)
        const cls = classifyCalendarDay(cell.date, DATE, day)
        const lv = cls.heat.level
        return (
          '<button type="button" class="invCell lv' +
          lv +
          (cell.inMonth ? '' : ' out') +
          (cell.date === DATE ? ' today' : '') +
          '" data-d="' +
          cell.date +
          '"><span>' +
          cell.day +
          '</span></button>'
        )
      })
      .join('') +
    '</div>' +
    '<p class="invHint">' +
    esc(tx('Recorded history appears here as you complete days.')) +
    '</p>'

  el.querySelector<HTMLButtonElement>('#invPrev')!.onclick = () => {
    const prev = shiftDate(`${calYear}-${String(calMonth).padStart(2, '0')}-01`, -1)
    calYear = +prev.slice(0, 4)
    calMonth = +prev.slice(5, 7)
    renderInventory()
  }
  el.querySelector<HTMLButtonElement>('#invNext')!.onclick = () => {
    const next = shiftDate(`${calYear}-${String(calMonth).padStart(2, '0')}-28`, 5)
    calYear = +next.slice(0, 4)
    calMonth = +next.slice(5, 7)
    renderInventory()
  }
  el.querySelectorAll<HTMLButtonElement>('.invCell').forEach(b => {
    b.onclick = () => {
      if (b.dataset.d) navigateDay(b.dataset.d)
    }
  })
}
