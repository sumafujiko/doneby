// Changing things right in the timeline: under the row that was tapped opens what was tapped, its time or its length,
// with big steps, or in My day the whole task. The steps go to whole hours and quarters, so 9:00 is never far away.
import { canGoIn, takeOut } from '../../core/bundle'
import { onApple } from '../../core/home'
import { hostOf, isInside, tickKid, topLevel } from '../../core/inside'
import { fieldsFor } from '../../core/modules'
import { D, decides, dur, isRep, project, title } from '../../core/plan'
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

const find = (id: string) => D().items.find(i => i.id === id)
const startOf = (id: string): number | undefined => {
  if (id === UP) return wake()?.at
  const it = find(id)
  return it && (it.status === 'done' ? (it.startAt ?? undefined) : (it.at ?? project().map[id]))
}
/** How long it is: for sets one of them. */
const lenOf = (it: Item) =>
  it.status === 'done' && !isRep(it) && it.startAt && it.doneAt
    ? Math.max(1, Math.round((it.doneAt - it.startAt) / MIN))
    : it.m
const endOf = (it: Item) => {
  const at = startOf(it.id)
  return !at ? '' : hm(it.status === 'done' ? it.doneAt! : at + dur(it) * MIN)
}

const say = (by: number) => (Math.abs(by) % 60 ? String(Math.abs(by)) : tx('{n} h', { n: Math.abs(by) / 60 }))
const stepBtn = (attr: string, by: number, lab: string) =>
  '<button type="button" ' +
  attr +
  '="' +
  by +
  '" aria-label="' +
  esc(lab) +
  '">' +
  (by < 0 ? '−' : '+') +
  esc(say(by)) +
  '</button>'
const row = (lab: string, steps: number[], mid: string, btn: (by: number) => string) =>
  '<div class="tlSteps" role="group" aria-label="' +
  esc(lab) +
  '">' +
  steps.slice(0, 2).map(btn).join('') +
  mid +
  steps.slice(2).map(btn).join('') +
  '</div>'
const timeRow = (id: string) => {
  const t = startOf(id)
  if (!t) return ''
  return row(
    tx('When: {name}', { name: id === UP ? tx('Woke up') : title(find(id)!) }),
    [-60, -15, 15, 60],
    '<label class="tlClk"><input data-clk ' +
      clockAttrs() +
      ' value="' +
      hm(t) +
      '" aria-label="' +
      esc(tx('Starts at')) +
      '"><b aria-hidden="true">' +
      hm(t) +
      '</b></label>',
    by => stepBtn('data-step', by, tx(by < 0 ? '{t} earlier' : '{t} later', { t: hmin(Math.abs(by)) })),
  )
}
const lenRow = (it: Item) =>
  row(
    tx('How long: {name}', { name: title(it) }),
    lenOf(it) > 90 ? [-60, -15, 15, 60] : [-15, -5, 5, 15],
    '<output class="tlLen"><b>' +
      (isRep(it) ? it.reps + ' × ' : '') +
      esc(hmin(lenOf(it))) +
      '</b><small>' +
      esc(endOf(it) && tx('until {t}', { t: endOf(it) })) +
      '</small></output>',
    by => stepBtn('data-len', by, tx(by < 0 ? '{t} shorter' : '{t} longer', { t: hmin(Math.abs(by)) })),
  )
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
    insideHTML(it) +
    wordsHTML(it) +
    '<div class="fg tlDo">' +
    btn(
      'data-do="tick" aria-pressed="' + done + '"',
      esc(tx(done ? 'Done' : 'Mark done')),
      done ? 'on' : '',
    ) +
    btn('data-do="del"', esc(tx('Remove'))) +
    '</div>' +
    (kid ? btn('data-do="out"', esc(tx('Do it at its own time')), 'tlWide') : timeRow(it.id) + lenRow(it)) +
    btn(
      'data-do="more" aria-expanded="' + more + '"',
      esc(tx('More details')) + (more ? ' ▴' : ' ▾'),
      'tlWide',
    ) +
    (more
      ? (kid || mates.length < 2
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
          ? timeRow(id)
          : open.part === 'len'
            ? lenRow(it)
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
  const li = root.querySelector<HTMLElement>('.tlPick')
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
  all('[data-end]', b => {
    closePick()
    endAfter(b.dataset.end!)
  })
  bindInside(li)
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
    if (w === 'out') return change(d => void takeOut(d, id))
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
  const take = () => {
    const v = parseClock(inp.value)
    if (v && v !== hm(startOf(id)!)) setTime(id, id === UP ? wakeMoment(v) : momentOf(v, id), true)
  }
  // an iPhone says every turn of its wheel: there it counts once the wheel is closed
  if (onApple() && inp.type === 'time') inp.onblur = take
  else inp.onchange = take
}
