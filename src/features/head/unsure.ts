// The uncertain done-by time ("~16:02"): a tap (or the mouse over it) says between which times it may be and why, in one
// line, and shows the tasks it is about.
import { D, finish, title, unsure, unsureBy } from '../../core/plan'
import { hm } from '../../core/time'
import { tx } from '../settings/lang'
import { hideNote, showNote } from '../spine/rowfx'

let timer = 0

/** "between 15:42 and 16:22" */
export const rangeText = (at: number, off: number) =>
  tx('between {a} and {b}', { a: hm(at - off * 60_000), b: hm(at + off * 60_000) })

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
  const range = rangeText(finish().tasks, unsureBy())
  showNote(tx('Done {range}. It depends on: {list}.', { range, list }))
  mark(new Set(l.map(i => i.id)))
  clearTimeout(timer)
  if (!hold) timer = window.setTimeout(() => mark(new Set()), 3500)
}

/** `el` shows the time; it is a button only while it is uncertain. */
export function bindUnsure(el: HTMLElement) {
  const on = () => el.classList.contains('fuzzy') && el.getAttribute('role') === 'button'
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
