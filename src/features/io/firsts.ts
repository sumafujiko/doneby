// How the day starts, tapped together before the AI plans the rest: a small timeline of waking up and the first things
// (core/start.ts). A tap puts one on the day at once; its time, its tick, its place and × are right on its row.
import { kindOf } from '../../core/filter'
import type { FirstThing } from '../../core/handover'
import { wokeGuess } from '../../core/honest'
import { D, LIVE_DATE, mkAll, project, title, viewDate } from '../../core/plan'
import { reorder, setDone, setStart, tidyStart } from '../../core/start'
import { S } from '../../core/state'
import { asLive, save, syncEdit } from '../../core/store'
import { atDate, hm, minOfDay, parseClock, today } from '../../core/time'
import { wokeToday } from '../../core/today'
import { usualWake, withUsual } from '../../core/usual'
import { esc } from '../../core/util'
import type { Day, Item } from '../../core/types'
import { PX_CHECK } from '../../fx/icons'
import { feel } from '../../fx/feel'
import { slideIn } from '../../fx/slide'
import { clockAttrs } from '../clock'
import { tx } from '../settings/lang'
import { GRIP } from '../spine/row'

/** Not for a plan without a date: that one has no morning. */
export const wantsFirsts = () => !S.drafting
const onToday = () => viewDate() === LIVE_DATE
/** Has the day on screen come, so that something on it can be done? */
const isNow = () => onToday() && LIVE_DATE === today()
/** Change the day itself, also from Edit: a day that hasn't begun has nothing to review. */
const onDay = (fn: (d: Day) => void) => {
  const change = () => {
    fn(D())
    if (isNow()) tidyStart(D(), Date.now())
    save()
  }
  if (onToday()) {
    asLive(change)
    syncEdit()
  } else change()
  S.pendingRender = true
  S.rowCache.clear()
}
const entries = () => D().items.filter(i => !i.draft && i.status !== 'dropped' && !i.parent)
const UP = '@up'
const canWake = () => isNow() && S.set.wake !== false
/** In the morning you have just woken up; later it was most likely at the usual time. */
const wakeGuess = () => {
  const now = Date.now(),
    u = usualWake(LIVE_DATE)
  if (minOfDay(now) < 720) return now
  const at = atDate('00:00', LIVE_DATE) + (u?.enough ? u.min : 420) * 60_000
  return at < now ? at : now
}

const rowHTML = (o: {
  id: string
  ic: string
  name: string
  time: string
  /** nobody set it: worked out, or only planned */
  soft: boolean
  done?: boolean
  grip: boolean
}) =>
  '<li data-st="' +
  esc(o.id) +
  '"' +
  (o.done || o.id === UP ? ' class="dn"' : '') +
  '><label class="fsT' +
  (o.soft ? ' soft' : '') +
  '"><input data-time ' +
  clockAttrs() +
  ' value="' +
  o.time +
  '" aria-label="' +
  esc(tx('When: {name}', { name: o.name })) +
  '"><b aria-hidden="true">' +
  (o.time || '–:–') +
  '</b></label><span class="fsN">' +
  (o.ic ? '<span aria-hidden="true">' + esc(o.ic) + '</span> ' : '') +
  esc(o.name) +
  '</span>' +
  (o.done === undefined
    ? ''
    : '<button type="button" class="fsD" data-done aria-pressed="' +
      o.done +
      '" aria-label="' +
      esc(tx('{name}: done', { name: o.name })) +
      '"><span>' +
      PX_CHECK +
      '</span></button>') +
  (o.grip
    ? '<button type="button" class="fsG" data-grip aria-label="' +
      esc(tx('Move {name} (drag, or use the arrow keys)', { name: o.name })) +
      '">' +
      GRIP +
      '</button>'
    : '') +
  '<button type="button" class="fsX" data-off aria-label="' +
  esc(tx('Remove {name}', { name: o.name })) +
  '">×</button></li>'

export function firstsHTML(list: FirstThing[]) {
  const d = D(),
    on = entries(),
    p = on.length ? project() : null,
    up = canWake() ? d.wokeAt : undefined,
    rows =
      (up
        ? rowHTML({ id: UP, ic: '☀️', name: tx('Woke up'), time: hm(up), soft: wokeGuess(d), grip: false })
        : '') +
      on
        .map(it => {
          const done = it.status === 'done',
            at = done ? it.startAt : (it.at ?? p?.map[it.id])
          return rowHTML({
            id: it.id,
            ic: it.ic || '',
            name: title(it),
            time: at ? hm(at) : '',
            soft: done ? it.known?.s?.[0] !== 'told' : !it.at,
            ...(isNow() ? { done } : {}),
            grip: on.length > 1,
          })
        })
        .join(''),
    chip = (id: string, ic: string, name: string) =>
      '<button type="button" data-first="' +
      esc(id) +
      '">+ ' +
      (ic ? '<span aria-hidden="true">' + esc(ic) + '</span> ' : '') +
      esc(name) +
      '</button>',
    chips =
      (canWake() && !up ? chip(UP, '☀️', tx('Woke up')) : '') +
      list
        .filter(f => !on.some(i => kindOf(i) === f.id))
        .map(f => chip(f.id, f.tpl.ic || '', tx(f.name)))
        .join('')
  return (
    '<p class="tkQ" id="tkF">' +
    esc(tx('How does the day start?')) +
    '</p>' +
    (rows ? '<ol class="fsL" aria-labelledby="tkF">' + rows + '</ol>' : '') +
    (chips ? '<div class="fg chips" role="group" aria-labelledby="tkF">' + chips + '</div>' : '')
  )
}

/** Is anything on it: waking up, or a first thing? */
export const hasStart = () => !!entries().length || !!(canWake() && D().wokeAt)

export function bindFirsts(root: HTMLElement, list: FirstThing[], redraw: () => void) {
  const $$ = <T extends HTMLElement>(s: string) => [...root.querySelectorAll<T>(s)],
    row = (id: string) => document.querySelector<HTMLElement>('#tkFirst [data-st="' + CSS.escape(id) + '"]'),
    /** Where the rows were, so that they slide to their new places. */
    drawMoved = (id: string, focus = '') => {
      const was = new Map($$('[data-st]').map(r => [r.dataset.st!, r.getBoundingClientRect().top]))
      redraw()
      document.querySelectorAll<HTMLElement>('#tkFirst [data-st]').forEach(r => {
        const y = was.get(r.dataset.st!)
        if (y === undefined) return slideIn(r, -1, 10, undefined, 'Y')
        const dy = y - r.getBoundingClientRect().top
        if (dy && !S.RM)
          r.animate([{ translate: '0 ' + dy + 'px' }, { translate: '0 0' }], {
            duration: 200,
            easing: 'ease-out',
          })
      })
      if (focus) row(id)?.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true })
    },
    find = (d: Day, id: string) => d.items.find(i => i.id === id)
  for (const b of $$<HTMLButtonElement>('[data-first]'))
    b.onclick = () => {
      const f = list.find(x => x.id === b.dataset.first)
      let id = UP
      onDay(d => {
        if (!f) {
          const at = wakeGuess()
          wokeToday(d, at)
          d.wokeBy = ['guess', at]
          return
        }
        const add = mkAll(withUsual(f.tpl), new Set(d.items.map(i => i.id)), d.date)
        id = add[0].id
        d.items.push(...add)
      })
      feel('step')
      drawMoved(id, matchMedia('(pointer: coarse)').matches ? '' : '[data-time]')
    }
  for (const li of $$('[data-st]')) {
    const id = li.dataset.st!,
      time = li.querySelector<HTMLInputElement>('[data-time]')!,
      tick = li.querySelector<HTMLButtonElement>('[data-done]'),
      grip = li.querySelector<HTMLButtonElement>('[data-grip]')
    time.onchange = () => {
      const v = parseClock(time.value)
      if (!v) {
        time.value = time.defaultValue
        return
      }
      onDay(d => {
        const at = atDate(v, d.date)
        // nobody woke up in the future: that was last night
        if (id === UP) {
          wokeToday(d, at > Date.now() + 60_000 ? at - 864e5 : at)
          return void delete d.wokeBy
        }
        const it = find(d, id)
        if (it) setStart(d, it, at, isNow() ? Date.now() : 0)
      })
      drawMoved(id, '[data-time]')
    }
    if (tick)
      tick.onclick = () => {
        onDay(d => {
          const it = find(d, id)
          if (it) setDone(it, it.status !== 'done')
        })
        feel('step')
        drawMoved(id, '[data-done]')
      }
    li.querySelector<HTMLButtonElement>('[data-off]')!.onclick = () => {
      onDay(d => {
        if (id === UP) {
          delete d.wokeAt
          delete d.wokeBy
        } else d.items = d.items.filter(i => i.id !== id && i.parent !== id)
      })
      drawMoved('')
    }
    if (!grip) continue
    const moveTo = (place: number) => {
      onDay(d => {
        // its place among the rows, as its place on the day
        const others = entries().filter(i => i.id !== id),
          next = others[place] as Item | undefined,
          rest = d.items.filter(i => i.id !== id)
        reorder(d, id, next ? rest.indexOf(next) : rest.length)
      })
      drawMoved(id, '[data-grip]')
    }
    grip.onkeydown = e => {
      const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]
      if (!by) return
      e.preventDefault()
      const at = entries().findIndex(i => i.id === id) + by
      if (at >= 0 && at < entries().length) moveTo(at)
    }
    grip.onpointerdown = e => {
      if (e.button) return
      const rows = $$('[data-st]').filter(r => r.dataset.st !== UP),
        from = rows.indexOf(li),
        h = li.offsetHeight
      let to = from
      grip.setPointerCapture(e.pointerId)
      li.classList.add('up')
      feel('hold')
      grip.onpointermove = ev => {
        const dy = Math.max(-from * h, Math.min((rows.length - 1 - from) * h, ev.clientY - e.clientY))
        li.style.translate = '0 ' + dy + 'px'
        const next = from + Math.round(dy / h)
        if (next === to) return
        to = next
        feel('step')
        rows.forEach((r, i) => {
          if (r === li) return
          const by = i > from && i <= to ? -h : i < from && i >= to ? h : 0
          r.style.translate = by ? '0 ' + by + 'px' : ''
        })
      }
      const end = (keep: boolean) => {
        grip.onpointermove = grip.onpointerup = grip.onpointercancel = null
        li.classList.remove('up')
        if (keep && to !== from) return moveTo(to)
        for (const r of rows) r.style.translate = ''
      }
      grip.onpointerup = () => end(true)
      grip.onpointercancel = () => end(false)
    }
  }
}
