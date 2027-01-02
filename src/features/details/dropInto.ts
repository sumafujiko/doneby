// Dropping onto a task or between two: which of the two will happen is said and shown before letting go. Used by the
// tree and the list, for whole tasks and for what is dragged out of one.
import { feel } from '../../fx/feel'
import { canGoIn } from '../../core/bundle'
import { D, title } from '../../core/plan'
import { S } from '../../core/state'
import type { Item } from '../../core/types'
import { esc } from '../../core/util'
import { tx } from '../settings/lang'
import { lowEdge, suppressNextClick, trackPointerDrag, wasCancelled } from '../spine/dom'

/** How long to rest on a task before it opens up. Passing over it only moves the others apart. */
export const REST_MS = 300

/** The words by the finger: "during Walk", "moves here · 14:20". */
export function dropWords() {
  const el = document.createElement('div')
  el.className = 'dropSay'
  el.setAttribute('role', 'status')
  document.body.appendChild(el)
  let was = ''
  return {
    say(text: string, y: number, inside: boolean, x = innerWidth / 2) {
      const key = text + inside
      if (key !== was) {
        was = key
        el.innerHTML = '<i aria-hidden="true">' + (inside ? '+' : '↕') + '</i>' + esc(text)
        el.classList.toggle('in', inside)
        el.hidden = !text
      }
      const w = el.offsetWidth / 2 + 8
      el.style.left = Math.max(w, Math.min(innerWidth - w, x)) + 'px'
      el.style.top = Math.max(8, y) + 'px'
    },
    off: () => el.remove(),
  }
}

/** Rest on the middle of a task for a moment: it opens up, and letting go puts the dragged one inside. */
export function restOn(cls: string, may: (id: string) => boolean, tell: (id: string | null) => void) {
  let cand: HTMLElement | null = null,
    target: HTMLElement | null = null,
    timer = 0
  const clear = () => {
    clearTimeout(timer)
    cand = null
    if (!target) return
    target.classList.remove(cls)
    target = null
    tell(null)
  }
  const cardOf = (r: HTMLElement) => r.querySelector<HTMLElement>(':scope > .it') || r
  return {
    clear,
    get: () => target?.dataset.id,
    /** over the middle of one that could take it: the rows stay where they are, so that it can be met */
    near: () => !!cand,
    /** true while it goes inside: then nothing else may move */
    update(y: number, rows: HTMLElement[]) {
      if (target) {
        // open until it is clearly left: it is taller now, and must not flicker
        const r = target.getBoundingClientRect()
        if (target.isConnected && y > r.top + 4 && y < r.bottom - 2) return true
        clear()
      }
      const hit =
        rows.find(x => {
          if (!x.dataset.id || !may(x.dataset.id)) return false
          const b = cardOf(x).getBoundingClientRect()
          return y > b.top + b.height * 0.25 && y < b.bottom - b.height * 0.25
        }) || null
      if (hit === cand) return false
      clear()
      if (hit) {
        cand = hit
        timer = window.setTimeout(() => {
          target = hit
          hit.classList.add(cls)
          feel('saved')
          tell(hit.dataset.id!)
        }, REST_MS)
      }
      return false
    },
  }
}
export const insideWords = (id: string) => {
  const it = D().items.find(i => i.id === id)
  return it ? tx('during {name}', { name: title(it) }) : ''
}

/**
 * Drag something out of a task (hold it, or pull it with the mouse). `drop` hears where it was let go: in another task,
 * or before one (null: at the end). Dropped on its own task, or with Esc, nothing changes.
 */
export function dragOut(
  btn: HTMLElement,
  o: {
    host: string
    label: string
    /** a task can stand on its own; a person or a place can only be taken off */
    alone: boolean
    /** the task it is, when it is one */
    id?: string
    drop: (at: { into?: string; before?: string | null; off?: boolean }) => void
    /** from somewhere else (the shelf): the list it goes to, and what it may go inside of */
    list?: () => HTMLElement | null
    may?: (host: Item) => boolean
  },
) {
  btn.style.touchAction = 'pan-y'
  btn.addEventListener('contextmenu', e => S.dragging && e.preventDefault())
  btn.addEventListener('pointerdown', e => {
    if (S.dragging || (e.pointerType === 'mouse' && e.button !== 0)) return
    e.stopPropagation()
    const mouse = e.pointerType === 'mouse'
    const stop = trackPointerDrag(
      ev => {
        if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 7) return
        off()
        if (mouse) go(ev)
      },
      () => off(),
    )
    const t = mouse ? 0 : window.setTimeout(() => (off(), go(e)), 320)
    const off = () => {
      clearTimeout(t)
      stop()
    }
  })
  const go = (e0: PointerEvent) => {
    const list = o.list ? o.list() : btn.closest<HTMLElement>('#list, #plo')
    if (!list) return
    const tree = list.id === 'list',
      sel = tree ? ':scope > .row[data-id]:not(.done)' : ':scope > li[data-id]:not(.dn)',
      rows = () => [...list.querySelectorAll<HTMLElement>(sel)],
      // let go where it came from, nothing changes: on its own task, or on the shelf
      host = o.list
        ? btn.closest<HTMLElement>('#shelf')
        : list.querySelector<HTMLElement>('[data-id="' + CSS.escape(o.host) + '"]'),
      chip = document.createElement('div'),
      line = document.createElement('div'),
      words = dropWords()
    S.dragging = true
    feel('hold')
    chip.className = 'dragChip'
    chip.textContent = o.label
    line.className = 'dropLine'
    line.hidden = true
    document.body.append(chip, line)
    document.body.classList.add('dragging-now')
    btn.classList.add('lifted')
    const block = (ev: Event) => ev.preventDefault()
    document.addEventListener('touchmove', block, { passive: false })
    let before: string | null | undefined,
      y = e0.clientY,
      x = e0.clientX,
      raf = 0
    const it = D().items.find(i => i.id === o.id),
      rest = restOn(
        tree ? 'dropInside' : 'lsDropIn',
        id => {
          const h = D().items.find(i => i.id === id)
          if (o.may) return !!h && o.may(h)
          return id !== o.host && !!h && (it ? canGoIn(it, h, D().items) : h.status === 'todo' && !h.draft)
        },
        () => place(),
      )
    const place = () => {
      chip.style.left = x + 'px'
      chip.style.top = y + 'px'
      const all = rows(),
        inside = rest.update(y, all),
        hb = host?.getBoundingClientRect(),
        home = !inside && !!hb && y > hb.top && y < hb.bottom
      before = undefined
      line.hidden = true
      if (inside) return words.say(insideWords(rest.get()!), y - 58, true, x)
      if (home) return words.say(tx('stays where it is'), y - 58, false, x)
      if (!o.alone) return words.say(tx('taken off'), y - 58, false, x)
      const next = all.find(r => {
        const b = r.getBoundingClientRect()
        return y < b.top + b.height / 2
      })
      before = next?.dataset.id ?? null
      const lb = list.getBoundingClientRect(),
        ly = next
          ? next.getBoundingClientRect().top - 3
          : (all.at(-1)?.getBoundingClientRect().bottom ?? lb.bottom) + 3
      Object.assign(line.style, { left: lb.left + 'px', width: lb.width + 'px', top: ly + 'px' })
      line.hidden = false
      words.say(tx(o.list ? 'goes here' : 'a task of its own, here'), y - 58, false, x)
    }
    const edge = () => {
      const by = y < 150 ? -8 : y > lowEdge() - 60 ? 8 : 0
      if (by) {
        scrollBy(0, by)
        place()
      }
      raf = requestAnimationFrame(edge)
    }
    raf = requestAnimationFrame(edge)
    const end = (keep: boolean) => {
      const into = rest.get()
      cancelAnimationFrame(raf)
      rest.clear()
      detach()
      document.removeEventListener('touchmove', block)
      document.removeEventListener('keydown', key, true)
      suppressNextClick()
      chip.remove()
      line.remove()
      words.off()
      btn.classList.remove('lifted')
      document.body.classList.remove('dragging-now')
      S.dragging = false
      if (!keep) return
      const hb = host?.getBoundingClientRect()
      if (into) o.drop({ into })
      else if (hb && y > hb.top && y < hb.bottom) return
      else if (!o.alone) o.drop({ off: true })
      else o.drop({ before: before ?? null })
    }
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return
      ev.preventDefault()
      ev.stopImmediatePropagation()
      end(false)
    }
    document.addEventListener('keydown', key, true)
    const detach = trackPointerDrag(
      ev => {
        x = ev.clientX
        y = ev.clientY
        place()
      },
      ev => end(!wasCancelled(ev)),
    )
    place()
  }
}
