// The module editor: every activity you can add (built-in and yours), and one module's details.
// Editing a built-in saves your own copy with the same id, which overrides it; "Reset" brings the built-in back.
// Cards already on today's spine keep what they were made with; edits apply to new cards, Add and imports.
import { checkFile } from '../../core/format'
import type { Field, FieldType, Module, RarityName, SizeName } from '../../core/format'
import { RARITY_IDS } from '../../core/themes'
import {
  allModules,
  builtinModules,
  moduleTemplate,
  removeUserModule,
  saveUserModules,
  slug,
  userModule,
} from '../../core/modules'
import { D, DATE, mkFrom } from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { $, esc, q } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { downloadText, openImport } from '../io/io'
import { modulesFile } from '../../core/exchange'
import { advance } from '../spine/actions'
import { box, chipRow, closeSheet, openSheet, stepper } from '../sheets/sheet'

const SIZES: SizeName[] = ['small', 'medium', 'big', 'anchor']
const RARITY_OPTS = ['auto', ...RARITY_IDS]
const TYPES: FieldType[] = ['text', 'number', 'choice', 'tags']

/** Rarity pips: one, two, three or four square pixels for small, medium, big, anchor. */
export const pips = (s?: SizeName) =>
  '<i class="pips r-' +
  (s || 'medium') +
  '" aria-label="' +
  (s || 'medium') +
  '">' +
  '<b></b>'.repeat(s === 'anchor' ? 4 : 3) +
  '</i>'

const isBuiltin = (id: string) => builtinModules().some(m => m.id === id)

/** The list of modules. */
export function openModules() {
  const mods = allModules().sort((a, b) => a.name.localeCompare(b.name))
  box.innerHTML =
    '<h4>Modules</h4><p class="hint">Everything you can add to a day. Change a built-in one and your version is used from then on.</p>' +
    '<div class="mlist">' +
    mods
      .map(
        m =>
          '<button class="mrow" data-id="' +
          esc(m.id) +
          '"><span class="mi">' +
          esc(m.icon || '·') +
          '</span><span class="mn"><b>' +
          esc(m.name) +
          '</b><small>' +
          esc(meta(m)) +
          '</small></span>' +
          pips(m.size) +
          '<em>' +
          (userModule(m.id) ? (isBuiltin(m.id) ? 'changed' : 'yours') : 'built-in') +
          '</em></button>',
      )
      .join('') +
    '</div>' +
    '<div class="opts"><button class="p" id="mNew">+ New module</button>' +
    '<button id="mOut">Export modules (.doneby.json)<small>yours and the built-in ones, with their fields</small></button>' +
    '<button id="mIn">Import modules<small>from a .doneby.json file, e.g. one an AI wrote</small></button>' +
    '<button id="cx">Close</button></div>'
  openSheet()
  box.querySelectorAll<HTMLElement>('.mrow').forEach(b => (b.onclick = () => openModule(b.dataset.id!)))
  $('mNew').onclick = () => openModule()
  $('mOut').onclick = async () => {
    if (await downloadText('doneby modules ' + DATE + '.doneby.json', JSON.stringify(modulesFile(), null, 2)))
      $('mOut').innerHTML = 'Exported ' + PX_CHECK
  }
  $('mIn').onclick = () => openImport()
  $('cx').onclick = closeSheet
}

const meta = (m: Module) =>
  (m.reps ? m.reps + ' × ' + m.minutes + ' min' : m.minutes + ' min') +
  (m.fields && m.fields.length ? ' · ' + m.fields.map(f => f.label).join(', ') : '')

export interface ModuleEditorOpts {
  onBack?: () => void
  onSaved?: (m: Module) => void
  afterId?: string
}

/** One module's details. With no id, a new module. */
export function openModule(id?: string, opts?: ModuleEditorOpts) {
  const base = id ? allModules().find(m => m.id === id) : undefined
  const m: Module = base
    ? JSON.parse(JSON.stringify(base))
    : { id: '', name: '', icon: '', size: 'medium', minutes: 30, fields: [] }
  const isNew = !base,
    over = !!(id && userModule(id) && isBuiltin(id)),
    mine = !!(id && userModule(id) && !isBuiltin(id))
  m.fields = m.fields || []
  m.links = m.links || []
  const st = stepper(
    m.reps ? 'each rep' : 'length',
    m.minutes,
    [15, 25, 30, 45, 60],
    1,
    'min',
    v => (m.minutes = v),
  )
  box.innerHTML =
    '<h4>' +
    (isNew ? 'New module' : 'Edit module') +
    '</h4>' +
    '<div class="fld mfld"><input id="mdI" maxlength="4" value="' +
    esc(m.icon || '') +
    '" placeholder="🙂" aria-label="Icon"><input id="mdN" value="' +
    esc(m.name) +
    '" placeholder="Name" aria-label="Name"></div>' +
    '<p>size</p>' +
    chipRow('mdS', SIZES, m.size || 'medium') +
    '<p>rarity tier · auto follows leaf size</p>' +
    chipRow('mdT', RARITY_OPTS, m.rarity || 'auto') +
    '<div id="mdSt">' +
    st.h +
    '</div>' +
    '<p>sets / reps · 0 = off</p>' +
    chipRow('mdR', [0, 1, 2, 3, 4, 5, 6, 8, 10, 12], m.reps || 0) +
    '<p>note on the card</p><div class="fld one"><input id="mdD" value="' +
    esc(m.description || '') +
    '" placeholder="e.g. One deck, then stop." aria-label="Note on the card"></div>' +
    '<p>smaller version · offered when you skip</p><div class="fld"><input id="mdSn" value="' +
    esc(m.smaller?.name || '') +
    '" placeholder="e.g. Quick read" aria-label="Smaller version name"><input id="mdSm" type="number" inputmode="numeric" min="1" value="' +
    (m.smaller?.minutes || '') +
    '" placeholder="min" aria-label="Smaller version minutes"></div>' +
    '<p>details to track</p><div id="mdF" class="mdf"></div><button class="addf" id="mdFa">+ add a detail</button>' +
    '<p>links on the card</p><div id="mdL" class="mdf"></div><button class="addf" id="mdLa">+ add a link</button>' +
    '<div id="mdE" class="iOut" aria-live="polite"></div>' +
    '<div class="opts"><button class="p" id="mdSave">Save</button>' +
    '<button id="mdAdd">Save and add to today</button>' +
    (over
      ? '<button id="mdDel">Reset to built-in<small>your changes to this module are removed</small></button>'
      : '') +
    (mine ? '<button id="mdDel">Delete module<small>cards already made from it stay</small></button>' : '') +
    '<button id="mdBack">Back</button></div>'
  openSheet()
  st.bind($('mdSt'))
  chips('mdS', v => (m.size = v as SizeName))
  chips('mdT', v => {
    if (v === 'auto') delete m.rarity
    else m.rarity = v as RarityName
  })
  chips('mdR', v => {
    m.reps = +v || undefined
    q('p', $('mdSt')).textContent = m.reps ? 'each rep' : 'length'
  })
  const drawFields = () => {
    $('mdF').innerHTML = m.fields!.map((f, i) => fieldRow(f, i)).join('')
    bindRows(
      'mdF',
      i => m.fields!.splice(i, 1),
      drawFields,
      (i, k, v) => {
        const f = m.fields![i] as Field & Record<string, unknown>
        if (k === 'options')
          f.options = String(v)
            .split(',')
            .map(s => s.trim())
            .filter(Boolean)
        else if (k === 'type') {
          f.type = v as FieldType
          drawFields()
        } else f[k] = String(v) || undefined
        if (k === 'label' && !f.key) f.key = keyOf(String(v))
      },
    )
  }
  const drawLinks = () => {
    $('mdL').innerHTML = m.links!.map((l, i) => linkRow(l, i)).join('')
    bindRows(
      'mdL',
      i => m.links!.splice(i, 1),
      drawLinks,
      (i, k, v) => {
        ;(m.links![i] as Record<string, string>)[k] = String(v)
      },
    )
  }
  drawFields()
  drawLinks()
  $('mdFa').onclick = () => {
    m.fields!.push({ key: '', label: '', type: 'text' })
    drawFields()
    q<HTMLInputElement>('#mdF .mfr:last-child input', box)?.focus()
  }
  $('mdLa').onclick = () => {
    m.links!.push({ name: '', url: 'https://' })
    drawLinks()
  }
  const collect = (): Module | null => {
    m.name = $('mdN').value.trim()
    m.icon = $('mdI').value.trim() || undefined
    m.description = $('mdD').value.trim() || undefined
    const sn = $('mdSn').value.trim(),
      sm = parseInt($('mdSm').value)
    m.smaller = sn && sm > 0 ? { name: sn, minutes: sm } : undefined
    if (!m.id) m.id = uniqueId(slug(m.name || 'module'))
    m.fields = m.fields!.filter(f => f.label.trim()).map(f => ({ ...f, key: f.key || keyOf(f.label) }))
    m.links = m.links!.filter(l => l.name.trim() && /^https?:\/\/./i.test(l.url))
    const out: Module = JSON.parse(JSON.stringify(m))
    if (!out.fields!.length) delete out.fields
    if (!out.links!.length) delete out.links
    const r = checkFile({ doneby: 1, kind: 'modules', modules: [out] })
    if (!r.ok) {
      $('mdE').innerHTML =
        '<ul class="iErrs">' +
        r.errors.map(e => '<li>' + esc(e.replace(/^modules\[0\]\.?/, '') || e) + '</li>').join('') +
        '</ul>'
      return null
    }
    return out
  }
  const store = (out: Module) => {
    saveUserModules([out])
    saveSet()
  }
  $('mdSave').onclick = () => {
    const out = collect()
    if (!out) return
    store(out)
    S.pendingRender = true
    if (opts?.onSaved) opts.onSaved(out)
    else if (opts?.onBack) opts.onBack()
    else openModules()
  }
  $('mdAdd').onclick = () => {
    const out = collect()
    if (!out) return
    store(out)
    const d = D(),
      it = mkFrom(moduleTemplate(out), new Set(d.items.map(i => i.id))),
      at = opts?.afterId ? d.items.findIndex(i => i.id === opts.afterId) : -1
    if (at >= 0) d.items.splice(at + 1, 0, it)
    else d.items.push(it)
    S.justDone.add('')
    advance()
    save()
    S.pendingRender = true
    closeSheet()
  }
  let armed = false
  const del = $('mdDel')
  if (del)
    del.onclick = () => {
      if (!armed) {
        armed = true
        del.innerHTML = 'Tap again to ' + (over ? 'reset' : 'delete')
        del.classList.add('p')
        return
      }
      removeUserModule(id!)
      saveSet()
      S.pendingRender = true
      if (opts?.onBack) opts.onBack()
      else openModules()
    }
  $('mdBack').onclick = () => (opts?.onBack ? opts.onBack() : openModules())
}

const keyOf = (label: string) =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9]+(.)?/g, (_: string, c?: string) => (c ? c.toUpperCase() : ''))
    .replace(/^[^a-z]+/, '') || 'detail'

const uniqueId = (s: string) => {
  let id = s || 'module',
    n = 2
  while (allModules().some(m => m.id === id)) id = s + '-' + n++
  return id
}

function chips(id: string, on: (v: string) => void) {
  box.querySelectorAll<HTMLElement>('#' + id + ' button').forEach(
    b =>
      (b.onclick = () => {
        on(b.dataset.v!)
        box
          .querySelectorAll<HTMLElement>('#' + id + ' button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
      }),
  )
}

const fieldRow = (f: Field, i: number) =>
  '<div class="mfr" data-i="' +
  i +
  '"><input data-k="label" value="' +
  esc(f.label) +
  '" placeholder="Label, e.g. Book" aria-label="Detail label"><select data-k="type" aria-label="Detail type">' +
  TYPES.map(t => '<option' + (t === f.type ? ' selected' : '') + '>' + t + '</option>').join('') +
  '</select>' +
  (f.type === 'number'
    ? '<input data-k="unit" value="' + esc(f.unit || '') + '" placeholder="unit" aria-label="Unit">'
    : f.type === 'choice'
      ? '<input data-k="options" value="' +
        esc((f.options || []).join(', ')) +
        '" placeholder="a, b, c" aria-label="Choices, comma separated">'
      : '<span></span>') +
  '<button class="mx" aria-label="Remove detail">×</button></div>'

const linkRow = (l: { name: string; url: string }, i: number) =>
  '<div class="mfr" data-i="' +
  i +
  '"><input data-k="name" value="' +
  esc(l.name) +
  '" placeholder="Name" aria-label="Link name"><input data-k="url" value="' +
  esc(l.url) +
  '" placeholder="https://…" aria-label="Link address" class="wide"><button class="mx" aria-label="Remove link">×</button></div>'

function bindRows(
  id: string,
  remove: (i: number) => void,
  redraw: () => void,
  set: (i: number, k: string, v: string) => void,
) {
  box.querySelectorAll<HTMLElement>('#' + id + ' .mfr').forEach(row => {
    const i = +row.dataset.i!
    row
      .querySelectorAll<HTMLInputElement>('[data-k]')
      .forEach(el => (el.onchange = () => set(i, el.dataset.k!, el.value.trim())))
    q('.mx', row).onclick = () => {
      remove(i)
      redraw()
    }
  })
}
