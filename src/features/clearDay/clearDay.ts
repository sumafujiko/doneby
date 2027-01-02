// Clear day: one button for any day, two choices, one tap, and Undo. "The plan" keeps what is done; "the whole day" goes
// through core/erase.ts, so it leaves every device and Stats too. Both count at once, also from Edit.
import { removeKey, writeJSON } from '../../core/backend'
import { planBack, withoutPlan } from '../../core/clearDay'
import { erase, putBack } from '../../core/erase'
import { aboutTasks, eventsNow } from '../../core/events'
import { D, LIVE_DATE, dayWord, liveDay, viewDate } from '../../core/plan'
import { recordDay } from '../../core/record'
import { S } from '../../core/state'
import { statesOn } from '../../core/states'
import { asLive, loadDay, save, writeDay, writeTimer } from '../../core/store'
import { parseLocalDate } from '../../core/time'
import type { Day } from '../../core/types'
import { esc } from '../../core/util'
import { render } from '../render'
import { shortDay, tx } from '../settings/lang'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { stopRest, stopTimer } from '../spine/actions'
import { showUndoToast } from '../spine/rowfx'
import { dataChanged } from '../sync/sync'

const UNDO_MS = 12_000
const EDIT = 'dp-edit'

/** The day itself, never Edit's copy of it. */
const dayOf = (date: string): Day | null =>
  date === LIVE_DATE ? asLive(liveDay) : date === viewDate() ? asLive(D) : S.days.get(date) || loadDay(date)
const nameOf = (date: string) => (date === viewDate() ? tx(dayWord()) : shortDay(parseLocalDate(date)))
/** Is there anything on this day at all? */
export function dayHasAny(date: string): boolean {
  const d = dayOf(date)
  return (
    !!d &&
    (d.items.length > 0 ||
      !!d.coffee?.length ||
      !!d.taps?.length ||
      !!statesOn(date).length ||
      eventsNow(date, date).some(e => !aboutTasks(e)))
  )
}

/** Put `day` in the place of the one that is saved, on screen or not. */
function put(date: string, day: Day) {
  if (date === viewDate())
    asLive(() => {
      Object.assign(D(), day)
      // Object.assign can't take a field away
      for (const k of ['startedAt', 'plannedEnd', 'blocks'] as const) if (!day[k]) delete D()[k]
      save()
    })
  else {
    recordDay(loadDay(date), day)
    S.days.set(date, writeDay(date, day))
  }
}
/** Edit's copy of today is of a day that is no more; undo brings it back. */
function dropCopy(date: string) {
  const was = S.edit
  if (was?.date !== date) return () => {}
  S.edit = null
  removeKey(EDIT)
  return () => {
    S.edit = was
    writeJSON(EDIT, was)
  }
}
const redraw = (after?: () => void) => {
  S.rowCache.clear()
  render()
  after?.()
}

function clearPlan(date: string, after?: () => void) {
  const was = JSON.parse(JSON.stringify(dayOf(date))) as Day,
    next = withoutPlan(was),
    timer = S.timer,
    copyBack = dropCopy(date)
  if (date === LIVE_DATE)
    asLive(() => {
      stopTimer()
      stopRest()
    })
  put(date, next)
  redraw(after)
  showUndoToast(
    tx('The plan is cleared. What is done stays.'),
    () => {
      put(date, planBack(was, next, dayOf(date) || next))
      copyBack()
      if (date === LIVE_DATE && timer && !S.timer) {
        S.timer = timer
        writeTimer()
      }
      redraw(after)
    },
    'clearUndo',
    UNDO_MS,
  )
}

let busy = false
async function eraseDay(date: string, after?: () => void) {
  if (busy) return
  busy = true
  try {
    const name = nameOf(date),
      copyBack = dropCopy(date),
      back = await erase(['day:' + date])
    S.days.delete(date)
    void dataChanged()
    after?.()
    showUndoToast(
      tx('Erased: {day}', { day: name }),
      () => {
        putBack(back)
        copyBack()
        S.days.delete(date)
        void dataChanged()
        after?.()
      },
      'clearUndo',
      UNDO_MS,
    )
  } finally {
    busy = false
  }
}

/** The two choices. `after`: draw a screen of its own again (History). */
export function openClear(date = viewDate(), after?: () => void) {
  const d = dayOf(date),
    left = d ? d.items.length - withoutPlan(d).items.length : 0,
    changed = !!d && withoutPlan(d) !== d,
    done = d ? withoutPlan(d).items.filter(i => i.status === 'done').length : 0,
    choice = (id: string, title: string, say: string, off = false) =>
      '<button type="button" id="' +
      id +
      '"' +
      (off ? ' disabled' : '') +
      '><b>' +
      esc(title) +
      '</b><small>' +
      esc(say) +
      '</small></button>'
  box.classList.remove('obBox', 'iWide')
  box.innerHTML =
    '<h4>' +
    esc(tx('Clear {day}', { day: nameOf(date) })) +
    '</h4><div class="clrPick">' +
    choice(
      'clrPlan',
      tx('Clear the plan'),
      !changed
        ? tx('Nothing is left to do, so there is no plan to clear.')
        : done
          ? tx(done === 1 ? 'What is done stays: 1 task.' : 'What is done stays: {n} tasks.', { n: done })
          : tx(left === 1 ? '1 task goes.' : '{n} tasks go.', { n: left }),
      !changed,
    ) +
    choice(
      'clrAll',
      tx('Erase the whole day'),
      tx('Ticks, times and what you logged go too, on all your devices. Other days stay.'),
      !dayHasAny(date),
    ) +
    '</div><p class="hint">' +
    esc(tx('It happens at once. You can undo it for a few seconds.')) +
    '</p><div class="fg opts"><button type="button" id="cx">' +
    esc(tx('Cancel')) +
    '</button></div>'
  const go = (id: string, fn: () => void) => {
    box.querySelector<HTMLElement>('#' + id)!.onclick = () => {
      closeSheet()
      fn()
    }
  }
  go('clrPlan', () => clearPlan(date, after))
  go('clrAll', () => void eraseDay(date, after))
  go('cx', () => {})
  openSheet()
}

/** The button beside the views, in Edit and in Play. It keeps its place on a day with nothing to clear. */
export function renderClearBtn() {
  const b = document.getElementById('clearDay') as HTMLButtonElement | null
  if (!b) return
  b.disabled = S.preview || S.drafting || S.onboardingReplay || !dayHasAny(viewDate())
  const name = tx('Clear day')
  if (b.getAttribute('aria-label') !== name) {
    b.setAttribute('aria-label', name)
    b.title = name
    b.innerHTML =
      '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M5 1h4v1H5zM1 3h12v2H1zM2 6h2v7H2zM6 6h2v7H6zM10 6h2v7h-2zM4 12h6v1H4z"/></svg><span>' +
      esc(name) +
      '</span>'
  }
  b.onclick = () => openClear()
}
