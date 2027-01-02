// My day: what Play is until the day has begun. The timeline of today, tiles that put things on it with one tap, and the
// button that starts it. The timeline is the one of Play and Edit (features/timeline/live.ts); what goes where and when is
// in core/myDay.ts and core/start.ts.
import {
  GROUP_WORDS,
  addThing,
  alreadyThere,
  groupIds,
  mainStep,
  usualTiles,
  type Side,
} from '../../core/myDay'
import { kindOf } from '../../core/filter'
import type { FirstThing } from '../../core/handover'
import { filterActivities } from '../../core/library'
import { findModule, moduleTemplate } from '../../core/modules'
import { D, LIVE_DATE, finish } from '../../core/plan'
import { S } from '../../core/state'
import { editDirty, listDays, save } from '../../core/store'
import { parseLocalDate } from '../../core/time'
import type { CardTpl } from '../../core/types'
import { withUsual } from '../../core/usual'
import { $, esc } from '../../core/util'
import { feel } from '../../fx/feel'
import { fillNow } from '../../fx/fill'
import { SETTLE, SPEED } from '../../fx/move'
import { unlockAudio } from '../../fx/sound'
import { bindWaitActs, waitActs } from '../edit/playLine'
import { pastePlan } from '../io/io'
import { openTalk, waitsForPlan } from '../io/talk'
import { bindWait, waitHtml } from '../io/ways'
import { render } from '../render'
import { curLang, longDay, tx } from '../settings/lang'
import { addChoices, rememberRecentActivity, typedTask } from '../sheets/add'
import { planPane } from '../spine/pane'
import { begun, canUndo, change, layDay, setSide, side, undo, wake } from './state'

/** The group of tiles on show: '' is the first one. */
let group = '',
  query = '',
  mine: { on: string; list: FirstThing[] } | null = null
/** The first tiles, looked up again when the day changes: they don't move while somebody taps. */
const firstTiles = () =>
  (mine?.on === LIVE_DATE
    ? mine
    : (mine = {
        on: LIVE_DATE,
        list: usualTiles(
          listDays()
            .filter(d => d.date < LIVE_DATE)
            .slice(-28),
        ),
      })
  ).list
const ofGroup = (g: string): FirstThing[] =>
  groupIds(g).flatMap(id => {
    const m = findModule(id)
    return m ? [{ id, name: m.name, tpl: moduleTemplate(m) }] : []
  })
/** What the words in the search field find, the own activities too. */
function found(): FirstThing[] {
  const { gen, mods, lib } = addChoices(),
    id = (t: CardTpl) => kindOf({ k: t.k || 'c', t: t.t } as never),
    seen = new Set<string>()
  return filterActivities(mods.concat(lib, gen), id, t => tx(t.t), query)
    .filter(t => !seen.has(id(t)) && seen.add(id(t)))
    .slice(0, 7)
    .map(t => ({ id: id(t), name: t.t, tpl: t }))
}
const tiles = () => (query.trim() ? found() : group ? ofGroup(group) : firstTiles())

const count = (id: string) =>
  D().items.filter(i => !i.draft && i.status !== 'dropped' && kindOf(i) === id).length
/** A long Japanese name breaks between its two parts, not in the middle of a word. */
const inPieces = (s: string) => s.replace(/([ァ-ヶー]{4,})(?=[一-龠])/g, '$1<wbr>')
const tileHTML = (f: FirstThing) => {
  const n = count(f.id)
  return (
    '<button type="button" class="myT' +
    (n ? ' on' : '') +
    '" data-add="' +
    esc(f.id) +
    '"><span class="myIc" aria-hidden="true">' +
    esc(f.tpl.ic || '•') +
    '</span><b>' +
    inPieces(esc(tx(f.name))) +
    '</b>' +
    (n ? '<i>' + (n > 1 ? n : '✓') + '</i>' : '') +
    '</button>'
  )
}
const chip = (g: string, name: string, ic: string) =>
  '<button type="button" data-g="' +
  esc(g) +
  '" aria-pressed="' +
  (group === g && !query) +
  '"><span aria-hidden="true">' +
  ic +
  '</span><span>' +
  esc(name) +
  '</span></button>'

const sidesHTML = () => {
  const at = side()
  return (
    '<div class="myQ" role="group" aria-label="' +
    esc(tx('Where the next tap goes')) +
    '">' +
    (['done', 'next'] as const)
      .map(
        s =>
          '<button type="button" data-side="' +
          s +
          '" aria-pressed="' +
          (s === at) +
          '">' +
          esc(tx(s === 'done' ? 'What have you done so far?' : 'What’s next?')) +
          '</button>',
      )
      .join('') +
    '</div>'
  )
}
const gridHTML = () =>
  tiles().map(tileHTML).join('') +
  (query.trim()
    ? '<button type="button" class="myT myNew" data-new><span class="myIc" aria-hidden="true">+</span><b>' +
      esc(query.trim()) +
      '</b></button>'
    : '')

/** The tiles: beside the timeline on a PC, under it on a phone. Drawn again only when something on them changed. */
export function renderMyDay(el: HTMLElement) {
  paintFrame()
  const old = el.querySelector<HTMLElement>('.my')
  const key = [
    LIVE_DATE,
    curLang(),
    editDirty(),
    group,
    side(),
    query,
    D()
      .items.map(i => i.k + i.t + i.status)
      .join(),
  ].join('|')
  if (old?.dataset.key === key) return
  old?.classList.toggle('seek', !!query.trim())
  const grid = old?.querySelector<HTMLElement>('.myTiles')
  // while somebody writes, the field stays as it is
  if (grid && old!.dataset.lang === curLang() && old!.dataset.dirty === String(editDirty())) {
    grid.innerHTML = gridHTML()
    for (const b of old!.querySelectorAll<HTMLElement>('[data-side]'))
      b.setAttribute('aria-pressed', String(b.dataset.side === side()))
    for (const b of old!.querySelectorAll<HTMLElement>('[data-g]'))
      b.setAttribute('aria-pressed', String(b.dataset.g === group && !query))
    old!.dataset.key = key
    bindGrid(grid)
    return
  }
  el.innerHTML =
    '<div class="my" data-key="' +
    esc(key) +
    '" data-lang="' +
    curLang() +
    '" data-dirty="' +
    editDirty() +
    '">' +
    (editDirty()
      ? '<div class="myWait"><p>' +
        esc(tx('Your plan in Edit is not saved yet')) +
        '</p><div class="fg">' +
        waitActs() +
        '</div></div>'
      : '') +
    sidesHTML() +
    '<div class="fg myTiles">' +
    gridHTML() +
    '</div><div class="fg myCats" role="group" aria-label="' +
    esc(tx('More to choose from')) +
    '">' +
    chip('', tx('Often'), '★') +
    Object.entries(GROUP_WORDS)
      .map(([g, w]) => chip(g, tx(w.name), w.ic))
      .join('') +
    '</div><form class="myFind"><input id="myF" type="text" maxlength="80" autocomplete="off" enterkeyhint="done" value="' +
    esc(query) +
    '" placeholder="' +
    esc(tx('Something else…')) +
    '" aria-label="' +
    esc(tx('Find an activity or add a new one')) +
    '"></form></div>'
  if (editDirty()) bindWaitActs(el)
  bindGrid(el.querySelector('.myTiles')!)
  for (const b of el.querySelectorAll<HTMLElement>('[data-side]'))
    b.onclick = () => {
      setSide(b.dataset.side as Side)
      feel('step')
      render()
      showLanding()
    }
  for (const b of el.querySelectorAll<HTMLElement>('[data-g]'))
    b.onclick = () => {
      group = b.dataset.g === group ? '' : b.dataset.g!
      query = $<HTMLInputElement>('myF').value = ''
      renderMyDay(el)
      const rail = el.parentElement!
      if (rail.scrollTop > 0) rail.scrollTo({ top: 0, behavior: S.RM ? 'auto' : 'smooth' })
      if (!S.RM)
        el.querySelector('.myTiles')!.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: SPEED.move,
          easing: SETTLE,
        })
    }
  const f = $<HTMLInputElement>('myF')
  f.oninput = () => {
    query = f.value
    renderMyDay(el)
    f.scrollIntoView({ block: 'nearest' })
  }
  f.form!.onsubmit = e => {
    e.preventDefault()
    if (query.trim()) el.querySelector<HTMLElement>('.myTiles .myT')?.click()
  }
}

function bindGrid(grid: HTMLElement) {
  for (const b of grid.querySelectorAll<HTMLElement>('.myT'))
    b.onclick = () => {
      const f = b.hasAttribute('data-new') ? null : tiles().find(x => x.id === b.dataset.add),
        tpl = f ? withUsual(f.tpl) : typedTask(query.trim())?.tpl
      if (!tpl) return
      put(tpl, b, f?.id)
    }
}

/** The second half of a double tap is no second shower. */
const DOUBLE_MS = 450
let last = { id: '', at: 0 }
/** One tap: it flies to its place on the day. */
function put(tpl: CardTpl, from: HTMLElement, id?: string) {
  const at = performance.now(),
    double = !!id && last.id === id && at - last.at < DOUBLE_MS
  last = { id: id ?? '', at }
  if (double) return
  const there = id && alreadyThere(D(), id)
  feel('step')
  if (there) return showRow(there.id, true)
  const a = from.querySelector('.myIc')!.getBoundingClientRect(),
    ic = tpl.ic || '•'
  let row = ''
  change(d => void (row = addThing(d, tpl, side(), Date.now(), layDay(d)).id))
  rememberRecentActivity(tpl)
  if (query) {
    query = ''
    const f = $<HTMLInputElement>('myF')
    f.value = ''
    f.blur()
    render()
  }
  const to = showRow(row)
  if (!to || S.RM) return
  const b = (to.querySelector('.tlName') ?? to).getBoundingClientRect(),
    fly = document.createElement('span')
  fly.className = 'myFly'
  fly.setAttribute('aria-hidden', 'true')
  fly.textContent = ic
  fly.style.left = a.left + 'px'
  fly.style.top = a.top + 'px'
  document.body.append(fly)
  fly
    .animate(
      [
        { translate: '0 0', scale: '1' },
        {
          translate: b.left - a.left + 'px ' + (b.top + b.height / 2 - a.top - a.height / 2) + 'px',
          scale: '.6',
        },
      ],
      { duration: SPEED.long, easing: SETTLE },
    )
    .finished.finally(() => fly.remove())
}

/** Scrolls the timeline so that this row, or the place for the next one, is seen. */
function showRow(id: string, look = false): HTMLElement | null {
  const li = document.querySelector<HTMLElement>('#tline [data-id="' + CSS.escape(id) + '"]')
  if (li) into(li)
  if (li && look && !S.RM)
    li.animate([{ scale: '1' }, { scale: '1.03' }, { scale: '1' }], { duration: SPEED.long, easing: SETTLE })
  return li
}
export const showLanding = () => {
  const li = document.querySelector<HTMLElement>('#tline .tlLand')
  if (li) into(li)
}
function into(li: HTMLElement) {
  const p = planPane()
  if (!p) return
  const a = li.getBoundingClientRect(),
    b = p.getBoundingClientRect(),
    // its neighbours are seen too
    by = a.top - 50 < b.top ? a.top - 50 - b.top : a.bottom + 50 > b.bottom ? a.bottom + 50 - b.bottom : 0
  if (by) p.scrollTop += by
}

/* ----- the day over it, and the one bar under it ----- */
function paintFrame() {
  const head = $('myHead'),
    bar = $('myBar'),
    day = longDay(parseLocalDate(LIVE_DATE)),
    h =
      '<h2>' +
      esc(day) +
      '</h2>' +
      (canUndo() ? '<button type="button" id="myUndo">↶ ' + esc(tx('Undo')) + '</button>' : ''),
    step = mainStep(D()),
    b = waitsForPlan()
      ? waitHtml()
      : (step === 'none'
          ? ''
          : '<button type="button" class="p myGo" id="myGo">' +
            esc(tx(step === 'start' ? 'Start my day' : 'Save my day')) +
            '</button>') +
        '<div class="myMore"><button type="button" id="myAi">✦ ' +
        esc(tx(step === 'none' ? 'Plan it with AI' : 'Fill in details with AI')) +
        '</button><button type="button" id="myPaste">' +
        esc(tx('Paste my plan')) +
        '</button></div>'
  if (head.dataset.html !== h) {
    head.dataset.html = head.innerHTML = h
    const u = document.getElementById('myUndo')
    if (u) u.onclick = undo
  }
  if (bar.dataset.html === b) return
  bar.dataset.html = bar.innerHTML = b
  fillNow(bar)
  if (waitsForPlan()) return bindWait(bar)
  const go = document.getElementById('myGo')
  if (go) go.onclick = step === 'start' ? startDay : saveDay
  $('myAi').onclick = () => openTalk()
  $('myPaste').onclick = () => void pastePlan()
}

/** The wake-up that was only on show is kept with the day. */
function keepWake() {
  const d = D(),
    w = wake()
  if (w && !d.wokeAt) {
    d.wokeAt = w.at
    d.wokeBy = ['guess', w.at]
  }
}
/** Play opens with the first task ready. Its clock waits for Start. */
function startDay() {
  unlockAudio()
  keepWake()
  begun()
  const d = D()
  delete d.tapped
  d.startedAt = Date.now()
  d.plannedEnd = finish().end
  save()
  render()
  scrollTo(0, 0)
}
/** Everything is done already: the day began with the first of it. */
function saveDay() {
  keepWake()
  begun()
  const d = D(),
    done = d.items.flatMap(i => (i.status === 'done' && i.startAt ? [i.startAt] : []))
  d.startedAt = Math.min(Date.now(), d.wokeAt ?? Date.now(), ...done)
  S.myDay = false
  delete d.tapped
  save()
  render()
  scrollTo(0, 0)
}
