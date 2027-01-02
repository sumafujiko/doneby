import { outOf } from '../../core/meal'
// Changing things right in the timeline: under the row that was tapped opens what was tapped, its time or its length,
// with big steps, or in My day the whole task. The steps go to whole hours and quarters, so 9:00 is never far away.
import { canGoIn, takeOut } from '../../core/bundle'
import { onApple } from '../../core/home'
import { hostOf, isInside, tickKid, topLevel } from '../../core/inside'
import { fieldsFor } from '../../core/modules'
import { D, decides, dur, isRep, project, title } from '../../core/plan'
import { MAX_REPS, repsDoneOf, roundsShown, stepRounds } from '../../core/reps'
import { setBegan, setDone, setLen, setStart } from '../../core/start'
import { S } from '../../core/state'
import { hm, hmin, parseClock, stepTime } from '../../core/time'
import type { Item } from '../../core/types'
import { esc } from '../../core/util'
import { clockAttrs } from '../clock'
import { wordsHTML } from '../details/signs'
import { bindInside, insideHTML } from '../spine/insideRows'
import { mountInside } from '../details/details'
import { bindFields, fieldsHTML } from '../fields'
import { change, momentOf, settle, wake, wakeMoment } from '../myday/state'
import { feel } from '../../fx/feel'
import { SETTLE, SPEED } from '../../fx/move'
import { render } from '../render'
import { bindMade, madeHTML } from '../myday/made'
import { tx } from '../settings/lang'
import { canMove, doneAfter, edit, endAfter, goInside, toCome } from './drag'

const MIN = 60_000
/** Waking up, and the done/ mark, among the tasks. */
export const UP = '@up',
  END = '@end'
export type Part = 'time' | 'len' | 'all' | 'more'
let open: { id: string; part: Part } | null = null
export const pickOpen = () => open
export const closePick = () => void (open = null)
export const togglePick = (id: string, part: Part) =>
  void (open = open?.id === id && (open.part === part || part === 'all') ? null : { id, part })

/** The time that is being changed closes by itself after a while. */
let shut = 0
/** One became three: the parts fly apart from where the whole one was. */
function burst(root: HTMLElement, id: string, was: number) {
  const box = root.querySelector<HTMLElement>('li[data-id="' + CSS.escape(id) + '"] .tlParts'),
    parts = box ? [...box.children] : [],
    w = box?.offsetWidth ?? 0
  if (S.RM || !w || parts.length === was) return
  parts.forEach((p, i) => {
    const old = Math.min(i, was - 1),
      from = (old * w) / was - (i * w) / parts.length
    p.animate(
      [
        { transformOrigin: '0 50%', transform: `translateX(${from}px) scaleX(${parts.length / was})` },
        { transformOrigin: '0 50%', transform: 'translateX(0) scale(0.94, 1.5)', offset: 0.55 },
        { transformOrigin: '0 50%', transform: 'none' },
      ],
      { duration: SPEED.long, easing: SETTLE },
    )
  })
}

const find = (id: string) => D().items.find(i => i.id === id)
const startOf = (id: string): number | undefined => {
  if (id === UP) return wake()?.at
  const it = find(id)
  return it && (it.status === 'done' ? (it.startAt ?? undefined) : (it.at ?? project().map[id]))
}
/** How long it is: for sets one of them. */
const lenOf = (it: Item) =>
  it.quick
    ? 0
    : it.status === 'done' && !isRep(it) && it.startAt && it.doneAt
      ? Math.max(1, Math.round((it.doneAt - it.startAt) / MIN))
      : it.m
const endOf = (it: Item) => {
  const at = startOf(it.id)
  return !at ? '' : hm(it.status === 'done' ? it.doneAt! : at + dur(it) * MIN)
}

const sgn = (attr: string, by: number, lab: string, off = false) =>
  '<button type="button" ' +
  attr +
  '="' +
  by +
  '" aria-label="' +
  esc(lab) +
  '"' +
  (off ? ' disabled' : '') +
  '>' +
  (by < 0 ? '−' : '+') +
  '</button>'
/** The time, small, where it stands: a quarter of an hour either way, or the clock itself. */
const timeSet = (id: string) => {
  const t = startOf(id)
  if (!t) return ''
  return (
    '<span class="tlSet" data-pick="' +
    esc(id) +
    '" role="group" aria-label="' +
    esc(tx('When: {name}', { name: id === UP ? tx('Woke up') : title(find(id)!) })) +
    '">' +
    sgn('data-step', -15, tx('{t} earlier', { t: hmin(15) })) +
    '<label class="tlClk"><input data-clk ' +
    clockAttrs() +
    ' value="' +
    hm(t) +
    '" aria-label="' +
    esc(tx('Starts at')) +
    '"><b aria-hidden="true">' +
    hm(t) +
    '</b></label>' +
    sgn('data-step', 15, tx('{t} later', { t: hmin(15) })) +
    '</span>'
  )
}
/** Stands in the place of the time while that is being changed. */
export const timeHere = (id: string) => (open?.id === id && open.part === 'time' ? timeSet(id) : '')

const lenStep = (it: Item) => (lenOf(it) > 60 ? 15 : 5)
/** "3 × 25 min", with − and + for both. */
const sizeRow = (it: Item) => {
  const n = roundsShown(it),
    by = lenStep(it),
    done = it.status === 'done'
  return (
    '<div class="tlTimes">' +
    (done || it.quick
      ? ''
      : '<div class="tlNum" role="group" aria-label="' +
        esc(tx('Rounds')) +
        '">' +
        sgn('data-rounds', -1, tx('One round fewer'), !canFewer(it)) +
        '<output><b>' +
        n +
        '</b></output>' +
        sgn('data-rounds', 1, tx('One round more'), n >= MAX_REPS) +
        '</div><i aria-hidden="true">×</i>') +
    '<div class="tlNum" role="group" aria-label="' +
    esc(tx('How long: {name}', { name: title(it) })) +
    '">' +
    sgn('data-len', -by, tx('{t} shorter', { t: hmin(by) }), !!it.quick) +
    '<output><b>' +
    (lenOf(it) || '–') +
    '</b> ' +
    esc(tx('min')) +
    '</output>' +
    sgn('data-len', by, tx('{t} longer', { t: hmin(by) })) +
    '</div></div>' +
    (endOf(it) ? '<small class="tlTill">' + esc(tx('until {t}', { t: endOf(it) })) + '</small>' : '')
  )
}
/** A − that does nothing is not offered. */
const canFewer = (it: Item) => roundsShown(it) > Math.max(1, repsDoneOf(it) + 1)
const chip = (attr: string, id: string, it: Item, on = false) =>
  '<button type="button" ' +
  attr +
  '="' +
  esc(id) +
  '"' +
  (on ? ' aria-pressed="true"' : '') +
  '>' +
  (it.ic ? '<span aria-hidden="true">' + esc(it.ic) + '</span> ' : '') +
  esc(title(it)) +
  '</button>'
const btn = (attr: string, words: string, cls = '') =>
  '<button type="button" ' + attr + (cls ? ' class="' + cls + '"' : '') + '>' + words + '</button>'

/** The whole task, in place: first what matters, the rest behind one button. */
function allHTML(it: Item, more: boolean) {
  const kid = isInside(it, D().items),
    done = it.status === 'done',
    hosts = more ? topLevel(D().items).filter(h => canGoIn(it, h, D().items)) : [],
    mates = topLevel(D().items).filter(i => i.status === it.status),
    at = mates.indexOf(it)
  return (
    (kid ? btn('data-do="out"', esc(tx('Do it at its own time')), 'tlWide') : sizeRow(it)) +
    madeHTML(it) +
    insideHTML(it) +
    wordsHTML(it) +
    '<div class="tlSmall">' +
    btn(
      'data-do="tick" aria-pressed="' + done + '"',
      esc(tx(done ? 'Done' : 'Mark done')),
      done ? 'on' : '',
    ) +
    btn('data-do="del"', esc(tx('Remove'))) +
    btn('data-do="more" aria-expanded="' + more + '"', esc(tx('More details')) + (more ? ' ▴' : ' ▾')) +
    '</div>' +
    (more
      ? (kid
          ? ''
          : '<div class="tlWhen"><span>' + esc(tx('Starts at')) + '</span>' + timeSet(it.id) + '</div>') +
        (kid || mates.length < 2
          ? ''
          : '<div class="fg tlDo">' +
            btn('data-do="-1"' + (at ? '' : ' disabled'), '↑ ' + esc(tx('Move earlier'))) +
            btn('data-do="1"' + (at < mates.length - 1 ? '' : ' disabled'), '↓ ' + esc(tx('Move later'))) +
            '</div>') +
        (hosts.length
          ? '<div class="lab">' +
            esc(tx('Do it during')) +
            '</div><div class="fg chips">' +
            hosts.map(h => chip('data-into', h.id, h)).join('') +
            '</div>'
          : '') +
        (fieldsFor(it).length ? '<div class="flds"></div>' : '') +
        (kid ? '' : '<div class="tlIn"></div>')
      : '')
  )
}
/** The done/ mark: after which task the day is done. */
function endHTML() {
  const l = toCome(),
    last = decides()
  return (
    '<div class="lab">' +
    esc(tx('Done after which task?')) +
    '</div><div class="fg chips">' +
    l.map(i => chip('data-end', i.id, i, i.id === last?.id)).join('') +
    '</div><p class="hint">' +
    esc(tx('What comes after it is free time.')) +
    '</p>'
  )
}
/** The row under the one that was tapped. */
export function pickHTML(id: string, style = ''): string {
  if (open?.id !== id) return ''
  const it = find(id),
    h =
      id === END
        ? endHTML()
        : open.part === 'time' || !it
          ? ''
          : open.part === 'len'
            ? sizeRow(it)
            : allHTML(it, open.part === 'more')
  return (
    h &&
    '<li class="tlPick" data-pick="' + esc(id) + '"' + (style && ' style="' + style + '"') + '>' + h + '</li>'
  )
}

/** Says when it was, or when it will be. Steps never take a thing over the now line; a time from the clock may. */
function setTime(id: string, at: number, clock = false) {
  const now = Date.now()
  if (id === UP)
    return change(d => {
      d.wokeAt = Math.min(at, now)
      delete d.wokeBy
    }, 'time' + id)
  const done = find(id)?.status === 'done',
    began = !!D().startedAt
  if (!clock || (began && !done))
    at = done ? Math.min(at, now - MIN) : Math.max(at, Math.ceil(now / MIN) * MIN + MIN)
  edit(d => {
    const it = d.items.find(i => i.id === id)
    if (!it) return
    if (began && done) return setBegan(d, it, at, now)
    setStart(d, it, at, now)
    if (S.myDay && it.at) settle(d, id, 'time' + id)
    else delete d.tapped
  }, 'time' + id)
}
export function bindPick(root: HTMLElement) {
  clearTimeout(shut)
  const li = root.querySelector<HTMLElement>('.tlPick, .tlSet')
  if (!li || !canMove()) return
  const id = li.dataset.pick!,
    it = find(id),
    now = Date.now(),
    all = <T extends HTMLElement>(s: string, fn: (b: T) => void) =>
      li.querySelectorAll<T>(s).forEach(b => (b.onclick = () => fn(b)))
  all('[data-step]', b => {
    const t = startOf(id)
    if (t) setTime(id, stepTime(t, +b.dataset.step!))
  })
  all('[data-len]', b => {
    if (!it) return
    const by = +b.dataset.len!,
      size = Math.abs(by),
      was = lenOf(it),
      to = by > 0 ? (Math.floor(was / size) + 1) * size : (Math.ceil(was / size) - 1) * size
    edit(d => setLen(d, it, Math.max(to, Math.min(was, 5)), now), 'len' + id)
  })
  all('[data-rounds]', b => {
    if (!it) return
    const was = roundsShown(it)
    feel('step')
    edit(d => {
      const x = d.items.find(i => i.id === id)
      if (x) stepRounds(x, +b.dataset.rounds! as 1 | -1)
    }, 'len' + id)
    burst(root, id, was)
  })
  all('[data-end]', b => {
    closePick()
    endAfter(b.dataset.end!)
  })
  bindInside(li)
  bindMade(li)
  li.querySelectorAll<HTMLElement>('[data-kn]').forEach(
    b =>
      (b.onclick = e => {
        e.stopPropagation()
        togglePick(b.dataset.kn!, 'all')
        edit(() => {}, 'open')
      }),
  )
  all('[data-into]', b => {
    closePick()
    goInside(id, b.dataset.into!)
  })
  all('[data-do]', b => {
    const w = b.dataset.do!
    if (!it) return
    if (w === 'more') {
      togglePick(id, open?.part === 'more' ? 'all' : 'more')
      if (open === null) open = { id, part: 'all' }
      return edit(() => {}, 'open')
    }
    if (w === 'del') {
      closePick()
      return change(d => (d.items = d.items.filter(i => i !== it && i.parent !== it.id)))
    }
    if (w === 'out')
      return change(d =>
        outOf(
          d,
          d.items.find(i => i.id === id)!,
        ),
      )
    if (w === 'tick')
      return change(d =>
        hostOf(it, d.items)
          ? tickKid(it, it.status !== 'done', now)
          : setDone(d.items, it, it.status !== 'done', now),
      )
    change(d => {
      const mates = topLevel(d.items).filter(i => i.status === it.status),
        other = mates[mates.indexOf(it) + +w]
      if (!other) return
      const a = d.items.indexOf(it),
        b2 = d.items.indexOf(other)
      ;[d.items[a], d.items[b2]] = [other, it]
      delete d.tapped
      // its place says when, no longer a time of its own
      for (const k of ['at', 'around', 'known'] as const) delete it[k]
    })
  })
  const flds = li.querySelector<HTMLElement>('.flds'),
    inn = li.querySelector<HTMLElement>('.tlIn')
  if (it && flds) {
    flds.innerHTML = fieldsHTML(it)
    bindFields(li, it)
  }
  if (it && inn) mountInside(inn, it)
  const inp = li.querySelector<HTMLInputElement>('[data-clk]')
  if (!inp) return
  // the small one closes again by itself, and as soon as something else is tapped
  if (li.matches('.tlSet')) {
    const close = () => {
      if (!li.isConnected) return
      if (li.contains(document.activeElement) && document.activeElement === inp) return wait()
      closePick()
      render()
    }
    const wait = () => {
      clearTimeout(shut)
      shut = window.setTimeout(close, 4000)
    }
    wait()
    inp.addEventListener('blur', wait)
    li.onkeydown = e => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      closePick()
      render()
    }
  }
  const take = () => {
    const v = parseClock(inp.value)
    if (v && v !== hm(startOf(id)!)) setTime(id, id === UP ? wakeMoment(v) : momentOf(v, id), true)
  }
  // an iPhone says every turn of its wheel: there it counts once the wheel is closed
  if (onApple() && inp.type === 'time') inp.onblur = take
  else inp.onchange = take
}
