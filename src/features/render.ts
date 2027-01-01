// Redraw everything after a change, and start the timer for the current card.
import { D, clockFor, cur, editing, isViewingPast, isViewingToday, keepChrono, tid } from '../core/plan'
import { replaced } from '../core/fresh'
import { S, isListTab } from '../core/state'
import { asLive, save, syncEdit, writeTimer } from '../core/store'
import { $ } from '../core/util'
import { renderCounters } from './counters/counters'
import { renderShelf } from './shelf/shelf'
import { renderPlusNow } from './plusnow/plusNow'
import { renderQuickLog } from './trackers/quickLog'
import { renderClearBtn } from './clearDay/clearDay'
import { renderStateBar } from './states/states'
import { syncEditBar } from './edit/editBar'
import { syncPlayLine } from './edit/playLine'
import { syncDayBar } from './now/newDay'
import { renderHead } from './head/head'
import { listening } from './notes/notes'
import { renderNow } from './now/now'
import { renderPlist } from './list/list'
import { syncListEditor } from './list/editor'
import { syncTips } from './onboarding/tips'
import { sheet } from './sheets/sheet'
import { inOneGo } from './spine/still'
import { playRowFx, progBar, renderList } from './spine/tree'
import { renderMode } from './spine/mode'
import { applyScale } from './spine/scale'

export function autoTimer() {
  if (!isViewingToday() || editing()) return
  const d = D(),
    c = cur()
  if (!d.startedAt || !c || (S.timer && S.timer.id === tid(c))) return
  // a fixed time that is still to come, or went by, isn't being done now: its timer waits for a tap
  if (typeof c.at === 'number' && Math.abs(Date.now() - c.at) > 5 * 60_000) return
  S.timer = clockFor(c)
  writeTimer()
}
/** The tree alone, always complete: rows, scale and trunk belong together, so they are never drawn one by one. */
export function drawTree() {
  renderList()
  applyScale()
  progBar()
  playRowFx()
  syncEditBar()
  syncPlayLine()
  syncDayBar()
}
export function render() {
  if (!sheet.hidden) {
    S.pendingRender = true
    if (isListTab()) syncListEditor()
    return
  }
  // what is on screen is drawn, also when something on the real today asked for it from Edit
  const live = S.live
  S.live = 0
  try {
    // leaves follow the clock: a pinned leaf never sits after something still going at its time
    if (!S.dragging) {
      if (editing()) {
        asLive(() => keepChrono() && save())
      }
      syncEdit()
      if (keepChrono()) {
        S.rowCache.clear()
        save(true)
      }
    }
    // an Undo for a step in Edit makes no sense anywhere else
    if (!editing()) document.querySelector('#snipToast[data-edit]')?.remove()
    inOneGo(drawAll)
  } finally {
    S.live = live
  }
}
function drawAll() {
  if (replaced(D().items)) S.rowCache.clear()
  renderMode()
  renderHead()
  renderNow()
  renderCounters()
  renderPlusNow()
  renderQuickLog()
  renderStateBar()
  renderClearBtn()
  drawTree()
  renderShelf()
  S.scanNext = false
  renderPlist()
  const past = isViewingPast()
  const w = $('wrapNote') as HTMLTextAreaElement
  w.readOnly = past
  if (document.activeElement !== w && !listening) w.value = D().wrap?.raw || D().wrap?.note || ''
  const t = D().wrap?.tidy
  const tidyEl = $('tidy') as HTMLTextAreaElement
  tidyEl.hidden = !t
  tidyEl.readOnly = past
  if (document.activeElement !== tidyEl) tidyEl.value = t || ''
  syncTips()
}
