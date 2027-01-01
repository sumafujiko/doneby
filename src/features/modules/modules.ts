// The module editor: every activity you can add (core, yours, built-in), and one activity's details.
// New blocks start with "What is it?" icons (custom last), sensible defaults, live preview, and extras under "More".
// Modules can be edited, duplicated, and deleted/reset with two-tap confirmation.
import { show } from '../../fx/fold'
import { effortFor, setEffort, type Effort } from '../../core/effort'
import { FORMAT, checkFile } from '../../core/format'
import type { CardTpl } from '../../core/types'
import type { Field, FieldType, Module, RarityName, SizeName, TaskType } from '../../core/format'
import { RARITY_IDS } from '../../core/themes'
import { filterActivities, groupActivities, toggleFavourite } from '../../core/library'
import {
  allModules,
  builtinModules,
  counterOf,
  moduleTemplate,
  removeUserModule,
  saveUserModules,
  sizeName,
  slug,
  userModule,
  userModules,
} from '../../core/modules'
import { DATE, LIVE_DATE, editCopy, editOwnsToday, isViewingToday, liveDay, mkFrom } from '../../core/plan'
import { S } from '../../core/state'
import { save, saveEdit, saveSet, writeDay } from '../../core/store'
import { $, esc, q } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { downloadText, openImport } from '../io/io'
import { modulesFile } from '../../core/exchange'
import { openCounter } from '../counters/counters'
import { openLibrary } from '../library/library'
import { box, chipRow, closeSheet, openSheet, stepper } from '../sheets/sheet'
import { mountUsual } from '../usual'
import { tx } from '../settings/lang'
import { CORE_ID_SET, TYPE_META, coreModules, moduleType } from '../taskMeta'
import { emptyHTML } from '../../fx/empty'

const SIZES: SizeName[] = ['small', 'medium', 'big', 'anchor']
const RARITY_OPTS = ['auto', ...RARITY_IDS]
const TYPES: FieldType[] = ['text', 'number', 'choice', 'tags']
const TASK_TYPES: TaskType[] = ['tick', 'timer', 'sets', 'counter']

/** Rarity pips: one, two, three or four square pixels for small, medium, big, anchor. */
export const pips = (s?: SizeName) =>
  '<i class="pips r-' +
  (s || 'medium') +
  '" aria-label="' +
  tx(s || 'medium') +
  '">' +
  '<b></b>'.repeat(s === 'anchor' ? 4 : 3) +
  '</i>'

const isBuiltin = (id: string) => builtinModules().some(m => m.id === id)

/** Convert legacy quick one-off cards in Settings.lib (not yet in Settings.mods) into editable module views. */
function libAsModules(): { mod: Module; libIdx: number }[] {
  const existingNames = new Set(allModules().map(m => m.name.toLowerCase()))
  const out: { mod: Module; libIdx: number }[] = []
  ;(S.set.lib || []).forEach((t, idx) => {
    if (!t || typeof t === 'string' || !t.t) return
    if (existingNames.has(t.t.toLowerCase())) return
    existingNames.add(t.t.toLowerCase())
    out.push({
      libIdx: idx,
      mod: {
        id: 'lib:' + idx,
        name: t.t,
        icon: t.ic || '',
        size: sizeName(t.w || 'mid'),
        minutes: t.m || 30,
        reps: t.reps,
        description: t.d || undefined,
        type: t.reps ? 'sets' : 'timer',
      },
    })
  })
  return out
}

const meta = (m: Module) => {
  const tp = moduleType(m)
  const parts: string[] = [TYPE_META[tp].mark + ' ' + tx(TYPE_META[tp].label)]
  if (tp === 'sets' && m.reps) parts.push(m.reps + ' × ' + tx('{n} min', { n: m.minutes }))
  else if (tp === 'counter' && m.goal)
    parts.push(m.goal + (m.unit ? ' ' + tx(m.unit) : '') + ' · ' + tx('{n} min', { n: m.minutes }))
  else parts.push(tx('{n} min', { n: m.minutes }))
  if (m.fields && m.fields.length) parts.push(m.fields.map(f => f.label).join(', '))
  return parts.join(' · ')
}

function moduleRowHTML(m: Module, tagLabel: string, libIdx?: number, favSet?: Set<string>) {
  const dataAttr = libIdx != null ? ' data-lib="' + libIdx + '"' : ' data-id="' + esc(m.id) + '"'
  const isFav = libIdx == null && !!favSet?.has(m.id)
  return (
    '<div class="mrowWrap">' +
    '<button type="button" class="mrow"' +
    dataAttr +
    '><span class="mi">' +
    esc(m.icon || '·') +
    '</span><span class="mn"><b>' +
    esc(m.name) +
    '</b><small>' +
    esc(meta(m)) +
    '</small></span>' +
    pips(m.size) +
    '<em>' +
    esc(tagLabel) +
    '</em></button>' +
    (libIdx == null
      ? '<button type="button" class="mfav' +
        (isFav ? ' on' : '') +
        '" data-fid="' +
        esc(m.id) +
        '" aria-pressed="' +
        isFav +
        '" aria-label="' +
        esc(tx(isFav ? 'Remove {name} from favourites' : 'Add {name} to favourites', { name: m.name })) +
        '">' +
        (isFav ? '★' : '☆') +
        '</button>'
      : '') +
    '<button type="button" class="mdup"' +
    dataAttr +
    ' aria-label="' +
    esc(tx('Duplicate {name}', { name: m.name })) +
    '" title="' +
    esc(tx('Duplicate')) +
    '">⧉</button>' +
    '</div>'
  )
}

/** The list of modules: search, favourites, your activities, and all built-ins by group — every one editable. */
export function openModules() {
  const all = allModules()
  const yours = userModules()
    .filter(m => !isBuiltin(m.id))
    .sort((a, b) => a.name.localeCompare(b.name))
  const libEntries = libAsModules()
  const builtinsList = all.filter(m => isBuiltin(m.id))

  const section = (label: string, rows: string) =>
    rows ? '<div class="mlab">' + esc(label) + '</div><div class="mlist">' + rows + '</div>' : ''

  const tagFor = (m: Module) =>
    !isBuiltin(m.id) ? tx('yours') : userModule(m.id) ? tx('changed') : tx('built-in')

  const renderListHTML = (query: string) => {
    const favIds = S.set.favs || []
    const favSet = new Set(favIds)
    const qText = query.trim()
    if (qText) {
      const hits = filterActivities(
        all,
        m => m.id,
        m => m.name,
        qText,
        undefined,
        m => m.description,
      )
      const libHits = libEntries.filter(e => e.mod.name.toLowerCase().includes(qText.toLowerCase()))
      const rows =
        hits.map(m => moduleRowHTML(m, tagFor(m), undefined, favSet)).join('') +
        libHits.map(e => moduleRowHTML(e.mod, tx('quick'), e.libIdx, favSet)).join('')
      return rows ? '<div class="mlist">' + rows + '</div>' : emptyHTML('find', tx('No match'))
    }
    const favMods = favIds.map(id => all.find(m => m.id === id)).filter((x): x is Module => !!x)
    const grouped = groupActivities(builtinsList, m => m.id)
    return (
      section(
        '★ ' + tx('Favourites'),
        favMods.map(m => moduleRowHTML(m, tagFor(m), undefined, favSet)).join(''),
      ) +
      section(
        tx('Your activities'),
        yours.map(m => moduleRowHTML(m, tx('yours'), undefined, favSet)).join('') +
          libEntries.map(e => moduleRowHTML(e.mod, tx('quick'), e.libIdx, favSet)).join(''),
      ) +
      grouped
        .map(g =>
          section(tx(g.group), g.items.map(m => moduleRowHTML(m, tagFor(m), undefined, favSet)).join('')),
        )
        .join('')
    )
  }

  box.innerHTML =
    '<h4>' +
    tx('Activities') +
    '</h4><p class="hint">' +
    tx('Edit, favourite, duplicate, or create activities.') +
    '</p>' +
    '<div class="libSearch"><input type="search" id="mSearch" placeholder="' +
    esc(tx('Search activities…')) +
    '" aria-label="' +
    esc(tx('Search activities')) +
    '" autocomplete="off"></div>' +
    '<div class="mlistWrap" id="mListWrap">' +
    renderListHTML('') +
    '</div>' +
    '<div class="fg opts"><button class="p" id="mNew">' +
    tx('+ New activity') +
    '</button><button id="mCnt">' +
    tx('Trackers') +
    '<small>' +
    tx('weight, coffee, drinks and your own') +
    '</small></button>' +
    '<button id="mOut">' +
    tx('Export activities (.doneby.json)') +
    '<small>' +
    tx('yours and the built-in ones, with their fields') +
    '</small></button>' +
    '<button id="mIn">' +
    tx('Import activities') +
    '<small>' +
    tx('from a .doneby.json file, e.g. one an AI wrote') +
    '</small></button>' +
    '<button id="cx">' +
    tx('Close') +
    '</button></div>'
  openSheet()

  const openLibEntry = (libIdx: number, duplicate = false) => {
    const t = (S.set.lib || [])[libIdx]
    if (!t || typeof t === 'string') return
    openModule(undefined, {
      libIdx: duplicate ? undefined : libIdx,
      prefill: {
        name: duplicate ? tx('Copy of {name}', { name: t.t }) : t.t,
        icon: t.ic || undefined,
        size: sizeName(t.w || 'mid'),
        minutes: t.m || 30,
        reps: t.reps,
        description: t.d || undefined,
        type: t.reps ? 'sets' : 'timer',
      },
    })
  }

  const findAny = (id: string): Module | undefined => all.find(m => m.id === id)
  const searchEl = $('mSearch') as HTMLInputElement

  const bindRowsInList = () => {
    const wrap = $('mListWrap')
    wrap.querySelectorAll<HTMLElement>('.mrow').forEach(b => {
      b.onclick = () => {
        if (b.dataset.lib != null) return openLibEntry(+b.dataset.lib, false)
        openModule(b.dataset.id!)
      }
    })
    wrap.querySelectorAll<HTMLButtonElement>('.mfav').forEach(b => {
      b.onclick = e => {
        e.stopPropagation()
        S.set.favs = toggleFavourite(S.set.favs, b.dataset.fid!)
        saveSet()
        wrap.innerHTML = renderListHTML(searchEl.value)
        bindRowsInList()
      }
    })
    wrap.querySelectorAll<HTMLElement>('.mdup').forEach(b => {
      b.onclick = e => {
        e.stopPropagation()
        if (b.dataset.lib != null) return openLibEntry(+b.dataset.lib, true)
        const src = findAny(b.dataset.id!)
        if (!src) return
        openModule(undefined, { prefill: duplicateOf(src) })
      }
    })
  }

  searchEl.oninput = () => {
    $('mListWrap').innerHTML = renderListHTML(searchEl.value)
    bindRowsInList()
  }
  bindRowsInList()
  $('mNew').onclick = () => openModule()
  $('mOut').onclick = async () => {
    if (await downloadText('doneby modules ' + DATE + '.doneby.json', JSON.stringify(modulesFile(), null, 2)))
      $('mOut').innerHTML = tx('Exported') + ' ' + PX_CHECK
  }
  $('mCnt').onclick = () => openLibrary('track', openModules)
  $('mIn').onclick = () => openImport()
  $('cx').onclick = closeSheet
}

function duplicateOf(src: Module): Partial<Module> {
  const copy: Module = JSON.parse(JSON.stringify(src))
  delete (copy as Partial<Module>).id
  copy.name = tx('Copy of {name}', { name: src.name })
  return copy
}

export interface ModuleEditorOpts {
  onBack?: () => void
  onSaved?: (m: Module) => void
  afterId?: string
  /** Pre-fill values when creating a new module from a one-off card or duplicate. */
  prefill?: Partial<Module>
  /** When editing a legacy Settings.lib entry, remove/migrate it on save or delete. */
  libIdx?: number
}

/** Normalize a link URL: prepend https:// if the user left off the scheme. */
function normalizeUrl(raw: string): string {
  const s = raw.trim()
  if (!s || s === 'https://' || s === 'http://') return ''
  if (/^https?:\/\/.+/i.test(s)) return s
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(s)) return 'https://' + s
  return ''
}

/** A key for a detail from its label, in any language, used once per activity. */
const keyOf = (label: string, used: Set<string>): string => {
  const base =
    label
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .normalize('NFC')
      .replace(/[^\p{L}\p{M}\p{N}]+(.)?/gu, (_: string, c?: string) => (c ? c.toUpperCase() : ''))
      .replace(/^[^\p{L}]+/u, '') || 'detail'
  let k = base,
    n = 2
  while (used.has(k)) k = base + n++
  used.add(k)
  return k
}

const uniqueId = (s: string) => {
  const base = s || 'activity'
  let id = base,
    n = 2
  const taken = new Set(allModules().map(m => m.id))
  while (taken.has(id)) id = base + '-' + n++
  return id
}

/** Live card preview HTML matching spine card look. */
function previewHTML(m: Module): string {
  const tp = moduleType(m)
  const metaT = TYPE_META[tp]
  const name = m.name.trim() || tx('Activity name')
  const icon = m.icon?.trim() || '•'
  const lenText =
    tp === 'sets' && m.reps
      ? m.reps + '×' + m.minutes + 'm'
      : tp === 'counter' && m.goal
        ? '0/' + m.goal + (m.unit ? ' ' + tx(m.unit) : '') + ' · ' + m.minutes + 'm'
        : m.minutes + 'm'
  const prog =
    tp === 'sets' && m.reps
      ? '<div class="mdPrevBar">' + '<i></i>'.repeat(Math.min(6, m.reps)) + '</div>'
      : tp === 'counter' && m.goal
        ? '<div class="mdPrevCnt"><span>0 / ' +
          m.goal +
          (m.unit ? ' ' + esc(m.unit) : '') +
          '</span><i></i></div>'
        : ''
  return (
    '<div class="mdPrevCard" data-type="' +
    tp +
    '" data-size="' +
    (m.size || 'medium') +
    '">' +
    '<div class="mdPrevTop">' +
    '<span class="mdPrevIc" aria-hidden="true">' +
    esc(icon) +
    '</span>' +
    '<span class="mdPrevNm">' +
    esc(name) +
    '</span>' +
    '<span class="mdPrevLen">' +
    esc(lenText) +
    '</span>' +
    '</div>' +
    '<div class="mdPrevMeta">' +
    '<span class="tbadge tb-' +
    tp +
    '">' +
    metaT.mark +
    ' ' +
    esc(tx(metaT.label)) +
    '</span>' +
    pips(m.size) +
    (m.description ? '<span class="mdPrevDesc">' + esc(m.description) + '</span>' : '') +
    '</div>' +
    prog +
    '</div>'
  )
}

/** One module's details. With no id, creates a new block starting with "What is it?" icons (custom last). */
export function openModule(id?: string, opts?: ModuleEditorOpts) {
  const core = coreModules()
  const base = id ? allModules().find(m => m.id === id) || core.find(m => m.id === id) : undefined
  const pf = opts?.prefill
  const m: Module = base
    ? JSON.parse(JSON.stringify(base))
    : {
        id: '',
        name: pf?.name || '',
        icon: pf?.icon || '',
        size: pf?.size || 'medium',
        minutes: pf?.minutes || 30,
        reps: pf?.reps,
        description: pf?.description,
        smaller: pf?.smaller ? { ...pf.smaller } : undefined,
        fields: pf?.fields ? JSON.parse(JSON.stringify(pf.fields)) : [],
        links: pf?.links ? JSON.parse(JSON.stringify(pf.links)) : [],
        type: pf?.type || (pf?.reps ? 'sets' : pf?.goal ? 'counter' : 'timer'),
        goal: pf?.goal,
        unit: pf?.unit,
        rarity: pf?.rarity,
      }
  const isNew = !base,
    over = !!(id && userModule(id) && (isBuiltin(id) || CORE_ID_SET.has(id))),
    mine = !!(id && userModule(id) && !isBuiltin(id) && !CORE_ID_SET.has(id)),
    isLib = opts?.libIdx != null
  m.fields = m.fields || []
  m.links = m.links || []
  m.type = moduleType(m)

  // Enforce small cannot have sets on initial load
  if (m.size === 'small' && m.type === 'sets') {
    m.size = 'medium'
  }

  let pickedPreset = isNew && !pf ? 'custom' : ''

  const paintLive = () => {
    const prev = document.getElementById('mdPrev')
    if (prev) prev.innerHTML = previewHTML(m)
  }

  let paintUsual = () => {}
  const st = stepper(
    tx(m.type === 'sets' ? 'each round' : 'length'),
    m.minutes,
    [10, 15, 25, 30, 45, 60],
    1,
    'min',
    v => {
      m.minutes = v
      paintLive()
      paintUsual()
    },
  )

  const whatIsItHTML =
    isNew && !pf
      ? '<div class="mdSecLab">' +
        esc(tx('What is it?')) +
        '</div>' +
        '<div class="mdWhat" id="mdWhat" role="group" aria-label="' +
        esc(tx('What is it?')) +
        '">' +
        coreModules()
          .map(
            p =>
              '<button type="button" class="mdWBtn" data-p="' +
              esc(p.id) +
              '" aria-pressed="false"><span aria-hidden="true">' +
              esc(p.icon) +
              '</span><b>' +
              esc(tx(p.name)) +
              '</b></button>',
          )
          .join('') +
        '<button type="button" class="mdWBtn mdWCustom" data-p="custom" aria-pressed="true"><span aria-hidden="true">✦</span><b>' +
        esc(tx('Custom')) +
        '</b></button>' +
        '</div>'
      : ''

  const hasMoreContent =
    !!m.description ||
    !!m.smaller ||
    !!m.rarity ||
    (m.fields && m.fields.length > 0) ||
    (m.links && m.links.length > 0)

  box.innerHTML =
    '<h4>' +
    (isNew ? tx('New activity') : tx('Edit activity')) +
    '</h4>' +
    whatIsItHTML +
    '<div class="mdPrevWrap"><div class="mdSecLab">' +
    esc(tx('Preview')) +
    '</div><div id="mdPrev">' +
    previewHTML(m) +
    '</div></div>' +
    '<div class="mdSecLab">' +
    esc(tx('Name & icon')) +
    '</div>' +
    '<div class="fld mfld"><input id="mdI" maxlength="16" value="' +
    esc(m.icon || '') +
    '" placeholder="🙂" aria-label="' +
    tx('Icon') +
    '"><input id="mdN" value="' +
    esc(m.name) +
    '" placeholder="' +
    tx('Name') +
    '" aria-label="' +
    tx('Name') +
    '"></div>' +
    '<div class="mdSecLab">' +
    esc(tx('How you track it')) +
    '</div>' +
    chipRow(
      'mdType',
      TASK_TYPES,
      m.type,
      v => TYPE_META[v as TaskType].mark + ' ' + tx(TYPE_META[v as TaskType].label),
    ) +
    '<p class="hint mdTypeHint" id="mdTypeHint">' +
    esc(tx(TYPE_META[m.type].hint)) +
    '</p>' +
    '<div id="mdSt">' +
    st.h +
    '</div><div id="mdUs"></div>' +
    '<div id="mdEfRow"' +
    (m.type === 'counter' ? ' hidden' : '') +
    '><div class="mdSecLab">' +
    esc(tx('What matters')) +
    '</div>' +
    chipRow('mdEf', ['timed', 'done'], isNew ? '' : effortFor(m.id), v =>
      tx(v === 'timed' ? 'The time' : 'A tick is enough'),
    ) +
    '</div>' +
    '<div id="mdSetsRow"' +
    (m.type === 'sets' ? '' : ' hidden') +
    '>' +
    '<div class="mdSecLab">' +
    esc(tx('rounds')) +
    '</div>' +
    chipRow('mdR', [2, 3, 4, 5, 6, 8, 10, 12], m.reps || 3) +
    '</div>' +
    '<div id="mdCntRow"' +
    (m.type === 'counter' ? '' : ' hidden') +
    '>' +
    '<div class="mdSecLab">' +
    esc(tx('goal & unit')) +
    '</div>' +
    '<div class="fld"><input id="mdGoal" type="number" inputmode="numeric" min="1" max="10000" value="' +
    (m.goal || 50) +
    '" placeholder="50" aria-label="' +
    tx('Counter goal') +
    '"><input id="mdUnit" value="' +
    esc(m.unit || 'cards') +
    '" placeholder="' +
    tx('cards, pages, reps…') +
    '" aria-label="' +
    tx('Counter unit') +
    '"></div>' +
    '</div>' +
    '<details class="mdMore" id="mdMore"' +
    (hasMoreContent ? ' open' : '') +
    '><summary>' +
    esc(tx('More')) +
    ' <small>' +
    esc(tx('size, colour, note, smaller version, details & links')) +
    '</small></summary><div class="mdMoreBody">' +
    '<div class="mdSecLab">' +
    esc(tx('size')) +
    '</div>' +
    chipRow('mdS', SIZES, m.size || 'medium', v => tx(v === 'anchor' ? 'extra big' : String(v))) +
    '<p class="hint mdSmallWarn" id="mdSmallWarn" hidden>' +
    esc(tx('Small tasks have no rounds; switched size to medium.')) +
    '</p>' +
    '<div class="mdSecLab">' +
    esc(tx('colour of its new tasks · auto is blue, a must-do')) +
    '</div>' +
    chipRow('mdT', RARITY_OPTS, m.rarity || 'auto') +
    '<div class="mdSecLab">' +
    esc(tx('note on the task')) +
    '</div><div class="fld one"><input id="mdD" value="' +
    esc(m.description || '') +
    '" placeholder="' +
    tx('e.g. One deck, then stop.') +
    '" aria-label="' +
    tx('Note on the task') +
    '"></div>' +
    '<div class="mdSecLab">' +
    esc(tx('smaller version · offered when you skip')) +
    '</div><div class="fld"><input id="mdSn" value="' +
    esc(m.smaller?.name || '') +
    '" placeholder="' +
    tx('e.g. Quick read') +
    '" aria-label="' +
    tx('Smaller version name') +
    '"><input id="mdSm" type="number" inputmode="numeric" min="1" value="' +
    (m.smaller?.minutes || '') +
    '" placeholder="' +
    tx('min') +
    '" aria-label="' +
    tx('Smaller version minutes') +
    '"></div>' +
    '<div class="mdSecLab">' +
    esc(tx('details to track')) +
    '</div><div id="mdF" class="mdf"></div><button type="button" class="addf" id="mdFa">' +
    tx('+ add a detail') +
    '</button>' +
    '<div class="mdSecLab">' +
    esc(tx('links on the task')) +
    '</div><div id="mdL" class="mdf"></div><button type="button" class="addf" id="mdLa">' +
    tx('+ add a link') +
    '</button>' +
    (isNew
      ? ''
      : '<div class="mdSecLab">' +
        esc(tx('counts by itself')) +
        '</div><button type="button" class="addf" id="mdCt">' +
        esc(
          counterOf(m.id)
            ? tx('when I mention {words}', { words: counterOf(m.id)!.words!.slice(0, 3).join(', ') })
            : tx('+ count it when I mention it'),
        ) +
        '</button>') +
    '</div></details>' +
    '<div id="mdE" class="iOut" aria-live="polite"></div>' +
    '<div class="fg opts"><button type="button" class="p" id="mdSave">' +
    tx('Save') +
    '</button>' +
    '<button type="button" id="mdAdd">' +
    tx('Save and add to today') +
    '</button>' +
    (!isNew
      ? '<button type="button" id="mdDup">' +
        tx('Duplicate activity') +
        '<small>' +
        tx('make an editable copy') +
        '</small></button>'
      : '') +
    (over
      ? '<button type="button" id="mdDel">' +
        tx('Reset to built-in') +
        '<small>' +
        tx('your changes to this activity are removed') +
        '</small></button>'
      : '') +
    (mine || isLib
      ? '<button type="button" id="mdDel">' +
        tx('Delete activity') +
        '<small>' +
        tx('tasks already made from it stay') +
        '</small></button>'
      : '') +
    '<button type="button" id="mdBack">' +
    tx('Back') +
    '</button></div>'

  openSheet()
  st.bind($('mdSt'))
  const setLen = (min: number) => {
    m.minutes = min
    q<HTMLInputElement>('input', $('mdSt')).value = String(min)
    $('mdSt')
      .querySelectorAll<HTMLElement>('.pre button')
      .forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v! === min)))
    paintLive()
  }
  if (!isNew)
    paintUsual = mountUsual(
      $('mdUs'),
      () => ({ activity: m.id, sets: m.type === 'sets', m: m.minutes }),
      setLen,
    )

  const syncSizeChips = () => {
    box.querySelectorAll<HTMLElement>('#mdS button').forEach(b => {
      const isSmall = b.dataset.v === 'small'
      b.setAttribute('aria-pressed', String(b.dataset.v === (m.size || 'medium')))
      b.toggleAttribute('disabled', isSmall && m.type === 'sets')
    })
  }

  const syncTypeUI = (tp: TaskType, applyDefaults = false) => {
    m.type = tp
    const metaT = TYPE_META[tp]
    $('mdTypeHint').textContent = tx(metaT.hint)
    show($('mdSetsRow'), tp === 'sets')
    show($('mdCntRow'), tp === 'counter')
    show($('mdEfRow'), tp !== 'counter')
    q('p', $('mdSt')).textContent = tx(tp === 'sets' ? 'each round' : 'length')
    if (tp === 'sets') {
      if (!m.reps || m.reps < 1) m.reps = metaT.defReps || 3
      delete m.goal
      delete m.unit
      if (m.size === 'small') {
        m.size = 'medium'
        show($('mdSmallWarn'), true)
      }
      box
        .querySelectorAll<HTMLElement>('#mdR button')
        .forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v! === m.reps)))
    } else if (tp === 'counter') {
      delete m.reps
      if (!m.goal) m.goal = metaT.defGoal || 50
      if (!m.unit) m.unit = metaT.defUnit || 'cards'
      ;($('mdGoal') as HTMLInputElement).value = String(m.goal)
      ;($('mdUnit') as HTMLInputElement).value = m.unit
      show($('mdSmallWarn'), false)
    } else {
      delete m.reps
      delete m.goal
      delete m.unit
      show($('mdSmallWarn'), false)
    }
    if (applyDefaults) {
      m.minutes = metaT.defMin
      m.size = metaT.defSize
      const stInp = q<HTMLInputElement>('input', $('mdSt'))
      if (stInp) stInp.value = String(m.minutes)
      $('mdSt')
        .querySelectorAll<HTMLElement>('.pre button')
        .forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v! === m.minutes)))
    }
    syncSizeChips()
    paintLive()
  }

  syncSizeChips()

  // Live preview wiring for inputs
  $('mdN').oninput = () => {
    m.name = ($('mdN') as HTMLInputElement).value
    paintLive()
  }
  $('mdI').oninput = () => {
    m.icon = ($('mdI') as HTMLInputElement).value
    paintLive()
  }
  $('mdD').oninput = () => {
    m.description = ($('mdD') as HTMLInputElement).value.trim() || undefined
    paintLive()
  }
  $('mdGoal').oninput = () => {
    const v = parseInt(($('mdGoal') as HTMLInputElement).value)
    if (v > 0) m.goal = v
    paintLive()
  }
  $('mdUnit').oninput = () => {
    m.unit = ($('mdUnit') as HTMLInputElement).value.trim() || undefined
    paintLive()
  }

  // "What is it?" starter presets (new blocks only, custom last)
  const whatEl = document.getElementById('mdWhat')
  if (whatEl) {
    whatEl.querySelectorAll<HTMLButtonElement>('.mdWBtn').forEach(btn => {
      btn.onclick = () => {
        const pid = btn.dataset.p!
        pickedPreset = pid
        whatEl
          .querySelectorAll<HTMLElement>('.mdWBtn')
          .forEach(x => x.setAttribute('aria-pressed', String(x === btn)))
        if (pid === 'custom') {
          m.name = ''
          m.icon = ''
          ;($('mdN') as HTMLInputElement).value = ''
          ;($('mdI') as HTMLInputElement).value = ''
          syncTypeUI('timer', true)
          box
            .querySelectorAll<HTMLElement>('#mdType button')
            .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === 'timer')))
          $('mdN').focus()
          return
        }
        const p = coreModules().find(x => x.id === pid)
        if (!p) return
        m.name = tx(p.name)
        m.icon = p.icon || ''
        m.minutes = p.minutes
        m.size = p.size
        m.reps = p.reps
        m.goal = p.goal
        m.unit = p.unit
        m.fields = p.fields ? JSON.parse(JSON.stringify(p.fields)) : []
        ;($('mdN') as HTMLInputElement).value = m.name
        ;($('mdI') as HTMLInputElement).value = m.icon
        const stInp = q<HTMLInputElement>('input', $('mdSt'))
        if (stInp) stInp.value = String(m.minutes)
        $('mdSt')
          .querySelectorAll<HTMLElement>('.pre button')
          .forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v! === m.minutes)))
        box
          .querySelectorAll<HTMLElement>('#mdType button')
          .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === moduleType(p))))
        syncTypeUI(moduleType(p), false)
        drawFields()
      }
    })
  }

  chips('mdType', v => syncTypeUI(v as TaskType, isNew && pickedPreset === 'custom'))
  chips('mdS', v => {
    const next = v as SizeName
    if (next === 'small' && m.type === 'sets') {
      show($('mdSmallWarn'), true)
      syncSizeChips()
      return
    }
    show($('mdSmallWarn'), false)
    m.size = next
    paintLive()
  })
  chips('mdT', v => {
    if (v === 'auto') delete m.rarity
    else m.rarity = v as RarityName
    paintLive()
  })
  chips('mdR', v => {
    m.reps = +v || 2
    paintLive()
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
  const ct = document.getElementById('mdCt')
  if (ct) ct.onclick = () => openCounter(m.id, () => openModule(m.id, opts))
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
    // Sync any currently focused row inputs before validating
    box.querySelectorAll<HTMLInputElement | HTMLSelectElement>('#mdF [data-k], #mdL [data-k]').forEach(el => {
      el.dispatchEvent(new Event('change'))
    })
    m.name = ($('mdN') as HTMLInputElement).value.trim()
    if (!m.name) {
      $('mdE').innerHTML =
        '<ul class="iErrs"><li>' + esc(tx('Give the activity a name first.')) + '</li></ul>'
      $('mdN').focus()
      return null
    }
    m.icon = ($('mdI') as HTMLInputElement).value.trim() || undefined
    m.description = ($('mdD') as HTMLInputElement).value.trim() || undefined
    const sn = ($('mdSn') as HTMLInputElement).value.trim(),
      sm = parseInt(($('mdSm') as HTMLInputElement).value)
    m.smaller = sn && sm > 0 ? { name: sn, minutes: sm } : undefined

    if (m.type === 'sets') {
      if (!m.reps || m.reps < 1) m.reps = 3
      if (m.size === 'small') m.size = 'medium'
      delete m.goal
      delete m.unit
    } else if (m.type === 'counter') {
      delete m.reps
      const g = parseInt(($('mdGoal') as HTMLInputElement).value)
      m.goal = g > 0 ? g : 50
      m.unit = ($('mdUnit') as HTMLInputElement).value.trim() || 'cards'
    } else {
      delete m.reps
      delete m.goal
      delete m.unit
    }

    // Always recompute id for new modules so failed validation never leaves a stale bad id
    const modId = isNew ? uniqueId(slug(m.name || 'activity')) : m.id
    const usedKeys = new Set<string>()
    const cleanedFields = m
      .fields!.filter(f => f.label.trim())
      .map(f => {
        const cleanKey =
          f.key && !usedKeys.has(f.key) ? (usedKeys.add(f.key), f.key) : keyOf(f.label, usedKeys)
        return { ...f, label: f.label.trim(), key: cleanKey }
      })
    const cleanedLinks = m
      .links!.map(l => ({ name: l.name.trim(), url: normalizeUrl(l.url) }))
      .filter(l => l.name && l.url)

    const out: Module = JSON.parse(JSON.stringify({ ...m, id: modId }))
    out.fields = cleanedFields
    out.links = cleanedLinks
    if (!out.fields.length) delete out.fields
    if (!out.links.length) delete out.links
    const r = checkFile({ doneby: FORMAT, kind: 'modules', modules: [out] })
    if (!r.ok) {
      $('mdE').innerHTML =
        '<ul class="iErrs">' +
        r.errors.map(e => '<li>' + esc(e.replace(/^modules\[0\]\.?/, '') || e) + '</li>').join('') +
        '</ul>'
      return null
    }
    $('mdE').innerHTML = ''
    return out
  }

  let effort: Effort | undefined
  box.querySelectorAll<HTMLElement>('#mdEf button').forEach((b, _, all) => {
    b.onclick = () => {
      effort = b.dataset.v as Effort
      all.forEach(x => x.setAttribute('aria-pressed', String(x === b)))
    }
  })
  const store = (out: Module) => {
    saveUserModules([out])
    if (effort) setEffort(out.id, effort)
    if (isLib && S.set.lib) {
      S.set.lib = S.set.lib.filter((_, idx) => idx !== opts!.libIdx)
    }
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

  // Always adds to TODAY (Edit: its copy of today), even if the user opened Activities while viewing another day
  $('mdAdd').onclick = () => {
    const out = collect()
    if (!out) return
    store(out)
    const inEdit = editOwnsToday(),
      todayDay = inEdit ? editCopy() : liveDay()
    const tpl: CardTpl = moduleTemplate(out)
    const it = mkFrom(tpl, new Set(todayDay.items.map(i => i.id)))
    const at = isViewingToday() && opts?.afterId ? todayDay.items.findIndex(i => i.id === opts.afterId) : -1
    if (at >= 0) todayDay.items.splice(at + 1, 0, it)
    else todayDay.items.push(it)
    if (!inEdit) S.days.set(LIVE_DATE, todayDay)
    if (inEdit) {
      S.justDone.add('')
      saveEdit()
    } else if (isViewingToday()) {
      S.justDone.add('')
      save()
    } else {
      writeDay(LIVE_DATE, JSON.parse(JSON.stringify(todayDay)))
    }
    S.pendingRender = true
    closeSheet()
  }

  const dupBtn = document.getElementById('mdDup')
  if (dupBtn) {
    dupBtn.onclick = () => {
      const copy = duplicateOf(m)
      openModule(undefined, { onBack: opts?.onBack, prefill: copy })
    }
  }

  let armed = false
  const del = document.getElementById('mdDel')
  if (del)
    del.onclick = () => {
      if (!armed) {
        armed = true
        del.innerHTML = tx(over ? 'Tap again to reset' : 'Tap again to delete')
        del.classList.add('p')
        return
      }
      if (isLib && S.set.lib) {
        S.set.lib = S.set.lib.filter((_, idx) => idx !== opts!.libIdx)
      } else {
        removeUserModule(id!)
      }
      saveSet()
      S.pendingRender = true
      if (opts?.onBack) opts.onBack()
      else openModules()
    }
  $('mdBack').onclick = () => (opts?.onBack ? opts.onBack() : openModules())
}

function chips(id: string, on: (v: string) => void) {
  box.querySelectorAll<HTMLElement>('#' + id + ' button').forEach(
    b =>
      (b.onclick = () => {
        if ((b as HTMLButtonElement).disabled) return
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
  '" placeholder="' +
  tx('Label, e.g. Book') +
  '" aria-label="' +
  tx('Detail label') +
  '"><select data-k="type" aria-label="' +
  tx('Detail type') +
  '">' +
  TYPES.map(
    t => '<option' + (t === f.type ? ' selected' : '') + ' value="' + t + '">' + tx(t) + '</option>',
  ).join('') +
  '</select>' +
  (f.type === 'number'
    ? '<input data-k="unit" value="' +
      esc(f.unit || '') +
      '" placeholder="' +
      tx('unit') +
      '" aria-label="' +
      tx('Unit') +
      '">'
    : f.type === 'choice'
      ? '<input data-k="options" value="' +
        esc((f.options || []).join(', ')) +
        '" placeholder="a, b, c" aria-label="' +
        tx('Choices, comma separated') +
        '">'
      : '<span></span>') +
  '<button type="button" class="mx" aria-label="' +
  tx('Remove detail') +
  '">×</button></div>'

const linkRow = (l: { name: string; url: string }, i: number) =>
  '<div class="mfr" data-i="' +
  i +
  '"><input data-k="name" value="' +
  esc(l.name) +
  '" placeholder="' +
  tx('Name') +
  '" aria-label="' +
  tx('Link name') +
  '"><input data-k="url" value="' +
  esc(l.url) +
  '" placeholder="' +
  tx('https://…') +
  '" aria-label="' +
  tx('Link address') +
  '" class="wide"><button type="button" class="mx" aria-label="' +
  tx('Remove link') +
  '">×</button></div>'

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
