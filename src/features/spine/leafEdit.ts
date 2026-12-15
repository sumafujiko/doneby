// Edit mode, right on a leaf: click its start time or its length to type a new one (or scroll to step it),
// and the tag chip under its icon to pick a saved tag for that activity or save a new one.
import type { Item } from '../../core/types'
import { D, dayAnchor, title, viewDate } from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { rememberTag, tagKey } from '../../core/tags'
import { atDate, hm, pad } from '../../core/time'
import { esc } from '../../core/util'
import { render } from '../render'

const commitLeaf = () => {
  save()
  S.rowCache.clear()
  render()
}

interface FieldOpts {
  type: 'time' | 'number' | 'text'
  value: string
  label: string
  /** wheel / arrow step: minutes for time, units for number */
  step?: number
  commit: (v: string) => void
  /** extra element shown under the field (the tag list) */
  below?: (inp: HTMLInputElement, done: (v: string | null) => void) => HTMLElement | null
}

/** Swap `label` for a same-scale input in place. Enter or leaving it saves; Esc cancels; the wheel steps it. */
function inlineField(label: HTMLElement, o: FieldOpts) {
  if (label.parentElement?.querySelector('.lfIn')) return
  const wrap = document.createElement('span')
  wrap.className = 'lfEd'
  const inp = document.createElement('input')
  inp.type = o.type
  inp.className = 'lfIn lfIn-' + o.type
  inp.value = o.value
  inp.setAttribute('aria-label', o.label)
  if (o.type === 'number') {
    inp.min = '1'
    inp.max = '720'
    inp.inputMode = 'numeric'
  }
  wrap.appendChild(inp)
  let closed = false
  const done = (v: string | null) => {
    if (closed) return
    closed = true
    wrap.remove()
    label.hidden = false
    if (v !== null && v !== o.value) {
      o.commit(v)
      commitLeaf()
    }
  }
  const extra = o.below?.(inp, done)
  if (extra) wrap.appendChild(extra)
  const stop = (e: Event) => e.stopPropagation()
  for (const ev of ['pointerdown', 'pointerup', 'click', 'dblclick'] as const) wrap.addEventListener(ev, stop)
  inp.addEventListener('keydown', e => {
    e.stopPropagation()
    if (e.key === 'Enter') {
      e.preventDefault()
      done(inp.value)
    } else if (e.key === 'Escape') done(null)
  })
  if (o.step) {
    const st = o.step
    inp.addEventListener(
      'wheel',
      e => {
        e.preventDefault()
        const dir = e.deltaY < 0 ? 1 : -1
        if (o.type === 'number') inp.value = String(Math.max(1, Math.min(720, (+inp.value || 0) + dir * st)))
        else if (o.type === 'time') {
          const [h, m] = (inp.value || '00:00').split(':').map(Number)
          const t = (((h * 60 + m + dir * st) % 1440) + 1440) % 1440
          inp.value = pad(Math.floor(t / 60)) + ':' + pad(t % 60)
        }
      },
      { passive: false },
    )
  }
  inp.addEventListener('blur', () => setTimeout(() => done(inp.value), 120))
  label.hidden = true
  label.after(wrap)
  inp.focus()
  if (o.type !== 'time') inp.select()
}

function editTime(label: HTMLElement, it: Item, start: number | undefined) {
  inlineField(label, {
    type: 'time',
    value: start ? hm(start) : '',
    label: 'Start time for ' + title(it),
    step: 5,
    commit: v => {
      if (!v) return void delete it.at
      let at = atDate(v, viewDate())
      // before the day's start by more than an hour means after midnight (00:30 at night)
      if (at < dayAnchor(D()) - 36e5) at += 864e5
      it.at = at
    },
  })
}

function editLength(label: HTMLElement, it: Item) {
  inlineField(label, {
    type: 'number',
    value: String(it.m),
    label: (it.reps ? 'Minutes per rep for ' : 'Minutes for ') + title(it),
    step: 5,
    commit: v => {
      const m = Math.round(+v)
      if (m >= 1 && m <= 720) it.m = m
    },
  })
}

function editTag(chip: HTMLElement, it: Item) {
  const key = tagKey(it, title(it))
  const saved = (S.set.tags && S.set.tags[key]) || []
  inlineField(chip, {
    type: 'text',
    value: it.tag || '',
    label: 'Tag for ' + title(it),
    commit: v => {
      const t = v.trim().slice(0, 60)
      if (!t) return void delete it.tag
      it.tag = t
      S.set.tags = { ...(S.set.tags || {}), [key]: rememberTag(saved, t) }
      saveSet()
    },
    below: (inp, done) => {
      const ul = document.createElement('span')
      ul.className = 'tagPick'
      const opts = saved.filter(x => x !== it.tag).slice(0, 8)
      ul.innerHTML =
        (opts.length
          ? opts.map(x => '<button type="button" data-t="' + esc(x) + '">' + esc(x) + '</button>').join('')
          : '<span class="tpHint">type a tag · enter to save</span>') +
        (it.tag ? '<button type="button" class="tpX" data-t="">✕ remove tag</button>' : '')
      // keep focus in the input while picking, so blur doesn't save the half-typed text first
      ul.addEventListener('pointerdown', e => e.preventDefault())
      ul.querySelectorAll<HTMLButtonElement>('button').forEach(b => (b.onclick = () => done(b.dataset.t!)))
      inp.placeholder = 'book, place, person…'
      return ul
    },
  })
}

/** Wire the time, length and tag on an edit-mode leaf. */
export function bindLeafEdits(r: HTMLElement, it: Item, start: number | undefined) {
  const on = (sel: string, fn: (el: HTMLElement) => void) => {
    const el = r.querySelector<HTMLElement>(sel)
    if (!el) return
    el.onpointerdown = e => e.stopPropagation()
    el.onclick = e => {
      e.stopPropagation()
      fn(el)
    }
    el.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        e.stopPropagation()
        fn(el)
      }
    }
  }
  on('.tm .tmT', el => editTime(el, it, start))
  on('.tm .lnD', el => editLength(el, it))
  on('button.ttag', el => editTag(el, it))
}
