// Redraw everything after a change, and start the timer for the current card.
import { syncWaitBar } from './io/ways'
import {
  D,
  cur,
  editing,
  inOneDrawing,
  isPlay,
  isViewingPast,
  isViewingToday,
  keepChrono,
  tid,
} from '../core/plan'
import { reconcileGroups } from '../core/groups'
import { topLevel } from '../core/inside'
import { replaced } from '../core/fresh'
import { S, isListTab, planView } from '../core/state'
import { asLive, save, syncEdit } from '../core/store'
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
import { keptTimeline, renderTimeline } from './timeline/live'
import { tickBreak } from './now/breakNow'
import { syncListEditor } from './list/editor'
import { syncTips } from './onboarding/tips'
import { syncMarks } from '../fx/marks'
import { sheet } from './sheets/sheet'
import { inOneGo, isFramed } from './spine/still'
import { playRowFx, progBar, renderList } from './spine/tree'
import { renderMode } from './spine/mode'
import { applyScale, leaveScale } from './spine/scale'
import { beforeClock, mustAsk } from './now/rounds'
import { runClock } from './spine/actions'

/** The clock of the task whose turn it is begins. `ask`: a long one asks first how it goes on (now/rounds.ts). */
export function autoTimer(ask = true) {
  if (!isViewingToday() || editing()) return
  const d = D(),
    c = cur()
  if (!d.startedAt || !c || (S.timer && S.timer.id === tid(c))) return
  // a fixed time that is still to come, or went by, isn't being done now: its timer waits for a tap
  if (typeof c.at === 'number' && Math.abs(Date.now() - c.at) > 5 * 60_000) return
  // what started it closes and draws first
  if (ask && mustAsk(c)) setTimeout(() => beforeClock(c, () => runClock(c)))
  else runClock(c)
}
/** Is the tree somewhere to be seen? In Play only under or beside Focus (now/todayTree.ts). */
export const treeShown = () =>
  S.preview || (planView() === 'tree' && (S.screen === 'edit' || (isPlay() && S.planUp)))
/** The tree alone, always complete: rows, scale and trunk belong together, so they are never drawn one by one. */
export const drawTree = () => inOneDrawing(drawTreeNow)
function drawTreeNow() {
  if (treeShown()) {
    renderList()
    applyScale()
    progBar()
    playRowFx()
  } else {
    // nobody sees it: it is drawn when it comes up. What it puts right in the plan is put right all the same
    if (!S.dragging && reconcileGroups(topLevel(D().items)).changed) save(true)
    leaveScale()
  }
  tickBreak()
  syncEditBar()
  syncPlayLine()
  syncDayBar()
}
/** The next screen at once, without what takes longer: its frame, and what was on it last time. render() fills it. True: nothing is missing. */
export function drawFrame(): boolean {
  S.frame = true
  let whole = false
  inOneDrawing(() => {
    renderMode()
    whole = S.screen === 'edit' && keptTimeline()
    syncMarks()
    if (S.screen === 'edit') renderHead()
  })
  document.body.classList.toggle('coming', S.screen === 'edit' && !whole)
  S.frame = false
  frameOf = S.screen || ''
  isFramed()
  return whole
}
/** The screen whose frame is up and waits for what is in it. */
let frameOf = ''
export function render() {
  document.body.classList.remove('coming')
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
    const head = frameOf === S.screen && S.screen === 'edit'
    frameOf = ''
    inOneGo(() => inOneDrawing(() => drawAll(head)))
  } finally {
    S.live = live
  }
}
/** `framed`: the frame of this screen was drawn a moment ago, so only what is in it is left. */
function drawAll(framed = false) {
  if (replaced(D().items)) S.rowCache.clear()
  if (!framed) {
    renderMode()
    syncMarks()
    renderHead()
  }
  renderNow()
  renderCounters()
  renderPlusNow()
  renderQuickLog()
  syncMarks()
  renderStateBar()
  renderClearBtn()
  drawTree()
  renderShelf()
  S.scanNext = false
  renderPlist()
  renderTimeline()
  tickBreak()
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
  syncWaitBar()
}
