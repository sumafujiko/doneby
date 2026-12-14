// Power-user editing in the list sidebar (edit mode): a quick-add line ("gym 45m 9:00 big" + Enter) and an inline
// editor for the selected leaf (name, pinned start, length, size, reps, remove), instead of pop-up sheets. Every
// change saves and redraws the tree straight away.
import type { Item, Size } from '../../core/types'
import { D, isPlay, isRep, title } from '../../core/plan'
import { parseQuick } from '../../core/quick'
import { resize, resizeBlock, setReps, sizeAllowsReps } from '../../core/reps'
import { save } from '../../core/store'
import { atToday, hm } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { render } from '../render'
import { addTemplate, openAdd } from '../sheets/add'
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
    '<label class="ple-l">starts at <small>pinned · empty = follows the one before</small><input id="pleAt" type="time" value="' +
    (typeof it.at === 'number' ? hm(it.at) : '') +
    '"></label>' +
    '<div class="ple-l">length<span class="ple-m"><input id="pleM" type="number" min="1" max="1440" value="' +
    it.m +
    '" aria-label="Minutes"> min</span></div>' +
    chips('pleL', LENS, it.m, (v: number) => (v < 60 ? v + 'm' : v / 60 + 'h')) +
    '<div class="ple-l">size</div>' +
    chips(
      'pleW',
      SIZES.map(s => s[0]),
      it.w,
      (v: Size) => SIZES.find(s => s[0] === v)![1],
    ) +
    '<div class="ple-l">reps <small>0 = off</small></div>' +
    chips('pleR', [0, 1, 2, 3, 4, 5, 6], it.reps || 0, (v: number) => String(v)) +
    '<p class="ple-why" id="pleWhy" role="status"></p>' +
    '<div class="ple-b"><button id="pleMore">more options</button><button id="pleDel">remove</button></div>'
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
  if (more) more.onclick = () => openAdd()
}
