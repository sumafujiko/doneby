// The two ways to make a plan: tell an AI, or do it yourself. Shown on the first visit, on every empty day and in Play
// when nothing is planned, always with the same words.
import { esc } from '../../core/util'
import { tileArt, type TileArt } from '../../fx/tileArt'
import { S } from '../../core/state'
import { goOut, slideIn } from '../../fx/slide'
import { render } from '../render'
import { tx } from '../settings/lang'
import { pastePlan } from './io'
import { openTalk, stopWaiting, waitsForPlan } from './talk'

const way = (id: string, art: TileArt, name: string, small: string) =>
  '<button type="button" class="way" id="' +
  id +
  '"><span class="tlArt" aria-hidden="true">' +
  tileArt(art) +
  '</span><b>' +
  esc(name) +
  '</b>' +
  (small ? '<small>' + esc(small) + '</small>' : '') +
  '</button>'

/**
 * The AI is the main one, by hand the second. `self` is the id of the second button: what opens next to it is anchored
 * there. While the answer of an AI is waited for, pasting it is the one thing to do and the two ways are not there.
 */
export const waysHtml = (self = 'emptyAdd') =>
  waitsForPlan()
    ? waitHtml()
    : '<div class="ways">' +
      way('wayAi', 'spark', tx('Tell an AI about my day'), tx('ChatGPT, Claude or Gemini makes the plan.')) +
      way(self, 'pencil', tx('Add it myself'), '') +
      '</div>'

/** For someone who has a plan from their AI already. */
export const pasteLink = () =>
  waitsForPlan()
    ? ''
    : '<button type="button" class="wayPaste" id="wayPaste">' + esc(tx('Paste my plan')) + '</button>'

/** The AI has the text: its answer is what comes next, here too when the sheet was closed or the page opened again. */
export const waitHtml = () =>
  '<div class="wayWait">' +
  (S.myDay ? '' : '<p>' + esc(tx('Copy the answer of your AI, then:')) + '</p>') +
  '<button type="button" class="p" id="wayPaste">' +
  '<span class="tlArt" aria-hidden="true">' +
  tileArt('bring') +
  '</span><b>' +
  esc(tx('Paste my plan')) +
  '</b></button><div><button type="button" id="wayBack">' +
  esc(tx('Back to my AI')) +
  '</button><button type="button" id="wayStop">' +
  esc(tx('Not now')) +
  '</button></div></div>'

/** The same as a bar over a day that has a plan already. */
export function syncWaitBar() {
  const old = document.getElementById('waitBar'),
    on =
      waitsForPlan() &&
      !S.myDay &&
      (S.screen === 'play' || S.screen === 'edit') &&
      !document.querySelector('#landing, #now .wayWait, .planSec .wayWait')
  if (!on) {
    if (old) goOut(old)
    return
  }
  if (old) return
  const bar = document.createElement('div')
  bar.id = 'waitBar'
  bar.innerHTML = waitHtml()
  document.body.append(bar)
  bindWait(bar)
  slideIn(bar, 1, 40, undefined, 'Y')
}
export function bindWait(root: HTMLElement) {
  root.querySelector<HTMLElement>('#wayPaste')!.onclick = () => void pastePlan()
  root.querySelector<HTMLElement>('#wayBack')!.onclick = () => openTalk()
  root.querySelector<HTMLElement>('#wayStop')!.onclick = () => {
    stopWaiting()
    render()
  }
}

export function bindWays(root: HTMLElement, self: () => void, ai: () => void = () => openTalk()) {
  if (root.querySelector('.wayWait')) return bindWait(root)
  root.querySelector<HTMLElement>('.way:not(#wayAi)')!.onclick = self
  root.querySelector<HTMLElement>('#wayAi')!.onclick = ai
  const p = root.querySelector<HTMLElement>('#wayPaste')
  if (p) p.onclick = () => void pastePlan()
}
