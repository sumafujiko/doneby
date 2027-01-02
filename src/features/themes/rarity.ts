// The colours of tasks: how big a deal one is (everyday, normal, bigger, the big one), and changing one with a tap.
import type { Item } from '../../core/types'
import { findModule, moduleIdOf } from '../../core/modules'
import { keepColour } from '../../core/colours'
import { paint } from '../../core/doneBy'
import { D, isViewingPast } from '../../core/plan'
import { RARITIES, nextPrio, rarityDef, tierOf, type RarityId } from '../../core/themes'
import { save, saveSet } from '../../core/store'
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
  '<div class="fg rleg" role="list">' +
  [...RARITIES]
    .reverse()
    .map(
      r =>
        '<div class="rli' +
        (r.id === now ? ' on' : '') +
        '" role="listitem"' +
        (r.id === now ? ' aria-current="true"' : '') +
        ' style="--tier:var(--tier-' +
        r.id +
        ')"><span class="rlp" aria-hidden="true">' +
        '<b></b>'.repeat(r.pips) +
        '</span><b>' +
        esc(tx(r.name)) +
        '</b><span class="rli-xp">+' +
        RARITY_XP[r.id] +
        ' XP</span></div>',
    )
    .join('') +
  '</div>'

/** What a colour means: "Important". */
export const prioSays = (id: RarityId) => tx(rarityDef(id).name)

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
        esc(tx('Done by is when the big one ends, with everything before it.')) +
        '</p>' +
        rarityLegend(leafRarity(it)),
    })
  if (it.prioGuess) {
    // the first tap says the guess is right; only the next one changes it
    setPrio(it, leafRarity(it))
    return showNote(
      tx('Settled: {name}', { name: tx(rarityDef(leafRarity(it)).name) }) +
        ' · ' +
        tx('tap again for the next colour'),
    )
  }
  setPrio(it, nextPrio(leafRarity(it)))
  showNote(prioSays(leafRarity(it)) + ' · ' + tx('tap again for the next colour'))
}

/** Somebody chose this colour: the next one of its kind starts with it, unless it is the big one. */
export function choose(it: Item, id: RarityId) {
  paint(D(), it, id)
  keepColour(it, id)
  saveSet()
}
export function setPrio(it: Item, id: RarityId) {
  choose(it, id)
  save()
  render()
}
