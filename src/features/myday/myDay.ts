// My day: what Play is until the day has begun. Four small steps on one screen, one question each: what was done, what is
// to come, which one is the big one, and whether the day looks right. The list in the centre is steps.ts, and in the last
// step the timeline of Play and Edit (features/timeline/live.ts). What goes where and when: core/myDay.ts, core/sense.ts.
import { GROUPS, addThing, alreadyThere, groupIds, isBare, mainStep, tilesFor } from '../../core/myDay'
import { kindOf } from '../../core/filter'
import type { FirstThing } from '../../core/handover'
import { filterActivities } from '../../core/library'
import { findModule, moduleTemplate } from '../../core/modules'
import { hostOf } from '../../core/inside'
import { parseLocalDate } from '../../core/time'
import { PX_CHECK } from '../../fx/icons'
import { D, LIVE_DATE, finish } from '../../core/plan'
import { isPutIn } from '../../core/sense'
import { S } from '../../core/state'
import { editDirty, listDays, save } from '../../core/store'
import type { CardTpl, Item } from '../../core/types'
import { withUsual } from '../../core/usual'
import { $, esc } from '../../core/util'
import { feel } from '../../fx/feel'
import { fillNow } from '../../fx/fill'
import { SETTLE, SPEED } from '../../fx/move'
import { slideIn } from '../../fx/slide'
import { unlockAudio } from '../../fx/sound'
import { bindWaitActs, waitActs } from '../edit/playLine'
import { pastePlan } from '../io/io'
import { openTalk, waitsForPlan } from '../io/talk'
import { bindWait, waitHtml } from '../io/ways'
import { render } from '../render'
import { curLang, tx } from '../settings/lang'
import { showNote } from '../spine/rowfx'
import { addChoices, rememberRecentActivity, typedTask } from '../sheets/add'
import { planPane } from '../spine/pane'
import { dayBegins } from '../now/moments'
import { closePick } from '../timeline/pick'
import { begun, canUndo, change, layAgain, layDay, setStep, side, step, undo, wake, type Step } from './state'
import { newsHTML } from './answer'
import { bindRough, roughHTML, stopRough } from './rough'
import { forgetSaid, rowsNow, suggestBig } from './steps'

export const QUESTIONS: Record<1 | 2 | 3 | 4, string> = {
  1: 'What have you done?',
  2: 'What will you do?',
  3: 'What’s the big one today?',
  4: 'Does this look right?',
}

/** The group of tiles on show: '' is "For you". */
let group = '',
  query = '',
  mine: { on: string; list: FirstThing[] } | null = null
/** So many fit without scrolling: four in a row on a phone, six on a PC. */
const many = () => (innerWidth < 600 ? 12 : 18)
const isOn = (i: Item, id: string) => !i.draft && i.status !== 'dropped' && kindOf(i) === id
/** The first tiles, looked up again when a step is opened: they don't change while somebody taps. */
const firstTiles = () => {
  const s = side(),
    other = D().items.filter(i => (i.status === 'done') !== (s === 'done')),
    w = wake(),
    known = w && !w.guess ? w.at : undefined,
    on = LIVE_DATE + s + many() + other.map(kindOf).sort().join()
  return (
    mine?.on === on
      ? mine
      : (mine = {
          on,
          list: tilesFor(
            listDays()
              .filter(d => d.date < LIVE_DATE)
              .slice(-28),
            {
              side: s,
              now: Date.now(),
              wake: known,
              there: id => other.filter(i => isOn(i, id)).length,
            },
            many(),
          ),
        })
  ).list
}
const id = (t: CardTpl) => kindOf({ k: t.k || 'c', t: t.t } as never)
const ofGroup = (g: string): FirstThing[] =>
  groupIds(g).flatMap(x => {
    const m = findModule(x)
    return m ? [{ id: x, name: m.name, tpl: moduleTemplate(m) }] : []
  })
/** Once each. */
const things = (l: CardTpl[]): FirstThing[] => {
  const seen = new Set<string>()
  return l.filter(t => !seen.has(id(t)) && seen.add(id(t))).map(t => ({ id: id(t), name: t.t, tpl: t }))
}
const MINE = '*'
/** What somebody added of their own. */
const own = () => {
  const { mods, lib } = addChoices()
  return things(mods.concat(lib))
}
/** What the words in the search field find, the own activities too. */
function found(): FirstThing[] {
  const { gen, mods, lib } = addChoices()
  return things(filterActivities(mods.concat(lib, gen), id, t => tx(t.t), query)).slice(0, 8)
}
const tilesNow = () =>
  query.trim() ? found() : group === MINE ? own() : group ? ofGroup(group) : firstTiles()
const thing = (x: string) => tilesNow().find(f => f.id === x)

/** A long Japanese name breaks between its two parts, not in the middle of a word. */
const inPieces = (s: string) => s.replace(/([ァ-ヶー]{4,})(?=[一-龠])/g, '$1<wbr>')
/** In the list already: the tile says so, and how often. */
const tileHTML = (f: FirstThing) => {
  const n = rowsNow().filter(i => kindOf(i) === f.id).length
  return (
    '<button type="button" class="myT' +
    (n ? ' in' : '') +
    '" data-add="' +
    esc(f.id) +
    '"><span class="myIc" aria-hidden="true">' +
    esc(f.tpl.ic || '•') +
    '</span><b>' +
    inPieces(esc(tx(f.name))) +
    '</b>' +
    (n
      ? '<i class="myIn"><span class="sr">' +
        esc(tx('In your day')) +
        '</span>' +
        (n > 1 ? n : PX_CHECK) +
        '</i>'
      : '') +
    '</button>'
  )
}
const gridHTML = () =>
  '<div class="fg myTiles">' +
  tilesNow().map(tileHTML).join('') +
  (query.trim()
    ? '<button type="button" class="myT myNew" data-new><span class="myIc" aria-hidden="true">+</span><b>' +
      esc(query.trim()) +
      '</b></button>'
    : '') +
  '</div>'
/** The groups, each with its sign and its name. */
const groupsHTML = () =>
  '<div class="fg myGroups" role="group" aria-label="' +
  esc(tx('Groups')) +
  '">' +
  [
    ['', { name: 'For you', ic: '★' }] as const,
    ...Object.entries(GROUPS),
    ...(own().length ? [[MINE, { name: 'Mine', ic: '✎' }] as const] : []),
  ]
    .map(
      ([g, w]) =>
        '<button type="button" data-group="' +
        esc(g) +
        '" aria-pressed="' +
        (g === group && !query.trim()) +
        '"><span aria-hidden="true">' +
        w.ic +
        '</span><b>' +
        esc(tx(w.name)) +
        '</b></button>',
    )
    .join('') +
  '</div>'

/* ----- before the first step ----- */
const titleHTML = () => {
  const d = parseLocalDate(LIVE_DATE),
    lang = curLang()
  return (
    '<div class="myTitle"><p class="myWeek">' +
    esc(d.toLocaleDateString(lang, { weekday: 'long' })) +
    '</p><p class="myDate">' +
    esc(d.toLocaleDateString(lang, { day: 'numeric', month: 'long' })) +
    '</p>' +
    (waitsForPlan()
      ? waitHtml()
      : '<button type="button" id="myBegin" class="press">' +
        PLAY_SIGN +
        '<span>' +
        esc(tx('Plan my day')) +
        '</span></button><button type="button" id="myPaste0" class="myLink">' +
        esc(tx('Paste my plan')) +
        '</button>') +
    '</div>'
  )
}
/** The button answers by itself, over the step that is there already. */
function pop(b: HTMLElement) {
  if (S.RM) return
  const r = b.getBoundingClientRect(),
    c = b.cloneNode(true) as HTMLElement
  c.removeAttribute('id')
  c.className = 'press myPop'
  c.setAttribute('aria-hidden', 'true')
  Object.assign(c.style, {
    left: r.left + 'px',
    top: r.top + 'px',
    width: r.width + 'px',
    height: r.height + 'px',
  })
  document.body.append(c)
  c.animate(
    [
      { opacity: 1, transform: 'scale(.94)' },
      { opacity: 0, transform: 'scale(1.35)' },
    ],
    { duration: SPEED.long, easing: SETTLE },
  ).finished.finally(() => c.remove())
}

/** What can be chosen, under the list. Drawn again only when something on it changed. */
export function renderMyDay(el: HTMLElement) {
  paintFrame()
  const n = step(),
    old = el.querySelector<HTMLElement>('.my'),
    key = [
      LIVE_DATE,
      curLang(),
      editDirty(),
      n,
      group,
      query,
      many(),
      !n && waitsForPlan(),
      n > 0 &&
        n < 3 &&
        rowsNow()
          .map(i => i.k + i.t)
          .join(),
    ].join('|')
  if (old?.dataset.key === key) return
  const grid = old?.querySelector<HTMLElement>('.myGrid'),
    frame = [curLang(), editDirty(), n < 3 && n, many()].join('|')
  // while somebody writes, the field stays as it is
  if (grid && old!.dataset.frame === frame) {
    grid.innerHTML = gridHTML()
    old!.dataset.key = key
    bindGrid(grid)
    for (const b of old!.querySelectorAll<HTMLElement>('[data-group]'))
      b.setAttribute('aria-pressed', String(b.dataset.group === group && !query.trim()))
    return fillNow(grid)
  }
  el.innerHTML =
    '<div class="my" data-key="' +
    esc(key) +
    '" data-frame="' +
    esc(frame) +
    '">' +
    (editDirty()
      ? '<div class="myWait"><p>' +
        esc(tx('Your plan in Edit is not saved yet')) +
        '</p><div class="fg">' +
        waitActs() +
        '</div></div>'
      : '') +
    (!n
      ? titleHTML()
      : n > 2
        ? ''
        : groupsHTML() +
          '<form class="myFind"><input id="myF" type="text" maxlength="80" autocomplete="off" enterkeyhint="done" value="' +
          esc(query) +
          '" placeholder="' +
          esc(tx('Search or add')) +
          '" aria-label="' +
          esc(tx('Find an activity or add a new one')) +
          '"></form><div class="myGrid">' +
          gridHTML() +
          '</div>') +
    '</div>'
  if (editDirty()) bindWaitActs(el)
  if (!n) {
    if (waitsForPlan()) return bindWait(el)
    const b = $('myBegin')
    b.onclick = () => {
      pop(b)
      feel('saved')
      goStep(1, true)
    }
    $('myPaste0').onclick = () => void pastePlan()
    return
  }
  const g = el.querySelector<HTMLElement>('.myGrid')
  if (!g) return
  bindGrid(g)
  fillNow(el)
  for (const b of el.querySelectorAll<HTMLElement>('[data-group]'))
    b.onclick = () => {
      const all = Object.keys(GROUPS).concat(MINE),
        dir = all.indexOf(b.dataset.group!) < all.indexOf(group) ? -1 : 1
      if (b.dataset.group === group && !query) return
      group = b.dataset.group!
      query = f.value = ''
      feel('step')
      renderMyDay(el)
      slideIn(el.querySelector<HTMLElement>('.myTiles'), dir, 24)
    }
  const f = $<HTMLInputElement>('myF')
  f.oninput = () => {
    query = f.value
    renderMyDay(el)
  }
  f.form!.onsubmit = e => {
    e.preventDefault()
    if (query.trim()) el.querySelector<HTMLElement>('.myGrid .myT')?.click()
  }
}

const DOUBLE_MS = 350
let last = { x: -99, y: 0, at: 0 }
function bindGrid(grid: HTMLElement) {
  for (const b of grid.querySelectorAll<HTMLElement>('.myT'))
    b.onclick = e => {
      // the second half of a double tap is no second time
      const same = Math.hypot(e.clientX - last.x, e.clientY - last.y) < 30
      if (e.detail && same && performance.now() - last.at < DOUBLE_MS) return
      last = { x: e.clientX, y: e.clientY, at: performance.now() }
      const f = b.hasAttribute('data-new') ? undefined : thing(b.dataset.add!),
        tpl = f ? withUsual(f.tpl) : typedTask(query.trim())?.tpl
      if (tpl) put(tpl, b, f?.id)
    }
}

const iconBox = (e: Element | null) => e?.querySelector('.myIc, .stIc')?.getBoundingClientRect()
/** An icon goes from a tile to its row, or back. */
function fly(ic: string, a: DOMRect | undefined, to: Element | null) {
  const b = iconBox(to)
  if (S.RM || !a || !b) return
  const f = document.createElement('span')
  f.className = 'myFly'
  f.setAttribute('aria-hidden', 'true')
  f.textContent = ic
  f.style.left = a.left + 'px'
  f.style.top = a.top + 'px'
  f.style.width = a.width + 'px'
  document.body.append(f)
  f.animate(
    [
      { transform: 'none' },
      {
        transform:
          'translate(' +
          (b.left + b.width / 2 - a.left - a.width / 2) +
          'px,' +
          (b.top + b.height / 2 - a.top - a.height / 2) +
          'px) scale(.8)',
      },
    ],
    { duration: SPEED.move, easing: SETTLE },
  ).finished.finally(() => f.remove())
}
/** The new row lights up once, as the sign arrives. */
function light(li: HTMLElement | null, after: number = SPEED.move) {
  if (S.RM || !li) return
  const on = { backgroundColor: 'color-mix(in srgb, var(--acc) 45%, var(--sf))', borderColor: 'var(--acc)' }
  li.animate([{ ...on, offset: 0 }, { ...on, offset: 0.25 }, {}], {
    duration: SPEED.long * 2,
    delay: after / 2,
    easing: 'ease-out',
  })
}
/** One tap: the tile flies into the list and is a row there. Once more: there are two. */
function put(tpl: CardTpl, from: HTMLElement, id?: string) {
  const there = id && alreadyThere(D(), id)
  feel('step')
  // breakfast is there once: on the other half of the day it changes sides
  if (there && rowsNow().includes(there)) return light(showRow(there.id), 0)
  const a = iconBox(from)
  let row = ''
  change(d => {
    if (there) d.items = d.items.filter(i => i !== there && (i.parent !== there.id || isPutIn(i)))
    const it = addThing(d, tpl, side(), Date.now(), layDay(d))
    row = hostOf(it, d.items)?.id ?? it.id
  })
  rememberRecentActivity(tpl)
  if (query) {
    query = ''
    const f = $<HTMLInputElement>('myF')
    f.value = ''
    f.blur()
    render()
  }
  const li = showRow(row)
  fly(tpl.ic || '•', a, li)
  light(li)
}
/** The x of a row: off the day, its sign goes back to its tile. */
export function takeOff(it: Item, from: HTMLElement) {
  const a = iconBox(from.closest('li'))
  feel('undone')
  change(d => (d.items = d.items.filter(i => i !== it && (i.parent !== it.id || isPutIn(i)))))
  fly(it.ic || '•', a, document.querySelector('.myGrid [data-add="' + CSS.escape(kindOf(it)) + '"]'))
}

/** Scrolls the list so that this row is seen. */
function showRow(id: string): HTMLElement | null {
  const li = document.querySelector<HTMLElement>('#tline [data-id="' + CSS.escape(id) + '"]'),
    p = planPane()
  if (!li || !p) return li
  const a = li.getBoundingClientRect(),
    b = p.getBoundingClientRect(),
    // its neighbours are seen too
    by = a.top - 50 < b.top ? a.top - 50 - b.top : a.bottom + 50 > b.bottom ? a.bottom + 50 - b.bottom : 0
  if (by) p.scrollTop += by
  return li
}

/* ----- the question over it, and the buttons under it ----- */
/** With nothing to come there is no big one to choose. */
const around = (n: Step, by: 1 | -1): Step => {
  const to = Math.max(1, Math.min(4, n + by)) as Step,
    open = D().items.some(i => i.status === 'todo' && !i.draft)
  return to === 3 && !open ? ((3 + by) as Step) : to
}
export function goStep(n: Step, quiet = false) {
  const was = step()
  if (n === was) return
  // without a task there is nothing to look at
  if (n > 2 && isBare(D())) return showNote(tx('Tap something first'))
  closePick()
  setStep(n)
  group = ''
  query = ''
  forgetSaid()
  stopRough()
  if (!quiet) feel('step')
  if (n === 3) suggestBig()
  if (n === 4) {
    layAgain()
    save()
  }
  const p = planPane()
  render()
  if (p) p.scrollTop = 0
  const dir = n > was ? 1 : -1
  slideIn($('myHead').querySelector('h2'), dir, 40)
  slideIn(document.querySelector<HTMLElement>('#now .my'), dir, 40)
}

const btn = (id: string, words: string, cls = '') =>
  '<button type="button" id="' + id + '"' + (cls && ' class="' + cls + '"') + '>' + esc(words) + '</button>'
/** The sign of a game's start, in square dots. */
const PLAY_SIGN =
  '<svg viewBox="0 0 10 10" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="M2 0h2v1h1v1h1v1h1v1h1v2h-1v1h-1v1h-1v1h-1v1h-2z"/></svg>'
/** The one that goes on is always in the same place. */
function barHTML(n: Step) {
  if (waitsForPlan()) return waitHtml()
  if (!n) return ''
  const main = mainStep(D()),
    back = n > 1 ? btn('myBack', tx('Back')) : ''
  if (n < 4)
    return (
      '<div class="myRow">' +
      back +
      (n === 2 && main === 'none'
        ? btn('myAi', tx('Tell an AI about my day'), 'p myGo')
        : btn('myNext', tx('Next'), 'p myGo')) +
      '</div>'
    )
  return (
    btn('myAi', tx('Tell an AI the rest'), 'myLink') +
    '<div class="myStart">' +
    back +
    '<button type="button" id="myGo" class="p myGo">' +
    (main === 'start' ? PLAY_SIGN : '') +
    '<span>' +
    esc(tx(main === 'start' ? 'Start my day' : 'Save my day')) +
    '</span></button></div>'
  )
}
function paintFrame() {
  const head = $('myHead'),
    bar = $('myBar'),
    n = step(),
    body = document.body.dataset,
    h =
      '<nav class="myDots" aria-label="' +
      esc(tx('Steps')) +
      '">' +
      ([1, 2, 3, 4] as const)
        .map(
          i =>
            '<button type="button" data-step-to="' +
            i +
            '"' +
            (i === n ? ' aria-current="step"' : '') +
            ' aria-label="' +
            i +
            ': ' +
            esc(tx(QUESTIONS[i])) +
            '"><i></i></button>',
        )
        .join('') +
      '</nav>' +
      (canUndo() ? '<button type="button" id="myUndo" aria-label="' + esc(tx('Undo')) + '">↶</button>' : '') +
      '<h2>' +
      esc(tx(n ? QUESTIONS[n] : '')) +
      '</h2>' +
      newsHTML() +
      (waitsForPlan() ? '' : roughHTML()),
    b = barHTML(n)
  if (body.step !== String(n)) body.step = String(n)
  if (head.dataset.html !== h) {
    head.dataset.html = head.innerHTML = h
    const u = document.getElementById('myUndo')
    if (u) u.onclick = undo
    bindRough(head)
    for (const x of head.querySelectorAll<HTMLElement>('[data-step-to]'))
      x.onclick = () => goStep(+x.dataset.stepTo! as Step)
  }
  if (bar.dataset.html === b) return
  bar.dataset.html = bar.innerHTML = b
  fillNow(bar)
  if (waitsForPlan()) return bindWait(bar)
  const on = (id: string, fn: () => void) => {
    const x = document.getElementById(id)
    if (x) x.onclick = fn
  }
  on('myNext', () => goStep(around(step(), 1)))
  on('myBack', () => goStep(around(step(), -1)))
  on('myGo', mainStep(D()) === 'start' ? () => dayBegins(startDay) : saveDay)
  on('myAi', () => openTalk())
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
export function startDay() {
  unlockAudio()
  closePick()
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
  closePick()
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
