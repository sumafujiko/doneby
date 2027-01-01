// "How long was Reading?": asked once when a task whose time counts is ticked without its clock. The tick is there
// already; no answer is fine too. The answer is kept as what the person said (Item.reported), apart from measured time.
// Also in a task's sheet: that answer, and whether its time counts at all.
import {
  asksLength,
  effortKey,
  effortOf,
  lengthChoices,
  setEffort,
  tookOf,
  type Effort,
} from '../../core/effort'
import { tellLength } from '../../core/honest'
import { LIVE_DATE, isRep, liveDay, title, viewDate } from '../../core/plan'
import { totalMinutes } from '../../core/reps'
import { S } from '../../core/state'
import { asLive, save, saveSet, syncEdit } from '../../core/store'
import { hmin } from '../../core/time'
import { typeOf } from '../../core/taskType'
import type { Item } from '../../core/types'
import { esc } from '../../core/util'
import { keepClear } from '../../fx/place'
import { render } from '../render'
import { tx } from '../settings/lang'

/** A small square clock: this time was really measured. */
const PX_CLOCK =
  '<svg viewBox="0 0 7 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
  '<path d="M2 0h3v1H2zM1 1h1v1H1zM5 1h1v1H5zM0 2h1v3H0zM6 2h1v3H6zM1 5h1v1H1zM5 5h1v1H5zM2 6h3v1H2zM3 2h1v2h1v1H3z"/></svg>'

/** Keep what was said on today itself, wherever the person is by now. 0: they don't know. */
function say(id: string, min: number) {
  asLive(() => {
    const it = liveDay().items.find(i => i.id === id)
    if (!it || it.status !== 'done') return
    tellLength(liveDay().items, it, min)
    save()
  })
  syncEdit()
  S.rowCache.clear()
}
export const needsAsking = (it: Item) => !S.preview && viewDate() === LIVE_DATE && asksLength(LIVE_DATE, it)

let timer = 0
export function askLength(it: Item, undo: () => void) {
  document.getElementById('snipToast')?.remove()
  clearTimeout(timer)
  const el = document.createElement('div')
  el.id = 'snipToast'
  el.className = 'snipToast overAsk askLen'
  el.setAttribute('role', 'group')
  el.setAttribute('aria-label', tx('How long was {name}?', { name: title(it) }))
  el.innerHTML =
    '<span>' +
    esc(tx('How long was {name}?', { name: title(it) })) +
    '</span><div class="oaB">' +
    lengthChoices(isRep(it) ? totalMinutes(it, 0) : it.m)
      .map(n => '<button type="button" data-said="' + n + '">' + esc(hmin(n)) + '</button>')
      .join('') +
    '</div><div class="oaB"><button type="button" class="oaU" data-said="0">' +
    esc(tx('I don’t know')) +
    '</button><button type="button" class="oaU" id="doneUndo">' +
    esc(tx('Undo')) +
    '</button></div>'
  document.body.appendChild(el)
  keepClear(el)
  const close = () => {
    clearTimeout(timer)
    el.remove()
  }
  timer = window.setTimeout(close, 20000)
  el.querySelectorAll<HTMLButtonElement>('[data-said]').forEach(b => {
    b.onclick = () => {
      close()
      say(it.id, Number(b.dataset.said))
      render()
    }
  })
  el.querySelector<HTMLButtonElement>('#doneUndo')!.onclick = () => {
    close()
    asLive(undo)
  }
}

/** On a finished leaf: its time when there is one, else only that it was ticked. */
export function tookHTML(it: Item, date = viewDate()) {
  const t = tookOf(date, it)
  if (t.how === 'tick') return '<i class="took tk0" title="' + esc(tookWords(it, date)) + '">✓</i>'
  return (
    '<i class="took ' +
    (t.how === 'timed' ? 'tkT' : 'tkS') +
    (t.how === 'guess' ? ' tkG' : '') +
    '" title="' +
    esc(tookWords(it, date)) +
    '">' +
    (t.how === 'timed' ? PX_CLOCK : t.how === 'guess' ? '~' : '') +
    hmin(t.min) +
    '</i>'
  )
}
const HOW = {
  timed: 'timed: {t}',
  said: 'you said {t}',
  worked: '{t}, worked out from what you said',
  guess: 'about {t}: a guess',
} as const
export const tookWords = (it: Item, date = viewDate()) => {
  const t = tookOf(date, it)
  return t.how === 'tick'
    ? tx(it.known ? 'how long it took isn’t known' : 'ticked, not timed')
    : tx(HOW[t.how], { t: hmin(t.min) })
}

/** In a task's sheet: how long it was, when nobody measured it, and what counts for this activity. */
export function effortHTML(it: Item) {
  if (typeOf(it) === 'counter' || it.parent || it.kind === 'fill') return ''
  const v = effortOf(it),
    asks = it.status === 'done' && viewDate() === LIVE_DATE && tookOf(LIVE_DATE, it).how !== 'timed',
    chip = (attr: string, on: boolean, text: string) =>
      '<button type="button" ' + attr + ' aria-pressed="' + on + '">' + esc(text) + '</button>'
  return (
    '<div class="effort">' +
    (asks
      ? '<div class="lab">' +
        esc(tx('How long was it?')) +
        '</div><div class="fg chips">' +
        lengthChoices(isRep(it) ? totalMinutes(it, 0) : it.m)
          .concat(it.reported ? [it.reported] : [])
          .filter((n, i, l) => l.indexOf(n) === i)
          .sort((a, b) => a - b)
          .map(n => chip('data-said="' + n + '"', it.reported === n, hmin(n)))
          .join('') +
        chip('data-said="0"', it.reported === 0, tx('I don’t know')) +
        '</div>'
      : '') +
    '<div class="lab">' +
    esc(tx('What counts for {name}?', { name: title(it) })) +
    '</div><div class="fg chips">' +
    chip('data-effort="timed"', v === 'timed', tx('The time')) +
    chip('data-effort="done"', v === 'done', tx('A tick is enough')) +
    '</div></div>'
  )
}
export function bindEffort(root: HTMLElement, it: Item, redraw: () => void) {
  root.querySelectorAll<HTMLButtonElement>('.effort button').forEach(b => {
    b.onclick = () => {
      if (b.dataset.said) say(it.id, Number(b.dataset.said))
      else {
        setEffort(effortKey(it), b.dataset.effort as Effort)
        saveSet()
      }
      S.pendingRender = true
      redraw()
    }
  })
}
