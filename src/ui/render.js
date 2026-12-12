// Redraw everything after a change, and start the timer for the current card.
import { D, DATE, cur, tid } from '../core/plan'
import { S } from '../core/state'
import { writeTimer } from '../core/store'
import { $ } from '../core/util'
import { renderCoffee } from './coffee'
import { renderHead } from './head'
import { listening } from './notes'
import { renderNow } from './now'
import { renderPlist } from './plist'
import { sheet } from './sheet'
import { progBar, renderList } from './tree'

export function autoTimer() {
  const d = D(),
    c = cur()
  if (!d.startedAt || !c || (S.timer && S.timer.id === tid(c))) return
  S.timer = { date: DATE, id: tid(c), acc: 0, run: Date.now(), rang: false }
  writeTimer()
}
export function render() {
  if (!sheet.hidden) {
    S.pendingRender = true
    return
  }
  renderHead()
  renderNow()
  renderList()
  renderCoffee(false)
  S.scanNext = false
  requestAnimationFrame(progBar)
  renderPlist()
  const w = $('wrapNote')
  if (document.activeElement !== w && !listening)
    w.value = (D().wrap && D().wrap.raw) || (D().wrap && D().wrap.note) || ''
  const t = D().wrap && D().wrap.tidy
  $('tidy').hidden = !t
  if (document.activeElement !== $('tidy')) $('tidy').value = t || ''
}
