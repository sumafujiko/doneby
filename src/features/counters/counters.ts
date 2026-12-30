// Things that count themselves (core/counters.ts): the rows on the day, what was counted and where it was said, and the
// sheet where someone picks what counts. Coffee ships with the app; everything else is added the same way.
import {
  allModules,
  builtinModules,
  countedOn,
  counterOf,
  counters,
  moduleIdOf,
  saveUserModules,
  slug,
  userModules,
} from '../../core/modules'
import {
  countField,
  countIn,
  detailFields,
  mentionIn,
  readMention,
  type Hit,
  type Mention,
} from '../../core/counters'
import type { Field, Module, Value } from '../../core/format'
import { D, isViewingPast, title } from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { eur, hm } from '../../core/time'
import type { Item } from '../../core/types'
import { $, esc, q } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { flipTo } from '../../fx/text'
import { coffeeCSV, dropCup, openCafePick, openNewCafe } from '../coffee/coffee'
import { render } from '../render'
import { tx } from '../settings/lang'
import { box, closeSheet, openSheet } from '../sheets/sheet'

/** Is its + kept on the day? Coffee follows the older switch until it is changed here. */
const hasButton = (m: Module) => m.button ?? (m.id === 'coffee' && S.set.widgets?.coffee === true)

/** "Testbar · Flat white · €3.50" */
export function detailText(m: Module, v: Record<string, Value>): string {
  return detailFields(m)
    .flatMap(f => {
      const x = v[f.key]
      if (x === undefined || x === '' || x === 0) return []
      if (typeof x === 'number') return f.unit === '€' ? eur(x) : x + (f.unit ? ' ' + f.unit : '')
      return [x]
        .flat()
        .flatMap(s => String(s).split(', '))
        .map(s => (s === 'Home' ? tx('at home') : f.type === 'choice' ? tx(s) : s))
        .join(', ')
    })
    .join(' · ')
}
const iconOf = (m: Module) => '<span class="cntIc" aria-hidden="true">' + esc(m.icon || '·') + '</span>'

// ---- the rows on the day ----
let drawn = ''
export function renderCounters(pop?: boolean) {
  const sec = $('cofSec'),
    past = isViewingPast(),
    rows = counters()
      .map(m => ({ m, c: countedOn(D(), m) }))
      .filter(({ m, c }) => c.n > 0 || (!past && hasButton(m)))
  sec.hidden = !rows.length
  const sig = JSON.stringify([rows.map(({ m, c }) => [m, c]), past, S.set.lang])
  if (sig === drawn) return
  drawn = sig
  const host = $('cntRows'),
    was = new Map(
      [...host.querySelectorAll<HTMLElement>('.cnt')].map(r => [r.dataset.id, q('.cntN', r).textContent]),
    )
  host.innerHTML = rows
    .map(
      ({ m, c }) =>
        '<div class="cnt" data-id="' +
        esc(m.id) +
        '"><button type="button" class="cntRow" aria-label="' +
        esc(tx('{name}: {n} today, show details', { name: m.name, n: c.n })) +
        '">' +
        iconOf(m) +
        '<span class="cntT"><b>' +
        esc(m.name) +
        '</b><small>' +
        esc(detailText(m, c.values) || tx(c.n ? 'tap for details' : 'none yet')) +
        '</small></span><span class="cntN">' +
        c.n +
        '</span></button>' +
        (past
          ? ''
          : '<button type="button" class="cntP" aria-label="' +
            esc(tx('Count one more: {name}', { name: m.name })) +
            '">+</button>') +
        '</div>',
    )
    .join('')
  host.querySelectorAll<HTMLElement>('.cnt').forEach(r => {
    const id = r.dataset.id!,
      n = q('.cntN', r),
      now = n.textContent!,
      old = was.get(id)
    if (pop && old && old !== now && old.length === now.length) {
      n.textContent = old
      flipTo(n, now)
    }
    q('.cntRow', r).onclick = () => openCount(id)
    const p = q('.cntP', r)
    if (p) p.onclick = () => countOne(id)
  })
}

/** The + of something that counts. A coffee asks where; anything else counts at once, details can follow. */
function countOne(id: string) {
  if (id === 'coffee') return openCafePick()
  const d = D()
  let t = Date.now()
  while (d.taps?.some(x => x.t === t && x.id === id)) t++
  d.taps = (d.taps || []).concat({ t, id })
  save()
  renderCounters(true)
  try {
    navigator.vibrate?.(10)
  } catch {}
}

// ---- one day's count ----
const itemOf = (h: Hit) => D().items.find(i => i.id === h.itemId)
export function openCount(id: string) {
  const m = counterOf(id)
  if (!m) return closeSheet()
  const c = countedOn(D(), m),
    past = isViewingPast()
  const about = (h: Hit) => {
    const it = itemOf(h)
    if (h.from === 'note') return tx('in your notes')
    if (h.from === 'task' && it) return tx('during {name}', { name: title(it) })
    return h.t && !it?.doneAbout ? hm(h.t) : it ? title(it) : ''
  }
  box.innerHTML =
    '<h4>' +
    iconOf(m) +
    ' ' +
    esc(m.name) +
    '</h4><div class="cntBig"><b>' +
    c.n +
    '</b><span>' +
    esc(detailText(m, c.values)) +
    '</span></div>' +
    (c.hits.length
      ? '<div class="cntHits">' +
        c.hits
          .map(
            (h, i) =>
              '<div class="cntHit"><button type="button" class="cntH" data-i="' +
              i +
              '"' +
              (past || h.from === 'note' || (h.from === 'tap' && m.id === 'coffee') ? ' disabled' : '') +
              '><b>' +
              (h.n > 1 ? h.n + ' × ' : '') +
              esc(about(h)) +
              '</b><small>' +
              esc(detailText(m, h.values)) +
              '</small></button>' +
              (h.from === 'tap' && !past
                ? '<button type="button" class="cntX" data-i="' +
                  i +
                  '" aria-label="' +
                  esc(tx('Remove {name}', { name: m.name + ' ' + about(h) })) +
                  '">✕</button>'
                : '') +
              '</div>',
          )
          .join('') +
        '</div>'
      : '') +
    '<p class="hint">' +
    esc(tx('Counted when you mention it: in a task, its steps or your notes.')) +
    '</p><div class="opts">' +
    (past ? '' : '<button class="p" id="cntAdd">+ ' + esc(tx('One more')) + '</button>') +
    '<button id="cntEd">' +
    tx('Change what counts') +
    '</button><button id="cx">' +
    tx('Close') +
    '</button></div>'
  openSheet()
  box.querySelectorAll<HTMLElement>('.cntX').forEach(b => {
    b.onclick = () => {
      const h = c.hits[+b.dataset.i!]
      if (id === 'coffee') dropCup(h.at!)
      else {
        const d = D()
        d.taps!.splice(h.at!, 1)
        if (!d.taps!.length) delete d.taps
        save()
      }
      renderCounters(true)
      openCount(id)
    }
  })
  box.querySelectorAll<HTMLElement>('.cntH').forEach(b => {
    b.onclick = () => {
      const h = c.hits[+b.dataset.i!],
        it = itemOf(h),
        back = () => openCount(id)
      if (it) return openCountedIn(it, m, back)
      const x = D().taps?.[h.at!]
      if (x)
        editMention(m, h, back, got => {
          if (got && got.n > 0) {
            if (got.n === 1) delete x.n
            else x.n = got.n
            if (Object.keys(got.values).length) x.values = got.values
            else delete x.values
          } else D().taps = D().taps!.filter(y => y !== x)
          save()
          renderCounters(true)
        })
    }
  })
  const add = document.getElementById('cntAdd')
  if (add)
    add.onclick = () => {
      countOne(id)
      if (id !== 'coffee') openCount(id)
    }
  $('cntEd').onclick = () => openCounter(id, () => openCount(id))
  $('cx').onclick = closeSheet
}

/** How many and what is known about it. `done(null)` reads it from the text again. */
function editMention(
  m: Module,
  was: Mention,
  back: () => void,
  done: (x: Mention | null) => void,
  reset = false,
) {
  let n = was.n
  const fields = detailFields(m)
  box.innerHTML =
    '<h4>' +
    iconOf(m) +
    ' ' +
    esc(m.name) +
    '</h4><div class="cntStep"><button type="button" data-d="-1" aria-label="' +
    tx('One less') +
    '">−</button><output id="cntNum" aria-live="polite">' +
    n +
    '</output><button type="button" data-d="1" aria-label="' +
    tx('One more') +
    '">+</button></div>' +
    (fields.length
      ? '<div class="flds">' + fields.map(f => inputHTML(f, was.values[f.key])).join('') + '</div>'
      : '') +
    '<div class="opts"><button class="p" id="cntOk">' +
    tx('Done') +
    '</button>' +
    (reset ? '<button id="cntRe">' + tx('Read it from the task again') + '</button>' : '') +
    '<button id="cx">' +
    tx('Back') +
    '</button></div>'
  openSheet()
  box.querySelectorAll<HTMLElement>('.cntStep button').forEach(b => {
    b.onclick = () => {
      n = Math.max(0, n + +b.dataset.d!)
      $('cntNum').textContent = String(n)
    }
  })
  $('cntOk').onclick = () => {
    const values: Record<string, Value> = {}
    box.querySelectorAll<HTMLInputElement>('[data-f]').forEach(el => {
      const f = fields.find(x => x.key === el.dataset.f)!,
        raw = el.value.trim()
      if (!raw) return
      if (f.type === 'number') {
        if (Number.isFinite(+raw)) values[f.key] = +raw
      } else
        values[f.key] =
          f.type === 'tags'
            ? raw
                .split(',')
                .map(s => s.trim())
                .filter(Boolean)
            : raw
    })
    done({ n, values })
    back()
  }
  const re = document.getElementById('cntRe')
  if (re)
    re.onclick = () => {
      done(null)
      back()
    }
  $('cx').onclick = back
}
function inputHTML(f: Field, v: Value | undefined): string {
  const val = Array.isArray(v) ? v.join(', ') : (v ?? ''),
    own = f.type === 'choice' && val !== '' && !f.options?.includes(String(val)) ? [String(val)] : []
  return (
    '<label><span>' +
    esc(f.label) +
    (f.unit ? ' (' + esc(f.unit) + ')' : '') +
    '</span>' +
    (f.type === 'choice'
      ? '<select data-f="' +
        esc(f.key) +
        '"><option value=""></option>' +
        own
          .concat(f.options || [])
          .map(
            o =>
              '<option value="' +
              esc(o) +
              '"' +
              (o === val ? ' selected' : '') +
              '>' +
              esc(tx(o)) +
              '</option>',
          )
          .join('') +
        '</select>'
      : '<input data-f="' +
        esc(f.key) +
        '"' +
        (f.type === 'number' ? ' type="number" inputmode="decimal" step="any" min="0"' : '') +
        ' value="' +
        esc(val) +
        '">') +
    '</label>'
  )
}

// ---- in a task's sheet ----
/** What a task mentions that counts, as buttons that put it right. */
export function countedHTML(it: Item): string {
  const own = moduleIdOf(it)
  const rows = counters().flatMap(m => {
    if (m.id === own) return []
    const c = it.counted?.[m.id] ? countIn(it, m, own, title(it)) : mentionIn(it, m, own, title(it))
    if (!c) return []
    const info = detailText(m, c.values)
    return [
      '<button type="button" class="cntIn" data-cm="' +
        esc(m.id) +
        '">' +
        iconOf(m) +
        '<span class="cntT"><b>' +
        c.n +
        ' × ' +
        esc(m.name) +
        '</b><small>' +
        esc(
          (info ? info + ' · ' : '') +
            tx(
              !c.n
                ? 'not counted'
                : it.status === 'done' || it.counted?.[m.id]
                  ? 'counted'
                  : 'counts when it is done',
            ),
        ) +
        '</small></span></button>',
    ]
  })
  return rows.length ? '<div class="cntIns">' + rows.join('') + '</div>' : ''
}
export function bindCounted(root: HTMLElement, it: Item, back: () => void) {
  root.querySelectorAll<HTMLElement>('.cntIn').forEach(b => {
    b.onclick = () => {
      const m = counterOf(b.dataset.cm!)
      if (m && !isViewingPast()) openCountedIn(it, m, back)
    }
  })
}
function openCountedIn(it: Item, m: Module, back: () => void) {
  const own = moduleIdOf(it),
    fixed = !!it.counted?.[m.id],
    now = (fixed ? countIn(it, m, own, title(it)) : mentionIn(it, m, own, title(it))) || { n: 0, values: {} }
  editMention(
    m,
    now,
    back,
    x => {
      const cf = own === m.id ? countField(m) : undefined
      if (cf && x) {
        // a task of the activity itself keeps it in its own details
        const values = { ...it.values, ...x.values, [cf.key]: x.n }
        for (const f of detailFields(m)) if (x.values[f.key] === undefined) delete values[f.key]
        it.values = values
      } else {
        const all = { ...it.counted }
        if (x) all[m.id] = Object.keys(x.values).length ? x : { n: x.n }
        else delete all[m.id]
        if (Object.keys(all).length) it.counted = all
        else delete it.counted
      }
      save()
      S.pendingRender = true
      render()
    },
    fixed,
  )
}

// ---- what counts ----
const F = {
  where: { key: 'where', label: 'Where', type: 'text' },
  spend: { key: 'spend', label: 'Spent', type: 'number', unit: '€' },
  kind: { key: 'kind', label: 'Kind', type: 'text' },
  amount: { key: 'amount', label: 'Amount', type: 'number', unit: 'ml' },
  min: { key: 'min', label: 'Minutes', type: 'number', unit: 'min' },
} satisfies Record<string, Field>
/** Ready to add with one tap. */
const READY: { id: string; name: string; icon: string; words: string[]; fields?: Field[] }[] = [
  {
    id: 'water',
    name: 'Water',
    icon: '💧',
    words: ['water', 'お水', '水を飲', 'wasser'],
    fields: [F.amount],
  },
  {
    id: 'tea',
    name: 'Tea',
    icon: '🍵',
    words: ['tea', 'お茶', '紅茶', '緑茶', 'tee'],
    fields: [F.kind, F.where],
  },
  {
    id: 'sweets',
    name: 'Sweets',
    icon: '🍫',
    words: [
      'sweets',
      'chocolate',
      'cake',
      'ice cream',
      'お菓子',
      'チョコ',
      'ケーキ',
      'süßes',
      'schokolade',
      'kuchen',
    ],
    fields: [F.kind],
  },
  {
    id: 'alcohol',
    name: 'Alcohol',
    icon: '🍺',
    words: ['beer', 'wine', 'cocktail', 'ビール', 'ワイン', 'お酒', 'bier', 'wein'],
    fields: [F.where, F.spend],
  },
  {
    id: 'phone-calls',
    name: 'Phone calls',
    icon: '📞',
    words: ['phone call', 'phoned', 'called', '電話', 'telefonat', 'telefoniert'],
    fields: [F.min],
  },
  {
    id: 'push-ups',
    name: 'Push-ups',
    icon: '💪',
    words: ['push-up', 'pushup', 'push up', '腕立て', 'liegestütz', 'liegestütze'],
  },
]
const named = (r: (typeof READY)[number]): Module => ({
  ...r,
  name: tx(r.name),
  fields: (r.fields || []).map(f => ({ ...f, label: tx(f.label) })),
  size: 'small',
  minutes: 5,
  button: true,
})

/** Everything that counts itself, what can be added with one tap, and the way to an own one. */
export function openCounters(back?: () => void) {
  const on = counters(),
    ids = new Set(allModules().map(m => m.id)),
    ready = READY.filter(
      r => !ids.has(r.id) || (!on.some(m => m.id === r.id) && userModules().some(m => m.id === r.id)),
    )
  box.innerHTML =
    '<h4>' +
    tx('Things I count') +
    '</h4><p class="hint">' +
    tx('Mention one anywhere, like “Walk with a coffee”, and it is counted.') +
    '</p><div class="cntList">' +
    on
      .map(
        m =>
          '<button type="button" class="cntIn" data-id="' +
          esc(m.id) +
          '">' +
          iconOf(m) +
          '<span class="cntT"><b>' +
          esc(m.name) +
          '</b><small>' +
          esc(m.words!.slice(0, 4).join(', ')) +
          '</small></span><i aria-hidden="true">›</i></button>',
      )
      .join('') +
    '</div>' +
    (ready.length
      ? '<div class="lab">' +
        tx('add one') +
        '</div><div class="cntReady">' +
        ready
          .map(
            r =>
              '<button type="button" data-r="' +
              r.id +
              '"><span aria-hidden="true">' +
              r.icon +
              '</span><b>+ ' +
              esc(tx(r.name)) +
              '</b></button>',
          )
          .join('') +
        '</div>'
      : '') +
    '<div class="opts"><button class="p" id="cntNew">+ ' +
    tx('Make your own') +
    '</button><button id="cx">' +
    tx(back ? 'Back' : 'Close') +
    '</button></div>'
  openSheet()
  const again = () => openCounters(back)
  box.querySelectorAll<HTMLElement>('.cntList .cntIn').forEach(b => {
    b.onclick = () => openCounter(b.dataset.id!, again)
  })
  box.querySelectorAll<HTMLElement>('.cntReady button').forEach(b => {
    b.onclick = () => {
      const r = named(READY.find(x => x.id === b.dataset.r)!),
        mine = userModules().find(m => m.id === r.id)
      keep(mine ? { ...mine, words: r.words, button: true } : r)
      again()
    }
  })
  $('cntNew').onclick = () => openCounter(undefined, again)
  $('cx').onclick = back || closeSheet
}
function keep(m: Module) {
  saveUserModules([m])
  saveSet()
  S.pendingRender = true
  renderCounters()
}

const ICONS = ['🍎', '🥤', '💊', '🚬', '🐕', '🎧', '📷', '✏️', '🚲', '🙏', '😄', '💸']
/** One of them: its name, the words that count, what to remember, and a place to try it. */
export function openCounter(id?: string, back: () => void = closeSheet) {
  const base = id ? counterOf(id) || allModules().find(m => m.id === id) : undefined,
    shipped = builtinModules().find(m => m.id === id),
    m: Module = base
      ? JSON.parse(JSON.stringify(base))
      : { id: '', name: '', icon: '', size: 'small', minutes: 5, words: [], fields: [], button: true }
  m.words ??= [m.name]
  m.fields ??= []
  if (base) m.button = hasButton(m)
  // offered next to the ones it has: tapped away, a detail can still be tapped back
  const offered = [
    ...m.fields.filter(f => f !== countField(m)),
    ...Object.values(F)
      .map((f): Field => ({ ...f, label: tx(f.label) }))
      .filter(f => !m.fields!.some(x => x.key === f.key)),
  ]
  let ownWords = !!base
  box.innerHTML =
    '<h4>' +
    tx(base ? 'What counts' : 'Something new to count') +
    '</h4><div class="fld mfld"><input id="cnI" maxlength="16" value="' +
    esc(m.icon || '') +
    '" placeholder="🙂" aria-label="' +
    tx('Icon') +
    '"><input id="cnN" value="' +
    esc(m.name) +
    '" placeholder="' +
    tx('Name') +
    '" aria-label="' +
    tx('Name') +
    '"></div>' +
    (base
      ? ''
      : '<div class="cntIcons">' +
        ICONS.map(i => '<button type="button" data-i="' + i + '">' + i + '</button>').join('') +
        '</div>') +
    '<div class="lab">' +
    tx('counts when I mention') +
    '</div><div class="cntWords" id="cnW"></div><div class="chkAdd"><input id="cnWi" placeholder="' +
    tx('another word…') +
    '" aria-label="' +
    tx('Another word that counts') +
    '"><button type="button" id="cnWa" aria-label="' +
    tx('Add word') +
    '">+</button></div>' +
    '<div class="lab">' +
    tx('also remember') +
    '</div><div class="chips" id="cnF"></div><div class="chkAdd"><input id="cnFi" placeholder="' +
    tx('something else, e.g. With whom') +
    '" aria-label="' +
    tx('Something else to remember') +
    '"><button type="button" id="cnFa" aria-label="' +
    tx('Add detail') +
    '">+</button></div>' +
    '<div class="cntTry"><label class="lab" for="cnT">' +
    tx('try it') +
    '</label><input id="cnT" autocomplete="off"><p id="cnO" aria-live="polite"></p></div>' +
    '<button type="button" class="cntKeep" id="cnB" aria-pressed="' +
    !!m.button +
    '"><i aria-hidden="true">' +
    PX_CHECK +
    '</i><span>' +
    tx('Keep a + button on my day') +
    '</span></button>' +
    '<div id="cnE" class="iOut" aria-live="polite"></div><div class="opts"><button class="p" id="cnS">' +
    tx('Save') +
    '</button>' +
    (id === 'coffee'
      ? '<button id="cnC">' +
        tx('Copy the coffee log') +
        '</button><button id="cnK">' +
        tx('My cafés') +
        '</button>'
      : '') +
    (base?.words?.length
      ? '<button id="cnD">' +
        tx('Stop counting it') +
        '<small>' +
        tx('what was logged stays') +
        '</small></button>'
      : '') +
    '<button id="cx">' +
    tx('Back') +
    '</button></div>'
  openSheet()
  const name = $('cnN') as HTMLInputElement,
    trial = $('cnT') as HTMLInputElement
  const example = () =>
    tx('Walk, then 2 × {name} at Testbar 4.50€', {
      name: m.words!.some(w => w.toLowerCase() === m.name.toLowerCase())
        ? m.name
        : m.words![0] || m.name || '…',
    })
  const attempt = () => {
    trial.placeholder = example()
    const x = readMention(trial.value.trim() || example(), m)
    $('cnO').textContent = x
      ? (m.icon ? m.icon + ' ' : '') + x.n + (detailText(m, x.values) ? ' · ' + detailText(m, x.values) : '')
      : tx('not counted')
    $('cnO').classList.toggle('no', !x)
  }
  const drawWords = () => {
    $('cnW').innerHTML = m
      .words!.map(
        (w, i) =>
          '<span>' +
          esc(w) +
          '<button type="button" data-i="' +
          i +
          '" aria-label="' +
          esc(tx('Remove {name}', { name: w })) +
          '">✕</button></span>',
      )
      .join('')
    $('cnW')
      .querySelectorAll<HTMLElement>('button')
      .forEach(b => {
        b.onclick = () => {
          ownWords = true
          m.words!.splice(+b.dataset.i!, 1)
          drawWords()
        }
      })
    attempt()
  }
  const drawFields = () => {
    $('cnF').innerHTML = offered
      .map(
        (f, i) =>
          '<button type="button" data-i="' +
          i +
          '" aria-pressed="' +
          m.fields!.some(x => x.key === f.key) +
          '">' +
          esc(f.label) +
          (f.unit && f.unit !== f.label ? ' <small>' + esc(f.unit) + '</small>' : '') +
          '</button>',
      )
      .join('')
    $('cnF')
      .querySelectorAll<HTMLElement>('button')
      .forEach(b => {
        b.onclick = () => {
          const f = offered[+b.dataset.i!],
            has = m.fields!.some(x => x.key === f.key)
          m.fields = has ? m.fields!.filter(x => x.key !== f.key) : m.fields!.concat(f)
          drawFields()
        }
      })
    attempt()
  }
  const addWord = () => {
    const inp = $('cnWi') as HTMLInputElement
    for (const w of inp.value.split(/[,、]/).map(x => x.trim()))
      if (w && !m.words!.some(x => x.toLowerCase() === w.toLowerCase())) m.words!.push(w)
    ownWords = ownWords || !!inp.value.trim()
    inp.value = ''
    drawWords()
  }
  const addField = () => {
    const inp = $('cnFi') as HTMLInputElement,
      label = inp.value.trim()
    inp.value = ''
    if (!label || offered.some(f => f.label.toLowerCase() === label.toLowerCase())) return
    let key = slug(label).replace(/-/g, '_')
    while (offered.some(f => f.key === key)) key += '_2'
    const f: Field = { key, label, type: 'text' }
    offered.push(f)
    m.fields!.push(f)
    drawFields()
  }
  const enter = (id: string, go: () => void) => {
    $(id).onkeydown = e => {
      if (e.key !== 'Enter' || e.isComposing) return
      e.preventDefault()
      go()
    }
  }
  $('cnWa').onclick = addWord
  $('cnFa').onclick = addField
  enter('cnWi', addWord)
  enter('cnFi', addField)
  trial.oninput = attempt
  $('cnI').oninput = () => {
    m.icon = ($('cnI') as HTMLInputElement).value.trim() || undefined
    attempt()
  }
  name.oninput = () => {
    m.name = name.value.trim()
    // until words are picked, its name is the word
    if (!ownWords) m.words = m.name ? [m.name] : []
    drawWords()
  }
  box.querySelectorAll<HTMLElement>('.cntIcons button').forEach(b => {
    b.onclick = () => {
      m.icon = ($('cnI') as HTMLInputElement).value = b.dataset.i!
      attempt()
    }
  })
  $('cnB').onclick = () => {
    m.button = !m.button
    $('cnB').setAttribute('aria-pressed', String(m.button))
  }
  const say = (text: string, at: string) => {
    $('cnE').innerHTML = '<ul class="iErrs"><li>' + esc(text) + '</li></ul>'
    $(at).focus()
  }
  $('cnS').onclick = () => {
    addWord()
    addField()
    if (!m.name) return say(tx('Give it a name first.'), 'cnN')
    if (!m.words!.length) return say(tx('Add at least one word that counts.'), 'cnWi')
    if (!m.id) {
      const ids = new Set(allModules().map(x => x.id)),
        first = slug(m.name)
      m.id = first
      for (let n = 2; ids.has(m.id); n++) m.id = first + '-' + n
    }
    if (!m.fields!.length && !shipped?.fields) delete m.fields
    delete m.builtin
    keep(m)
    back()
  }
  const stop = document.getElementById('cnD')
  if (stop)
    stop.onclick = () => {
      if (!stop.dataset.sure) {
        stop.dataset.sure = '1'
        stop.textContent = tx('Tap again to stop')
        return
      }
      keep({ ...base!, words: [], button: false })
      back()
    }
  const copy = document.getElementById('cnC')
  if (copy)
    copy.onclick = async () => {
      const csv = await coffeeCSV()
      try {
        if (S.dl) await S.dl.save({ filename: 'coffee log.csv', data: csv })
        else await navigator.clipboard.writeText(csv)
        copy.innerHTML = esc(tx('Copied')) + ' ' + PX_CHECK
      } catch {}
    }
  const cafes = document.getElementById('cnK')
  if (cafes) cafes.onclick = () => openNewCafe(() => openCounter(id, back))
  $('cx').onclick = back
  drawWords()
  drawFields()
}
