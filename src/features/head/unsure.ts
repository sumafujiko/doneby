// The flickering done-by time: a tap (or the mouse over it) says why in one line, and shows the tasks it is about.
import { D, title, unsure } from '../../core/plan'
import { tx } from '../settings/lang'
import { hideNote, showNote } from '../spine/rowfx'

let timer = 0

function mark(ids: Set<string>) {
  document.querySelectorAll('.unsure').forEach(e => e.classList.remove('unsure'))
  if (!ids.size) return
  document.querySelectorAll<HTMLElement>('#list [data-id], #plo [data-id]').forEach(e => {
    if (ids.has(e.dataset.id!)) (e.querySelector('.it') ?? e).classList.add('unsure')
  })
  const nowId = D().items.find(i => i.status === 'todo' && !i.draft)?.id
  if (nowId && ids.has(nowId)) document.querySelector('#now .nowc')?.classList.add('unsure')
}

function say(hold: boolean) {
  const l = unsure()
  if (!l.length) return
  const list =
    l
      .slice(0, 2)
      .map(i => title(i))
      .join(', ') + (l.length > 2 ? ' +' + (l.length - 2) : '')
  showNote(tx('Fog ahead: nobody knows yet how long {list} will take.', { list }))
  mark(new Set(l.map(i => i.id)))
  clearTimeout(timer)
  if (!hold) timer = window.setTimeout(() => mark(new Set()), 3500)
}

/** `el` shows the time; it is a button only while it flickers. */
export function bindUnsure(el: HTMLElement) {
  const on = () => el.classList.contains('fuzzy')
  el.addEventListener('click', e => {
    if (!on()) return
    e.stopPropagation()
    say(false)
  })
  el.addEventListener('keydown', e => {
    if (!on() || (e.key !== 'Enter' && e.key !== ' ')) return
    e.preventDefault()
    e.stopPropagation()
    say(false)
  })
  el.addEventListener('pointerenter', e => {
    if (e.pointerType === 'mouse' && on()) say(true)
  })
  el.addEventListener('pointerleave', e => {
    if (e.pointerType !== 'mouse' || !on()) return
    hideNote()
    mark(new Set())
  })
}
