// The colours of tasks: what they mean (main thing, important, must-do, optional), and changing one with a tap.
import type { Item } from '../../core/types'
import { findModule, moduleIdOf } from '../../core/modules'
import { isViewingPast } from '../../core/plan'
import { RARITIES, nextPrio, rarityDef, tierOf, type RarityId } from '../../core/themes'
import { save } from '../../core/store'
import { esc } from '../../core/util'
import { RARITY_XP } from '../../core/xp'
import { render } from '../render'
import { tx } from '../settings/lang'
import { togglePopover } from '../sheets/popover'
import { showNote } from '../spine/rowfx'

/** A task's colour. */
export const leafRarity = (it: Item): RarityId => tierOf(it, findModule(moduleIdOf(it))?.rarity)

/** The four colours with their meaning and XP; `now` marks the one a task has. */
export const rarityLegend = (now?: RarityId) =>
  '<div class="rleg" role="list">' +
  [...RARITIES]
    .reverse()
    .map(
      r =>
        '<div class="rli' +
        (r.id === now ? ' on' : '') +
        '" role="listitem"' +
        (r.id === now ? ' aria-current="true"' : '') +
        ' style="--tier:' +
        r.color +
        '"><span class="rlp" aria-hidden="true">' +
        '<b></b>'.repeat(r.pips) +
        '</span><b>' +
        esc(tx(r.name)) +
        '</b><span class="rli-xp">+' +
        RARITY_XP[r.id] +
        ' XP</span><small>' +
        esc(tx(r.hint)) +
        '</small></div>',
    )
    .join('') +
  '</div>'

/** What a colour is and does, in a few words: "Keystone: Important". */
export const prioSays = (id: RarityId) => tx(rarityDef(id).name) + ': ' + tx(rarityDef(id).hint)

/** One tap on a task's colour gives it the next one. On a finished task it only says what the colours mean. */
export function tapPrio(anchor: HTMLElement, it: Item) {
  if (isViewingPast()) return showNote(tx('This day is over. Its colours stay as they were.'))
  if (it.status === 'done')
    return void togglePopover(anchor, {
      id: 'rarity-' + it.id,
      label: tx('What the colours mean'),
      width: 340,
      html:
        '<p class="hint rlegT">' +
        esc(tx('Your done-by time is when the last task that isn’t grey ends.')) +
        '</p>' +
        rarityLegend(leafRarity(it)),
    })
  if (it.prioGuess) {
    // the first tap says the guess is right; only the next one changes it
    setPrio(it, leafRarity(it))
    return showNote(
      tx('Settled: {name}', { name: tx(rarityDef(leafRarity(it)).hint) }) +
        ' · ' +
        tx('tap again for the next colour'),
    )
  }
  setPrio(it, nextPrio(leafRarity(it)))
  showNote(prioSays(leafRarity(it)) + ' · ' + tx('tap again for the next colour'))
}

export function setPrio(it: Item, id: RarityId) {
  it.prio = id
  delete it.prioGuess
  save()
  render()
}
