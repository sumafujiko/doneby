// A tile: a button that shows what it is. A picture, its name, a few words, and at the end what it does: an arrow opens
// something, a switch says On or Off. The same everywhere; how they look is in tile.css.
import { esc } from '../../core/util'
import { tileArt, type TileArt } from '../../fx/tileArt'
import { infoIcon } from '../infoTip'
import { tx } from '../settings/lang'

const face = (art: string, name: string, what = '') =>
  '<span class="tlArt" aria-hidden="true">' +
  art +
  '</span><span class="tlTx"><b>' +
  esc(name) +
  '</b>' +
  (what ? '<small>' + esc(what) + '</small>' : '') +
  '</span>'

/** Opens a place or does something. `cls` 'p' is the main one; */
export const tile = (
  id: string,
  art: TileArt | { html: string },
  name: string,
  what = '',
  cls = '',
  attrs = '',
) =>
  '<button type="button" class="tlBtn ' +
  cls +
  '"' +
  (id ? ' id="' + id + '"' : '') +
  attrs +
  '>' +
  face(typeof art === 'string' ? tileArt(art) : art.html, name, what) +
  '<span class="tlGo" aria-hidden="true">›</span></button>'

/** Tile with its explanation tucked behind a small ⓘ icon (hover & tap) instead of visible prose. */
export const tileInfo = (
  id: string,
  art: TileArt | { html: string },
  name: string,
  tip: string,
  cls = '',
  attrs = '',
) =>
  '<button type="button" class="tlBtn ' +
  (tip ? 'hasInfo ' : '') +
  cls +
  '"' +
  (id ? ' id="' + id + '"' : '') +
  attrs +
  '>' +
  face(typeof art === 'string' ? tileArt(art) : art.html, name) +
  infoIcon(tip) +
  '<span class="tlGo" aria-hidden="true">›</span></button>'

/** On or off. The handler only flips aria-pressed; the words follow. */
export const toggleTile = (id: string, art: TileArt, on: boolean, name: string, what = '') =>
  '<button type="button" class="tlBtn tlSw" id="' +
  id +
  '" aria-pressed="' +
  on +
  '">' +
  face(tileArt(art), name, what) +
  '<span class="tlOn" aria-hidden="true" data-on="' +
  esc(tx('On')) +
  '" data-off="' +
  esc(tx('Off')) +
  '"><i></i></span></button>'

/** Toggle tile with its explanation hidden behind ⓘ. */
export const toggleTileInfo = (id: string, art: TileArt, on: boolean, name: string, tip: string) =>
  '<button type="button" class="tlBtn tlSw' +
  (tip ? ' hasInfo' : '') +
  '" id="' +
  id +
  '" aria-pressed="' +
  on +
  '">' +
  face(tileArt(art), name) +
  infoIcon(tip) +
  '<span class="tlOn" aria-hidden="true" data-on="' +
  esc(tx('On')) +
  '" data-off="' +
  esc(tx('Off')) +
  '"><i></i></span></button>'

/** Pick one of a few: each choice with its picture over its name. */
export const pickTiles = <T extends string | number>(
  id: string,
  choices: readonly [value: T, name: string, art: TileArt | { html: string }][],
  on: T,
  attr = 'v',
  label = '',
) =>
  '<div class="picks"' +
  (label ? ' role="group" aria-label="' + esc(label) + '"' : '') +
  (id ? ' id="' + id + '"' : '') +
  ' style="--n:' +
  choices.length +
  '">' +
  choices
    .map(
      ([v, name, art]) =>
        '<button type="button" data-' +
        attr +
        '="' +
        v +
        '" aria-pressed="' +
        (v === on) +
        '"><span class="tlArt" aria-hidden="true">' +
        (typeof art === 'string' ? tileArt(art) : art.html) +
        '</span><b>' +
        esc(name) +
        '</b></button>',
    )
    .join('') +
  '</div>'

/** Minutes as a picture: a bar as long as they last. */
export const minutesArt = (m: number) => ({
  html: '<i class="tlMin" style="--m:' + m + '"></i>',
})
/** Task size as a picture: a pixel leaf box scaled to small / medium / big / extra big. */
export const sizeArt = (w: 'minor' | 'mid' | 'major' | 'xl' | 'small' | 'medium' | 'big' | 'anchor') => {
  const k =
    w === 'small' ? 'minor' : w === 'medium' ? 'mid' : w === 'big' ? 'major' : w === 'anchor' ? 'xl' : w
  return { html: '<i class="tlSize tlSize-' + k + '"></i>' }
}
/** Priority colour as a crisp square swatch. */
export const prioArt = (tier: string) => ({
  html: '<i class="tlSwatch" data-tier="' + esc(tier) + '"></i>',
})
/** A letter as a picture. */
export const letterArt = (s: string) => ({ html: '<i class="tlLetter">' + esc(s) + '</i>' })

/** Say what happened on the button itself, without losing its shape. */
export function buttonSays(btn: HTMLElement, html: string) {
  const name = btn.querySelector('.tlTx b')
  if (!name) return void (btn.innerHTML = html)
  name.innerHTML = html
  btn.querySelector('.tlTx small')?.remove()
}
