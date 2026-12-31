// The List screen's quick-add line ("gym 45m 9:00 big" + Enter) and the sheet behind a row: done, move, break, remove,
// then name, start, length, priority, sets and the rest. Every change is saved straight away.
import { knownBy } from '../../core/honest'
import { KINDS, guessRole } from '../../core/kind'
import { setKind } from '../../core/plan'
import type { TimeKind } from '../../core/format'
import { clockAttrs } from '../clock'
import { findModule, moduleIdOf } from '../../core/modules'
import { groupByDrop } from '../../core/groups'
import { topLevel } from '../../core/inside'
import { canAddInside, openAddInside, putTyped, splitTyped } from '../details/details'
import { bindInside, insideHTML } from '../spine/insideRows'
import { openModule } from '../modules/modules'
import type { Item, Size } from '../../core/types'
import {
  D,
  clockAtForDay,
  isRep,
  isViewingPast,
  isViewingToday,
  project,
  title,
  viewDate,
  editing,
} from '../../core/plan'
import { sizeName } from '../../core/modules'
import { typeOf } from '../../core/taskType'
import { parseQuick } from '../../core/quick'
import { repsDoneOf, resize, resizeBlock, setReps, sizeAllowsReps } from '../../core/reps'
import { save } from '../../core/store'
import { atDate, hm } from '../../core/time'
import { applyRetro, retroStart } from '../../core/retro'
import { RARITIES, rarityDef, type RarityId } from '../../core/themes'
import { RARITY_XP } from '../../core/xp'
import { $, esc, q } from '../../core/util'
import { render } from '../render'
import { bindFields, fieldsHTML } from '../fields'
import { PART_LIST, bindParts, counterHTML, partsHTML, shows } from '../parts'
import { bindTiming, soloText, syncTiming, timingHTML } from '../timing'
import { tx } from '../settings/lang'
import { leafRarity, prioSays } from '../themes/rarity'
import { addTemplate, openAdd } from '../sheets/add'
import { box, closeSheet, openDur, openGap, openSheet, shake, sheet } from '../sheets/sheet'
import { pickTiles, prioArt, sizeArt } from '../sheets/tile'
import { canReopen, finishRead, markDone, repDone, takeOff, undo } from '../spine/actions'
import { showNote } from '../spine/rowfx'
import { showPlayDoneUndo, snapshotForUndo } from '../now/undoDone'
import { S } from '../../core/state'
import { moveRow, openRows } from './list'

const LENS = [5, 10, 15, 30, 45, 60, 90, 120, 240, 480]
const SIZES: [Size, string][] = [
  ['minor', 'small'],
  ['mid', 'medium'],
  ['major', 'big'],
  ['xl', 'extra big'],
]

/** the task in the sheet */
let sel: string | null = null
/** the rarer choices (size, grouping) stay open once opened */
let moreOpen = false

const find = () => (sel ? D().items.find(i => i.id === sel && i.status !== 'dropped') : undefined)

const chips = <T extends string | number>(id: string, vals: readonly T[], on: T, label: (v: T) => string) =>
  '<div class="chips ple-c" id="' +
  id +
  '">' +
  vals
    .map(v => '<button data-v="' + v + '" aria-pressed="' + (v === on) + '">' + esc(label(v)) + '</button>')
    .join('') +
  '</div>'

/** Everything about one task, in a sheet: what to do with it first, then what can be changed. */
export function openListEditor(id: string) {
  sel = id
  const it = find()
  if (!it) return
  const done = it.status === 'done',
    today = isViewingToday() && !S.drafting,
    b = (a: string, t: string, cls = '') =>
      '<button type="button" data-a="' + a + '" class="' + cls + '">' + esc(t) + '</button>'
  box.innerHTML =
    '<div class="lsSheet"><h4 class="hdDone"><span>' +
    (it.ic ? '<span aria-hidden="true">' + esc(it.ic) + '</span> ' : '') +
    esc(title(it)) +
    '</span><button type="button" id="cxTop" aria-label="' +
    esc(tx('Close')) +
    '">' +
    esc(tx('Done')) +
    '</button></h4><div class="lsActs">' +
    (done
      ? (canReopen(it) ? b('undo', tx('Not done after all'), 'p') : '') + b('del', tx('Remove'))
      : (today && !editing()
          ? b(
              'done',
              isRep(it)
                ? tx('Set {n} of {m} done', { n: repsDoneOf(it) + 1, m: it.reps! })
                : tx('Mark as done'),
              'p',
            )
          : '') +
        b('up', tx('Move up')) +
        b('down', tx('Move down')) +
        b('gap', tx('Break before it')) +
        (canAddInside(it) ? b('in', '+ ' + tx('inside')) : '') +
        b('del', tx('Remove'))) +
    '</div>' +
    insideHTML(it, false) +
    '<div class="ple" id="ple"></div><div class="opts"><button type="button" id="cx">' +
    tx('Close') +
    '</button></div></div>'
  openSheet()
  draw()
  box.scrollTop = 0
  $('cx').onclick = closeSheet
  $('cxTop').onclick = closeSheet
  const act: Record<string, () => void> = {
    undo: () => undo(it),
    done: () => {
      const snap = snapshotForUndo(it)
      if (isRep(it)) repDone(it)
      else markDone(it)
      showPlayDoneUndo(it, snap, true)
    },
    gap: () => openGap(it),
    in: () => openAddInside(it, () => openListEditor(id)),
    del: () => takeOff(it),
  }
  bindInside(box, () => openListEditor(id))
  const mark = () => {
    const o = openRows()
    box.querySelectorAll<HTMLButtonElement>('[data-a=up], [data-a=down]').forEach(x => {
      x.disabled = x.dataset.a === 'up' ? o[0] === it : o.at(-1) === it
    })
  }
  mark()
  box.querySelectorAll<HTMLButtonElement>('.lsActs button').forEach(x => {
    x.onclick = () => {
      const a = x.dataset.a!
      if (a === 'up' || a === 'down') {
        moveRow(it, a === 'up' ? -1 : 1)
        return mark()
      }
      if (a === 'gap' || a === 'in') return act[a]()
      closeSheet()
      act[a]()
    }
  })
  q<HTMLButtonElement>('.lsActs button:not(:disabled)', box)?.focus({ preventScroll: true })
}

export function closeListEditor() {
  sel = null
  if (document.getElementById('ple') && !sheet.hidden) closeSheet()
}

/** Keep the open sheet and quick add in step with the plan (after every render, and after a change in the sheet). */
export function syncListEditor() {
  bindQuick()
  const it = find(),
    e = document.getElementById('ple')
  if (!it || !e || sheet.hidden) return void (sel = null)
  if (
    e.dataset.id !== it.id ||
    e.dataset.done !== String(it.status === 'done') ||
    (it.status !== 'done' && e.dataset.parts !== partsKey(it))
  )
    return draw()
  if (it.status === 'done') return
  // refresh the values the user isn't typing in
  const set = (id: string, v: string) => {
    const el = document.getElementById(id) as HTMLInputElement | null
    if (el && document.activeElement !== el) el.value = v
  }
  set('pleN', title(it))
  syncTiming(it, 'pleAt')
  q('#pleSolo', e).textContent = soloText(it)
  set('pleM', String(it.m))
  const press = (id: string, v: string | number) =>
    e
      .querySelectorAll<HTMLElement>('#' + id + ' button')
      .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))))
  press('pleL', it.m)
  press('pleW', it.w)
  press('pleR', it.reps || 0)
  press('pleRar', leafRarity(it))
  q('#pleRarWhat', e).textContent = rarSays(it)
}

const partsKey = (it: Item) => PART_LIST.filter(p => shows(it, p)).join()

/** what the task's colour means and earns, in one line */
const rarSays = (it: Item) => prioSays(leafRarity(it)) + ' · +' + RARITY_XP[leafRarity(it)] + ' XP'
/** the four colours, by what they mean */
const rarChips = (it: Item) =>
  '<div class="ple-l">' +
  esc(tx('priority')) +
  ' <small id="pleRarWhat">' +
  esc(rarSays(it)) +
  '</small></div>' +
  pickTiles(
    'pleRar',
    RARITIES.map(r => [r.id, tx(rarityDef(r.id).hint), prioArt(r.id)]),
    leafRarity(it),
  )
const bindRar = (e: HTMLElement, it: Item, done: () => void) =>
  e.querySelectorAll<HTMLButtonElement>('#pleRar button').forEach(
    b =>
      (b.onclick = () => {
        it.prio = b.dataset.v
        done()
      }),
  )

/** A finished leaf: fix it after the fact. Times stay consistent (end = start + length); only this day changes. */
function drawDone(e: HTMLElement, it: Item) {
  const st = retroStart(it)
  e.innerHTML =
    '<p class="ple-note">' +
    tx('Correct what really happened. The tree, the finish time and your stats follow.') +
    '</p>' +
    '<label class="ple-l">' +
    tx('name') +
    '<input id="pleN" value="' +
    esc(title(it)) +
    '"></label>' +
    '<div class="ple-2"><label class="ple-l">' +
    tx('started') +
    '<input id="pleS" ' +
    clockAttrs() +
    ' value="' +
    (st != null ? hm(st) : '') +
    '"></label><label class="ple-l">' +
    tx('finished') +
    '<input id="pleE" ' +
    clockAttrs() +
    ' value="' +
    (it.doneAt && knownBy(it, 'e') !== 'unknown' ? hm(it.doneAt) : '') +
    '"></label></div>' +
    '<div class="ple-l">' +
    tx('length') +
    '<span class="ple-m"><input id="pleM" type="number" min="1" max="1440" value="' +
    it.m +
    '" aria-label="' +
    tx('Minutes') +
    '"> ' +
    tx('min') +
    '</span></div>' +
    '<div class="ple-l">' +
    tx('size') +
    '</div>' +
    pickTiles(
      'pleW',
      SIZES.map(([v, l]) => [v, tx(l), sizeArt(v)]),
      it.w,
    ) +
    rarChips(it) +
    '<p class="ple-why" id="pleWhy" role="status"></p>'
  const done = () => {
    save()
    render()
    draw()
  }
  const day = viewDate()
  $('pleN').onchange = () => {
    it.t = ($('pleN') as HTMLInputElement).value.trim() || title(it)
    done()
  }
  $('pleS').onchange = () => {
    const v = ($('pleS') as HTMLInputElement).value
    if (v) applyRetro(it, { start: atDate(v, day) })
    done()
  }
  $('pleE').onchange = () => {
    const v = ($('pleE') as HTMLInputElement).value
    if (v) applyRetro(it, { end: atDate(v, day) })
    done()
  }
  $('pleM').onchange = () => {
    const inp = $('pleM') as HTMLInputElement
    const raw = Math.round(+inp.value)
    if (!Number.isFinite(raw) || raw < 1) {
      inp.value = String(it.m)
      showNote(tx('Enter at least 1 minute'))
      return
    }
    if (raw > 1440) {
      applyRetro(it, { m: 1440 })
      done()
      showNote(tx('Maximum length is 24h (1440 min)'))
      return
    }
    applyRetro(it, { m: raw })
    done()
  }
  e.querySelectorAll<HTMLButtonElement>('#pleW button').forEach(
    b =>
      (b.onclick = () => {
        // a done leaf's size is a label only: no reps or blocks to re-check
        it.w = b.dataset.v as Size
        delete it.grid
        done()
      }),
  )
  bindRar(e, it, done)
}

const KIND_NAMES: Record<TimeKind, string> = {
  clock: 'fixed length',
  open: 'takes what it takes',
  fill: 'fills the gap',
}
/** The day's own parts, and the usual three to start from. */
const partNames = () => [
  ...new Set([
    ...(D().blocks || []).map(b => b.name),
    ...(D().blocks?.length ? [] : [tx('Work'), tx('Must-dos')]),
    ...(D().blocks?.some(b => b.role === 'free') ? [] : [tx('Free time')]),
  ]),
]

function draw() {
  const it = find(),
    e = document.getElementById('ple')
  if (!e) return
  if (!it || isViewingPast()) return closeListEditor()
  e.hidden = false
  e.dataset.id = it.id
  e.dataset.done = String(it.status === 'done')
  e.dataset.parts = partsKey(it)
  if (it.status === 'done') return drawDone(e, it)
  e.innerHTML =
    '<label class="ple-l">' +
    tx('name') +
    '<input id="pleN" value="' +
    esc(title(it)) +
    '"></label>' +
    '<div class="ple-l">' +
    tx('starts') +
    timingHTML(it, 'pleAt') +
    '</div><p class="ple-note" id="pleSolo">' +
    esc(soloText(it)) +
    '</p>' +
    '<div class="ple-l">' +
    tx('length') +
    ' <small>' +
    tx('scroll to change') +
    '</small><span class="ple-m"><input id="pleM" type="number" min="1" max="1440" value="' +
    it.m +
    '" aria-label="' +
    tx('Minutes') +
    '"> ' +
    tx('min') +
    '</span></div>' +
    chips('pleL', LENS, it.m, (v: number) => (v < 60 ? v + 'm' : v / 60 + 'h')) +
    chips('pleK', KINDS, it.kind || 'clock', (v: TimeKind) => tx(KIND_NAMES[v])) +
    rarChips(it) +
    '<div class="ple-l">' +
    tx('add or remove') +
    '</div>' +
    partsHTML(it) +
    '<p class="ple-why" id="pleWhy" role="status"></p>' +
    (shows(it, 'sets')
      ? '<div class="ple-l">' +
        tx('sets') +
        '</div>' +
        chips('pleR', [1, 2, 3, 4, 5, 6], it.reps || 0, (v: number) => String(v))
      : '') +
    (shows(it, 'counter') ? '<div class="ple-l">' + tx('count up to') + '</div>' + counterHTML(it) : '') +
    (shows(it, 'details')
      ? '<div class="ple-l">' + tx('details') + '</div><div class="flds">' + fieldsHTML(it) + '</div>'
      : '') +
    '<details class="ple-more"' +
    (moreOpen ? ' open' : '') +
    '><summary>' +
    tx('more') +
    '</summary>' +
    '<div class="ple-l">' +
    tx('size') +
    ' <small>' +
    tx('scroll to change') +
    '</small></div>' +
    pickTiles(
      'pleW',
      SIZES.map(([v, l]) => [v, tx(l), sizeArt(v)]),
      it.w,
    ) +
    '<div class="ple-l">' +
    tx('part of the day') +
    '</div>' +
    chips('pleB', ['', ...partNames()], it.block || '', (v: string) => esc(v || tx('none'))) +
    '<div class="ple-b"><button id="pleGp" aria-label="' +
    tx('Group with the task before') +
    '">' +
    tx('⤒ group with previous') +
    '</button><button id="pleGn" aria-label="' +
    tx('Group with the task after') +
    '">' +
    tx('⤓ group with next') +
    '</button></div>' +
    '<div class="ple-b"><button id="pleMod">' +
    tx('+ add activity') +
    '</button><button id="pleMore">' +
    tx('more options') +
    '</button></div></details>'
  const why = (t: string, row: string) => {
    $('pleWhy').textContent = t
    shake(q('#' + row, e))
  }
  const done = () => {
    $('pleWhy').textContent = ''
    save()
    render()
  }
  bindParts(
    e,
    it,
    p => {
      draw()
      if (p === 'details') q<HTMLButtonElement>('.addf', e)?.click()
    },
    text => {
      $('pleWhy').textContent = text
      shake(q('.parts', e))
    },
  )
  if (q('.flds', e)) bindFields(e, it)
  const more = q<HTMLDetailsElement>('.ple-more', e)
  more.ontoggle = () => (moreOpen = more.open)
  $('pleN').onchange = () => {
    it.t = ($('pleN') as HTMLInputElement).value.trim() || title(it)
    done()
  }
  bindTiming(it, 'pleAt')
  $('pleM').onchange = () => {
    const inp = $('pleM') as HTMLInputElement
    const raw = Math.round(+inp.value)
    if (!Number.isFinite(raw) || raw < 1) {
      inp.value = String(it.m)
      showNote(tx('Enter at least 1 minute'))
      return
    }
    if (raw > 1440) {
      it.m = 1440
      inp.value = '1440'
      done()
      showNote(tx('Maximum length is 24h (1440 min)'))
      return
    }
    it.m = raw
    done()
  }
  e.querySelectorAll<HTMLButtonElement>('#pleL button').forEach(
    b =>
      (b.onclick = () => {
        it.m = +b.dataset.v!
        done()
      }),
  )
  e.querySelectorAll<HTMLButtonElement>('#pleK button').forEach(
    b =>
      (b.onclick = () => {
        if (b.dataset.v !== 'clock' && isRep(it))
          return why(tx('a task with sets has a fixed length'), 'pleK')
        setKind(it, b.dataset.v as TimeKind)
        done()
        draw()
      }),
  )
  e.querySelectorAll<HTMLButtonElement>('#pleB button').forEach(
    b =>
      (b.onclick = () => {
        const name = b.dataset.v!
        if (!name) delete it.block
        else {
          it.block = name
          const d = D()
          d.blocks ||= []
          if (!d.blocks.some(x => x.name === name)) d.blocks.push({ name, role: guessRole(name) })
        }
        done()
        draw()
      }),
  )
  e.querySelectorAll<HTMLButtonElement>('#pleW button').forEach(
    b =>
      (b.onclick = () => {
        const w = b.dataset.v as Size,
          no = tx(resizeBlock(it, w))
        if (no) return why(no, 'pleW')
        resize(it, w)
        delete it.grid
        done()
      }),
  )
  e.querySelectorAll<HTMLButtonElement>('#pleR button').forEach(
    b =>
      (b.onclick = () => {
        const r = setReps(it, +b.dataset.v!)
        if (r === 'locked')
          return why(
            !sizeAllowsReps(it.w)
              ? tx('small tasks have no sets: make it medium or bigger')
              : tx('finished sets stay'),
            'pleR',
          )
        if (r === 'completed') finishRead(it)
        done()
      }),
  )
  bindRar(e, it, done)
  // grouping: dragging a leaf onto another one puts it inside instead
  const open = () =>
    topLevel(D().items).filter(i => i.status !== 'done' && i.status !== 'dropped' && !i.draft)
  const near = (dir: -1 | 1) => {
    const o = open()
    return o[o.indexOf(it) + dir]
  }
  const gp = $('pleGp') as HTMLButtonElement,
    gn = $('pleGn') as HTMLButtonElement
  gp.disabled = !near(-1)
  gn.disabled = !near(1)
  gp.onclick = () => {
    const p = near(-1)
    if (p && groupByDrop(D().items, it.id, p.id).ok) done()
  }
  gn.onclick = () => {
    const n = near(1)
    if (n && groupByDrop(D().items, n.id, it.id).ok) done()
  }
  $('pleMore').onclick = () => openDur(it)
  // a module: this leaf's template, with details to track (book, sets, links), its default length and size
  $('pleMod').onclick = () => {
    const id = moduleIdOf(it),
      has = !!findModule(id)
    openModule(has ? id : undefined, {
      prefill: has
        ? undefined
        : {
            name: title(it),
            icon: it.ic || undefined,
            minutes: it.m,
            size: sizeName(it.w),
            reps: isRep(it) ? it.reps : undefined,
            description: it.d || undefined,
            type: typeOf(it),
            goal: it.goal,
            unit: it.unit,
          },
      onSaved: () => render(),
    })
  }
  // the mouse wheel steps the time (15 min), the length and the size, like a dial
  dial($('pleAt'), up => {
    const base = typeof it.at === 'number' ? it.at : (project().map[it.id] ?? Date.now())
    it.at = Math.round(base / 9e5) * 9e5 + (up ? 9e5 : -9e5)
    done()
  })
  dial(q('.ple-m', e), up => {
    const nx = up ? LENS.find(v => v > it.m) : [...LENS].reverse().find(v => v < it.m)
    if (nx) it.m = nx
    done()
  })
  dial(q('#pleW', e), up => {
    const order = SIZES.map(s => s[0]),
      w = order[order.indexOf(it.w) + (up ? 1 : -1)]
    if (!w) return
    const no = tx(resizeBlock(it, w))
    if (no) return why(no, 'pleW')
    resize(it, w)
    delete it.grid
    done()
  })
  syncListEditor()
}

const QUICK_LEN_CYCLE = [15, 25, 30, 45, 60, 90]
let quickLen = 30

/** Touch-first quick-add bar: Name + tappable Length + optional Time + Add & Pick buttons. */
function bindQuick() {
  const inp = document.getElementById('plQ') as HTMLInputElement | null
  if (!inp || inp.dataset.bound) return
  inp.dataset.bound = '1'
  const lenBtn = document.getElementById('plQLen') as HTMLButtonElement | null
  const timeInp = document.getElementById('plQTime') as HTMLInputElement | null
  const addBtn = document.getElementById('plQAdd') as HTMLButtonElement | null

  const submit = () => {
    const raw = inp.value.trim()
    if (!raw) {
      inp.focus()
      shake(inp)
      showNote(tx('Type a task name first'))
      return
    }
    const hasExplicitTime = !!timeInp?.value
    const p = parseQuick(raw, true, !hasExplicitTime)
    const { name, ...said } = splitTyped(p?.t || raw)
    const mins = p?.m || quickLen
    const w: Size = p?.w || (p?.reps ? 'mid' : mins >= 45 ? 'major' : mins >= 25 ? 'mid' : 'minor')
    const it = addTemplate({
      k: 'c',
      t: name,
      m: mins,
      w,
      ic: '',
      reps: sizeAllowsReps(w) ? p?.reps : undefined,
    } as never)
    it.extra = true
    putTyped(it, said)
    const fixedTime = timeInp?.value || p?.at
    if (fixedTime) it.at = clockAtForDay(fixedTime, it.id)
    S.rowCache.clear()
    save()
    render()
    inp.value = ''
    if (timeInp) timeInp.value = ''
    q('#plo li[data-id="' + CSS.escape(it.id) + '"]')?.scrollIntoView({ block: 'center' })
  }

  inp.onkeydown = e => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    submit()
  }
  if (lenBtn) {
    lenBtn.textContent = quickLen + 'm'
    lenBtn.onclick = () => {
      const idx = QUICK_LEN_CYCLE.indexOf(quickLen)
      quickLen = QUICK_LEN_CYCLE[(idx + 1) % QUICK_LEN_CYCLE.length]
      lenBtn.textContent = quickLen + 'm'
    }
  }
  if (addBtn) addBtn.onclick = submit
  const more = document.getElementById('plMore')
  if (more) more.onclick = () => openAdd(undefined, more)
}

/** Wheel over an element: up or down steps its value (the page doesn't scroll while over it). */
export function dial(el: HTMLElement, step: (up: boolean) => void) {
  el.classList.add('dial')
  let last = 0
  el.addEventListener(
    'wheel',
    e => {
      e.preventDefault()
      const now = Date.now()
      if (now - last < 60) return // one step per notch, even on fast wheels
      last = now
      step(e.deltaY < 0)
      el.classList.remove('tick')
      void el.offsetWidth
      el.classList.add('tick')
    },
    { passive: false },
  )
}
