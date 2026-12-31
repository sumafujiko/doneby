// Play says it when Edit has changes that aren't on today yet: one line under the tabs with the two things to do about
// it. Without it a task that was just added looks lost here. (An empty day says it in its card instead: now.ts.)
import { hasPlan, isPlay, isViewingToday } from '../../core/plan'
import { S } from '../../core/state'
import { editCount } from '../../core/store'
import { esc } from '../../core/util'
import { tx } from '../settings/lang'
import { setMode } from '../spine/mode'
import { openReview, putOnToday } from './review'

export const seeEdit = () => {
  setMode('edit')
  openReview()
}
export const waitActs = () =>
  '<button type="button" data-w="see">' +
  esc(tx('See it')) +
  '</button><button type="button" class="p" data-w="save">' +
  esc(tx('Save')) +
  '</button>'
export const bindWaitActs = (el: HTMLElement) => {
  el.querySelector<HTMLElement>('[data-w="see"]')!.onclick = seeEdit
  el.querySelector<HTMLElement>('[data-w="save"]')!.onclick = () => putOnToday()
}

/** Show, change or take away the line. Called on every render. */
export function syncPlayLine() {
  const n = isPlay() && isViewingToday() && !S.preview && S.screen === 'play' && hasPlan() ? editCount() : 0
  let el = document.getElementById('playLine')
  if (!n) return el?.remove()
  const text = tx(n === 1 ? '1 change not saved' : '{n} changes not saved', { n })
  if (el?.dataset.t === text) return
  if (!el) {
    el = document.createElement('div')
    el.id = 'playLine'
    el.setAttribute('role', 'status')
    document.getElementById('subBar')!.after(el)
  }
  el.dataset.t = text
  el.innerHTML = '<div class="wrap"><b>' + esc(text) + '</b>' + waitActs() + '</div>'
  bindWaitActs(el)
}
