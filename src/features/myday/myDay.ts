// My day: what Play is until the day has begun. Four small steps on one screen, one question each: what was done, what is
// to come, which one is the big one, and whether the day looks right. The list in the centre is steps.ts, and in the last
// step the timeline of Play and Edit (features/timeline/live.ts). What goes where and when: core/myDay.ts, core/sense.ts.
import {
  GROUP_WORDS,
  addThing,
  alreadyThere,
  groupIds,
  mainStep,
  plainThing,
  tilesFor,
} from '../../core/myDay'
import { putInto } from '../../core/bundle'
import { kindOf } from '../../core/filter'
import { plainTpl, type FirstThing } from '../../core/handover'
import { filterActivities } from '../../core/library'
import { findModule, moduleTemplate } from '../../core/modules'
import { D, LIVE_DATE, finish } from '../../core/plan'
import { isPutIn } from '../../core/sense'
import { S } from '../../core/state'
import { editDirty, listDays, save } from '../../core/store'
import type { CardTpl, Item } from '../../core/types'
import { withUsual } from '../../core/usual'
import { $, esc } from '../../core/util'
import { feel } from '../../fx/feel'
import { fillNow } from '../../fx/fill'
import { SETTLE, SPEED, keepPlaces } from '../../fx/move'
import { slideIn } from '../../fx/slide'
import { unlockAudio } from '../../fx/sound'
import { bindWaitActs, waitActs } from '../edit/playLine'
import { pastePlan } from '../io/io'
import { openTalk, waitsForPlan } from '../io/talk'
import { bindWait, waitHtml } from '../io/ways'
import { render } from '../render'
import { curLang, tx } from '../settings/lang'
import { addChoices, rememberRecentActivity, typedTask } from '../sheets/add'
import { planPane } from '../spine/pane'
import { dayBegins } from '../now/moments'
import { closePick } from '../timeline/pick'
import { begun, canUndo, change, layAgain, layDay, setStep, side, step, undo, wake, type Step } from './state'
import { newsHTML } from './answer'
import { bindRough, roughHTML, stopRough } from './rough'
import { forgetSaid, rowsNow, suggestBig } from './steps'

export const QUESTIONS: Record<Step, string> = {
  1: 'What have you done?',
  2: 'What will you do?',
  3: 'What’s the big one today?',
  4: 'Does this look right?',
}

/** Everything there is to choose from is open, in groups. */
let all = false,
  query = '',
  mine: { on: string; list: FirstThing[] } | null = null
const isOn = (i: Item, id: string) => !i.draft && i.status !== 'dropped' && kindOf(i) === id
/** The first tiles, looked up again when a step is opened: they don't change while somebody taps. */
const firstTiles = () => {
  const s = side(),
    other = D().items.filter(i => (i.status === 'done') !== (s === 'done')),
    w = wake(),
    known = w && !w.guess ? w.at : undefined,
    on = LIVE_DATE + s + other.map(kindOf).sort().join()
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
const thing = (x: string) =>
  (query.trim()
    ? found()
    : all
      ? Object.keys(GROUP_WORDS).flatMap(ofGroup).concat(own())
      : firstTiles()
  ).find(f => f.id === x)

/** A long Japanese name breaks between its two parts, not in the middle of a word. */
const inPieces = (s: string) => s.replace(/([ァ-ヶー]{4,})(?=[一-龠])/g, '$1<wbr>')
const tileHTML = (f: FirstThing) =>
  '<button type="button" class="myT" data-add="' +
  esc(f.id) +
  '"><span class="myIc" aria-hidden="true">' +
  esc(f.tpl.ic || '•') +
  '</span><b>' +
  inPieces(esc(tx(f.name))) +
  '</b></button>'
/** What is in the list is no tile any more. */
const left = (l: FirstThing[]) => l.filter(f => !rowsNow().some(i => kindOf(i) === f.id))
const groupHTML = (ic: string, name: string, l: FirstThing[]) => {
  const t = left(l)
  return t.length
    ? '<h3><span aria-hidden="true">' +
        ic +
        '</span> ' +
        esc(name) +
        '</h3><div class="fg myTiles">' +
        t.map(tileHTML).join('') +
        '</div>'
    : ''
}
const gridHTML = () =>
  query.trim()
    ? '<div class="fg myTiles">' +
      found().map(tileHTML).join('') +
      '<button type="button" class="myT myNew" data-new><span class="myIc" aria-hidden="true">+</span><b>' +
      esc(query.trim()) +
      '</b></button></div>'
    : all
      ? groupHTML('★', tx('Mine'), own()) +
        Object.entries(GROUP_WORDS)
          .map(([g, w]) => groupHTML(w.ic, tx(w.name), ofGroup(g)))
          .join('')
      : '<div class="fg myTiles" style="--rows:' +
        Math.ceil((left(firstTiles()).length + 1) / (innerWidth < 600 ? 3 : 5)) +
        '">' +
        left(firstTiles()).map(tileHTML).join('') +
        '<button type="button" class="myT myAllT" id="myAll" data-add="+"><span class="myIc" aria-hidden="true">⋯</span><b>' +
        esc(tx('more…')) +
        '</b></button></div>'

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
      all,
      query,
      n < 3 &&
        rowsNow()
          .map(i => i.k + i.t)
          .join(),
    ].join('|')
  if (old?.dataset.key === key) return
  const grid = old?.querySelector<HTMLElement>('.myGrid'),
    frame = [curLang(), editDirty(), n < 3 && n, all].join('|')
  // while somebody writes, the field stays as it is
  if (grid && old!.dataset.frame === frame) {
    const settle = keepPlaces(grid, '.myT')
    grid.innerHTML = gridHTML()
    old!.dataset.key = key
    bindGrid(grid)
    fillNow(grid)
    return settle()
  }
  el.innerHTML =
    '<div class="my' +
    (all ? ' all' : '') +
    '" data-key="' +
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
    (n > 2
      ? ''
      : (all
          ? '<form class="myFind"><input id="myF" type="text" maxlength="80" autocomplete="off" enterkeyhint="done" value="' +
            esc(query) +
            '" placeholder="' +
            esc(tx('Search or add')) +
            '" aria-label="' +
            esc(tx('Find an activity or add a new one')) +
            '"><button type="button" id="myLess" aria-label="' +
            esc(tx('Close')) +
            '">✕</button></form>'
          : '') +
        '<div class="myGrid">' +
        gridHTML() +
        '</div>') +
    '</div>'
  if (editDirty()) bindWaitActs(el)
  const g = el.querySelector<HTMLElement>('.myGrid')
  if (!g) return
  bindGrid(g)
  const f = document.getElementById('myF') as HTMLInputElement | null
  if (!f) return
  $('myLess').onclick = () => openAll(false)
  f.oninput = () => {
    query = f.value
    renderMyDay(el)
  }
  f.form!.onsubmit = e => {
    e.preventDefault()
    if (query.trim()) el.querySelector<HTMLElement>('.myGrid .myT')?.click()
  }
}
function openAll(on: boolean) {
  all = on
  query = ''
  feel('step')
  render()
  slideIn(document.querySelector<HTMLElement>('#now .my'), on ? 1 : -1, 40, undefined, 'Y')
}

const DOUBLE_MS = 350
let last = { x: -99, y: 0, at: 0 }
function bindGrid(grid: HTMLElement) {
  for (const b of grid.querySelectorAll<HTMLElement>('.myT'))
    b.onclick = e => {
      // the tiles move up: the second half of a double tap would hit the next one
      const same = Math.hypot(e.clientX - last.x, e.clientY - last.y) < 30
      if (e.detail && same && performance.now() - last.at < DOUBLE_MS) return
      last = { x: e.clientX, y: e.clientY, at: performance.now() }
      if (b.id === 'myAll') return openAll(true)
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
/** The last thing that was tapped together. */
let lastPut = ''
/** One tap: the tile leaves the grid and is a row of the list. */
function put(tpl: CardTpl, from: HTMLElement, id?: string) {
  const there = id && alreadyThere(D(), id)
  feel('step')
  // breakfast is there once: on the other half of the day it changes sides
  if (there && rowsNow().includes(there)) return void showRow(there.id)
  const a = iconBox(from),
    // a coffee right after the walk was had on the way
    walk = id === 'coffee' && !there && D().items.find(i => i.id === lastPut && kindOf(i) === 'walk')
  let row = ''
  change(d => {
    if (there) d.items = d.items.filter(i => i !== there && (i.parent !== there.id || isPutIn(i)))
    row = addThing(d, tpl, side(), Date.now(), layDay(d)).id
    if (walk && putInto(d, row, walk.id)) row = walk.id
  })
  lastPut = row
  rememberRecentActivity(tpl)
  if (query) {
    query = ''
    const f = $<HTMLInputElement>('myF')
    f.value = ''
    f.blur()
    render()
  }
  fly(tpl.ic || '•', a, showRow(row))
}
/** A tap on its row: back among the tiles. */
export function takeOff(it: Item, from: HTMLElement) {
  const a = iconBox(from)
  feel('undone')
  change(d => (d.items = d.items.filter(i => i !== it && (i.parent !== it.id || isPutIn(i)))))
  fly(it.ic || '•', a, document.querySelector('.myGrid [data-add="' + CSS.escape(kindOf(it)) + '"]'))
}
/** The same once more. */
export function putAgain(it: Item) {
  let row = ''
  feel('step')
  change(d => void (row = addThing(d, plainThing(plainTpl(it)), side(), Date.now(), layDay(d)).id))
  showRow(row)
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
export function goStep(n: Step) {
  const was = step()
  if (n === was) return
  closePick()
  lastPut = ''
  setStep(n)
  all = false
  query = ''
  forgetSaid()
  stopRough()
  feel('step')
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
  const main = mainStep(D()),
    back = n > 1 ? btn('myBack', tx('Back')) : ''
  if (n < 4)
    return (
      (n < 3 ? btn('myPaste', tx('Paste my plan'), 'myLink') : '') +
      '<div class="myRow">' +
      back +
      btn('myNext', tx('Next'), 'p myGo') +
      '</div>'
    )
  return main === 'none'
    ? '<div class="myRow">' + back + '</div>' + btn('myAi', tx('Tell an AI about my day'), 'p myGo')
    : btn('myAi', tx('Tell an AI the rest'), 'myLink') +
        '<div class="myStart">' +
        back +
        '<button type="button" id="myGo" class="p myGo">' +
        (main === 'start' ? PLAY_SIGN : '') +
        '<span>' +
        esc(tx(main === 'start' ? 'Start my day' : 'Save my day')) +
        '</span></button></div>'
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
      esc(tx(n === 4 && mainStep(D()) === 'none' ? 'Nothing planned yet' : QUESTIONS[n])) +
      '</h2>' +
      newsHTML() +
      (waitsForPlan() ? '' : roughHTML()),
    b = barHTML(n)
  if (body.step !== (all ? 'more' : String(n))) body.step = all ? 'more' : String(n)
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
  on('myPaste', () => void pastePlan())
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
