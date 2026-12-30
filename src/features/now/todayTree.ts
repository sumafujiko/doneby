// Play Focus: today's whole tree on one screen, only to look at. A swipe or scroll down from Focus brings it in (the
// gesture is in features/screens, with the one that goes sideways), and back again the same way.
import type { Item } from '../../core/types'
import { insideOf, topLevel } from '../../core/inside'
import { fitTree } from '../../core/fitTree'
import { D, cur, finish, isLeisure, project, title } from '../../core/plan'
import { S } from '../../core/state'
import { findModule, moduleIdOf } from '../../core/modules'
import { tierOf } from '../../core/themes'
import { hm } from '../../core/time'
import { autoSideId, sideForItem } from '../../core/timeline'
import { $, esc, q } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { slideIn } from '../../fx/slide'
import { syncBack } from '../backGesture'
import { addInside } from '../levels'
import { t, tx } from '../settings/lang'
import { byClock, placesOf } from '../spine/places'
import { showNote } from '../spine/rowfx'

let open = false,
  el: HTMLElement | null = null,
  peek: HTMLButtonElement | null = null

const inFocus = () => S.screen === 'play' && S.playTab === 'focus' && !S.preview && !S.drafting
const shown = () => topLevel(D().items).filter(i => i.status !== 'dropped' && !i.draft)
/** "Walk + Podcast": what is done during it goes into the same leaf. */
const withInside = (it: Item) => [it, ...insideOf(it, D().items)].map(title).join(' + ')
export const isTreeOpen = () => open
/** Where a swipe up or down goes from here (its name), or '': there is nothing that way. */
export const treeSwipeTo = () => (!inFocus() || !shown().length ? '' : tx(open ? 'Focus' : 'Today'))

/** `dir`: the side it comes in from: 1 from below, -1 from above. */
export function setTree(on: boolean, dir: -1 | 1) {
  if (on === open || (on && !treeSwipeTo())) return
  open = on
  paintTree()
  scrollTo(0, 0)
  for (const e of on ? [el] : [$('hero'), $('now')]) slideIn(e, dir, 40, 170, 'Y')
  syncBack()
}
addInside('play', { depth: () => (open ? 1 : 0), up: () => setTree(false, -1), name: () => tx('Focus') })

/** Called on every render: what belongs to Focus is there, and the tree is as it is now. */
export function paintTree() {
  if (!inFocus() || !shown().length) open = false
  document.body.classList.toggle('treeOpen', open)
  if (!peek) {
    peek = document.createElement('button')
    peek.type = 'button'
    peek.id = 'treePeek'
    peek.onclick = () => setTree(!open, open ? -1 : 1)
    const main = q('main')
    main.insertBefore(peek, main.querySelector('.foot'))
  }
  peek.hidden = !treeSwipeTo()
  const label = '<i aria-hidden="true"></i>' + esc(tx(open ? 'Focus' : 'Today'))
  if (peek.innerHTML !== label) peek.innerHTML = label
  peek.setAttribute('aria-label', open ? tx('Back to Focus') : tx('See today as a tree'))
  if (!open) {
    if (el) el.hidden = true
    return
  }
  if (!el) {
    el = document.createElement('section')
    el.id = 'todayTree'
    el.onclick = e => {
      if ((e.target as Element).closest('.ttLeaf')) showNote(tx('Only to look at. Change it in Edit.'))
    }
    q('main').prepend(el)
    addEventListener('resize', () => open && draw())
  }
  el.hidden = false
  el.setAttribute('aria-label', tx('Today'))
  draw()
}

function draw() {
  const p = project(),
    at = placesOf(shown(), p),
    items = byClock(shown(), at).filter(i => at[i.id]),
    c = cur(),
    now = Date.now(),
    // the same number as the big one; what comes after it stands under it
    end = finish(p).tasks,
    ix = items.findIndex(i => at[i.id].t0 >= end),
    fin = ix < 0 ? items.length : ix,
    sides = shown()
  // under it: the way back
  const top = el!.getBoundingClientRect().top + scrollY,
    room = innerHeight - top - 80,
    rows = items.map(i => ({ ...at[i.id], low: 26 })),
    f = fitTree(
      [...rows.slice(0, fin), { t0: end, t1: end, low: 28 }, ...rows.slice(fin)],
      end,
      Math.max(200, room),
    ),
    px = (n: number) => Math.round(n) + 'px'
  const leaves = items
    .map((it, i) => {
      const { top, h } = f.y[i < fin ? i : i + 1],
        free = isLeisure(it),
        done = it.status === 'done',
        isC = c?.id === it.id && !!D().startedAt,
        side = sideForItem(it, sides.indexOf(it), autoSideId(S.set.autoSide))
      return (
        '<li class="ttRow ' +
        side +
        (free ? ' free' : '') +
        (done ? ' done' : '') +
        (isC ? ' cur' : '') +
        (h < 44 ? ' slim' : '') +
        '" data-tier="' +
        tierOf(it, findModule(moduleIdOf(it))?.rarity) +
        '" style="top:' +
        px(top) +
        ';height:' +
        px(h) +
        '"><i class="ttNode" aria-hidden="true"></i><span class="ttLeaf"><b>' +
        (done ? '<i class="ttOk">' + PX_CHECK + '</i>' : it.ic ? esc(it.ic) + ' ' : '') +
        esc(withInside(it)) +
        '</b><time>' +
        (isC ? esc(t('nowRoot')) : (!done && !it.at && it.around ? '~' : '') + hm(at[it.id].t0)) +
        '</time></span></li>'
      )
    })
    .join('')
  const yNow = f.at(now),
    live = items.length > 0 && now > at[items[0].id].t0 && now < end
  const html =
    '<ol style="height:' +
    px(f.total) +
    '"><li class="ttTrunk" aria-hidden="true"></li>' +
    leaves +
    (live ? '<li class="ttNow" aria-hidden="true" style="top:' + px(yNow) + '"></li>' : '') +
    '<li class="ttEnd" style="top:' +
    px(f.y[fin].top) +
    '"><i aria-hidden="true"></i><b>done<span>/</span></b><time>' +
    hm(end) +
    '</time></li></ol>'
  if (el!.dataset.html === html) return
  el!.dataset.html = html
  el!.innerHTML = html
}
