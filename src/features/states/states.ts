// States on the page: a line of small marks above the plan (List and tree), a mark and a calm band on the tree, and the
// sheet that writes one down. A state is no task: nothing here ticks, times or moves the plan (core/states.ts).
import { show } from '../../fx/fold'
import { onErased, onEvent, eventsReady } from '../../core/events'
import { D, dayWord, finish, hasPlan, isViewingPast, project, viewDate } from '../../core/plan'
import { S } from '../../core/state'
import {
  STATES,
  goalState,
  iconFor,
  pastGoal,
  putState,
  statesOn,
  takeState,
  type DayState,
} from '../../core/states'
import { clockOn, hm, timeOn } from '../../core/time'
import { esc, q } from '../../core/util'
import { clockAttrs, clockValue } from '../clock'
import { render } from '../render'
import { tx } from '../settings/lang'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { showUndoToast } from '../spine/rowfx'
import { scaleState, yIn } from '../spine/scaleState'

/** The states of the day on screen. A plan without a date has none. */
export const shownStates = () => (S.drafting || S.preview ? [] : statesOn(viewDate()))

/** "14:00–18:00", "from 14:00" or "all day". */
export const stateWhen = (s: DayState) =>
  s.start === undefined
    ? tx('all day')
    : s.end === undefined
      ? tx('from {t}', { t: hm(s.start) })
      : hm(s.start) + '–' + hm(s.end)
export const stateText = (s: DayState) => (s.icon ? s.icon + ' ' : '') + tx(s.name) + ' · ' + stateWhen(s)

/** What the head says when the must-dos run past the state they should be done before; '' when they don't. */
export function goalLine(doneBy: number): string {
  const goal = goalState(shownStates()),
    n = pastGoal(goal, doneBy)
  return n ? tx('{n} min past {name} at {t}', { n, name: tx(goal!.name), t: hm(goal!.start) }) : ''
}

// ---- the line above the plan ----
let hooked = false,
  drawn = ''
export function renderStateBar() {
  const host = document.getElementById('stateBar')
  if (!host) return
  if (!hooked) {
    hooked = true
    let waiting = false
    const soon = () => {
      if (waiting) return
      waiting = true
      requestAnimationFrame(() => {
        waiting = false
        render()
      })
    }
    // written down here, in another tab or on another device
    onEvent(e => e.type === 'state' && soon())
    onErased(soon)
    void eventsReady.then(() => statesOn(viewDate()).length && soon())
  }
  const list = shownStates(),
    goal = goalState(list),
    late = goal && hasPlan() && !isViewingPast() ? pastGoal(goal, finish().tasks) : 0,
    html = list
      .map(
        s =>
          '<button type="button" class="stChip' +
          (late && s.id === goal!.id ? ' late' : '') +
          '" data-st="' +
          esc(s.id) +
          '" aria-label="' +
          esc(tx('Change {name}', { name: tx(s.name) })) +
          '">' +
          (s.icon ? '<span aria-hidden="true">' + esc(s.icon) + '</span>' : '') +
          '<b>' +
          esc(tx(s.name)) +
          '</b><small>' +
          esc(stateWhen(s)) +
          (late && s.id === goal!.id ? ' · ' + esc(tx('must-dos +{n} min', { n: late })) : '') +
          '</small></button>',
      )
      .join('')
  host.hidden = !html
  if (html === drawn) return
  host.innerHTML = drawn = html
  host.querySelectorAll<HTMLElement>('[data-st]').forEach(b => {
    b.onclick = () => openState(shownStates().find(s => s.id === b.dataset.st))
  })
}

// ---- on the tree ----
const markText = (s: DayState) =>
  (s.icon ? '<span aria-hidden="true">' + esc(s.icon) + '</span> ' : '') +
  esc(tx(s.name)) +
  ' <b>' +
  esc(hm(s.start)) +
  '</b>'
/** Activity: a small mark in the flow, before the first leaf that starts after it. Never a leaf itself. */
export function keepStateMarks(list: HTMLElement, p: ReturnType<typeof project>, nodes: HTMLElement[]) {
  const old = new Map([...list.querySelectorAll<HTMLElement>(':scope > .stMk')].map(e => [e.dataset.st, e])),
    done = new Map(D().items.map(i => [i.id, i.doneAt]))
  for (const s of shownStates()) {
    if (s.start === undefined) continue
    const el = old.get(s.id) ?? document.createElement('div'),
      html = markText(s),
      at = (n: HTMLElement) => p.map[n.dataset.id!] ?? done.get(n.dataset.id!) ?? 0,
      next = nodes.find(n => at(n) >= s.start!)
    old.delete(s.id)
    el.className = 'stMk'
    el.dataset.st = s.id
    if (el.dataset.html !== html) el.innerHTML = '<span>' + (el.dataset.html = html) + '</span>'
    if (next) {
      if (el.nextElementSibling !== next) next.before(el)
    } else {
      const last = [...list.querySelectorAll(':scope > :is(.row, .secEnd)')].at(-1)
      if (last && last.nextElementSibling !== el) last.after(el)
    }
  }
  old.forEach(e => e.remove())
}
/** The calm band along the spine, from where the state begins to where it ends (or the day does). */
export function renderStateBands(list: HTMLElement) {
  const sec = list.parentElement,
    { page } = scaleState,
    all = sec && page.length ? shownStates() : []
  let host = document.getElementById('stateBands')
  if (!sec || !all.length) return host?.remove()
  if (!host) {
    host = document.createElement('div')
    host.id = 'stateBands'
    host.setAttribute('aria-hidden', 'true')
    sec.appendChild(host)
  }
  const sr = sec.getBoundingClientRect(),
    lr = list.getBoundingClientRect(),
    top = sr.top + scrollY,
    foot = page.at(-1)!.y1
  host.style.left =
    Math.round(lr.left - sr.left + (parseFloat(list.style.getPropertyValue('--sx')) || lr.width / 2)) + 'px'
  host.innerHTML = all
    .map((s, i) => {
      const mark = list.querySelector<HTMLElement>(':scope > .stMk[data-st="' + CSS.escape(s.id) + '"]'),
        flow = mark && mark.offsetHeight ? mark.getBoundingClientRect().bottom + scrollY : null,
        y0 = s.start === undefined ? page[0].y0 : (flow ?? yIn(page, s.start)),
        y1 = (s.end === undefined ? null : yIn(page, s.end)) ?? foot
      if (y0 === null) return ''
      return (
        '<i style="top:' +
        Math.round(y0 - top) +
        'px;height:' +
        Math.round(Math.max(8, y1 - y0)) +
        'px;--n:' +
        (i % 3) +
        '">' +
        (flow === null && s.start !== undefined && s.icon ? '<span>' + esc(s.icon) + '</span>' : '') +
        '</i>'
      )
    })
    .join('')
}

// ---- picking one ----
/** The states as tiles, for the lists of things to add. */
export const stateTiles = () =>
  '<div class="fg stPick">' +
  STATES.map(
    s =>
      '<button type="button" data-newstate="' +
      esc(s.name) +
      '"><span aria-hidden="true">' +
      s.icon +
      '</span> ' +
      esc(tx(s.name)) +
      '</button>',
  ).join('') +
  '<button type="button" data-newstate="">' +
  esc(tx('other…')) +
  '</button></div>'
export function bindStateTiles(root: ParentNode, before: () => void = () => {}) {
  root.querySelectorAll<HTMLElement>('[data-newstate]').forEach(b => {
    b.onclick = () => {
      before()
      openState(undefined, b.dataset.newstate)
    }
  })
}

/** What was typed; one of the usual ones keeps its own name, in whatever language it was written. */
const named = (v: string) => {
  const is = (x: string) => x.toLowerCase() === v.trim().toLowerCase()
  return STATES.find(s => is(s.name) || is(tx(s.name)))?.name ?? v.trim()
}
/** Write a state down, or change one that is there. */
export function openState(was?: DayState, name = was?.name || '') {
  const date = was?.date || viewDate(),
    clock = (t?: number) => (t === undefined ? '' : hm(t)),
    // on today it mostly begins about now; on another day it is mostly the whole day
    whole = was ? was.start === undefined : /^(?:Day off|Ill|Travelling)$/.test(name)
  box.classList.remove('obBox', 'iWide')
  box.innerHTML =
    '<form class="stBox" id="stF" novalidate><h4>' +
    esc(tx('How is {day}?', { day: tx(dayWord()) })) +
    '</h4><p class="hint">' +
    esc(tx('Just a note on how the time was. Your plan stays as it is.')) +
    '</p><div class="fg stPick" id="stP">' +
    STATES.map(
      s =>
        '<button type="button" data-v="' +
        esc(s.name) +
        '" aria-pressed="' +
        (s.name === name) +
        '"><span aria-hidden="true">' +
        s.icon +
        '</span> ' +
        esc(tx(s.name)) +
        '</button>',
    ).join('') +
    '</div><label class="stN">' +
    esc(tx('Name')) +
    '<input class="tin" id="stN" maxlength="40" autocomplete="off" enterkeyhint="done" value="' +
    esc(tx(name)) +
    '" placeholder="' +
    esc(tx('or in your own words')) +
    '"></label><div class="fg chips" id="stW" role="group" aria-label="' +
    esc(tx('When')) +
    '"><button type="button" data-v="1" aria-pressed="' +
    whole +
    '">' +
    esc(tx('all day')) +
    '</button><button type="button" data-v="" aria-pressed="' +
    !whole +
    '">' +
    esc(tx('from a time')) +
    '</button></div><div id="stT"' +
    (whole ? ' hidden' : '') +
    '><div class="stTimes"><label>' +
    esc(tx('from')) +
    '<input class="tin" id="stA" ' +
    clockAttrs() +
    ' value="' +
    (clock(was?.start) || hm(Date.now())) +
    '"></label><label>' +
    esc(tx('to (optional)')) +
    '<input class="tin" id="stB" ' +
    clockAttrs() +
    ' value="' +
    clock(was?.end) +
    '"></label></div><label class="iOpt"><input type="checkbox" id="stG"' +
    (was?.before ? ' checked' : '') +
    '><span>' +
    esc(tx('Must-dos done before it')) +
    '</span></label></div><div class="fg opts"><button type="submit" class="p" id="stS">' +
    esc(tx('Save')) +
    '</button>' +
    (was ? '<button type="button" id="stX">' + esc(tx('Take it off')) + '</button>' : '') +
    '<button type="button" id="cx">' +
    esc(tx('Cancel')) +
    '</button></div></form>'
  const inp = q<HTMLInputElement>('#stN', box),
    press = (sel: string, on: (b: HTMLElement) => boolean) =>
      box.querySelectorAll<HTMLElement>(sel).forEach(b => b.setAttribute('aria-pressed', String(on(b)))),
    isWhole = () => !!box.querySelector('#stW [data-v="1"][aria-pressed="true"]')
  box.querySelectorAll<HTMLElement>('#stP button').forEach(b => {
    b.onclick = () => {
      inp.value = tx(b.dataset.v!)
      press('#stP button', x => x === b)
    }
  })
  inp.oninput = () => press('#stP button', x => x.dataset.v === named(inp.value))
  box.querySelectorAll<HTMLElement>('#stW button').forEach(b => {
    b.onclick = () => {
      press('#stW button', x => x === b)
      show(q('#stT', box), !isWhole())
    }
  })
  /** A clock time on this day; an hour of the night belongs to the end of it. */
  const at = (id: string, after?: number) => {
    const v = clockValue(q<HTMLInputElement>(id, box))
    if (!v) return undefined
    const t = timeOn(v, date)
    if (after !== undefined) return t <= after ? t + 864e5 : t
    const day = D(),
      woke = day.date === date ? day.wokeAt || day.startedAt : undefined
    return +v.split(':')[0] < 5 && (woke ? t < woke : Date.now() - t > 864e5) ? t + 864e5 : t
  }
  q<HTMLFormElement>('#stF', box).onsubmit = e => {
    e.preventDefault()
    const n = named(inp.value),
      start = isWhole() ? undefined : at('#stA')
    if (!n) return inp.focus()
    if (!isWhole() && start === undefined) return q('#stA', box).focus()
    const s = putState({
      id: was?.id,
      date,
      name: n,
      icon: iconFor(n) || (was?.name === n ? was.icon : undefined),
      start,
      end: start === undefined ? undefined : at('#stB', start),
      before: q<HTMLInputElement>('#stG', box).checked,
    })
    done()
    if (s)
      showUndoToast(tx('Noted: {what}', { what: stateText(s) }), () => {
        if (was) putState(was)
        else takeState(s)
        render()
      })
  }
  const off = box.querySelector<HTMLElement>('#stX')
  if (off && was)
    off.onclick = () => {
      takeState(was)
      done()
      showUndoToast(tx('Taken off: {what}', { what: stateText(was) }), () => {
        putState(was)
        render()
      })
    }
  q('#cx', box).onclick = closeSheet
  openSheet()
  function done() {
    S.pendingRender = true
    closeSheet()
  }
}
/** Its clock times as the day tells them ("25:30" after midnight). */
export const stateClock = (s: DayState) =>
  [s.start, s.end].map(t => (t === undefined ? null : clockOn(t, s.date)))
