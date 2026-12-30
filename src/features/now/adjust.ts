// Changing the plan while playing: more time, later, skip today and optional for the task going on and the next one,
// and "I'm behind", which suggests what could go and changes nothing until it is accepted. Everything has an Undo.
import { suggest, withSteps, type Step } from '../../core/behind'
import { reconcileGroups } from '../../core/groups'
import { isOptional } from '../../core/kind'
import {
  D,
  bedOf,
  cur,
  elapsed,
  finishIf,
  gap,
  inRep,
  isRep,
  liveDay,
  project,
  tOf,
  tid,
  title,
  todo,
} from '../../core/plan'
import type { RestState } from '../../core/play'
import { S } from '../../core/state'
import { save, writeRest, writeTimer } from '../../core/store'
import { rarityDef } from '../../core/themes'
import { hm, hmin } from '../../core/time'
import type { Item } from '../../core/types'
import { $, esc } from '../../core/util'
import { render } from '../render'
import { tx } from '../settings/lang'
import { box, closeSheet, openSheet } from '../sheets/sheet'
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
    .join('|')

/** The buttons for the task going on and the next one are shown. */
let open = false
/** When the next task starts moves with the clock, without drawing the card again. */
export function paintNext() {
  const el = document.getElementById('nextT'),
    n = adjustable()[1],
    at = n && project().map[n.id]
  if (el) el.textContent = at ? '· ' + hm(at) : ''
}
/** "+10 min" for one task, with its undo. */
export const moreTime = (it: Item) => ACTIONS.more(it)

const row = (it: Item, now: boolean) => {
  const opt = isOptional(it, D().blocks),
    b = (a: string, text: string, label: string) =>
      '<button type="button" data-a="' +
      a +
      '" aria-label="' +
      esc(label + ': ' + title(it)) +
      '">' +
      esc(text) +
      '</button>'
  return (
    '<div class="paRow"' +
    (open ? '' : ' hidden') +
    ' data-id="' +
    esc(it.id) +
    '" style="--tier:' +
    rarityDef(leafRarity(it)).color +
    '"><span class="paN"><i></i><small>' +
    esc(tx(now ? 'now' : 'next')) +
    '</small> <b>' +
    esc(title(it)) +
    '</b></span><span class="paB">' +
    b('more', tx('+{n} min', { n: isRep(it) ? 5 : 10 }), tx('More time')) +
    b('later', tx('Later'), tx('Move later')) +
    b('skip', tx('Skip today'), tx('Skip today')) +
    b('opt', opt ? tx('Must-do') : tx('Optional'), opt ? tx('Make it a must-do') : tx('Make it optional')) +
    '</span></div>'
  )
}

export const adjustHTML = () => {
  const l = adjustable()
  if (!l.length) return ''
  return (
    (l[1]
      ? '<p class="dirNext"><small>' +
        esc(tx('next')) +
        ' <span id="nextT"></span></small><b>' +
        (l[1].ic ? esc(l[1].ic) + ' ' : '') +
        esc(title(l[1])) +
        '</b></p>'
      : '') +
    '<div class="padj" role="group" aria-label="' +
    esc(tx('Change the plan')) +
    '">' +
    l.map((it, k) => row(it, !k)).join('') +
    '<div class="paActs"><button type="button" id="paOpen" aria-expanded="' +
    open +
    '">' +
    esc(tx('Change the plan')) +
    '</button><button type="button" id="behind">' +
    esc(tx('I’m behind')) +
    '</button></div></div>'
  )
}

export function bindAdjust(el: HTMLElement) {
  el.querySelectorAll<HTMLButtonElement>('.paRow button').forEach(b => {
    b.onclick = () => {
      const it = D().items.find(i => i.id === b.closest<HTMLElement>('.paRow')!.dataset.id)
      if (it && it.status === 'todo') ACTIONS[b.dataset.a as keyof typeof ACTIONS](it)
    }
  })
  const h = document.getElementById('behind')
  if (h) h.onclick = openBehind
  const o = document.getElementById('paOpen')
  if (o)
    o.onclick = () => {
      open = !open
      o.setAttribute('aria-expanded', String(open))
      el.querySelectorAll<HTMLElement>('.paRow').forEach(r => (r.hidden = !open))
    }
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
function change(msg: () => string, fn: () => void) {
  const d = liveDay(),
    order = d.items.map(i => i.id),
    was = new Map(d.items.map(i => [i.id, { ...i }])),
    timer = S.timer && { ...S.timer },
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
        for (const f of FIELDS)
          if (old[f] === undefined) delete i[f]
          else (i as unknown as Record<string, unknown>)[f] = old[f]
      }
      const at = (i: Item) => (order.includes(i.id) ? order.indexOf(i.id) : order.length)
      now.items.sort((a, b) => at(a) - at(b))
      if (timer && !S.timer && cur() && tid(cur()) === timer.id) {
        S.timer = timer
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

const ACTIONS = {
  more(it: Item) {
    if (it.kind === 'fill') return showNote(tx('It already takes all the time until the next thing.'))
    const n = isRep(it) ? 5 : 10
    change(
      () =>
        tx(isRep(it) ? '{name}: {n} min more a set' : '{name}: {n} min more', { name: title(it), n }) +
        ' · ' +
        tx('done by {t}', { t: hm(finishIf().tasks) }),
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
  skip(it: Item) {
    change(
      () => tx('Not today: {name}', { name: title(it) }),
      () => {
        it.status = 'dropped'
        it.droppedAt = Date.now()
      },
    )
  },
  opt(it: Item) {
    const to = isOptional(it, D().blocks) ? 'steady' : 'routine'
    change(
      () =>
        tx(to === 'routine' ? '{name} is optional now' : '{name} is a must-do now', { name: title(it) }) +
        ' · ' +
        tx('done by {t}', { t: hm(finishIf().tasks) }),
      () => (it.prio = to),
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
    goal = typeof d.plannedEnd === 'number' ? d.plannedEnd : undefined,
    late = goal ? Math.round((was - goal) / 60000) : 0,
    steps = suggest(items, {
      blocks: d.blocks,
      doneBy: l => finishIf(l).tasks,
      over: l => finishIf(l).last,
      goal,
      bed: bedOf(d),
      busy: S.timer?.id === tid(c) ? c.id : undefined,
    })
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
      '" style="--tier:' +
      rarityDef(leafRarity(it)).color +
      '"><i class="bhBox" aria-hidden="true"></i><span><b>' +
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
      late > 0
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
    '<div class="opts">' +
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
  ok.onclick = () => {
    const pick = on(),
      day = liveDay()
    closeSheet()
    change(
      () =>
        tx(pick.length === 1 ? '1 task changed' : '{n} tasks changed', { n: pick.length }) +
        ' · ' +
        tx('done by {t}', { t: hm(finishIf().tasks) }),
      () => {
        const order = withSteps(day.items, pick, day.blocks).map(i => i.id)
        for (const s of pick) {
          const it = day.items.find(i => i.id === s.id)
          if (!it) continue
          if (s.how === 'skip') {
            it.status = 'dropped'
            it.droppedAt = Date.now()
          } else it.pushed = +(it.pushed || 0) + 1
        }
        day.items.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
      },
    )
  }
}
