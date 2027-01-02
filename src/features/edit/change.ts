// Changing a plan before it counts, in one sheet: what is different from the day as it is on top (the same review as
// Edit's), and under it the plan itself, to snip, move, make longer and undo. A pasted plan (io/io.ts), "Change my plan"
// in Play and a day from History all use it. Nothing is saved until the button is pressed.
import { feel } from '../../fx/feel'
import { about } from '../../core/honest'
import type { Module } from '../../core/format'
import type { CardTpl, Day, Item } from '../../core/types'
import { saidTpl, splitTyped } from '../details/details'
import { dayChanges, dayFieldChanges, finalDay, mergeEdit, type EditChange } from '../../core/editDraft'
import { applyImport, targetDay, type JoinedTask, type Target } from '../../core/exchange'
import { isFreeTime } from '../../core/freetime'
import { topLevel } from '../../core/inside'
import { markAfter } from '../../core/doneBy'
import { valueText } from '../../core/modules'
import { D, LIVE_DATE, finish, fromTpl, isRep, title, viewDate } from '../../core/plan'
import {
  insert,
  lengthen,
  movable,
  moveTo,
  planEdit,
  putBack,
  setLength,
  snip,
  step,
  stepBack,
  wasDone,
  type PlanEdit,
} from '../../core/planEdit'
import { parseQuick } from '../../core/quick'
import { S } from '../../core/state'
import { eveningLine } from '../stats/plannedDone'
import { asLive, switchViewDate } from '../../core/store'
import { hm, parseLocalDate, timeOn } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { differences, guessText, lenText } from '../io/io'
import { growTree, treeHTML, withDay } from '../io/treePreview'
import { render } from '../render'
import { setScreen } from '../screens/screens'
import { drawAsk, type AskState } from '../io/quickAsk'
import { shortDay, tx } from '../settings/lang'
import { box, closeSheet, openDur, openSheet } from '../sheets/sheet'
import { suppressNextClick } from '../spine/dom'
import { showUndoToast } from '../spine/rowfx'
import { navigateDay } from '../spine/scale'
import { facts, lateHTML, linesHTML, reviewTop, type Facts } from './review'

export interface ChangeState {
  target: Target
  edit: PlanEdit
  /** what an AI said it guessed, by task */
  guessed: Map<string, string[]>
  /** nothing is planned there yet: it is all new, so there is nothing to compare */
  fresh: boolean
  /** what is still unsure, asked one at a time (io/quickAsk.ts) */
  ask?: AskState
  /** what was made one task when the plan was read, until it is taken apart */
  joined?: JoinedTask[]
  /** something beside the tasks changes too, such as a state */
  also?: boolean
  /** what an answer forgot: it stays, unless it is taken off here */
  left?: Item[]
  /** the task whose tools are open */
  sel: string
}
const leftOn = (st: ChangeState) =>
  (st.left || []).filter(m => st.edit.day.items.some(i => i.id === m.id && i.status !== 'dropped'))
const leftHTML = (l: Item[]) =>
  l.length
    ? '<p class="iSum">' +
      esc(tx('Not in the answer, so it stays: {what}', { what: l.map(title).join(', ') })) +
      '</p><button type="button" class="iLeave" data-a="left">' +
      esc(tx(l.length === 1 ? 'Take it off my day' : 'Take them off my day')) +
      '</button>'
    : ''
export const changeState = (
  target: Target,
  base: Day,
  day: Day = base,
  guessed = new Map<string, string[]>(),
): ChangeState => ({
  target,
  edit: planEdit(base, day),
  guessed,
  fresh: !base.items.some(i => !i.draft && i.status !== 'dropped'),
  sel: '',
})

/** The tasks still to come, in the order they are done: one of them is the last that counts. */
const inOrder = (d: Day, f: Facts) =>
  topLevel(d.items)
    .filter(i => i.status === 'todo' && !i.draft && !isFreeTime(i) && f.map[i.id])
    .sort((a, b) => f.map[a.id] - f.map[b.id])
/** "done by 17:30 · after Reading": what decides the time. It opens to the other tasks, and a tap picks one. */
function lastHTML(d: Day, f: Facts, by: boolean) {
  const it = d.items.find(i => i.id === f.last)
  if (!it) return ''
  return (
    '<details class="chgLast"><summary data-a="last">' +
    (by ? esc(tx('done by')) + ' <b>' + esc(f.by) + '</b> · ' : '') +
    esc(tx('after {task}', { task: title(it) })) +
    '</summary><div class="fg chips" role="group" aria-label="' +
    esc(tx('Done after which task?')) +
    '">' +
    inOrder(d, f)
      .map(
        i =>
          '<button type="button" data-last="' +
          esc(i.id) +
          '" aria-pressed="' +
          (i === it) +
          '">' +
          (i.ic ? '<span aria-hidden="true">' + esc(i.ic) + '</span> ' : '') +
          esc(title(i)) +
          '</button>',
      )
      .join('') +
    '</div></details>'
  )
}
/** "Eat is at Burger place now": said once, with Undo. */
const joinedHTML = (st: ChangeState, d: Day) =>
  (st.joined || [])
    .filter(j => d.items.some(i => i.id === j.id) && !d.items.some(i => i.id === j.alone))
    .map(
      j =>
        '<p class="iSum chgJoin"><span>' +
        esc(
          tx('One task now: {task}, at {place}', {
            task: title(d.items.find(i => i.id === j.id)!),
            place: j.place,
          }),
        ) +
        '</span><button type="button" data-apart="' +
        esc(j.id) +
        '">' +
        esc(tx('Undo')) +
        '</button></p>',
    )
    .join('')

const isPast = (t: Target) => t !== 'draft' && t < LIVE_DATE
const running = (t: Target) =>
  t === LIVE_DATE && S.timer?.run && S.timer.date === LIVE_DATE ? S.timer.id.split('#')[0] : undefined
/** The day as it will be: the steps, and everything that was done on it meanwhile. */
export const resultOf = (st: ChangeState): Day =>
  finalDay(
    { date: st.edit.base.date, base: st.edit.base, day: st.edit.day, undo: [] },
    targetDay(st.target),
    {
      now: Date.now(),
      running: running(st.target),
    },
  )

/** Put a changed day in its place. Returns what takes it back, with everything done since kept. */
export function putChange(
  target: Target,
  day: Day | null,
  o: { mods?: Module[]; start?: boolean; why?: string; go?: (date: string) => void } = {},
): () => void {
  if (day && o.start) {
    day.startedAt = Date.now()
    day.plannedEnd = withDay(day, target, () => finish().end)
    delete day.mode
  }
  const undo = applyImport(target, day && { day }, o.mods || [], o.go || navigateDay, o.why)
  if (o.start) setScreen('play')
  return undo
}

// ---- the plan, to look at and to change ----
let view: 'tree' | 'list' = 'tree'

/** Draw it into `root`. `changed` hears after each step how many things are different. */
export function mountChange(root: HTMLElement, st: ChangeState, changed: (n: number) => void = () => {}) {
  const e = st.edit
  /** `about`: the task an answer was about, shown for a moment */
  const act = (fn: (d: Day) => void, about = '') => {
    if (step(e, fn)) feel('saved')
    paint()
    const leaf = about && q<HTMLElement>('[data-id="' + CSS.escape(about) + '"]', root)
    if (leaf) {
      leaf.classList.add('askOk')
      if (askEl && !askEl.childElementCount) leaf.scrollIntoView({ block: 'nearest' })
    }
  }
  const askEl = st.ask && document.getElementById('iAsk')
  function paint() {
    const now = resultOf(st),
      was = st.fresh ? now : e.base,
      f1 = facts(now, st.target),
      f0 = st.fresh ? f1 : facts(was, st.target),
      changes = st.fresh ? [] : dayChanges(was, now),
      fields = st.fresh ? [] : dayFieldChanges(was, now),
      n = changes.length + fields.length,
      open = now.items.filter(i => i.status === 'todo' && f1.map[i.id]).length,
      guesses = [...st.guessed.values()].some(g => g.length),
      quiet =
        st.target === 'draft' || isPast(st.target) ? '' : eveningLine({ ...now, date: st.target }, f1.map)
    const focus = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-a]')?.dataset.a,
      scroll = box.scrollTop
    root.innerHTML =
      '<div class="chg">' +
      (st.fresh
        ? open
          ? ''
          : '<p class="iSum">' + esc(tx('Nothing left to do on this day')) + '</p>'
        : '<div class="evBox">' + reviewTop(f0, f1, changes, fields) + '</div>') +
      lastHTML(now, f1, st.fresh) +
      joinedHTML(st, now) +
      '<div class="evBox">' +
      lateHTML(f1.over) +
      (quiet ? '<p class="iSum">' + esc(quiet) + '</p>' : '') +
      '</div>' +
      (!st.fresh && !n
        ? '<p class="iSum">' +
          esc(tx(st.also ? 'Your tasks stay as they are.' : 'Nothing is different yet.')) +
          '</p>'
        : '') +
      (n ? '' : leftHTML(leftOn(st))) +
      '<div class="evCols' +
      (n ? '' : ' one') +
      '">' +
      (n
        ? '<section class="evCol">' +
          linesHTML(was, now, f0, f1, changes, fields) +
          leftHTML(leftOn(st)) +
          '</section>'
        : '') +
      '<section class="evCol evTree"><div class="chgBar"><div class="fg chips iView" role="group" aria-label="' +
      esc(tx('Show the plan as')) +
      '">' +
      (['tree', 'list'] as const)
        .map(
          v =>
            '<button type="button" data-a="v-' +
            v +
            '" data-view="' +
            v +
            '" aria-pressed="' +
            (v === view) +
            '">' +
            esc(tx(v === 'tree' ? 'as a tree' : 'as a list')) +
            '</button>',
        )
        .join('') +
      '</div><button type="button" class="chgUndo" data-a="undo"' +
      (e.undo.length ? '' : ' disabled') +
      '>' +
      esc(tx('Undo')) +
      '</button></div>' +
      '<p class="iSum">' +
      esc(tx('Tap a task to change it. Hold it to move it.')) +
      (guesses ? ' <span class="iGuess">' + esc(tx('is guessed or not confirmed.')) + '</span>' : '') +
      '</p>' +
      (view === 'tree'
        ? treeHTML(
            {
              day: now,
              changes: [...st.guessed]
                .filter(([, g]) => g.length)
                .map(([id, guessed]) => ({
                  kind: 'new',
                  item: { id } as Item,
                  guessed,
                })),
            },
            st.target,
            st.fresh ? undefined : { was, changes },
            true,
          )
        : listHTML(st, was, now, f0, f1, changes)) +
      (isPast(st.target)
        ? ''
        : '<form class="chgAdd"><input id="chgNew" maxlength="80" autocomplete="off" placeholder="' +
          esc(tx('Add a task: gym 45m')) +
          '" aria-label="' +
          esc(tx('Add a task')) +
          '"><button type="submit">' +
          esc(tx('+ Add')) +
          '</button></form>') +
      '</section></div></div>'
    showTools(now)
    const asked = askEl && drawAsk(askEl, st.ask!, e.day, act, paint)
    if (asked) q<HTMLElement>('[data-id="' + CSS.escape(asked) + '"]', root)?.classList.add('askOn')
    if (view === 'tree') growTree(root)
    bind()
    box.scrollTop = scroll
    if (focus) q<HTMLElement>('[data-a="' + focus + '"]:not(:disabled)', root)?.focus({ preventScroll: true })
    changed(n)
  }

  /** The tools of the task that was tapped, right under it. */
  function showTools(now: Day) {
    const at = st.sel && q<HTMLElement>('[data-id="' + CSS.escape(st.sel) + '"]', root)
    if (!at) return
    const it = now.items.find(i => i.id === st.sel && i.status !== 'dropped'),
      gone = !it && e.base.items.find(i => i.id === st.sel)
    if (!it && !gone) return
    const b = (a: string, face: string, label = face, off = false, cls = '') =>
      '<button type="button" data-a="' +
      a +
      '" class="' +
      cls +
      '" aria-label="' +
      esc(label) +
      '"' +
      (off ? ' disabled' : '') +
      '>' +
      esc(face) +
      '</button>'
    const list = movable(now),
      ix = it ? list.findIndex(i => i.id === it.id) : -1,
      todo = it?.status === 'todo',
      past = isPast(st.target)
    const h = !it
      ? b('back', tx('Put it back'), undefined, false, 'w')
      : (todo && ix >= 0 && !past
          ? b('up', '↑', tx('Move earlier'), ix === 0 || !!it.at) +
            b('down', '↓', tx('Move later'), ix === list.length - 1 || !!it.at)
          : '') +
        (todo && it.kind !== 'fill'
          ? b('less', '−', tx('Shorter')) +
            '<label class="chgM"><input data-a="m" inputmode="numeric" value="' +
            it.m +
            '" aria-label="' +
            esc(tx('Minutes')) +
            '"><i>' +
            esc(isRep(it) ? it.reps + '×' : tx('min')) +
            '</i></label>' +
            b('more', '+', tx('Longer'))
          : '') +
        (it.status === 'done' ? b('todo', tx('Not done after all'), undefined, false, 'w') : '') +
        (past && todo ? b('done', tx('I did this'), undefined, false, 'w') : '') +
        (st.target === LIVE_DATE && todo && !st.fresh
          ? b('all', tx('Everything about it'), undefined, false, 'w')
          : '') +
        b('cut', '✕', tx('Remove {name}', { name: title(it) }))
    at.insertAdjacentHTML(
      at.matches('li') ? 'beforeend' : 'afterend',
      '<div class="chgTools">' + h + '</div>',
    )
    at.classList.add('chgSel')
  }

  function bind() {
    root.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b => {
      b.onclick = () => {
        view = b.dataset.view as typeof view
        paint()
      }
    })
    q<HTMLButtonElement>('.chgUndo', root).onclick = () => {
      stepBack(e)
      paint()
    }
    const left = root.querySelector<HTMLButtonElement>('.iLeave')
    if (left) left.onclick = () => act(d => leftOn(st).forEach(i => snip(d, i.id, Date.now())))
    const form = q<HTMLFormElement>('.chgAdd', root)
    if (form)
      form.onsubmit = ev => {
        ev.preventDefault()
        const inp = q<HTMLInputElement>('input', form),
          p = parseQuick(inp.value, false)
        if (!p) return inp.focus()
        const used = new Set(e.day.items.map(i => i.id)),
          { name, ...said } = splitTyped(p.t),
          [it, ...kids] = fromTpl(
            [
              saidTpl(
                {
                  k: 'c',
                  t: name,
                  m: p.m || 30,
                  w: (p.m || 30) >= 45 ? 'major' : 'mid',
                  reps: p.reps,
                } as CardTpl,
                said,
              ),
            ],
            undefined,
            used,
          )
        if (p.at) it.at = timeOn(p.at, e.day.date)
        // that day is over: this was never planned for it
        if (isPast(st.target)) it.logged = true
        act(d =>
          insert(d, [it, ...kids], st.sel && movable(d).some(i => i.id === st.sel) ? st.sel : undefined),
        )
        q<HTMLInputElement>('#chgNew', root)?.focus({ preventScroll: true })
      }
    root.querySelectorAll<HTMLElement>('[data-last]').forEach(b => {
      b.onclick = () => {
        const d = resultOf(st),
          order = inOrder(d, facts(d, st.target)).map(i => i.id)
        // picked by hand: how much these matter is no guess any more
        for (const k of order.slice(order.indexOf(b.dataset.last!))) {
          const left = (st.guessed.get(k) || []).filter(g => g !== 'priority')
          if (left.length) st.guessed.set(k, left)
          else st.guessed.delete(k)
        }
        act(x => markAfter(x, b.dataset.last!, order))
      }
    })
    root.querySelectorAll<HTMLElement>('[data-apart]').forEach(b => {
      b.onclick = () => act(x => st.joined!.find(j => j.id === b.dataset.apart)!.apart(x))
    })
    const id = st.sel
    root.querySelectorAll<HTMLElement>('.chgTools [data-a]').forEach(b => {
      const a = b.dataset.a!
      if (a === 'm') {
        const inp = b as HTMLInputElement
        inp.onchange = () => act(d => setLength(d, id, parseInt(inp.value, 10)))
        return
      }
      b.onclick = () => {
        if (a === 'all') return void toEdit(st)
        act(d => {
          const at = movable(d).findIndex(i => i.id === id)
          if (a === 'up') moveTo(d, id, at - 1)
          else if (a === 'down') moveTo(d, id, at + 1)
          else if (a === 'less') lengthen(d, id, -1)
          else if (a === 'more') lengthen(d, id, 1)
          else if (a === 'cut') snip(d, id, Date.now())
          else if (a === 'back') putBack(d, e.base, id)
          else wasDone(d, id, a === 'done')
        })
      }
    })
    root.querySelectorAll<HTMLElement>('.ptCut').forEach(b => {
      b.onclick = ev => {
        ev.stopPropagation()
        const gone = b.closest<HTMLElement>('.row')!.dataset.id!
        act(d => snip(d, gone, Date.now()))
      }
    })
    const open = (el: HTMLElement) => {
      st.sel = st.sel === el.dataset.id ? '' : el.dataset.id!
      paint()
    }
    root.querySelectorAll<HTMLElement>('.ptLeaf, .chgRow').forEach(leaf => {
      const el = leaf.closest<HTMLElement>('[data-id]')!
      leaf.onclick = () => open(el)
      leaf.onkeydown = ev => {
        if (ev.target !== leaf || (ev.key !== 'Enter' && ev.key !== ' ')) return
        ev.preventDefault()
        open(el)
      }
      bindMove(
        leaf,
        el,
        root,
        (id, to) => act(d => moveTo(d, id, to)),
        () => movable(e.day),
      )
    })
  }
  paint()
}

/** Hold a task (or pull it with the mouse) and let go between two others. Esc or a second finger changes nothing. */
function bindMove(
  leaf: HTMLElement,
  el: HTMLElement,
  root: HTMLElement,
  go: (id: string, to: number) => void,
  open: () => Item[],
) {
  leaf.oncontextmenu = ev => ev.preventDefault()
  leaf.onpointerdown = ev => {
    if (
      (ev.target as HTMLElement).closest('button:not(.ptLeaf)') ||
      (ev.pointerType === 'mouse' && ev.button)
    )
      return
    const ids = open().map(i => i.id),
      id = el.dataset.id!
    if (!ids.includes(id)) return
    const mouse = ev.pointerType === 'mouse'
    let y = ev.clientY,
      on = false,
      to = -1
    const rows = () =>
      [...root.querySelectorAll<HTMLElement>('[data-id]')].filter(
        x => ids.includes(x.dataset.id!) && x !== el,
      )
    const line = document.createElement('i')
    line.className = 'chgDrop'
    const start = () => {
      on = true
      feel('hold')
      el.classList.add('chgLift')
    }
    const place = () => {
      el.style.translate = '0 ' + (y - ev.clientY + (box.scrollTop - top0)) + 'px'
      const list = rows(),
        next = list.find(x => {
          const r = x.getBoundingClientRect()
          return y < r.top + r.height / 2
        })
      to = next ? list.indexOf(next) : list.length
      if (next) next.before(line)
      else list.at(-1)?.after(line)
    }
    const top0 = box.scrollTop
    const mv = (m: PointerEvent) => {
      y = m.clientY
      if (!on) {
        if (Math.hypot(m.clientX - ev.clientX, y - ev.clientY) < 7) return
        if (!mouse) return end(false)
        start()
      }
      const r = box.getBoundingClientRect()
      if (y < r.top + 60) box.scrollTop -= 10
      else if (y > r.bottom - 90) box.scrollTop += 10
      place()
    }
    const block = (t: TouchEvent) => {
      if (t.touches.length > 1) end(false)
      else if (on) t.preventDefault()
    }
    const key = (k: KeyboardEvent) => {
      if (k.key !== 'Escape' || !on) return
      k.preventDefault()
      k.stopImmediatePropagation()
      end(false)
    }
    const up = () => end(true),
      lost = () => end(false),
      tm = mouse ? 0 : window.setTimeout(start, 350)
    function end(keep: boolean) {
      clearTimeout(tm)
      document.removeEventListener('pointermove', mv)
      document.removeEventListener('pointerup', up)
      document.removeEventListener('pointercancel', lost)
      document.removeEventListener('touchmove', block)
      document.removeEventListener('keydown', key, true)
      line.remove()
      el.classList.remove('chgLift')
      el.style.translate = ''
      if (!on) return
      suppressNextClick()
      if (keep && to >= 0) go(id, to)
    }
    document.addEventListener('pointermove', mv)
    document.addEventListener('pointerup', up)
    document.addEventListener('pointercancel', lost)
    document.addEventListener('touchmove', block, { passive: false })
    document.addEventListener('keydown', key, true)
  }
}

/** The same plan as a list, with what a leaf has no room for. */
function listHTML(st: ChangeState, was: Day, now: Day, f0: Facts, f1: Facts, changes: EditChange[]) {
  const kind = new Map(changes.map(c => [c.item.id, c])),
    gone = changes.filter(c => c.kind === 'removed').map(c => c.item),
    vis = topLevel(now.items).filter(i => i.status !== 'dropped' && !i.draft),
    order = vis
      .slice()
      .sort(
        (a, b) =>
          (a.status === 'todo' ? f1.map[a.id] || 0 : 0) - (b.status === 'todo' ? f1.map[b.id] || 0 : 0),
      )
  let part: string | undefined
  const row = (it: Item, off = false): string => {
    const c = kind.get(it.id),
      inner = off
        ? []
        : now.items.filter(i => i.parent === it.id && i.status !== 'dropped' && !vis.includes(i)),
      start = (off ? f0 : f1).map[it.id],
      guess = st.guessed.get(it.id),
      done = it.status === 'done',
      more = [
        valueText(it),
        it.checks?.length ? it.checks.map(k => (k.ok ? '✓ ' : '') + k.t).join(', ') : '',
        it.tag || '',
        c?.was && !off ? differences(c.was, it).join(', ') : '',
      ].filter(Boolean)
    const head =
      !off && (it.block || '') !== (part || '')
        ? ((part = it.block), part ? '<li class="iPart">' + esc(tx(part)) + '</li>' : '')
        : ''
    return (
      head +
      '<li data-id="' +
      esc(it.id) +
      '" class="' +
      (c ? 'ev-' + c.kind : '') +
      '"><div class="chgRow" role="button" tabindex="0"><b class="iAt' +
      (it.at ? ' pin' : '') +
      '">' +
      (done
        ? it.doneAt && !it.early
          ? about(it, 'e') + hm(it.doneAt)
          : '✓'
        : start
          ? (it.around && !it.at ? '~' : '') + hm(start)
          : '–') +
      '</b><span>' +
      (it.ic ? esc(it.ic) + ' ' : '') +
      esc(title(it)) +
      (more.length ? '<i>' + esc(more.join(' · ')) + '</i>' : '') +
      (guess ? '<i class="iGuess">' + esc(guessText(guess, it)) + '</i>' : '') +
      inner.map(k => '<i>' + esc(tx('with {name}', { name: title(k) })) + '</i>').join('') +
      '</span><b>' +
      esc(lenText(it, f1.fills[it.id])) +
      '</b></div></li>'
    )
  }
  return (
    '<ol class="iList chgList">' +
    order.map(i => row(i)).join('') +
    gone.map(i => row(i, true)).join('') +
    '</ol>'
  )
}

// ---- by hand, from Play or from a day that is over ----
/** Steps that weren't put on the day yet, kept when the sheet closes by accident. */
let kept: ChangeState | null = null

/** Change the plan of a day by hand. `day`: begin from this version of it; `sel`: with this task's tools open. */
export function openChange(o: { target?: Target; day?: Day; sel?: string } = {}) {
  const target = o.target ?? LIVE_DATE
  asLive(() => {
    const base = targetDay(target)
    let st = changeState(target, base, o.day)
    if (o.day) st.edit.undo = [JSON.stringify(base)]
    else if (kept?.target === target && kept.edit.undo.length) {
      const day = mergeEdit(kept.edit.base, kept.edit.day, base)
      st = changeState(target, base, day)
      st.edit.undo = [JSON.stringify(base)]
    }
    st.sel = o.sel || ''
    kept = st
    show(st)
  })
}
function show(st: ChangeState) {
  const past = isPast(st.target)
  box.classList.remove('obBox')
  box.classList.add('iWide')
  box.innerHTML =
    '<div class="iBox chgBox"><h4>' +
    esc(
      past ? tx('Change {day}', { day: shortDay(parseLocalDate(st.edit.base.date)) }) : tx('Change my plan'),
    ) +
    '</h4><div id="chgBody"></div><div class="iActs"><button type="button" class="p" id="chgGo">' +
    esc(past ? tx('Save this day') : tx('Put it on today')) +
    '</button><button type="button" id="cx">' +
    esc(tx('Cancel')) +
    '</button></div></div>'
  openSheet()
  box.scrollTop = 0
  mountChange($('chgBody'), st, n => (($('chgGo') as HTMLButtonElement).disabled = !n))
  if (st.sel) q('.chgTools', box)?.scrollIntoView({ block: 'center' })
  $('cx').onclick = () => {
    kept = null
    closeSheet()
  }
  $('chgGo').onclick = () => {
    // a day from History is put right where it is: the day on screen stays the one it was
    const view = viewDate(),
      stay = () => viewDate() !== view && switchViewDate(view),
      undo = asLive(() => putChange(st.target, resultOf(st), { why: '', go: switchViewDate }))
    stay()
    kept = null
    redraw()
    closeSheet()
    asLive(() =>
      showUndoToast(
        past ? tx('Day changed') : tx('Plan changed'),
        () => {
          undo()
          stay()
          redraw()
        },
        'chgUndo',
        15000,
      ),
    )
  }
}
const redraw = () => {
  $('list').innerHTML = ''
  S.rowCache.clear()
  S.pendingRender = true
  render()
}
/** Everything else about a task is on its sheet in Edit: the steps so far go along, and are saved there. */
function toEdit(st: ChangeState) {
  const id = st.sel,
    day = resultOf(st)
  kept = null
  closeSheet()
  setScreen('edit')
  // what was already changed there and isn't saved yet stays
  applyImport(LIVE_DATE, { day: mergeEdit(st.edit.base, day, targetDay(LIVE_DATE)) }, [], navigateDay, '')
  redraw()
  const it = D().items.find(i => i.id === id)
  if (it) setTimeout(() => openDur(it), 350)
}
