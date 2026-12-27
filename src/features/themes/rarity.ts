// What the rarity names mean (Routine, Steady, Keystone, Anchor): one short list, shown when the label on a leaf is
// tapped and in the Theme editor.
import type { Item } from '../../core/types'
import { findModule, moduleIdOf } from '../../core/modules'
import { RARITIES, rarityOf, type RarityId } from '../../core/themes'
import { esc } from '../../core/util'
import { RARITY_XP } from '../../core/xp'
import { tx } from '../settings/lang'
import { togglePopover } from '../sheets/popover'

/** A leaf's rarity: its own, else its activity's, else what its size gives. */
export const leafRarity = (it: Item): RarityId => rarityOf(it.w, findModule(moduleIdOf(it))?.rarity, it.rar)

/** The four names with their colour, meaning and XP; `now` marks the one a leaf has. */
export const rarityLegend = (now?: RarityId) =>
  '<div class="rleg" role="list">' +
  RARITIES.map(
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
  ).join('') +
  '</div>'

/** Tapping the label on a leaf says what it means. */
export function openRarityHelp(anchor: HTMLElement, it: Item) {
  togglePopover(anchor, {
    id: 'rarity-' + it.id,
    label: tx('What the colours mean'),
    width: 340,
    html:
      '<p class="hint rlegT">' +
      esc(tx('Bigger tasks get a rarer colour, and more XP when you finish them. It changes nothing else.')) +
      '</p>' +
      rarityLegend(leafRarity(it)) +
      '<p class="hint rlegT">' +
      esc(tx('It follows the task’s size. To choose one yourself: list, tap the task, rarity.')) +
      '</p>',
  })
}
