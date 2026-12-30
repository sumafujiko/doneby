// Power-user editing in the list sidebar (edit mode): a quick-add line ("gym 45m 9:00 big" + Enter) and an inline
// editor for the selected leaf (name, pinned start, length, size, reps, remove), instead of pop-up sheets. Every
// change saves and redraws the tree straight away.
import { KINDS, guessRole } from '../../core/kind'
import { setKind } from '../../core/plan'
import type { TimeKind } from '../../core/format'
import { clockAttrs } from '../clock'
import { findModule, moduleIdOf } from '../../core/modules'
import { groupByDrop } from '../../core/groups'
import { openModule } from '../modules/modules'
import type { CardTpl, Item, Size } from '../../core/types'
import { CATS, EXTRAS } from '../../core/content'
import { D, isPlay, isRep, isViewingPast, project, title, viewDate } from '../../core/plan'
import { sizeName } from '../../core/modules'
import { typeOf } from '../../core/taskType'
import { parseQuick } from '../../core/quick'
import { resize, resizeBlock, setReps, sizeAllowsReps } from '../../core/reps'
import { save } from '../../core/store'
import { atDate, hm } from '../../core/time'
import { applyRetro, retroStart } from '../../core/retro'
import { RARITIES, rarityDef } from '../../core/themes'
import { RARITY_XP } from '../../core/xp'
import { $, esc, q } from '../../core/util'
import { render } from '../render'
import { bindFields, fieldsHTML } from '../fields'
import { PART_LIST, bindParts, counterHTML, partsHTML, shows } from '../parts'
import { bindTiming, soloText, syncTiming, timingHTML } from '../timing'
import { tx } from '../settings/lang'
import { leafRarity } from '../themes/rarity'
import { addChoices, addTemplate, openAdd } from '../sheets/add'
import { openDur, shake } from '../sheets/sheet'
import { finishRead, stopTimer } from '../spine/actions'

const LENS = [5, 10, 15, 30, 45, 60, 90, 120, 240, 480]
const SIZES: [Size, string][] = [
  ['minor', 'small'],
  ['mid', 'medium'],
  ['major', 'big'],
  ['xl', 'anchor'],
]

/** the leaf being edited in the sidebar */
let sel: string | null = null
/** the rarer choices (size, rarity, grouping) stay open once opened */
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

export function openListEditor(id: string) {
  sel = id
  draw()
  // on a touch screen the keyboard would cover the editor: there the name waits for a tap
  if (matchMedia('(pointer: coarse)').matches) return
  q<HTMLInputElement>('#pleN')?.focus()
  q<HTMLInputElement>('#pleN')?.select()
}

export function closeListEditor() {
  sel = null
  const e = document.getElementById('ple')
  if (e) e.hidden = true
  document.querySelectorAll('#plo li.sel').forEach(l => l.classList.remove('sel'))
}

/** Keep the editor and quick add in step with the plan (after every list render). */
export function syncListEditor() {
  bindQuick()
  const it = find()
  if (!it || isViewingPast() || (isPlay() && it.status !== 'done')) return closeListEditor()
  document
    .querySelectorAll('#plo li')
    .forEach(l => l.classList.toggle('sel', (l as HTMLElement).dataset.id === sel))
  const e = document.getElementById('ple')
  if (
    !e ||
    e.hidden ||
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
  press('pleRar', it.rar || '')
  q('#pleRarWhat', e).textContent = rarSays(it)
}

const partsKey = (it: Item) => PART_LIST.filter(p => shows(it, p)).join()

/** what the leaf's rarity means and earns, in one line */
const rarSays = (it: Item) => {
  const r = rarityDef(leafRarity(it))
  return tx(r.name) + ': ' + tx(r.hint) + ' · +' + RARITY_XP[r.id] + ' XP'
}
/** the rarity chips: "by size" or one of the four, with what the current one means */
const rarChips = (it: Item) =>
  '<div class="ple-l">' +
  esc(tx('rarity')) +
  ' <small id="pleRarWhat">' +
  esc(rarSays(it)) +
  '</small></div>' +
  chips('pleRar', [''].concat(RARITIES.map(r => r.id)), it.rar || '', (v: string) =>
    v ? tx(RARITIES.find(r => r.id === v)!.name) : tx('by size'),
  )
const bindRar = (e: HTMLElement, it: { rar?: string }, done: () => void) =>
  e.querySelectorAll<HTMLButtonElement>('#pleRar button').forEach(
    b =>
      (b.onclick = () => {
        if (b.dataset.v) it.rar = b.dataset.v
        else delete it.rar
        done()
      }),
  )

/** A finished leaf: fix it after the fact. Times stay consistent (end = start + length); only this day changes. */
function drawDone(e: HTMLElement, it: Item) {
  const st = retroStart(it)
  e.innerHTML =
    '<div class="ple-h"><b>' +
    tx('fix (done)') +
    '</b><button id="pleX" aria-label="' +
    tx('Close the editor') +
    '">×</button></div>' +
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
    (it.doneAt ? hm(it.doneAt) : '') +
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
    chips(
      'pleW',
      SIZES.map(s => s[0]),
      it.w,
      (v: Size) => tx(SIZES.find(s => s[0] === v)![1]),
    ) +
    rarChips(it) +
    '<p class="ple-why" id="pleWhy" role="status"></p>'
  const done = () => {
    save()
    render()
    draw()
  }
  const day = viewDate()
  $('pleX').onclick = closeListEditor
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
    const v = Math.round(+($('pleM') as HTMLInputElement).value)
    if (v >= 1 && v <= 1440) applyRetro(it, { m: v })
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
  if (!it || isViewingPast() || (isPlay() && it.status !== 'done')) return closeListEditor()
  e.hidden = false
  e.dataset.id = it.id
  e.dataset.done = String(it.status === 'done')
  e.dataset.parts = partsKey(it)
  document
    .querySelectorAll('#plo li')
    .forEach(l => l.classList.toggle('sel', (l as HTMLElement).dataset.id === sel))
  if (it.status === 'done') return drawDone(e, it)
  e.innerHTML =
    '<div class="ple-h"><b>' +
    tx('edit') +
    '</b><button id="pleX" aria-label="' +
    tx('Close the editor') +
    '">×</button></div>' +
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
    '<div class="ple-b"><button id="pleDel">' +
    tx('remove') +
    '</button></div>' +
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
    chips(
      'pleW',
      SIZES.map(s => s[0]),
      it.w,
      (v: Size) => tx(SIZES.find(s => s[0] === v)![1]),
    ) +
    rarChips(it) +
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
  $('pleX').onclick = closeListEditor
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
    const v = Math.round(+($('pleM') as HTMLInputElement).value)
    if (v >= 1 && v <= 1440) it.m = v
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
  // the keyboard way to group (the tree's drag-onto-a-leaf does the same)
  const open = () => D().items.filter(i => i.status !== 'done' && i.status !== 'dropped' && !i.draft)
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
  let armed = false
  $('pleDel').onclick = () => {
    if (!armed) {
      armed = true
      $('pleDel').textContent = tx('tap again to remove')
      $('pleDel').classList.add('arm')
      return
    }
    const d = D()
    d.items.splice(d.items.indexOf(it), 1)
    if (isRep(it)) stopTimer()
    closeListEditor()
    save()
    render()
  }
  syncListEditor()
}

/** The quick-add line: Enter adds the leaf at the end of the plan and selects it. */
function bindQuick() {
  const inp = document.getElementById('plQ') as HTMLInputElement | null
  if (!inp || inp.dataset.bound) return
  inp.dataset.bound = '1'
  inp.onkeydown = e => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const p = parseQuick(inp.value)
    if (!p) return shake(inp)
    const w: Size = p.w || (p.reps ? 'mid' : 'minor')
    const it = addTemplate({
      k: 'c',
      t: p.t,
      m: p.m || 30,
      w,
      ic: '',
      reps: sizeAllowsReps(w) ? p.reps : undefined,
    } as never)
    it.extra = true
    if (p.at) it.at = atDate(p.at, viewDate())
    save()
    render()
    inp.value = ''
    sel = it.id
    draw()
    inp.focus()
  }
  const more = document.getElementById('plMore')
  if (more) more.onclick = () => openPicker()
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

/** The activity picker in the sidebar: built-ins by group and your own; one click adds it and opens its editor. */
function openPicker() {
  const e = document.getElementById('ple')
  if (!e) return
  sel = null
  document.querySelectorAll('#plo li.sel').forEach(l => l.classList.remove('sel'))
  const { gen, mods, lib } = addChoices(),
    pool: CardTpl[] = []
  const tile = (t: CardTpl) => {
    pool.push(t)
    return (
      '<button class="ple-t" data-i="' +
      (pool.length - 1) +
      '"><span aria-hidden="true">' +
      esc(t.ic || '•') +
      '</span><b>' +
      esc(t.t) +
      '</b><small>' +
      t.m +
      'm</small></button>'
    )
  }
  const catOf = (t: CardTpl) => {
    const key = t.k || t.id || EXTRAS.find(x => x.t === t.t)?.id || ''
    return CATS.find(c => c[1].includes(key))?.[0] || 'Other'
  }
  const group = (name: string, ts: CardTpl[]) =>
    ts.length
      ? '<div class="ple-g"><h5>' +
        esc(tx(name)) +
        '</h5><div class="ple-ts">' +
        ts.map(tile).join('') +
        '</div></div>'
      : ''
  e.hidden = false
  e.dataset.id = ''
  e.innerHTML =
    '<div class="ple-h"><b>' +
    tx('add') +
    '</b><button id="pleX" aria-label="' +
    tx('Close') +
    '">×</button></div>' +
    CATS.map(c => c[0])
      .concat('Other')
      .map(c =>
        group(
          c,
          gen.filter(t => catOf(t) === c),
        ),
      )
      .join('') +
    group('Yours', mods.concat(lib)) +
    '<button class="ple-full" id="pleFull">' +
    tx('your own name, details, paste a plan…') +
    '</button>'
  $('pleX').onclick = closeListEditor
  $('pleFull').onclick = () => openAdd()
  e.querySelectorAll<HTMLButtonElement>('.ple-t').forEach(
    b =>
      (b.onclick = () => {
        const t = Object.assign({}, pool[+b.dataset.i!], { w: pool[+b.dataset.i!].w || 'mid' })
        if (!sizeAllowsReps(t.w!)) {
          delete t.reps
          delete t.rest
        }
        const it = addTemplate(t)
        save()
        render()
        sel = it.id
        draw()
      }),
  )
}
