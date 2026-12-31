// The month behind the date: where am I, what is planned, what is done. A tap on a day goes there: today and the days to
// come open in the plan, a day that is over opens in History. The same bubble in Edit, Play and List.
import { dayMark, monthGrid, shiftDate, shiftMonth, weekDates } from '../../core/history'
import { localeTag } from '../../core/i18n'
import { LIVE_DATE, liveDay, viewDate } from '../../core/plan'
import { S } from '../../core/state'
import { asLive, listDays } from '../../core/store'
import { parseLocalDate } from '../../core/time'
import type { Day } from '../../core/types'
import { esc } from '../../core/util'
import { openPastDay } from '../inventory/inventory'
import { curLang, shortDay, tx } from '../settings/lang'
import { closePopover, isPopoverOpen, openPopover } from '../sheets/popover'
import { navigateDay } from '../spine/scale'
import { openStats } from '../stats/stats'

const ID = 'monthPick'
const WORDS = {
  done: 'all done',
  part: 'partly done',
  planned: 'planned',
  empty: 'nothing planned',
} as const

function go(date: string) {
  closePopover(false)
  if (date < LIVE_DATE) openPastDay(date)
  else navigateDay(date)
}

export function openMonth(anchor: HTMLElement) {
  if (isPopoverOpen(ID)) return closePopover()
  // the plan creator has no day of its own
  if (S.drafting) return openStats('calendar')
  const days = new Map<string, Day>(listDays().map(d => [d.date, d]))
  days.set(LIVE_DATE, asLive(liveDay))
  const seen = S.screen === 'edit' ? viewDate() : LIVE_DATE,
    locale = localeTag(curLang())
  let at = seen
  const body = openPopover(anchor, { id: ID, label: tx('Pick a day'), width: 332, className: 'mpPop' })
  const draw = (focus = false) => {
    const y = +at.slice(0, 4),
      m = +at.slice(5, 7),
      name = (n: number) =>
        new Date(y, m - 1 + n, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' })
    body.innerHTML =
      '<div class="mpHead"><button type="button" data-mp="-1" aria-label="' +
      esc(name(-1)) +
      '">‹</button><b aria-live="polite">' +
      esc(name(0)) +
      '</b><button type="button" data-mp="1" aria-label="' +
      esc(name(1)) +
      '">›</button></div><div class="mpGrid">' +
      weekDates(LIVE_DATE)
        .map(
          d =>
            '<span class="mpWd" aria-hidden="true">' +
            esc(parseLocalDate(d).toLocaleDateString(locale, { weekday: 'short' }).slice(0, 2)) +
            '</span>',
        )
        .join('') +
      monthGrid(y, m)
        .map(c => {
          const k = dayMark(c.date, LIVE_DATE, days.get(c.date))
          return (
            '<button type="button" class="mpDay ' +
            k.kind +
            (c.inMonth ? '' : ' out') +
            (c.date === LIVE_DATE ? ' today' : '') +
            '"' +
            (c.date === seen ? ' aria-current="date"' : '') +
            ' data-d="' +
            c.date +
            '" tabindex="' +
            (c.date === at ? 0 : -1) +
            '" style="--part:' +
            Math.round(k.part * 100) +
            '%" aria-label="' +
            esc(
              [
                shortDay(parseLocalDate(c.date)),
                c.date === LIVE_DATE ? tx('Today') : '',
                k.total && c.date <= LIVE_DATE
                  ? tx('{n}/{m} done', { n: k.done, m: k.total })
                  : tx(WORDS[k.kind]),
              ]
                .filter(Boolean)
                .join(' · '),
            ) +
            '"><b>' +
            c.day +
            '</b></button>'
          )
        })
        .join('') +
      '</div><div class="mpKey" aria-hidden="true"><span class="done">' +
      esc(tx('done')) +
      '</span><span class="planned">' +
      esc(tx('planned')) +
      '</span></div><div class="mpFoot">' +
      '<button type="button" id="mpToday">' +
      esc(tx('Today')) +
      '</button><button type="button" id="mpHist">' +
      esc(tx('History')) +
      '</button></div>'
    body.querySelectorAll<HTMLElement>('[data-mp]').forEach(b => {
      b.onclick = () => {
        at = shiftMonth(at, +b.dataset.mp!)
        draw()
        body.querySelector<HTMLElement>('[data-mp="' + b.dataset.mp + '"]')?.focus({ preventScroll: true })
      }
    })
    body.querySelectorAll<HTMLElement>('.mpDay').forEach(b => {
      b.onclick = () => go(b.dataset.d!)
    })
    body.querySelector<HTMLElement>('#mpToday')!.onclick = () => go(LIVE_DATE)
    body.querySelector<HTMLElement>('#mpHist')!.onclick = () => {
      closePopover(false)
      openStats('calendar')
    }
    if (focus) body.querySelector<HTMLElement>('.mpDay[tabindex="0"]')?.focus({ preventScroll: true })
  }
  const STEP: Record<string, (d: string) => string> = {
    ArrowLeft: d => shiftDate(d, -1),
    ArrowRight: d => shiftDate(d, 1),
    ArrowUp: d => shiftDate(d, -7),
    ArrowDown: d => shiftDate(d, 7),
    PageUp: d => shiftMonth(d, -1),
    PageDown: d => shiftMonth(d, 1),
  }
  body.onkeydown = e => {
    const step = (e.target as HTMLElement).closest('.mpDay') && STEP[e.key]
    if (!step) return
    e.preventDefault()
    e.stopPropagation()
    at = step(at)
    draw(true)
  }
  draw(true)
}
