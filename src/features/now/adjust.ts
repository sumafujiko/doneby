// Changing the plan while playing: more time, later, skip today and optional for the task going on and the next one,
// and "I'm behind", which suggests what could go and changes nothing until it is accepted. Everything has an Undo.
import { openChange } from '../edit/change'
import { DEF } from '../../core/content'
import { moduleIdOf, userModule } from '../../core/modules'
import { repsDoneOf } from '../../core/reps'
import { stopHere } from './undoDone'
import { suggest, withSteps, type Step } from '../../core/behind'
import { reconcileGroups } from '../../core/groups'
import { isOptional } from '../../core/kind'
import {
  D,
  bedOf,
  cur,
  elapsed,
  finishIf,
  freeUntil,
  inRep,
  keepClock,
  isRep,
  liveDay,
  project,
  tOf,
  tid,
  title,
  todo,
  waitsForStart,
} from '../../core/plan'
import type { RestState } from '../../core/play'
import { S } from '../../core/state'
import { save, writeRest, writeTimer } from '../../core/store'
import { hm, hmin } from '../../core/time'
import type { Item } from '../../core/types'
import { $, esc } from '../../core/util'
import { render } from '../render'
import { tx } from '../settings/lang'
import { box, closeSheet, openLeaf, openSheet } from '../sheets/sheet'
import { stopRest, stopTimer } from '../spine/actions'
import { showNote, showUndoToast } from '../spine/rowfx'
import { leafRarity } from '../themes/rarity'
import { rearmTimerForDuration, syncAlertSchedule, syncTabTitle } from './alerts'

/** The task going on and the one after it. */
export const adjustable = (): Item[] => (cur() ? todo().slice(0, 2) : [])
/** What the buttons under the NOW card depend on. */
export const adjustKey = () =>
  adjustable()
    .map(i => [i.id, title(i), i.ic, leafRarity(i), i.kind].join(':'))
    .join('|') +
  (askBed() ? '|late' : '') +
  (freeUntil(cur()) ? '|free' : '')

/** When the next task starts moves with the clock, without drawing the card again. */
export function paintNext() {
  const el = document.getElementById('nextT'),
    n = adjustable()[1],
    at = n && project().map[n.id]
  const txt = at ? '· ' + hm(at) : ''
  if (el && el.textContent !== txt) el.textContent = txt
}
/** "+10 min" for one task, with its undo. */
export const moreTime = (it: Item) => ACTIONS.more(it)

/** Run a plan-adjust action (more / later / skip / opt) on an open task, with undo. */
export type AdjustAction = keyof typeof ACTIONS
export const runAdjust = (action: AdjustAction, it: Item) => ACTIONS[action](it)

/** A few minutes over is nothing to ask about. */
const LATE = 15 * 60_000
/** The day runs past bedtime: a way out stands right under the timer. */
const pastBed = () => {
  const bed = bedOf(D())
  return !!bed && !!cur() && finishIf().tasks > bed + LATE
}
/** What could go today, so the rest fits. */
const couldGo = (goal?: number) => {
  const d = D(),
    c = cur()
  return suggest(d.items, {
    blocks: d.blocks,
    doneBy: l => finishIf(l).tasks,
    over: l => finishIf(l).last,
    goal,
    bed: bedOf(d),
    busy: c && S.timer?.id === tid(c) ? c.id : undefined,
  })
}
/** The button is there only when something can go: with an appointment left, asking would help nobody. */
const askBed = () => pastBed() && couldGo().length > 0
export const adjustHTML = () => {
  const l = adjustable(),
    out = askBed()
      ? '<button type="button" class="tooMuch" id="tooMuch">' +
        esc(tx('Past bedtime. What can go?')) +
        '</button>'
      : ''
  if (!l[1]) return out
  return (
    out +
    '<button type="button" class="dirNext" id="nextBtn"><small>' +
    // in a break the card above is already the next one
    esc(S.rest ? tx('then') : tx('next')) +
    ' <span id="nextT"></span></small><b>' +
    (l[1].ic ? esc(l[1].ic) + ' ' : '') +
    esc(title(l[1])) +
    '</b></button>'
  )
}

/** The next task opens its own sheet: more time, later, skip. */
export function bindAdjust(el: HTMLElement) {
  const next = el.querySelector<HTMLElement>('#nextBtn'),
    out = el.querySelector<HTMLElement>('#tooMuch')
  if (next)
    next.onclick = () => {
      const it = adjustable()[1]
      if (it) openLeaf(it)
    }
  if (out) out.onclick = openBehind
}

// ---- one change, with its undo ----
/** What a change here may touch. Undo puts back only these, so nothing done in the meantime is lost. */
const FIELDS = ['status', 'droppedAt', 'm', 'prio', 'pushed', 'group', 'groupId', 'startAt'] as const

function redraw() {
  save()
  S.rowCache.clear()
  syncAlertSchedule()
  syncTabTitle()
  render()
}
function change(msg: () => string, fn: () => void, also: (keyof Item)[] = []) {
  const d = liveDay(),
    order = d.items.map(i => i.id),
    was = new Map(d.items.map(i => [i.id, { ...i }])),
    clock = keepClock(),
    was0 = S.timer?.id,
    rest: RestState | null = S.rest && { ...S.rest },
    first = cur()?.id
  fn()
  reconcileGroups(d.items)
  // another task is first now: the old one's clock and break are over
  if (cur()?.id !== first) {
    stopTimer()
    stopRest()
  }
  redraw()
  showUndoToast(
    msg(),
    () => {
      const now = liveDay()
      for (const i of now.items) {
        const old = was.get(i.id) as Record<string, unknown> | undefined
        // finished since then: that stays
        if (!old || i.status === 'done') continue
        for (const f of [...FIELDS, ...also])
          if (old[f] === undefined) delete i[f]
          else (i as unknown as Record<string, unknown>)[f] = old[f]
      }
      const at = (i: Item) => (order.includes(i.id) ? order.indexOf(i.id) : order.length)
      now.items.sort((a, b) => at(a) - at(b))
      if (clock && !S.timer && cur() && tid(cur()) === was0) {
        S.timer = clock()
        writeTimer()
      }
      if (rest && !S.rest && cur()?.id === rest.itemId) {
        S.rest = rest
        writeRest()
      }
      redraw()
    },
    'adjUndo',
  )
}

const skipNow = (it: Item) =>
  change(
    () => tx('Skipped: {name}', { name: title(it) }),
    () => {
      it.status = 'dropped'
      it.droppedAt = Date.now()
    },
  )
/** What the button says. */
export const skipWord = (it: Item) => tx(isRep(it) && repsDoneOf(it) ? 'Stop here' : 'Skip today')

/** The smaller version an activity has for a day without much time: its name and minutes. */
function smallerOf(it: Item): [string, number] | null {
  if (it.shrunk) return null
  const um = userModule(moduleIdOf(it))
  if (um) return um.smaller ? [um.smaller.name, um.smaller.minutes] : null
  return (!it.extra && DEF[it.k]?.s) || null
}
function askSmaller(it: Item, [name, n]: [string, number]) {
  box.innerHTML =
    '<h4>' +
    esc(tx('Skip {name}?', { name: title(it) })) +
    '</h4><div class="fg opts"><button class="p" id="sm">' +
    esc(tx('Smaller: {name}', { name })) +
    '<small>' +
    esc(tx('{n} min', { n })) +
    '</small></button><button id="dr">' +
    esc(tx('Skip today')) +
    '</button><button id="cx">' +
    esc(tx('Cancel')) +
    '</button></div>'
  openSheet()
  const then = (fn: () => void) => () => {
    closeSheet()
    fn()
  }
  $('sm').onclick = then(() =>
    change(
      () => tx('Smaller: {name}', { name }),
      () => {
        stopTimer()
        it.orig = { t: it.t, m: it.m, reps: it.reps }
        it.t = name
        it.m = n
        if (isRep(it)) it.reps = 1
        it.shrunk = true
      },
      ['t', 'reps', 'orig', 'shrunk'],
    ),
  )
  $('dr').onclick = then(() => skipNow(it))
  $('cx').onclick = closeSheet
  $('sm').focus()
}

const ACTIONS = {
  more(it: Item) {
    if (it.kind === 'fill') return showNote(tx('It already takes all the time until the next thing.'))
    const n = isRep(it) ? 5 : 10
    change(
      () =>
        tx(isRep(it) ? '{name}: {n} min more a round' : '{name}: {n} min more', { name: title(it), n }) +
        ' · ' +
        tx('done by {t}', { t: finishIf().by }),
      () => {
        // its time is over already: the minutes count from now
        if (S.timer && S.timer.id === tid(it)) it.m = Math.max(it.m, Math.ceil(elapsed() / 60_000))
        it.m += n
        if (tOf(it) && inRep(it)) rearmTimerForDuration(it.m)
      },
    )
  },
  /** one place later: after the next task. Tap again to go further. */
  later(it: Item) {
    if (typeof it.at === 'number')
      return showNote(tx('It has a fixed time, {t}. To change it: edit plan.', { t: hm(it.at) }))
    const l = todo(),
      next = l[l.indexOf(it) + 1]
    if (!next) return showNote(tx('Nothing comes after it, so it can’t go later.'))
    change(
      () => tx('{name} now comes after {next}', { name: title(it), next: title(next) }),
      () => {
        const d = liveDay()
        d.items.splice(d.items.indexOf(it), 1)
        d.items.splice(d.items.indexOf(next) + 1, 0, it)
        it.pushed = +(it.pushed || 0) + 1
        it.startAt = null
      },
    )
  },
  /** Off today, in one tap. Some of its rounds done: it ends there. It has a smaller version: that is offered first. */
  skip(it: Item) {
    if (isRep(it) && repsDoneOf(it)) return stopHere(it)
    const small = smallerOf(it)
    return small ? askSmaller(it, small) : skipNow(it)
  },
  opt(it: Item) {
    const to = isOptional(it, D().blocks) ? 'steady' : 'routine'
    change(
      () =>
        tx(to === 'routine' ? '{name} is optional now' : '{name} is a must-do now', { name: title(it) }) +
        ' · ' +
        tx('done by {t}', { t: finishIf().by }),
      () => {
        it.prio = to
        delete it.prioGuess
      },
    )
  },
}

// ---- I'm behind ----
export function openBehind() {
  const d = D(),
    c = cur()
  if (!c) return
  const items = d.items,
    was = finishIf().tasks,
    plan = typeof d.plannedEnd === 'number' && !waitsForStart(d) ? d.plannedEnd : undefined,
    bed = bedOf(d),
    // past bedtime is late too, also on a day without a planned end
    past = pastBed() ? bed : undefined,
    goal = past && !(plan && plan < past) ? past : plan,
    late = goal ? Math.round((was - goal) / 60000) : 0,
    steps = couldGo(goal)
  const by = (id: string) => items.find(i => i.id === id)!
  const on = () => steps.filter(s => s.on),
    then = () => finishIf(withSteps(items, on(), d.blocks)).tasks
  const line = (s: Step) => {
    const it = by(s.id)
    return (
      '<button type="button" class="bhRow" data-id="' +
      esc(s.id) +
      '" aria-pressed="' +
      s.on +
      '" style="--tier:var(--tier-' +
      leafRarity(it) +
      ')"><i class="bhBox" aria-hidden="true"></i><span><b>' +
      (it.ic ? esc(it.ic) + ' ' : '') +
      esc(title(it)) +
      '</b><small>' +
      esc(tx(s.how === 'later' ? 'after the must-dos' : 'skip today')) +
      ' · ' +
      esc(tx('saves {t}', { t: hmin(s.saves) })) +
      '</small></span></button>'
    )
  }
  box.innerHTML =
    '<h4>' +
    esc(tx('I’m behind')) +
    '</h4><p>' +
    esc(
      past
        ? tx('Done by {t} now. Your bedtime is {bed}.', { t: hm(was), bed: hm(past) })
        : late > 0
          ? tx('Done by {t} now, {n} later than planned.', { t: hm(was), n: hmin(late) })
          : tx('Done by {t} now, as planned or earlier.', { t: hm(was) }),
    ) +
    '</p>' +
    (steps.length
      ? '<p class="hint">' +
        esc(tx('These could go. Tap to choose; nothing changes until you say so.')) +
        '</p><div class="bhList">' +
        steps.map(line).join('') +
        '</div><p class="bhNew" role="status">' +
        esc(tx('new done by')) +
        ' <b id="bhT"></b></p>'
      : '<p class="hint">' +
        esc(
          tx('What is left is important, has a fixed time or can’t save any time. There is nothing to move.'),
        ) +
        '</p>') +
    '<div class="fg opts">' +
    (steps.length
      ? '<button type="button" class="p" id="bhOk">' + esc(tx('Change my plan')) + '</button>'
      : '') +
    '<button type="button" id="cx">' +
    esc(tx(steps.length ? 'Leave it as it is' : 'Close')) +
    '</button></div>'
  openSheet()
  const ok = $<HTMLButtonElement>('bhOk')
  const paint = () => {
    if (!ok) return
    $('bhT').textContent = hm(then())
    ok.disabled = !on().length
  }
  paint()
  box.querySelectorAll<HTMLButtonElement>('.bhRow').forEach(b => {
    b.onclick = () => {
      const s = steps.find(x => x.id === b.dataset.id)!
      s.on = !s.on
      b.setAttribute('aria-pressed', String(s.on))
      paint()
    }
  })
  $('cx').onclick = closeSheet
  if (!ok) return $('cx').focus()
  ok.focus()
  // several tasks at once is a change to the plan: it is reviewed like every other one
  ok.onclick = () => {
    const pick = on(),
      day = structuredClone(liveDay()),
      order = withSteps(day.items, pick, day.blocks).map(i => i.id)
    for (const s of pick) {
      const it = day.items.find(i => i.id === s.id)
      if (!it) continue
      if (s.how === 'skip') {
        it.status = 'dropped'
        it.droppedAt = Date.now()
      } else it.pushed = +(it.pushed || 0) + 1
    }
    day.items.sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id))
    openChange({ day })
  }
}
