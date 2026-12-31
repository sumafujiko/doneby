// The two ways to make a plan, side by side and the same size: do it yourself, or tell an AI. Shown on the first visit,
// on every empty day and in Play when nothing is planned, always with the same words.
import { esc } from '../../core/util'
import { tileArt, type TileArt } from '../../fx/tileArt'
import { tx } from '../settings/lang'
import { pastePlan, readClip } from './io'
import { openTalk } from './talk'

const way = (id: string, art: TileArt, name: string, small: string) =>
  '<button type="button" class="way" id="' +
  id +
  '"><span class="tlArt" aria-hidden="true">' +
  tileArt(art) +
  '</span><b>' +
  esc(name) +
  '</b><small>' +
  esc(small) +
  '</small></button>'

/**
 * `self` is the id of the first button: what opens next to it is anchored there. `aiFirst`: planning another day, where
 * the AI is the first and biggest choice and the shelf below is for doing it by hand.
 */
export const waysHtml = (self = 'emptyAdd', aiFirst = false) => {
  const mine = way(self, 'pencil', tx('Plan it myself'), tx('Add what you want to do, one thing at a time.')),
    ai = way(
      'wayAi',
      'spark',
      tx('Plan with AI'),
      tx('Tell ChatGPT, Claude or Gemini about your day. It makes the plan.'),
    )
  return (
    '<div class="ways' + (aiFirst ? ' aiFirst' : '') + '">' + (aiFirst ? ai + mine : mine + ai) + '</div>'
  )
}

/** For someone who comes back from their AI with a plan. */
export const pasteLink = () =>
  '<button type="button" class="wayPaste" id="wayPaste">' + esc(tx('Paste my plan')) + '</button>'

export function bindWays(root: HTMLElement, self: () => void, ai: () => void = () => openTalk()) {
  root.querySelector<HTMLElement>('.way:not(#wayAi)')!.onclick = self
  root.querySelector<HTMLElement>('#wayAi')!.onclick = ai
  const p = root.querySelector<HTMLElement>('#wayPaste')
  if (p) p.onclick = () => void pastePlan(readClip())
}
