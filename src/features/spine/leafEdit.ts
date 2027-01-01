// Edit mode, right on a leaf: click its start time or its length to type a new one (or scroll to step it),
// and the tag chip under its icon to pick a saved tag for that activity or save a new one.
import type { Item } from '../../core/types'
import { isBookActivity, searchBooks, type BookHit } from '../../core/books'
import { clockInput, clockValue } from '../clock'
import { fieldsFor, moduleIdOf } from '../../core/modules'
import { D, dayAnchor, title, viewDate } from '../../core/plan'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { cleanUrl, quickTagsFor, tagKey, tagOf } from '../../core/tags'
import { putTag } from '../../core/useTags'
import { atDate, hm, pad } from '../../core/time'
import { esc } from '../../core/util'
import { render } from '../render'
import { tx } from '../settings/lang'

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
  /** save even when the main value is unchanged (the tag's link may have changed) */
  always?: boolean
  /** extra element shown under the field (the tag list) */
  below?: (inp: HTMLInputElement, done: (v: string | null) => void) => HTMLElement | null
}

/** Swap `label` for a same-scale input in place. Enter or leaving it saves; Esc cancels; the wheel steps it. */
function inlineField(label: HTMLElement, o: FieldOpts) {
  if (label.parentElement?.querySelector('.lfIn')) return
  const wrap = document.createElement('span')
  wrap.className = 'lfEd'
  const inp = document.createElement('input')
  if (o.type === 'time') clockInput(inp)
  else inp.type = o.type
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
  const done = (raw: string | null) => {
    if (closed) return
    closed = true
    // a time that can't be read leaves the old one
    const v = raw !== null && o.type === 'time' ? clockValue(inp) : raw
    wrap.remove()
    label.hidden = false
    if (v !== null && (o.always || v !== o.value)) {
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
          const [h, m] = (clockValue(inp) || '00:00').split(':').map(Number)
          const t = (((h * 60 + m + dir * st) % 1440) + 1440) % 1440
          inp.value = pad(Math.floor(t / 60)) + ':' + pad(t % 60)
        }
      },
      { passive: false },
    )
  }
  // leaving the field saves, unless focus moved to something inside it (the tag's link field)
  wrap.addEventListener('focusout', () =>
    setTimeout(() => {
      if (!wrap.contains(document.activeElement)) done(inp.value)
    }, 120),
  )
  label.hidden = true
  label.after(wrap)
  inp.focus()
  if (inp.type !== 'time') inp.select()
}

function editTime(label: HTMLElement, it: Item, start: number | undefined) {
  inlineField(label, {
    type: 'time',
    value: start ? hm(start) : '',
    label: tx('Start time of {name}', { name: title(it) }),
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
    label: tx(it.reps ? 'Minutes per round of {name}' : 'Minutes of {name}', { name: title(it) }),
    step: 5,
    commit: v => {
      const m = Math.round(+v)
      if (m >= 1 && m <= 720) it.m = m
    },
  })
}

function editTag(chip: HTMLElement, it: Item) {
  const key = tagKey(it, title(it))
  const modId = moduleIdOf(it)
  const saved = quickTagsFor(S.set.tags && S.set.tags[key], key.startsWith('t:') ? modId : key)
  const now = tagOf(S.set.tags, it)
  const hasBookField = fieldsFor(it).some(f => f.key === 'book')
  const isBook = isBookActivity(modId, title(it), hasBookField)
  let url: HTMLInputElement | null = null
  let picked: string | undefined
  let pickedBook = false
  let bookAbort: AbortController | null = null
  let bookTimer = 0
  inlineField(chip, {
    type: 'text',
    value: now?.t || '',
    label: tx('Tag of {name}', { name: title(it) }),
    always: true,
    commit: v => {
      bookAbort?.abort()
      clearTimeout(bookTimer)
      const t = v.trim().slice(0, 60)
      if (!t) {
        delete it.tag
        delete it.tagUrl
        delete it.tagId
        return
      }
      // a picked saved tag brings its own link; else the link field (or the link it already had)
      const u = picked !== undefined ? cleanUrl(picked) : cleanUrl(url?.value)
      putTag(it, { t, u })
      if (pickedBook && hasBookField) {
        it.values = { ...(it.values || {}), book: t }
      }
    },
    below: (inp, done) => {
      const box = document.createElement('span')
      box.className = 'tagPick'
      const opts = saved.filter(x => x.t !== now?.t).slice(0, 8)
      box.innerHTML =
        '<input class="tpUrl" type="url" placeholder="' +
        tx('link (optional) · https://…') +
        '" aria-label="' +
        tx('Tag link') +
        '" value="' +
        esc(now?.u || '') +
        '">' +
        (isBook ? '<span class="tpBooks" id="tpBooks" hidden></span>' : '') +
        (opts.length
          ? opts
              .map(
                (x, i) =>
                  '<button type="button" data-i="' +
                  i +
                  '">' +
                  esc(x.t) +
                  (x.u ? ' <i>↗</i>' : '') +
                  '</button>',
              )
              .join('')
          : '<span class="tpHint">' + tx('type a tag · enter to save') + '</span>') +
        (it.tag ? '<button type="button" class="tpX" data-x="1">' + tx('✕ remove tag') + '</button>' : '')
      url = box.querySelector<HTMLInputElement>('.tpUrl')
      url!.addEventListener('keydown', e => {
        e.stopPropagation()
        if (e.key === 'Enter') {
          e.preventDefault()
          done(inp.value)
        } else if (e.key === 'Escape') done(null)
      })
      // keep focus where it is while picking from the list
      box.querySelectorAll<HTMLButtonElement>('button').forEach(b => {
        b.addEventListener('pointerdown', e => e.preventDefault())
        b.onclick = () => {
          if (b.dataset.x) return done('')
          const x = opts[+b.dataset.i!]
          picked = x.u || ''
          done(x.t)
        }
      })

      if (isBook) {
        const booksBox = box.querySelector<HTMLElement>('.tpBooks')!
        const renderHits = (hits: BookHit[]) => {
          if (!hits.length) {
            booksBox.innerHTML =
              '<span class="tpHint">' + esc(tx('No books found — press Enter to save as typed.')) + '</span>'
            return
          }
          booksBox.innerHTML =
            '<span class="tpSec">' +
            esc(tx('Books · pick once')) +
            '</span>' +
            hits
              .map(
                (h, idx) =>
                  '<button type="button" class="tpBook" data-bi="' +
                  idx +
                  '"><b>' +
                  esc(h.title) +
                  '</b>' +
                  (h.author || h.year
                    ? '<small>' + esc([h.author, h.year].filter(Boolean).join(' · ')) + '</small>'
                    : '') +
                  ' <i>↗</i></button>',
              )
              .join('')
          booksBox.querySelectorAll<HTMLButtonElement>('.tpBook').forEach(b => {
            b.addEventListener('pointerdown', e => e.preventDefault())
            b.onclick = () => {
              const hit = hits[+b.dataset.bi!]
              if (!hit) return
              picked = hit.url
              pickedBook = true
              done(hit.title)
            }
          })
        }
        inp.addEventListener('input', () => {
          clearTimeout(bookTimer)
          bookAbort?.abort()
          const q = inp.value.trim()
          if (q.length < 2) {
            booksBox.hidden = true
            booksBox.innerHTML = ''
            return
          }
          booksBox.hidden = false
          booksBox.innerHTML = '<span class="tpHint">' + esc(tx('Searching books…')) + '</span>'
          bookTimer = window.setTimeout(async () => {
            bookAbort = new AbortController()
            try {
              const hits = await searchBooks(q, bookAbort.signal)
              if (box.isConnected) renderHits(hits)
            } catch (err) {
              if ((err as { name?: string })?.name === 'AbortError') return
              if (box.isConnected)
                booksBox.innerHTML =
                  '<span class="tpHint">' +
                  esc(tx('Book search offline — press Enter to save as typed.')) +
                  '</span>'
            }
          }, 320)
        })
      }

      inp.placeholder = isBook ? tx('Search a book title or type a tag…') : tx('book, place, person…')
      return box
    },
  })
}

/** Wire the time, length and tag on an edit-mode leaf. */
export function bindLeafEdits(r: HTMLElement, it: Item, start: number | undefined) {
  const on = (sel: string, fn: (el: HTMLElement) => void) => {
    const el = r.querySelector<HTMLElement>(sel)
    if (!el) return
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
