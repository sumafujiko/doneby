// The day starter, from the empty day's "What's your first task?": a quick first gist of the tree in two steps.
// 1. How many tasks? A counter (1, 2, 3, or + and − for more).
// 2. For each: what it is (a preset tile, or type your own). Only the FIRST task asks when it starts (saved once
//    as the day's plan start, Day.planStart); the others show a suggested start that follows from the lengths and
//    breaks before them (07:30 + 30 min + break → about 08:05). A suggestion can be changed, which pins that one task.
// Build my tree adds them all in order.
import { clockAttrs } from '../clock'
import type { CardTpl } from '../../core/types'
import { CATS } from '../../core/content'
import { D, gap, hasPlan, isViewingToday, viewDate } from '../../core/plan'
import { sizeAllowsReps } from '../../core/reps'
import { save } from '../../core/store'
import { atDate, hm } from '../../core/time'
import { suggestStarts } from '../../core/timeline'
import { $, esc } from '../../core/util'
import { render } from '../render'
import { addChoices, addTemplate, openAdd } from './add'
import { box, closeSheet, openSheet, shake } from './sheet'
import { tx } from '../settings/lang'

const MAX = 12
const CUSTOM_MIN = 30
let n = 1

interface Pick {
  tpl: CardTpl | null
  name: string
  /** HH:MM typed by the user (pins the task); empty = follow the suggestion */
  at: string
}

/** the activities offered as tiles: the everyday ones first */
function offered(): CardTpl[] {
  const { gen } = addChoices()
  const common = CATS.flatMap(c => c[1])
  return gen.sort((a, b) => rank(a) - rank(b)).slice(0, 10)
  function rank(t: CardTpl) {
    const i = common.indexOf(t.k || '')
    return i < 0 ? 99 : i
  }
}

/** The next quarter hour from now (today), or 09:00 (another day): the default first start. */
function defaultFirstStart(): number {
  return isViewingToday() ? Math.ceil(Date.now() / 9e5) * 9e5 : atDate('09:00', viewDate())
}

/** The day already has a first start (asked before): don't ask again. */
const hasFirstStart = () => typeof D().planStart === 'number'

export function openStarter() {
  countStep()
  openSheet()
}

function countStep() {
  box.innerHTML =
    '<div class="stHead"><span class="stTag">' +
    tx('// quick day builder') +
    '</span><h4>' +
    tx('How many tasks today?') +
    '</h4>' +
    '<p class="hint">' +
    tx('Build a quick multi-task plan, or pick one activity at a time.') +
    '</p></div>' +
    '<div class="stN"><button id="stM" aria-label="' +
    tx('One fewer') +
    '">−</button><b id="stV" aria-live="polite">' +
    n +
    '</b><button id="stP" aria-label="' +
    tx('One more') +
    '">+</button></div>' +
    '<div class="chips stQ">' +
    [1, 2, 3, 4, 5].map(v => '<button data-v="' + v + '">' + v + '</button>').join('') +
    '</div><div class="opts"><button class="p" id="stGo">' +
    tx('Next ›') +
    '</button><button id="stOne">' +
    tx('Pick one activity instead') +
    '<small>' +
    tx('sizes, sets, custom & saved groups') +
    '</small></button><button id="stX">' +
    tx('Cancel') +
    '</button></div>'
  const paint = () => {
    $('stV').textContent = String(n)
    box
      .querySelectorAll<HTMLElement>('.stQ button')
      .forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v! === n)))
    $('stV').animate([{ scale: '1.3' }, { scale: '1' }], { duration: 160, easing: 'steps(3, end)' })
  }
  const set = (v: number) => {
    n = Math.max(1, Math.min(MAX, v))
    paint()
  }
  $('stM').onclick = () => set(n - 1)
  $('stP').onclick = () => set(n + 1)
  box.querySelectorAll<HTMLButtonElement>('.stQ button').forEach(b => (b.onclick = () => set(+b.dataset.v!)))
  $('stGo').onclick = tasksStep
  $('stOne').onclick = () => openAdd()
  $('stX').onclick = closeSheet
  paint()
}

function tasksStep() {
  const tiles = offered()
  const askFirst = !hasFirstStart()
  let first = askFirst ? defaultFirstStart() : D().planStart!
  const picks: Pick[] = Array.from({ length: n }, () => ({ tpl: null, name: '', at: '' }))
  const minOf = (p: Pick) => (p.tpl ? p.tpl.m : CUSTOM_MIN)
  const atOf = (p: Pick) => (p.at ? atDate(p.at, viewDate()) : undefined)

  box.innerHTML =
    '<div class="stHead"><span class="stTag">' +
    tx('// loadout') +
    '</span><h4>' +
    tx('What are they?') +
    '</h4>' +
    '<p class="hint">' +
    tx('Pick a tile or type your own.') +
    ' ' +
    tx(askFirst ? 'Set when the first one starts; the rest follow on.' : 'They follow one after the other.') +
    '</p></div><div class="stL">' +
    picks
      .map(
        (_, i) =>
          '<div class="stT" data-i="' +
          i +
          '"><div class="stTop"><span class="stI">' +
          String(i + 1).padStart(2, '0') +
          '</span>' +
          (i === 0 && askFirst
            ? '<label class="stAt first">' +
              tx('starts') +
              '<input class="stTime" ' +
              clockAttrs() +
              ' value="' +
              hm(first) +
              '" aria-label="' +
              tx('When the first task starts (24h)') +
              '"></label>'
            : '<label class="stAt"><span class="stSug">' +
              tx('about') +
              '</span><input class="stTime" ' +
              clockAttrs() +
              ' aria-label="' +
              tx('Task {n}: start time', { n: i + 1 }) +
              '"></label>') +
          '</div><div class="stTiles" role="group" aria-label="' +
          tx('Task {n}', { n: i + 1 }) +
          '">' +
          tiles
            .map(
              (c, k) =>
                '<button type="button" class="stTile" data-k="' +
                k +
                '" aria-pressed="false"><span class="stIc" aria-hidden="true">' +
                esc(c.ic || '•') +
                '</span><span class="stNm">' +
                esc(c.t) +
                '</span><small>' +
                c.m +
                'm</small></button>',
            )
            .join('') +
          '</div><input class="stName" placeholder="' +
          tx('or type your own task') +
          '" aria-label="' +
          tx('Task {n}: name', { n: i + 1 }) +
          '"></div>',
      )
      .join('') +
    '</div><div class="opts"><button class="p" id="stGo">' +
    tx('Build my tree') +
    '</button><button id="stBk">' +
    tx('‹ Back') +
    '</button></div>'

  const rows = [...box.querySelectorAll<HTMLElement>('.stT')]
  /** show each task's start: the first as set, the rest as live suggestions (unless pinned by hand) */
  const paintTimes = () => {
    const starts = suggestStarts(
      picks.map(p => ({ min: minOf(p), at: atOf(p) })),
      first,
      D().gap ?? gap(),
    )
    rows.forEach((row, i) => {
      const inp = row.querySelector<HTMLInputElement>('.stTime')!
      if (i === 0 && askFirst) return
      if (!picks[i].at && document.activeElement !== inp) inp.value = hm(starts[i])
      row.classList.toggle('pinned', !!picks[i].at)
    })
  }
  rows.forEach(row => {
    const i = +row.dataset.i!,
      p = picks[i],
      name = row.querySelector<HTMLInputElement>('.stName')!,
      time = row.querySelector<HTMLInputElement>('.stTime')!
    row.querySelectorAll<HTMLButtonElement>('.stTile').forEach(
      b =>
        (b.onclick = () => {
          const on = b.getAttribute('aria-pressed') !== 'true'
          row.querySelectorAll('.stTile').forEach(x => x.setAttribute('aria-pressed', 'false'))
          b.setAttribute('aria-pressed', String(on))
          p.tpl = on ? tiles[+b.dataset.k!] : null
          if (on) name.value = ''
          paintTimes()
        }),
    )
    name.oninput = () => {
      p.name = name.value.trim()
      if (p.name) {
        p.tpl = null
        row.querySelectorAll('.stTile').forEach(x => x.setAttribute('aria-pressed', 'false'))
      }
      paintTimes()
    }
    time.onchange = () => {
      if (i === 0 && askFirst) {
        if (time.value) first = atDate(time.value, viewDate())
      } else p.at = time.value
      paintTimes()
    }
  })
  paintTimes()
  $('stBk').onclick = countStep
  $('stGo').onclick = () => {
    const ready = picks.filter(p => p.tpl || p.name)
    if (!ready.length) return shake(box.querySelector('.stT'))
    const d = D(),
      hadPlan = hasPlan()
    // the first start is asked once per day: it becomes the day's plan start; later tasks are not pinned
    if (askFirst && !hadPlan) d.planStart = first
    ready.forEach((p, k) => {
      const tpl: CardTpl = p.tpl
        ? { ...p.tpl, w: p.tpl.w || 'mid' }
        : { k: 'c', t: p.name[0].toUpperCase() + p.name.slice(1), m: CUSTOM_MIN, w: 'mid', ic: '' }
      if (!sizeAllowsReps(tpl.w!)) delete tpl.reps
      const it = addTemplate(tpl)
      // a later task whose time the user changed is pinned there; the first follows the plan start
      if (k > 0 && p.at) it.at = atDate(p.at, viewDate())
      else if (k === 0 && askFirst && hadPlan) it.at = first
    })
    save()
    closeSheet()
    render()
  }
}

/**
 * Ask once when the day's first activity starts (Day.planStart), e.g. right after a saved plan or a group lands on
 * an empty day. Does nothing if the day already has a first start.
 */
export function askFirstStart() {
  if (hasFirstStart()) return
  const def = defaultFirstStart()
  box.innerHTML =
    '<div class="stHead"><span class="stTag">' +
    tx('// start') +
    '</span><h4>' +
    tx('When does your first activity start?') +
    '</h4>' +
    '<p class="hint">' +
    tx('Asked once for this day. The rest follow on from each activity’s length and breaks.') +
    '</p></div>' +
    '<label class="stAt first big">' +
    tx('starts') +
    '<input class="stTime" id="fsT" ' +
    clockAttrs() +
    ' value="' +
    hm(def) +
    '" aria-label="' +
    tx('First activity start (24h)') +
    '"></label>' +
    '<div class="opts"><button class="p" id="fsGo">' +
    tx('Set start') +
    '</button><button id="fsX">' +
    tx('Later') +
    '</button></div>'
  openSheet()
  $('fsGo').onclick = () => {
    const v = ($('fsT') as HTMLInputElement).value
    D().planStart = v ? atDate(v, viewDate()) : def
    save()
    closeSheet()
    render()
  }
  $('fsX').onclick = closeSheet
}
