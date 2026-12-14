// Power-user editing in the list sidebar (edit mode): a quick-add line ("gym 45m 9:00 big" + Enter) and an inline
// editor for the selected leaf (name, pinned start, length, size, reps, remove), instead of pop-up sheets. Every
// change saves and redraws the tree straight away.
import { findModule, moduleIdOf } from '../../core/modules'
import { openModule } from '../modules/modules'
import { questSignal } from '../onboarding/quest'
import type { Item, Size } from '../../core/types'
import { D, isPlay, isRep, title } from '../../core/plan'
import { parseQuick } from '../../core/quick'
import { resize, resizeBlock, setReps, sizeAllowsReps } from '../../core/reps'
import { save } from '../../core/store'
import { atToday, hm } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { render } from '../render'
import { addChoices, addTemplate, openAdd } from '../sheets/add'
import type { CardTpl } from '../../core/types'
import { CATS, EXTRAS } from '../../core/content'
import { project } from '../../core/plan'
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

const find = () => (sel ? D().items.find(i => i.id === sel && i.status !== 'dropped') : undefined)

const chips = (id: string, vals: (string | number)[], on: string | number, label: (v: never) => string) =>
  '<div class="chips ple-c" id="' +
  id +
  '">' +
  vals
    .map(
      v =>
        '<button data-v="' +
        v +
        '" aria-pressed="' +
        (v === on) +
        '">' +
        esc(label(v as never)) +
        '</button>',
    )
    .join('') +
  '</div>'

export function openListEditor(id: string) {
  sel = id
  questSignal('listEdit')
  draw()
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
  if (!it || isPlay() || it.status === 'done') return closeListEditor()
  document
    .querySelectorAll('#plo li')
    .forEach(l => l.classList.toggle('sel', (l as HTMLElement).dataset.id === sel))
  const e = document.getElementById('ple')
  if (!e || e.hidden || e.dataset.id !== it.id) return draw()
  // refresh the values the user isn't typing in
  const set = (id: string, v: string) => {
    const el = document.getElementById(id) as HTMLInputElement | null
    if (el && document.activeElement !== el) el.value = v
  }
  set('pleN', title(it))
  set('pleAt', typeof it.at === 'number' ? hm(it.at) : '')
  set('pleM', String(it.m))
  const press = (id: string, v: string | number) =>
    e
      .querySelectorAll<HTMLElement>('#' + id + ' button')
      .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))))
  press('pleL', it.m)
  press('pleW', it.w)
  press('pleR', it.reps || 0)
  q('#pleR', e).classList.toggle('off', !sizeAllowsReps(it.w))
}

function draw() {
  const it = find(),
    e = document.getElementById('ple')
  if (!e) return
  if (!it || isPlay()) return closeListEditor()
  e.hidden = false
  e.dataset.id = it.id
  e.innerHTML =
    '<div class="ple-h"><b>edit</b><button id="pleX" aria-label="Close the editor">×</button></div>' +
    '<label class="ple-l">name<input id="pleN" value="' +
    esc(title(it)) +
    '"></label>' +
    '<label class="ple-l">starts at <small>scroll to change · pinned · empty = follows</small><input id="pleAt" type="time" value="' +
    (typeof it.at === 'number' ? hm(it.at) : '') +
    '"></label>' +
    '<div class="ple-l">length <small>scroll to change</small><span class="ple-m"><input id="pleM" type="number" min="1" max="1440" value="' +
    it.m +
    '" aria-label="Minutes"> min</span></div>' +
    chips('pleL', LENS, it.m, (v: number) => (v < 60 ? v + 'm' : v / 60 + 'h')) +
    '<div class="ple-l">size <small>scroll to change</small></div>' +
    chips(
      'pleW',
      SIZES.map(s => s[0]),
      it.w,
      (v: Size) => SIZES.find(s => s[0] === v)![1],
    ) +
    '<div class="ple-l">reps <small>0 = off</small></div>' +
    chips('pleR', [0, 1, 2, 3, 4, 5, 6], it.reps || 0, (v: number) => String(v)) +
    '<p class="ple-why" id="pleWhy" role="status"></p>' +
    '<div class="ple-b"><button id="pleMod">+ add module</button><button id="pleMore">more options</button><button id="pleDel">remove</button></div>'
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
  $('pleN').onchange = () => {
    it.t = ($('pleN') as HTMLInputElement).value.trim() || title(it)
    done()
  }
  $('pleAt').onchange = () => {
    const v = ($('pleAt') as HTMLInputElement).value
    if (v) it.at = atToday(v)
    else delete it.at
    done()
  }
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
  e.querySelectorAll<HTMLButtonElement>('#pleW button').forEach(
    b =>
      (b.onclick = () => {
        const w = b.dataset.v as Size,
          no = resizeBlock(it, w)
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
              ? 'small leaves have no reps: make it medium or bigger'
              : 'ticked reps stay',
            'pleR',
          )
        if (r === 'completed') finishRead(it)
        done()
      }),
  )
  $('pleMore').onclick = () => openDur(it)
  // a module: this leaf's template, with details to track (book, sets, links), its default length and size
  $('pleMod').onclick = () => {
    const id = moduleIdOf(it)
    openModule(findModule(id) ? id : undefined, { onSaved: () => render() })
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
    const no = resizeBlock(it, w)
    if (no) return why(no, 'pleW')
    resize(it, w)
    delete it.grid
    done()
  })
  let armed = false
  $('pleDel').onclick = () => {
    if (!armed) {
      armed = true
      $('pleDel').textContent = 'tap again to remove'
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
    if (p.at) it.at = atToday(p.at)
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
        esc(name) +
        '</h5><div class="ple-ts">' +
        ts.map(tile).join('') +
        '</div></div>'
      : ''
  e.hidden = false
  e.dataset.id = ''
  e.innerHTML =
    '<div class="ple-h"><b>add</b><button id="pleX" aria-label="Close">×</button></div>' +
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
    '<button class="ple-full" id="pleFull">your own name, details, paste a plan…</button>'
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
