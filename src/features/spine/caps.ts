// The wake-up, finish and bedtime nodes of the tree. Tapping them: times/times.ts.
import { wokeGuess } from '../../core/honest'
import { finishBaseSVG } from '../../core/branch'
import {
  D,
  LIVE_DATE,
  bedOf,
  cur,
  dayFree,
  finish,
  isViewingPast,
  isViewingToday,
  project,
  todo,
  viewDate,
  doneByAt,
  rough,
} from '../../core/plan'
import { S } from '../../core/state'
import { hm } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { resolveDayCapState } from './dayNav'
import { isStill } from './still'
import { tx } from '../settings/lang'

/** Retired: the old wake/finish cap sprites are cleared so characters only appear in Play Focus and once in History. */
export function syncCapSprites(): void {
  for (const id of ['sprS', 'sprE']) {
    const el = document.getElementById(id)
    if (el && (el.innerHTML || el.dataset.sprite)) {
      el.innerHTML = ''
      delete el.dataset.sprite
    }
  }
}

/** Retired no-op kept for caller compatibility. */
export function playCapSprite(_slot: 'wake' | 'finish'): void {}

/** Hour (24h) after which the wake-up header hides once the day has started. */
export const MORNING_ENDS = 12
let doneY: number | null = null,
  doneT = ''
/** When done's time changes, glide the marker from where it was to its new place instead of snapping. */
function glideDone() {
  // another picture: it is simply there
  if (isStill()) {
    doneY = null
    return
  }
  const el = document.getElementById('capE')
  const tx = el?.querySelector('small')?.textContent || ''
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (!el) return
      const y = el.getBoundingClientRect().top + scrollY
      if (
        doneY !== null &&
        tx !== doneT &&
        Math.abs(y - doneY) > 2 &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches
      )
        el.animate(
          [
            { transform: 'translateY(' + Math.round(doneY - y) + 'px)', opacity: 0.35 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' },
        )
      doneY = y
      doneT = tx
    }),
  )
}
const setTxt = (el: Element | null, v: string) => {
  if (el && el.textContent !== v) el.textContent = v
}
const setCls = (el: Element | null, cls: string, on: boolean) => {
  if (el && el.classList.contains(cls) !== on) el.classList.toggle(cls, on)
}

export function renderCaps(p = project()) {
  const d = D(),
    // when the whole plan is over, and the day's done-by, when there is one; optional tasks may come after it
    endT =
      d.startedAt && !cur()
        ? Math.max(d.startedAt, ...d.items.filter(i => i.doneAt).map(i => i.doneAt!))
        : p.end,
    doneBy = todo().length && !isViewingPast() ? finish(p).tasks : undefined,
    onToday = isViewingToday(),
    isPast = isViewingPast(),
    bed = bedOf(d),
    c = cur(),
    freeMin = isPast ? 0 : dayFree().totalMin
  const cap = resolveDayCapState({
    day: d,
    viewDate: viewDate(),
    liveDate: LIVE_DATE,
    projectedEndMs: endT,
    bedMs: bed,
    freeTotalMin: freeMin,
    hasCurrentTask: !!c,
  })
  syncCapSprites()
  // the wake-up header is for the morning: once the day has started and it is past noon, only the fade up
  // the spine is left (not before the time is recorded: this is where you do that)
  const capS = $('capS')
  setCls(
    capS,
    'gone',
    S.set.wake === false || (onToday && !!d.startedAt && !!d.wokeAt && new Date().getHours() >= MORNING_ENDS),
  )
  setCls(capS, 'liveDay', cap.isToday)
  if (cap.wakeSubText && !S.drafting) {
    setTxt(document.getElementById('capSt'), cap.wakeSubText)
  }
  // no 7-day average under the node any more: just when you woke, if logged
  setTxt(
    $('capAvg'),
    onToday
      ? d.wokeAt
        ? tx('woke {t}', { t: (wokeGuess(d) ? rough() : '') + hm(d.wokeAt) })
        : S.drafting
          ? ''
          : tx('tap to record the time')
      : isPast
        ? d.wokeAt && d.startedAt
          ? tx('woke {t}', { t: (wokeGuess(d) ? rough() : '') + hm(d.wokeAt) })
          : ''
        : d.wokeAt && d.planStart
          ? tx('wake up {t}', { t: (wokeGuess(d) ? rough() : '') + hm(d.wokeAt) })
          : '',
  )

  const capE = document.getElementById('capE')
  setCls(capE, 'liveDay', cap.isToday)
  const capEt = document.getElementById('capEt')
  // what is left after the done-by is optional: the end of the tree is then where the plan ends, not "done"
  const past = doneBy !== undefined && endT - doneBy >= 60_000
  const nextEt = doneBy !== undefined && !past ? doneByAt(p) : cap.finishText
  const etChanged = capEt && capEt.textContent !== nextEt
  if (capEt) {
    if (etChanged) {
      glideDone()
      capEt.textContent = nextEt
    }
    if (capEt.hidden !== !nextEt) capEt.hidden = !nextEt
  }
  if (capE && capE.classList.contains('planEnd') !== past) {
    capE.classList.toggle('planEnd', past)
    q('b', capE).innerHTML = past ? esc(tx('plan ends')) : 'done<span class="sl">/</span>'
  }

  // the tree's roots grow under the bedtime node: the day's ground, below the finish and the free stretch
  const b = $('capB')
  if (b) {
    let rt = document.getElementById('capRoots')
    if (!rt) {
      rt = document.createElement('span')
      rt.id = 'capRoots'
      rt.className = 'capRoots'
      rt.setAttribute('aria-hidden', 'true')
      rt.innerHTML = finishBaseSVG()
      b.appendChild(rt)
    }
    // the root artwork sits at bedtime, the end of the day; finish is a slim marker on the spine
    const capB = document.getElementById('capB')
    if (capB && rt.parentElement !== capB) capB.appendChild(rt)
    setCls(b, 'liveDay', cap.isToday)
    setCls(b, 'charged', cap.charged)
    setCls(b, 'has', cap.bedHas)
    setCls(b, 'over', cap.bedOver)
  }
  setTxt($('capBt'), cap.bedText)
  // nobody gave this one a bedtime: it is the usual one
  const learned = !!bed && !d.bed && !S.set.bedtime
  setTxt($('capBf'), [learned ? tx('usual') : '', cap.bedSubText].filter(Boolean).join(' · '))
}
