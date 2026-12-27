// The bottom sheet and the sheets for editing a card, the break before it, and skipping.
import { clockAttrs } from '../clock'
import type { Item, Size } from '../../core/types'
import { BREAK_KINDS, setBreakNode, snipBreak, type BreakKind } from '../../core/breaks'
import { DEF, GAPS, MINS, REASONS, RESTS, THEMES } from '../../core/content'
import {
  D,
  cur,
  dayWord,
  gap,
  info,
  isRep,
  isViewingPast,
  lastDone,
  project,
  rest,
  restDef,
  tOf,
  title,
  viewDate,
} from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { atDate, hm } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { advance, finishRead, markDone, repDone, restartClock, stopTimer, undo } from '../spine/actions'
import { repsDoneOf, resize, resizeBlock, setReps, sizeAllowsReps } from '../../core/reps'
import { addCheck, removeCheck } from '../../core/checklist'
import { render } from '../render'
import {
  fieldsFor,
  moduleIdOf,
  findModule,
  saveUserModules,
  sizeName,
  slug,
  userModule,
} from '../../core/modules'
import { openModule } from '../modules/modules'

export const sheet = $('sheet'),
  box = $('box')
export function closeSheet() {
  if (sheet.hidden || sheet.classList.contains('out')) return
  const fin = () => {
    sheet.hidden = true
    sheet.classList.remove('out')
    if (S.pendingRender) {
      S.pendingRender = false
      S.scanNext = true
      render()
    }
  }
  if (S.RM) return fin()
  sheet.classList.add('out')
  setTimeout(fin, 200)
}
export function openSheet() {
  sheet.classList.remove('out')
  sheet.hidden = false
}
export const chipRow = (
  id: string,
  vals: (string | number)[],
  on: string | number,
  lab?: (v: string | number) => string,
) =>
  '<div class="chips" id="' +
  id +
  '">' +
  vals
    .map(
      v => '<button data-v="' + v + '" aria-pressed="' + (v === on) + '">' + (lab ? lab(v) : v) + '</button>',
    )
    .join('') +
  '</div>'
/** Render the app accent-colour swatch grid. */
export const swatchRow = (id: string, active = S.set.theme) =>
  '<div class="sw" id="' +
  id +
  '">' +
  THEMES.map(
    t =>
      '<button data-t="' +
      t[0] +
      '" aria-pressed="' +
      (t[0] === active) +
      '" aria-label="' +
      t[0] +
      '" style="--c:' +
      t[1] +
      '"><i></i>' +
      t[0] +
      '</button>',
  ).join('') +
  '</div>'
/**
 * Bind a mutually-exclusive button group (`aria-pressed="true"` on the active button).
 * Return `false` from `onPick` to cancel the press update (for example, a refused resize).
 */
export function bindPressGroup(
  sel: string,
  onPick: (btn: HTMLElement) => boolean | void,
  root: ParentNode = box,
) {
  const btns = root.querySelectorAll<HTMLElement>(sel)
  btns.forEach(
    b =>
      (b.onclick = () => {
        if (onPick(b) === false) return
        btns.forEach(x => x.setAttribute('aria-pressed', String(x === b)))
      }),
  )
}
/** Bind a `.addtabs [role="tab"]` strip (click + ArrowLeft/ArrowRight switching). */
export function bindSheetTabs<T extends string>(onPick: (tab: T) => void, root: ParentNode = box) {
  const tabs = [...root.querySelectorAll<HTMLElement>('.addtabs [role="tab"]')]
  const pick = (next: T, focusTab = false) => {
    onPick(next)
    tabs.forEach(t => {
      const on = t.dataset.tab === next
      t.setAttribute('aria-selected', String(on))
      t.tabIndex = on ? 0 : -1
      q('#' + t.getAttribute('aria-controls')!, root).hidden = !on
      if (on && focusTab) t.focus()
    })
  }
  tabs.forEach((t, i) => {
    t.onclick = () => pick(t.dataset.tab as T)
    t.onkeydown = e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      const other = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]
      pick(other.dataset.tab as T, true)
    }
  })
}
/** Two-tap confirmation button: first tap arms it with `confirmText`, second tap runs `onConfirm`. */
export function armClick(btn: HTMLElement, confirmText: string, onConfirm: () => void, addPrimary = true) {
  let armed = false
  btn.onclick = () => {
    if (!armed) {
      armed = true
      btn.textContent = confirmText
      if (addPrimary) btn.classList.add('p')
      return
    }
    onConfirm()
  }
}
export function stepper(
  lbl: string,
  val: number,
  presets: number[],
  min: number,
  unit: string,
  onSet: (v: number) => void,
) {
  let v = val
  const h =
    '<p>' +
    lbl +
    '</p><div class="step"><button data-d="-5" aria-label="5 less">−5</button><label><input type="number" inputmode="numeric" min="' +
    min +
    '" step="1" value="' +
    v +
    '" aria-label="' +
    lbl +
    ' in minutes"><span>' +
    unit +
    '</span></label><button data-d="5" aria-label="5 more">+5</button></div>' +
    '<div class="chips pre">' +
    presets
      .map(p => '<button data-v="' + p + '" aria-pressed="' + (p === v) + '">' + p + ' min</button>')
      .join('') +
    '</div>'
  const bind = (root: ParentNode) => {
    const inp = q<HTMLInputElement>('input', root),
      chips = root.querySelectorAll<HTMLElement>('.pre button')
    const apply = (n: number) => {
      const nv = Math.max(min, Math.round(n) || 0),
        dir = nv > v ? 1 : -1
      v = nv
      inp.value = String(v)
      if (!S.RM)
        inp.animate(
          [
            { transform: 'translateY(' + dir * -22 + 'px)', opacity: 0 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' },
        )
      chips.forEach(c => c.setAttribute('aria-pressed', String(+c.dataset.v! === v)))
      onSet(v)
      save()
      render()
    }
    root
      .querySelectorAll<HTMLElement>('.step>button')
      .forEach(b => (b.onclick = () => apply(v + +b.dataset.d!)))
    chips.forEach(c => (c.onclick = () => apply(+c.dataset.v!)))
    inp.onchange = () => apply(+inp.value)
  }
  return { h, bind }
}
/** A short shake: this can't change (for example ticked reps; untick the card first). */
export function shake(el: HTMLElement | null) {
  if (!el || S.RM) return
  el.animate(
    [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-7px)' },
      { transform: 'translateX(6px)' },
      { transform: 'translateX(-4px)' },
      { transform: 'none' },
    ],
    { duration: 360, easing: 'ease-out' },
  )
}
const SIZE_FROM_LABEL: Record<string, Size> = {
  small: 'minor',
  medium: 'mid',
  big: 'major',
  anchor: 'xl',
}

/** A refused change in a sheet: shake the chip row and explain why right underneath it. */
function showSheetNote(sel: string, why: string) {
  const row = q(sel, box)
  shake(row)
  let n = row.nextElementSibling as HTMLElement | null
  if (!n || !n.classList.contains('why')) {
    n = document.createElement('p')
    n.className = 'hint why'
    row.after(n)
  }
  n.textContent = why
}

function durHTML(it: Item, stH: string, rsH: string) {
  const isR = isRep(it)
  return (
    '<h4 class="hdDone">Edit<button type="button" class="p" id="cxTop">Done</button></h4><div class="fld" style="grid-template-columns:64px minmax(0,1fr)"><input id="eI" maxlength="4" value="' +
    esc(it.ic || '') +
    '" aria-label="Icon (emoji)" style="text-align:center;font-size:22px"><input id="eN" value="' +
    esc(title(it)) +
    '" aria-label="Name"></div>' +
    '<div class="lab">starts at <small>· leave empty to follow the task before it</small></div>' +
    '<input class="tin pinT" id="eAt" ' +
    clockAttrs() +
    ' value="' +
    (typeof it.at === 'number' ? hm(it.at) : '') +
    '" aria-label="Pinned start time">' +
    '<div class="lab">size</div>' +
    chipRow(
      'eW',
      ['small', 'medium', 'big', 'anchor'],
      it.w === 'minor' ? 'small' : it.w === 'mid' ? 'medium' : it.w === 'xl' ? 'anchor' : 'big',
    ) +
    '<div class="lab">colour by size <small>· for all tasks at once: Theme</small></div>' +
    chipRow('eS', ['plain', 'rarity'], it.skin === 'rarity' ? 'rarity' : 'plain') +
    '<div id="stp">' +
    stH +
    '</div>' +
    '<div class="lab">sets / reps · 0 = off' +
    (it.status === 'done' ? ' · untick it to change' : repsDoneOf(it) ? ' · ticked reps stay' : '') +
    '</div>' +
    chipRow('dr', [0, 1, 2, 3, 4, 5, 6], it.reps || 0) +
    '<div id="rst"' +
    (isR ? '' : ' hidden') +
    '>' +
    rsH +
    '<p class="hint">no rest after the last rep · default ' +
    restDef() +
    ' min (Settings)</p></div>' +
    '<div class="lab">checklist <small>· alternative to reps</small></div>' +
    '<div class="chkEd" id="chkEd">' +
    checksEditorHTML(it) +
    '</div>' +
    '<div class="lab">details</div><div class="flds" id="flds">' +
    fieldsHTML(it) +
    '</div>' +
    '<div class="opts"><button class="p" id="cx">Done</button><button id="eEditMod">Edit module<small>links, details to track, default length &amp; size</small></button><button id="eMod">Save as a module<small>save this leaf’s size &amp; length as the template</small></button><button id="eDel">Remove from ' +
    dayWord() +
    '</button></div>'
  )
}

function saveItemAsModule(it: Item) {
  const id = moduleIdOf(it),
    old = findModule(id),
    f = fieldsFor(it)
  saveUserModules([
    Object.assign({}, old || {}, {
      id: /^[a-z0-9][a-z0-9-]*$/.test(id) ? id : slug(title(it)),
      name: title(it),
      icon: it.ic || undefined,
      size: sizeName(it.w),
      minutes: (it.shrunk && it.orig ? it.orig.m : it.m)!,
      reps: isRep(it) ? it.reps : undefined,
      fields: f.length ? f : undefined,
    }),
  ])
  saveSet()
  $('eMod').innerHTML =
    'Saved as a module ' + PX_CHECK + '<small>it is in Add → Create your own, and in exports</small>'
}

function bindDurControls(it: Item, sv: () => void) {
  $('eN').onchange = sv
  $('eI').onchange = sv
  $('eAt').onchange = () => {
    const v = ($('eAt') as HTMLInputElement).value
    if (v) it.at = atDate(v, viewDate())
    else delete it.at
    save()
    render()
  }
  bindPressGroup('#eS button', b => {
    if (b.dataset.v === 'rarity') it.skin = 'rarity'
    else delete it.skin
    save()
    render()
  })
  bindPressGroup('#eW button', b => {
    const w = SIZE_FROM_LABEL[b.dataset.v!],
      why = resizeBlock(it, w)
    if (why) {
      showSheetNote('#eW', why)
      return false
    }
    resize(it, w)
    save()
    render()
  })
  box.querySelectorAll<HTMLElement>('#dr button').forEach(
    b =>
      (b.onclick = () => {
        const r = setReps(it, +b.dataset.v!)
        if (r === 'locked')
          return showSheetNote(
            '#dr',
            it.status === 'done'
              ? 'finished: untick it to change its reps'
              : !sizeAllowsReps(it.w)
                ? 'small cards have no reps: make it medium or big'
                : 'ticked reps stay',
          )
        if (r === 'completed') finishRead(it)
        $('rst').hidden = !isRep(it)
        $('chkEd').innerHTML = checksEditorHTML(it)
        bindChecksEditor(it)
        box
          .querySelectorAll<HTMLElement>('#dr button')
          .forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.v! === (it.reps || 0))))
        save()
        render()
      }),
  )
  bindChecksEditor(it)
  armClick($('eDel'), 'Tap again to remove', () => {
    const d = D()
    d.items.splice(d.items.indexOf(it), 1)
    if (tOf(it)) stopTimer()
    save()
    S.pendingRender = true
    closeSheet()
  })
  bindFields(it)
  $('eEditMod').onclick = () => {
    sv()
    const id = moduleIdOf(it),
      has = !!findModule(id)
    openModule(has ? id : undefined, {
      onBack: () => openDur(it),
      onSaved: () => {
        S.pendingRender = true
        openDur(it)
      },
    })
  }
  $('eMod').onclick = () => {
    sv()
    saveItemAsModule(it)
  }
  $('cxTop').onclick = () => $('cx').click()
  $('cx').onclick = () => {
    sv()
    closeSheet()
  }
}

export function openDur(it: Item) {
  const isR = isRep(it)
  const st = stepper(isR ? 'each rep' : 'length', it.m, MINS, 1, 'min', (v: number) => {
    it.m = v
  })
  // rest between this card's reps (none after the last); the default is in Settings
  const rs = stepper('rest between reps', rest(it), RESTS, 0, 'min', (v: number) => {
    if (v === restDef()) delete it.rest
    else it.rest = v
  })
  box.innerHTML = durHTML(it, st.h, rs.h)
  openSheet()
  st.bind($('stp'))
  rs.bind($('rst'))
  const sv = () => {
    it.t = $('eN').value.trim() || title(it)
    it.ic = $('eI').value.trim()
    save()
    render()
  }
  bindDurControls(it, sv)
}
// checklist editor (alternative to reps) in the edit sheet
function checksEditorHTML(it: Item) {
  if (isRep(it)) return '<p class="hint">turn reps off (0) to use a checklist instead</p>'
  const list = it.checks || []
  return (
    (list.length
      ? '<div class="chkItems">' +
        list
          .map(
            (ch, idx) =>
              '<div class="chkRow"><span class="chkTxt' +
              (ch.ok ? ' ok' : '') +
              '">' +
              esc(ch.t) +
              '</span><button type="button" class="chkDel" data-ci="' +
              idx +
              '" aria-label="Remove ' +
              esc(ch.t) +
              '">✕</button></div>',
          )
          .join('') +
        '</div>'
      : '') +
    '<div class="chkAdd"><input id="chkIn" type="text" placeholder="add a step…" aria-label="New checklist step"><button type="button" id="chkAddBtn" aria-label="Add step">+</button></div>'
  )
}
function bindChecksEditor(it: Item) {
  const ed = $('chkEd')
  if (!ed || isRep(it)) return
  const refresh = (focusInput = false) => {
    ed.innerHTML = checksEditorHTML(it)
    bindChecksEditor(it)
    if (focusInput) $('chkIn')?.focus()
  }
  ed.querySelectorAll<HTMLElement>('.chkDel').forEach(b => {
    b.onclick = () => {
      if (!removeCheck(it, +b.dataset.ci!)) return
      save()
      S.pendingRender = true
      render()
      refresh()
    }
  })
  const inp = $('chkIn') as HTMLInputElement | null
  const addBtn = $('chkAddBtn')
  const commitStep = () => {
    if (!inp) return
    if (!addCheck(it, inp.value)) return
    save()
    S.pendingRender = true
    render()
    refresh(true)
  }
  if (addBtn) addBtn.onclick = commitStep
  if (inp)
    inp.onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault()
        commitStep()
      }
    }
}
// module fields (e.g. Book) as inputs; empty clears the value
function fieldsHTML(it: Item) {
  const v = it.values || {}
  return (
    fieldsFor(it)
      .map(f => {
        const x = v[f.key],
          val = Array.isArray(x) ? x.join(', ') : (x ?? '')
        const inp =
          f.type === 'choice'
            ? '<select data-f="' +
              esc(f.key) +
              '"><option value=""></option>' +
              (f.options || [])
                .map(o => '<option' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>')
                .join('') +
              '</select>'
            : '<input data-f="' +
              esc(f.key) +
              '" data-t="' +
              f.type +
              '"' +
              (f.type === 'number' ? ' type="number" inputmode="decimal"' : '') +
              ' value="' +
              esc(val) +
              '" placeholder="' +
              (f.type === 'tags' ? 'comma, separated' : '') +
              '">'
        return (
          '<label><span>' +
          esc(f.label) +
          (f.unit ? ' (' + esc(f.unit) + ')' : '') +
          '</span>' +
          inp +
          '</label>'
        )
      })
      .join('') + '<button class="addf" id="addF">+ add a detail</button>'
  )
}
function bindFields(it: Item) {
  box.querySelectorAll<HTMLInputElement>('#flds [data-f]').forEach(
    el =>
      (el.onchange = () => {
        const k = el.dataset.f!,
          t = el.dataset.t,
          raw = el.value.trim()
        it.values = Object.assign({}, it.values)
        const vals = it.values!
        if (!raw) delete vals[k]
        else
          vals[k] =
            t === 'number' && !isNaN(+raw)
              ? +raw
              : t === 'tags'
                ? raw
                    .split(',')
                    .map(s => s.trim())
                    .filter(Boolean)
                : raw
        if (!Object.keys(vals).length) delete it.values
        save()
        render()
      }),
  )
  $('addF').onclick = () => {
    const l = document.createElement('label')
    l.innerHTML =
      '<input placeholder="name, e.g. Book" aria-label="Detail name"><input placeholder="value" aria-label="Detail value">'
    $('addF').before(l)
    const [a, b] = l.querySelectorAll<HTMLInputElement>('input')
    a.focus()
    const commitF = () => {
      const n = a.value.trim(),
        v = b.value.trim()
      if (!n || !v) return
      const k =
        n
          .toLowerCase()
          .replace(/[^a-z0-9]+(.)?/g, (_: string, c?: string) => (c ? c.toUpperCase() : ''))
          .replace(/^[^a-z]+/, '') || 'note'
      it.values = Object.assign({}, it.values, { [k]: v })
      save()
      render()
      $('flds').innerHTML = fieldsHTML(it)
      bindFields(it)
    }
    b.onchange = commitF
  }
}
export function openGap(it: Item) {
  let mins = it.gb ?? gap()
  let kind: BreakKind = it.gbt || 'break'
  const apply = () => {
    setBreakNode(it, mins, gap(), kind)
    save()
    S.pendingRender = true
  }
  const st = stepper('before ' + esc(title(it)), mins, GAPS, 0, 'min', (v: number) => {
    mins = v
    apply()
  })
  box.innerHTML =
    '<h4>Break &amp; recovery</h4><div id="stp">' +
    st.h +
    '</div>' +
    '<div class="lab">recovery type</div><div class="bkgrid" id="bkGrid">' +
    BREAK_KINDS.map(
      b =>
        '<button class="bkbtn" data-k="' +
        b.id +
        '" aria-pressed="' +
        (b.id === kind) +
        '">' +
        b.icon +
        '<span>' +
        esc(b.name) +
        '</span></button>',
    ).join('') +
    '</div>' +
    '<div class="opts"><button class="p" id="cx">Done</button>' +
    (mins > 0
      ? '<button id="bkSnip">Snip break (0 min)<small>removes this break from the spine</small></button>'
      : '') +
    '</div>'
  openSheet()
  st.bind($('stp'))
  bindPressGroup('#bkGrid button', b => {
    kind = b.dataset.k as BreakKind
    if (mins === 0) mins = gap() || 5
    apply()
  })
  if ($('bkSnip'))
    $('bkSnip').onclick = () => {
      snipBreak(it)
      save()
      S.pendingRender = true
      closeSheet()
    }
  $('cx').onclick = closeSheet
}
/** A tapped leaf in Play (or a finished one, or on a day that is over): what it is, and what can be done with it. */
export function openLeaf(it: Item) {
  const past = isViewingPast(),
    done = it.status === 'done',
    isR = isRep(it),
    canUndo = done && !past && lastDone()?.id === it.id,
    at = done ? it.doneAt : project().map[it.id],
    reps = isR ? it.reps + ' × ' : ''
  box.innerHTML =
    '<h4>' +
    (it.ic ? '<span aria-hidden="true">' + esc(it.ic) + '</span> ' : '') +
    esc(info(it).t) +
    '</h4><p class="hint">' +
    (done ? 'done' + (at ? ' at ' + hm(at) : '') : past ? 'not done' : at ? hm(at) : '') +
    ' · ' +
    reps +
    it.m +
    ' min' +
    (past
      ? '<br>This day is over. To correct it, open ≡\u00a0list.'
      : done && !canUndo
        ? '<br>Only the task you finished last can be undone.'
        : '') +
    '</p><div class="opts">' +
    (canUndo ? '<button class="p" id="lfU">Not done after all</button>' : '') +
    (!done && !past
      ? '<button class="p" id="lfD">' +
        (isR ? 'Rep ' + (repsDoneOf(it) + 1) + ' of ' + it.reps + ' done' : 'Mark as done') +
        '<small>or swipe the task sideways</small></button><button id="lfE">Change this task</button>'
      : '') +
    '<button id="cx">Close</button></div>'
  openSheet()
  const act = (sel: string, fn: () => void) => {
    const b = document.getElementById(sel)
    if (b)
      b.onclick = () => {
        closeSheet()
        fn()
      }
  }
  act('lfU', () => undo(it))
  act('lfD', () => (isR ? repDone(it) : markDone(it)))
  const e = document.getElementById('lfE')
  if (e) e.onclick = () => openDur(it)
  $('cx').onclick = closeSheet
}
export function openSkip() {
  const c = cur()
  if (!c) return
  const isR = isRep(c),
    um = userModule(moduleIdOf(c)),
    s: [string, number] | null = c.shrunk
      ? null
      : um
        ? um.smaller
          ? [um.smaller.name, um.smaller.minutes]
          : null
        : (!c.extra && DEF[c.k] && DEF[c.k].s) || null
  let reason = ''
  box.innerHTML =
    '<h4>' +
    (isR && c.repsDone ? 'Stop ' + esc(info(c).t) + ' here?' : 'Skip ' + esc(info(c).t) + '?') +
    '</h4>' +
    '<div class="chips" id="rs">' +
    REASONS.map(r => '<button data-r="' + esc(r) + '" aria-pressed="false">' + esc(r) + '</button>').join(
      '',
    ) +
    '</div><div class="opts">' +
    (isR && c.repsDone
      ? '<button class="p" id="fin2">Finish at ' + c.repsDone + '/' + c.reps + '</button>'
      : '') +
    (s && !(isR && c.repsDone)
      ? '<button class="p" id="sm">Smaller: ' + esc(s[0]) + '<small>' + s[1] + ' min</small></button>'
      : '') +
    '<button id="lt">Later today</button><button id="dr">Drop for today</button><button id="cx">Cancel</button></div>'
  openSheet()
  box.querySelectorAll<HTMLElement>('#rs button').forEach(
    b =>
      (b.onclick = () => {
        reason = b.getAttribute('aria-pressed') === 'true' ? '' : b.dataset.r || ''
        box
          .querySelectorAll<HTMLElement>('#rs button')
          .forEach(x => x.setAttribute('aria-pressed', String(x.dataset.r === reason)))
      }),
  )
  const fin = $('fin2')
  if (fin)
    fin.onclick = () => {
      c.reps = c.repsDone
      c.stoppedEarly = true
      c.status = 'done'
      c.doneAt = Date.now()
      c.reason = reason || c.reason
      stopTimer()
      advance()
      save()
      S.pendingRender = true
      closeSheet()
    }
  const sm = $('sm')
  if (sm)
    sm.onclick = () => {
      c.orig = { t: c.t, m: c.m, reps: c.reps }
      c.t = s![0]
      c.m = s![1]
      if (isR) {
        c.reps = 1
        c.repsDone = 0
      }
      c.shrunk = true
      c.reason = reason || c.reason
      stopTimer()
      save()
      S.pendingRender = true
      closeSheet()
    }
  $('lt').onclick = () => {
    const d = D()
    d.items.splice(d.items.indexOf(c), 1)
    d.items.push(c)
    c.pushed = +(c.pushed || 0) + 1
    c.reason = reason || c.reason
    c.startAt = null
    stopTimer()
    advance()
    save()
    S.pendingRender = true
    closeSheet()
  }
  $('dr').onclick = () => {
    c.status = 'dropped'
    c.droppedAt = Date.now()
    c.reason = reason || c.reason
    stopTimer()
    advance()
    save()
    S.pendingRender = true
    closeSheet()
  }
  $('cx').onclick = closeSheet
  ;(fin || sm || $('lt')).focus()
}

/** Confirm sheet for returning today's clock to "not started" while keeping all tasks and completed reps. */
export function openRestartClock() {
  box.innerHTML =
    '<h2>Restart clock?</h2>' +
    '<p>Any running timer or rest stops and today returns to not started. Your next Play sets a new start time and updates finish time, plan time, and the timeline. Your tasks and completed reps stay.</p>' +
    '<div class="acts"><button type="button" class="p" id="rcOk">Restart clock</button><button type="button" id="rcNo">Cancel</button></div>'
  openSheet()
  $('rcOk').onclick = () => {
    restartClock()
    S.pendingRender = true
    closeSheet()
  }
  $('rcNo').onclick = closeSheet
  $('rcNo').focus()
}
