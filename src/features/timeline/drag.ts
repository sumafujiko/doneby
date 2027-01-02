// Hold a row of the timeline and drag it: between two others it moves there, resting on one it goes inside. What is
// inside a task comes out the same way, and so does the done/ mark. In Hours and 24h a planned task gets the time it is
// dropped at. What will happen is said before letting go. What it does to the day: core/start.ts and core/bundle.ts.
import { canGoIn, putInto, statusIn } from '../../core/bundle'
import { kindOf } from '../../core/filter'
import { cookInto, isMeal } from '../../core/meal'
import { isInside, topLevel } from '../../core/inside'
import { markAfter } from '../../core/doneBy'
import { isOptional } from '../../core/kind'
import {
  D,
  decides,
  finishIf,
  isPlay,
  isViewingPast,
  project,
  startWith,
  title,
  validPin,
} from '../../core/plan'
import { place, tidyStart, type Spot } from '../../core/start'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { hm } from '../../core/time'
import type { Day, Item } from '../../core/types'
import { feel } from '../../fx/feel'
import { SETTLE, SPEED } from '../../fx/move'
import { chimeBond } from '../../fx/sound'
import { saidUndo } from '../details/details'
import { dropWords, insideWords, restOn } from '../details/dropInto'
import { bindHold } from '../list/list'
import { change } from '../myday/state'
import { render } from '../render'
import { tx } from '../settings/lang'
import { suppressNextClick } from '../spine/dom'
import { planPane, planSeen } from '../spine/pane'
import { redrawTimeline, timeAtY } from './live'

/** Can the timeline on show be changed? In My day and in Edit, on a day that isn't over. */
export const canMove = () => S.myDay || (!isPlay() && !isViewingPast())
/** Until the day has begun the times of what is over follow from the order; after that they were measured. */
const loose = () => !D().startedAt

/** Changes the day on show: with a step back in My day, in the draft of Edit as everything there. */
export function edit(fn: (d: Day) => void, key = '') {
  if (S.myDay) return change(fn, key)
  const d = D()
  fn(d)
  if (loose()) tidyStart(d, Date.now())
  S.rowCache.clear()
  save()
  render()
}
/** The tasks still to come, in the order of the clock. */
export const toCome = (): Item[] => {
  const at = project().map
  return topLevel(D().items)
    .filter(i => i.status === 'todo' && !i.draft)
    .sort((a, b) => (at[a.id] ?? Infinity) - (at[b.id] ?? Infinity))
}
/** When the day is done if it ends after this task. */
export const doneAfter = (id: string) => {
  const d = structuredClone(D())
  markAfter(
    d,
    id,
    toCome().map(i => i.id),
  )
  return finishIf(d.items).by
}
export const endAfter = (id: string) => {
  const order = toCome().map(i => i.id)
  edit(d => markAfter(d, id, order))
}
/** It is in: the row closes around it, and its tag clicks into place. */
function snapIn(id: string) {
  const li = document.querySelector<HTMLElement>('#tline > li[data-id="' + CSS.escape(id) + '"]')
  if (!li || S.RM) return
  li.animate([{ scale: '1.03' }, { scale: '.985', offset: 0.5 }, { scale: '1' }], {
    duration: SPEED.long,
    easing: SETTLE,
  })
  ;[...li.querySelectorAll<HTMLElement>('.tlInC, .kid')]
    .at(-1)
    ?.animate([{ scale: '1.5', opacity: 0.2 }, { scale: '.9', opacity: 1, offset: 0.6 }, { scale: '1' }], {
      duration: SPEED.long,
      easing: SETTLE,
    })
}
/** Into another task, with the words for Undo where there is no step back. */
export function goInside(id: string, hostId: string) {
  const it = D().items.find(i => i.id === id),
    host = D().items.find(i => i.id === hostId)
  if (!it || !host) return
  chimeBond()
  // cooking is the first part of the meal
  const cook = kindOf(it) === 'cooking' && isMeal(host)
  if (S.myDay || cook) {
    edit(d => {
      if (cook) cookInto(d, it, host)
      else putInto(d, id, hostId)
    })
    return snapIn(hostId)
  }
  const undo = putInto(D(), id, hostId)
  edit(() => {})
  snapIn(hostId)
  if (undo)
    saidUndo(tx('{what} is inside {name}', { what: title(it), name: title(host) }), now => {
      undo(now)
      chimeBond(true)
    })
}

export function bindDrag(ol: HTMLElement) {
  if (!canMove()) return
  const find = (id?: string) => D().items.find(i => i.id === id)
  ol.querySelectorAll<HTMLElement>('li:is(.tlItem, .stRow)[data-id]').forEach(li => {
    const it = find(li.dataset.id)
    if (!it || it.draft) return
    bindHold(li, (y, el) => lift(ol, y, el, it))
    // what is inside is held by itself
    const hold = li.onpointerdown!
    li.onpointerdown = e => {
      if (!(e.target as Element).closest('.kid, input, .tlInC')) hold.call(li, e)
    }
  })
  ol.querySelectorAll<HTMLElement>('.kid').forEach(k => {
    const it = find(k.querySelector<HTMLElement>('[data-kn]')?.dataset.kn)
    if (!it) return
    bindHold(k, (y, el) => lift(ol, y, el, it))
  })
  const mark = ol.querySelector<HTMLElement>('.tlCap.done')
  if (mark && !ol.classList.contains('toScale')) bindHold(mark, (y, el) => lift(ol, y, el, null))
}

/** `it`: the task, or null for the done/ mark. Esc, a second finger or a call changes nothing. */
function lift(ol: HTMLElement, y0: number, el: HTMLElement, it: Item | null) {
  if (!el.isConnected || S.dragging) return
  const scaled = ol.classList.contains('toScale'),
    kid = !!it && isInside(it, D().items),
    home = kid ? el.closest<HTMLElement>('li') : null,
    began = el.getBoundingClientRect(),
    grab = y0 - began.top,
    slot = document.createElement('li'),
    words = dropWords(),
    now = Date.now(),
    // a planned row in Hours and 24h: the clock says where it goes; what is over can only go into something
    clock = scaled && !kid && it?.status === 'todo',
    still = scaled && !kid && it?.status !== 'todo'
  S.dragging = true
  ol.classList.add('moving')
  document.body.classList.add('dragging-now')
  slot.className = 'lsSlot tlSlot'
  slot.style.height = (kid ? 44 : began.height) + 'px'
  let up = el
  if (kid) {
    up = document.createElement('div')
    up.className = 'dragChip'
    up.textContent = (it!.ic ? it!.ic + ' ' : '') + title(it!)
    up.style.left = began.left + began.width / 2 + 'px'
    document.body.append(up)
    el.classList.add('lifted')
  } else {
    if (!scaled) el.before(slot)
    el.classList.add('lsLift')
    Object.assign(el.style, { left: began.left + 'px', width: began.width + 'px', top: began.top + 'px' })
  }
  const taskRows = () =>
      [...ol.querySelectorAll<HTMLElement>(':scope > li:is(.tlItem, .stRow)[data-id]:not(.tlUp)')].filter(
        x => x !== el,
      ),
    isOpen = (x: Element) => x.classList.contains('open'),
    /** Everything it can be dropped between. */
    marks = () =>
      it
        ? [
            ...ol.querySelectorAll<HTMLElement>(
              ':scope > :is(li:is(.tlItem, .stRow)[data-id]:not(.tlUp), .tlNow, .tlGap.now, .tlCap.done)',
            ),
          ].filter(x => x !== el)
        : taskRows().filter(isOpen)
  const spot = (): Spot => {
    const all = [...ol.children].filter(x => x !== el),
      at = all.indexOf(slot),
      nowAt = all.findIndex(x => x.matches('.tlNow, .tlGap.now')),
      markAt = all.findIndex(x => x.matches('.tlCap.done')),
      prev = all.slice(0, at).filter(x => x.matches(':is(.tlItem, .stRow)[data-id]:not(.tlUp)')),
      next = all.slice(at + 1).filter(x => x.matches(':is(.tlItem, .stRow)[data-id]')),
      done =
        nowAt >= 0
          ? at < nowAt
          : next[0] && !isOpen(next[0])
            ? true
            : prev.at(-1) && isOpen(prev.at(-1)!)
              ? false
              : it!.status === 'done',
      before = next[0] && isOpen(next[0]) !== done ? next[0] : null
    return {
      side: done ? 'done' : 'next',
      before: (before as HTMLElement | null)?.dataset.id ?? null,
      ...(!done && markAt >= 0 ? { under: at > markAt, mark: decides()?.id } : {}),
    }
  }
  /** The last thing above the mark. */
  const above = () => {
    const all = [...ol.children].filter(x => x !== el)
    return all
      .slice(0, all.indexOf(slot))
      .filter((x): x is HTMLElement => x.matches('.tlItem.open[data-id]'))
      .at(-1)?.dataset.id
  }
  const first = kid || scaled ? '' : JSON.stringify(it ? spot() : above())
  let to: Spot | null = null,
    at = 0,
    after: string | undefined,
    said = '',
    y = y0,
    raf = 0
  /** What letting go here does, in words. */
  const say = () => {
    const b = up.getBoundingClientRect(),
      into = rest.get(),
      host = into && D().items.find(i => i.id === into)
    let text = said
    if (host && it) {
      const s = statusIn(it, host)
      text = insideWords(into) + (s === it.status ? '' : ' · ' + tx(s === 'done' ? 'done' : 'still to do'))
    }
    words.say(text, b.top - 34, !!host, b.left + b.width / 2)
  }
  const rest = restOn(
    'lsDropIn',
    id =>
      !!it &&
      canGoIn(
        it,
        D().items.find(i => i.id === id),
        D().items,
      ),
    () => {
      slot.classList.toggle('off', !!rest.get())
      say()
    },
  )
  /** When it would be, put down there. */
  const timeIn = (s: Spot) => {
    const d = structuredClone(D())
    place(d, it!.id, s, now)
    if (loose()) tidyStart(d, now)
    const x = d.items.find(i => i.id === it!.id)!
    return x.status === 'done' ? x.startAt : startWith(d.items, x.id)
  }
  const tell = () => {
    if (!it) {
      after = above()
      for (const x of taskRows()) x.classList.toggle('holds', x.dataset.id === after)
      said = after
        ? tx('done by') +
          ' ' +
          doneAfter(after) +
          ' · ' +
          tx('after {task}', { task: title(D().items.find(i => i.id === after)!) })
        : ''
      if (JSON.stringify(after) === first) said = tx('stays where it is')
      return
    }
    to = slot.isConnected ? spot() : null
    if (!to || JSON.stringify(to) === first) {
      to = null
      said = tx('stays where it is')
      return
    }
    const t = timeIn(to),
      when = t ? ' · ' + hm(t) : '',
      done = to.side === 'done'
    said =
      (done !== (it.status === 'done')
        ? tx(done ? 'done' : 'still to do')
        : to.under && !isOptional(it, D().blocks)
          ? tx('free time')
          : tx('moves here')) + when
  }
  const put = () => {
    up.style.top = y - (kid ? 0 : grab) + 'px'
    const rows = taskRows()
    if (it && (rest.update(y, rows) || rest.near())) return say()
    if (still) {
      said = tx('stays where it is')
      return say()
    }
    if (clock) {
      const t = timeAtY(y - grab)
      at = Math.max(Math.ceil(now / 3e5) * 3e5, Math.round(t / 9e5) * 9e5)
      if (y === y0) at = 0
      said = at ? tx('moves here') + ' · ' + hm(at) : tx('stays where it is')
      return say()
    }
    const hb = home?.getBoundingClientRect(),
      all = marks(),
      under = all.find(x => {
        const r = x.getBoundingClientRect()
        return y < r.top + r.height / 2
      })
    if ((hb && y > hb.top && y < hb.bottom) || (kid && scaled)) {
      // back where it came from
      slot.remove()
      tell()
      return say()
    }
    let before: Element | null = under ?? all.at(-1)?.nextElementSibling ?? null
    // under way, nothing is ticked by dragging it up here: that is what Play is for
    if (it && it.status === 'todo' && !loose()) {
      const open = rows.find(isOpen)
      if (under && !isOpen(under) && open && under.compareDocumentPosition(open) & 4) before = open
    }
    // the day can't be done before anything is
    if (!it && before === rows.find(isOpen)) before = before!.nextElementSibling
    if (before === slot || (slot.isConnected && slot.nextElementSibling === before)) return say()
    if (before === el) before = el.nextElementSibling
    const pos = new Map(rows.map(x => [x, x.getBoundingClientRect().top]))
    ol.insertBefore(slot, before)
    feel('step')
    tell()
    say()
    if (!S.RM)
      for (const x of rows) {
        const dy = pos.get(x)! - x.getBoundingClientRect().top
        if (Math.abs(dy) > 1)
          x.animate([{ translate: '0 ' + dy + 'px' }, { translate: '0 0' }], {
            duration: 150,
            easing: 'ease-out',
          })
      }
  }
  const edge = () => {
    const pane = planPane(),
      seen = planSeen(),
      by = y < seen.top + 30 ? -6 : y > seen.bottom - 34 ? 6 : 0
    if (by) {
      if (pane) pane.scrollTop += by
      else scrollBy(0, by)
      put()
    }
    raf = requestAnimationFrame(edge)
  }
  const mv = (ev: PointerEvent) => {
      y = ev.clientY
      if (kid) up.style.left = ev.clientX + 'px'
      put()
    },
    block = (ev: Event) => ev.preventDefault(),
    second = (ev: TouchEvent) => ev.touches.length > 1 && end(false),
    drop = () => end(true),
    lost = () => end(false),
    key = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return
      ev.preventDefault()
      ev.stopImmediatePropagation()
      end(false)
    }
  const end = (keep: boolean) => {
    const into = keep ? rest.get() : undefined
    rest.clear()
    words.off()
    cancelAnimationFrame(raf)
    document.removeEventListener('pointermove', mv)
    document.removeEventListener('pointerup', drop)
    document.removeEventListener('pointercancel', lost)
    document.removeEventListener('touchmove', block)
    document.removeEventListener('touchstart', second)
    document.removeEventListener('keydown', key, true)
    suppressNextClick()
    document.body.classList.remove('dragging-now')
    ol.classList.remove('moving')
    if (kid) up.remove()
    S.dragging = false
    // drawn anew in any case, from where it was let go to where it belongs
    redrawTimeline()
    if (keep && into && it) return goInside(it.id, into)
    if (keep && !it && after && said !== tx('stays where it is')) return endAfter(after)
    if (keep && it && clock && at) return pin(it, at)
    if (keep && it && to) {
      const s = to
      feel('saved')
      return edit(d => place(d, it.id, s, now))
    }
    render()
  }
  document.addEventListener('pointermove', mv)
  document.addEventListener('pointerup', drop)
  document.addEventListener('pointercancel', lost)
  document.addEventListener('touchmove', block, { passive: false })
  document.addEventListener('touchstart', second)
  document.addEventListener('keydown', key, true)
  raf = requestAnimationFrame(edge)
  said = tx('stays where it is')
  say()
}

/** A planned task at a clock time, not inside the time of another one. */
function pin(it: Item, want: number) {
  const at = project().map,
    open = toCome().filter(i => i !== it),
    i = open.findIndex(x => at[x.id] >= want),
    order = open.map(x => x.id)
  order.splice(i < 0 ? order.length : i, 0, it.id)
  const t = validPin(it.id, want, order)
  feel('saved')
  edit(d => {
    it.at = t
    delete d.tapped
    delete it.around
    const rest = d.items.filter(x => x !== it),
      k = i < 0 ? rest.length : rest.indexOf(open[i])
    rest.splice(k, 0, it)
    d.items = rest
  })
}
