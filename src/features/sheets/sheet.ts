// The bottom sheet and the sheets for editing a card, the break before it, and skipping.
import { bindLink, linkHTML } from '../appOpen'
import { bindCounted, countedHTML } from '../counters/counters'
import { dropNote } from '../../fx/place'
import { SETTLE, SPEED, growIn, shrinkOut } from '../../fx/move'
import { isInside } from '../../core/inside'
import { bindInside, insideHTML } from '../spine/insideRows'
import { canAddInside, openAddInside } from '../details/details'
import { partName } from '../partOfDay'
import { openListSubTab } from '../screens/screens'
import type { Item, Size } from '../../core/types'
import { BREAK_KINDS, setBreakNode, snipBreak, type BreakKind } from '../../core/breaks'
import { DEF, GAPS, MINS, REASONS, RESTS, THEMES } from '../../core/content'
import { accentUnlockLevel, isAccentUnlocked } from '../../core/xp'
import { currentXP, isUnlockAll } from '../xp/xp'
import {
  D,
  cur,
  dayWord,
  gap,
  info,
  isPlay,
  isRep,
  isViewingPast,
  project,
  rest,
  restDef,
  tOf,
  title,
  viewDate,
} from '../../core/plan'
import { S } from '../../core/state'
import { isUsual } from '../../core/usual'
import { mountUsual } from '../usual'
import { bindEffort, effortHTML, tookWords } from '../details/howLong'
import { openExtras } from '../now/overrun'
import { bindRounds, roundsHTML } from '../now/rounds'
import { runAdjust, type AdjustAction } from '../now/adjust'
import { isOptional } from '../../core/kind'
import { openChange } from '../edit/change'
import { showPlayDoneUndo, snapshotForUndo, tickStep } from '../now/undoDone'
import { isPhone } from '../spine/dom'
import { save, saveSet } from '../../core/store'
import { hm } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import {
  canReopen,
  finishRead,
  markDone,
  repDone,
  restartClock,
  stopTimer,
  takeOff,
  undo,
} from '../spine/actions'
import { repsDoneOf, resize, resizeBlock, setReps, sizeAllowsReps } from '../../core/reps'
import { addCheck, removeCheck } from '../../core/checklist'
import { render } from '../render'
import { bindTiming, soloText, timingHTML } from '../timing'
import { infoIcon } from '../infoTip'
import { bindFields, fieldsHTML } from '../fields'
import { bindParts, counterHTML, partsHTML, shows } from '../parts'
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
import { isModuleId } from '../../core/format'
import { typeOf } from '../../core/taskType'
import { t, tx } from '../settings/lang'
import { buttonSays, pickTiles, prioArt, sizeArt, tile, tileInfo } from './tile'
import { RARITY_IDS, rarityDef, type RarityId } from '../../core/themes'
import { leafRarity, setPrio } from '../themes/rarity'

export const sheet = $('sheet'),
  box = $('box')
/** Every sheet has the same header, made here: its title at the left and a ✕ at the right. */
function dressSheet() {
  const h = box.querySelector<HTMLElement>('h4')
  if (!h || h.querySelector('button') || box.classList.contains('obBox')) return
  h.classList.add('shTitle')
  const x = document.createElement('button')
  x.type = 'button'
  x.className = 'shX'
  x.textContent = '✕'
  x.setAttribute('aria-label', tx('Close'))
  x.onclick = closeSheet
  h.append(x)
  // one way to close is enough
  const cx = box.querySelector<HTMLElement>('#cx')
  if (cx && cx.textContent!.trim() === tx('Close')) cx.hidden = true
}
new MutationObserver(dressSheet).observe(box, { childList: true })
export const closeSheet = () => shut(false)
/** It was pulled off the screen already: nothing moves any more. */
export const dropSheet = () => shut(true)
let going: (() => void) | null = null
function shut(now: boolean) {
  if (sheet.hidden || going) return
  let t = 0
  const fin = () => {
    clearTimeout(t)
    going = null
    back?.cancel()
    sheet.hidden = true
    sheet.classList.remove('out')
    // a pasted plan's tree: nothing may take its leaves for the real ones
    box.querySelector('.ptree')?.remove()
    box.classList.remove('iWide')
    if (S.pendingRender) {
      S.pendingRender = false
      S.scanNext = true
      render()
    }
  }
  const back = now ? null : shrinkOut(box)
  if (now || S.RM) return fin()
  going = fin
  sheet.classList.add('out')
  t = window.setTimeout(fin, SPEED.quick)
}
export function openSheet() {
  // the one before is still on its way out: this one is the sheet now
  if (going) {
    const pending = S.pendingRender
    S.pendingRender = false
    going()
    S.pendingRender = pending
  }
  sheet.classList.remove('out')
  sheet.hidden = false
  dropNote()
  growIn(box)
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
      v =>
        '<button type="button" data-v="' +
        v +
        '" aria-pressed="' +
        (v === on) +
        '">' +
        (lab ? lab(v) : tx(String(v))) +
        '</button>',
    )
    .join('') +
  '</div>'
/** What can be used, then one row for what a higher level opens. */
export const withLocked = (tiles: { html: string; lv: number; open: boolean }[]) => {
  const shut = tiles.filter(x => !x.open)
  return (
    tiles
      .filter(x => x.open)
      .map(x => x.html)
      .join('') +
    (shut.length
      ? '<details class="swMore"><summary>' +
        esc(tx('{n} more', { n: shut.length })) +
        '<small>' +
        esc(tx('the next one opens at level {n}', { n: Math.min(...shut.map(x => x.lv)) })) +
        '</small></summary><div>' +
        shut.map(x => x.html).join('') +
        '</div></details>'
      : '')
  )
}
/** Render the app accent-colour tiles. Their names show on hover or a long press (swatch.ts). */
export const swatchRow = (id: string, active = S.set.theme) => {
  const xp = currentXP()
  const unlockAll = isUnlockAll()
  return (
    '<div class="sw" id="' +
    id +
    '">' +
    withLocked(
      THEMES.map(t => {
        const req = accentUnlockLevel(t[0])
        const unlocked = isAccentUnlocked(t[0], xp.level, unlockAll)
        return {
          open: unlocked,
          lv: req,
          html:
            '<button type="button" data-t="' +
            t[0] +
            '"' +
            (unlocked ? '' : ' class="locked" data-lv="' + req + '" aria-disabled="true"') +
            ' aria-pressed="' +
            (t[0] === active) +
            '" aria-label="' +
            tx(t[0]) +
            '" style="--c:' +
            t[1] +
            '"><i></i>' +
            (unlocked ? '' : '<span class="swLv">LV ' + req + '</span>') +
            '</button>',
        }
      }),
    ) +
    '</div>'
  )
}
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
      buttonSays(btn, esc(confirmText))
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
    '</p><div class="step"><button data-d="-5" aria-label="' +
    tx('5 less') +
    '">−5</button><label><input type="number" inputmode="numeric" min="' +
    min +
    '" step="1" value="' +
    v +
    '" aria-label="' +
    lbl +
    '"><span>' +
    unit +
    '</span></label><button data-d="5" aria-label="' +
    tx('5 more') +
    '">+5</button></div>' +
    '<div class="chips pre">' +
    presets
      .map(
        p =>
          '<button data-v="' +
          p +
          '" aria-pressed="' +
          (p === v) +
          '">' +
          tx('{n} min', { n: p }) +
          '</button>',
      )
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
          { duration: SPEED.move, easing: SETTLE },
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

/** Done during another task: it has no time of its own. */
const inner = (it: Item) => isInside(it, D().items)

function durHTML(it: Item, stH: string, rsH: string) {
  const isR = isRep(it)
  const curSize = it.w === 'minor' ? 'small' : it.w === 'mid' ? 'medium' : it.w === 'xl' ? 'anchor' : 'big'
  return (
    '<div class="durSheet"><h4 class="hdDone">' +
    tx('Edit') +
    '<span class="hdBtns"><button type="button" id="eDel">' +
    tx('Remove') +
    '</button><button type="button" class="p" id="cxTop">' +
    tx('Done') +
    '</button></span></h4><div class="fld" style="grid-template-columns:64px minmax(0,1fr)"><input id="eI" maxlength="4" value="' +
    esc(it.ic || '') +
    '" aria-label="' +
    tx('Icon (emoji)') +
    '" style="text-align:center;font-size:22px"><input id="eN" value="' +
    esc(title(it)) +
    '" aria-label="' +
    tx('Name') +
    '"></div>' +
    // what goes on during it, who comes along and where
    insideHTML(it, false) +
    (canAddInside(it)
      ? '<button type="button" class="addIn addInBig" id="eIn">+ ' +
        esc(tx('inside')) +
        '<small>' +
        esc(tx('a podcast, a coffee, someone, a place')) +
        '</small></button>'
      : '') +
    countedHTML(it) +
    (inner(it)
      ? ''
      : '<div class="lab">' +
        tx('starts') +
        '</div>' +
        timingHTML(it, 'eAt') +
        '<p class="hint" id="eSolo">' +
        esc(soloText(it)) +
        '</p>') +
    roundsHTML(it) +
    '<div class="lab">' +
    tx('size') +
    '</div>' +
    pickTiles(
      'eW',
      (['small', 'medium', 'big', 'anchor'] as const).map(v => [
        v,
        tx(v === 'anchor' ? 'extra big' : v),
        sizeArt(v),
      ]),
      curSize,
    ) +
    '<div class="lab">' +
    tx('priority') +
    '</div>' +
    pickTiles(
      'eS',
      RARITY_IDS.map(v => [v, tx(rarityDef(v).name), prioArt(v)]),
      leafRarity(it),
    ) +
    '<div id="stp">' +
    stH +
    '</div><div id="eUs"></div>' +
    effortHTML(it) +
    '<div class="lab">' +
    tx('add or remove') +
    '</div>' +
    partsHTML(it) +
    (shows(it, 'counter') ? '<div class="lab">' + tx('count up to') + '</div>' + counterHTML(it) : '') +
    '<div' +
    (isR ? '' : ' hidden') +
    '><div class="lab">' +
    tx('sets') +
    (it.status === 'done'
      ? ' · ' + tx('undo it first to change')
      : repsDoneOf(it)
        ? ' · ' + tx('finished sets stay')
        : '') +
    infoIcon(tx('no rest after the last set · usually {n} min (Settings)', { n: restDef() })) +
    '</div>' +
    chipRow('dr', [1, 2, 3, 4, 5, 6], it.reps || 0) +
    '<div id="rst">' +
    rsH +
    '</div></div>' +
    (shows(it, 'details')
      ? '<div class="lab">' + tx('details') + '</div><div class="flds">' + fieldsHTML(it) + '</div>'
      : '') +
    linkHTML(it) +
    '<div class="lab">' +
    tx('checklist') +
    '</div>' +
    '<div class="chkEd" id="chkEd">' +
    checksEditorHTML(it) +
    '</div>' +
    '<div class="opts"><button class="p" id="cx">' +
    tx('Done') +
    '</button>' +
    tileInfo('eEditMod', 'acts', tx('Edit activity'), tx('links, details to track, default length & size')) +
    tileInfo(
      'eMod',
      'saved',
      tx('Save as an activity'),
      tx('save this task’s size & length as the template'),
    ) +
    '</div></div>'
  )
}

function saveItemAsModule(it: Item) {
  const id = moduleIdOf(it),
    old = findModule(id),
    f = fieldsFor(it)
  saveUserModules([
    Object.assign({}, old || {}, {
      id: isModuleId(id) ? id : slug(title(it)),
      name: title(it),
      icon: it.ic || undefined,
      size: sizeName(it.w),
      minutes: (it.shrunk && it.orig ? it.orig.m : it.m)!,
      reps: isRep(it) ? it.reps : undefined,
      fields: f.length ? f : undefined,
    }),
  ])
  saveSet()
  buttonSays($('eMod'), tx('Saved to your activities') + ' ' + PX_CHECK)
}

function bindDurControls(it: Item, sv: () => void) {
  $('eN').onchange = sv
  $('eI').onchange = sv
  if (!inner(it)) bindTiming(it, 'eAt')
  bindRounds(it, box)
  bindPressGroup('#eS button', b => {
    setPrio(it, b.dataset.v as RarityId)
  })
  bindPressGroup('#eW button', b => {
    const w = SIZE_FROM_LABEL[b.dataset.v!],
      why = tx(resizeBlock(it, w))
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
              ? tx('finished: undo it first to change its sets')
              : !sizeAllowsReps(it.w)
                ? tx('small tasks have no sets: make it medium or bigger')
                : tx('finished sets stay'),
          )
        if (r === 'completed') finishRead(it)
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
  $('eDel').onclick = () => {
    closeSheet()
    takeOff(it)
  }
  if (q('.flds', box)) bindFields(box, it)
  bindParts(
    box,
    it,
    p => {
      const y = box.scrollTop
      sv()
      openDur(it)
      box.scrollTop = y
      if (p === 'details') q<HTMLButtonElement>('.addf', box)?.click()
    },
    text => showSheetNote('.parts', text),
  )
  $('eEditMod').onclick = () => {
    sv()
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
  const st = stepper(tx(isR ? 'each set' : 'length'), it.m, MINS, 1, tx('min'), (v: number) => {
    it.m = v
    paintUsual()
  })
  let paintUsual = () => {}
  // rest between this card's reps (none after the last); the default is in Settings
  const rs = stepper(t('restBetweenLab'), rest(it), RESTS, 0, tx('min'), (v: number) => {
    if (v === restDef()) delete it.rest
    else it.rest = v
  })
  box.innerHTML = durHTML(it, st.h, rs.h)
  openSheet()
  bindCounted(box, it, () => openDur(it))
  bindEffort(box, it, () => {
    const y = box.scrollTop
    sv()
    openDur(it)
    box.scrollTop = y
  })
  bindInside(box, () => openDur(it))
  const inn = document.getElementById('eIn')
  if (inn)
    inn.onclick = () => {
      sv()
      openAddInside(it, () => openDur(it))
    }
  st.bind($('stp'))
  rs.bind($('rst'))
  if (it.kind !== 'fill')
    paintUsual = mountUsual(
      $('eUs'),
      () => ({ activity: moduleIdOf(it), sets: isR, m: it.m, filled: isUsual(it) }),
      m => {
        delete it.est
        it.m = m
        sv()
        const y = box.scrollTop
        openDur(it)
        box.scrollTop = y
      },
    )
  const sv = () => {
    it.t = $('eN').value.trim() || title(it)
    it.ic = $('eI').value.trim()
    save()
    render()
  }
  bindDurControls(it, sv)
  bindLink(box, it, render)
}
// checklist editor (alternative to reps) in the edit sheet
function checksEditorHTML(it: Item) {
  if (isRep(it)) return '<p class="hint">' + tx('remove the sets to use a checklist instead') + '</p>'
  const list = it.checks || []
  return (
    (list.length
      ? '<div class="chkItems">' +
        list
          .map(
            (ch, idx) =>
              '<div class="chkRow"><button type="button" class="chkTxt' +
              (ch.ok ? ' ok' : '') +
              '" data-ci="' +
              idx +
              '" aria-pressed="' +
              !!ch.ok +
              '"><i aria-hidden="true"></i><span>' +
              esc(ch.t) +
              '</span></button><button type="button" class="chkDel" data-ci="' +
              idx +
              '" aria-label="' +
              tx('Remove {name}', { name: esc(ch.t) }) +
              '">✕</button></div>',
          )
          .join('') +
        '</div>'
      : '') +
    '<div class="chkAdd"><input id="chkIn" type="text" placeholder="' +
    tx('add a step…') +
    '" aria-label="' +
    tx('New checklist step') +
    '"><button type="button" id="chkAddBtn" aria-label="' +
    tx('Add step') +
    '">+</button></div>'
  )
}
/** Tick the steps of a checklist in a sheet. The last one finishes the task, so the sheet closes. */
function bindSteps(root: HTMLElement, it: Item, redraw: () => void) {
  // on a PC they are ticked in the tree; on phones Day and 24h show no steps, so they can be ticked here
  if (!isPhone()) return
  root.querySelectorAll<HTMLElement>('.chkTxt').forEach(b => {
    b.onclick = () => {
      if (it.status !== 'todo') return
      if (tickStep(it, +b.dataset.ci!) === 'completed') return closeSheet()
      S.pendingRender = true
      redraw()
    }
  })
}
function bindChecksEditor(it: Item) {
  const ed = $('chkEd')
  if (!ed || isRep(it)) return
  const refresh = (focusInput = false) => {
    ed.innerHTML = checksEditorHTML(it)
    bindChecksEditor(it)
    if (focusInput) $('chkIn')?.focus()
  }
  bindSteps(ed, it, refresh)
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
export function openGap(it: Item) {
  let mins = it.gb ?? gap()
  let kind: BreakKind = it.gbt || 'break'
  const apply = () => {
    setBreakNode(it, mins, gap(), kind)
    save()
    S.pendingRender = true
  }
  const st = stepper(tx('before {name}', { name: esc(title(it)) }), mins, GAPS, 0, tx('min'), (v: number) => {
    mins = v
    apply()
  })
  box.innerHTML =
    '<h4>' +
    tx('Break & recovery') +
    '</h4><div id="stp">' +
    st.h +
    '</div>' +
    '<div class="lab">' +
    tx('recovery type') +
    '</div><div class="bkgrid" id="bkGrid">' +
    BREAK_KINDS.map(
      b =>
        '<button class="bkbtn" data-k="' +
        b.id +
        '" aria-pressed="' +
        (b.id === kind) +
        '">' +
        b.icon +
        '<span>' +
        esc(tx(b.name)) +
        '</span></button>',
    ).join('') +
    '</div>' +
    '<div class="opts"><button class="p" id="cx">' +
    tx('Done') +
    '</button>' +
    (mins > 0
      ? '<button id="bkSnip">' +
        tx('Snip break (0 min)') +
        '<small>' +
        tx('removes this break from the spine') +
        '</small></button>'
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
    canUndo = canReopen(it),
    at = done ? it.doneAt : project().map[it.id],
    // while the day runs, the small changes go on at once, with Undo
    quick = !done && !past && isPlay() && !it.parent && !!cur(),
    reps = isR ? it.reps + ' × ' : ''
  box.innerHTML =
    '<h4>' +
    (it.ic ? '<span aria-hidden="true">' + esc(it.ic) + '</span> ' : '') +
    esc(info(it).t) +
    '</h4><p class="hint">' +
    (done
      ? it.doneAbout
        ? tx('done') + ' · ' + partName(it.doneAbout)
        : at
          ? tx('done at {t}', { t: hm(at) })
          : tx('done')
      : past
        ? tx('not done')
        : at
          ? hm(at)
          : '') +
    ' · ' +
    reps +
    tx('{n} min', { n: it.m }) +
    (done && !it.parent ? ' · ' + esc(tookWords(it)) : '') +
    (past
      ? '<br>' + tx('This day is over. To correct it, tap Change this day.')
      : done && !canUndo
        ? '<br>' + tx('Only the task you finished last can be undone here. Any other one: in Edit.')
        : '') +
    (soloText(it) ? '<br>' + esc(soloText(it)) : '') +
    '</p>' +
    (isPhone() && !isR && it.checks?.length
      ? '<div class="chkEd leafSteps">' +
        it.checks
          .map(
            (c, i) =>
              '<div class="chkRow"><button type="button" class="chkTxt' +
              (c.ok ? ' ok' : '') +
              '" data-ci="' +
              i +
              '" aria-pressed="' +
              !!c.ok +
              '"' +
              (done || past ? ' disabled' : '') +
              '><i aria-hidden="true"></i><span>' +
              esc(c.t) +
              '</span></button></div>',
          )
          .join('') +
        '</div>'
      : '') +
    insideHTML(it, false) +
    countedHTML(it) +
    (done || past ? '' : roundsHTML(it)) +
    (done ? effortHTML(it) : '') +
    '<div class="opts">' +
    (canUndo ? '<button class="p" id="lfU">' + tx('Not done after all') + '</button>' : '') +
    (past ? '<button id="lfP">' + tx('Change this day') + '</button>' : '') +
    (!done && !past
      ? '<button class="p" id="lfD">' +
        (isR ? tx('Set {n} of {m} done', { n: repsDoneOf(it) + 1, m: it.reps! }) : tx('Mark as done')) +
        '</button><button id="lfE">' +
        tx('Change this task') +
        '</button>'
      : '') +
    (quick
      ? '<div class="fmGrid lfQuick">' +
        (
          [
            ['more', tx('+{n} min', { n: isR ? 5 : 10 })],
            ['later', tx('Later')],
            ['skip', tx('Skip today')],
            ['opt', tx(isOptional(it, D().blocks) ? 'Must-do' : 'Optional')],
          ] as const
        )
          .map(([a, l]) => '<button type="button" data-na="' + a + '">' + esc(l) + '</button>')
          .join('') +
        '</div>'
      : '') +
    (done && !past && !isPlay() ? '<button id="lfR">' + tx('Remove') + '</button>' : '') +
    (isPlay() && canAddInside(it)
      ? '<button id="lfI">+ ' + tx('Someone, a place, a coffee…') + '</button>'
      : '') +
    (!past && !it.parent && (done || tOf(it))
      ? '<button id="lfX">+ ' + tx('Did something else during it') + '</button>'
      : '') +
    '<button id="cx">' +
    tx('Close') +
    '</button></div>'
  openSheet()
  const act = (sel: string, fn: () => void) => {
    const b = document.getElementById(sel)
    if (b)
      b.onclick = () => {
        closeSheet()
        fn()
      }
  }
  if (!done && !past) bindSteps(box, it, () => openLeaf(it))
  bindInside(box, () => openLeaf(it))
  bindCounted(box, it, () => openLeaf(it))
  bindEffort(box, it, () => openLeaf(it))
  act('lfU', () => undo(it))
  act('lfR', () => takeOff(it))
  const pd = document.getElementById('lfP')
  if (pd) pd.onclick = () => openChange({ target: viewDate(), sel: it.id })
  act('lfL', () => openListSubTab())
  if (!done && !past) bindRounds(it, box)
  act('lfD', () => {
    const snap = snapshotForUndo(it)
    if (isR) repDone(it)
    else markDone(it)
    showPlayDoneUndo(it, snap)
  })
  box.querySelectorAll<HTMLElement>('[data-na]').forEach(b => {
    b.onclick = () => {
      closeSheet()
      runAdjust(b.dataset.na as AdjustAction, it)
    }
  })
  const inn = document.getElementById('lfI')
  if (inn) inn.onclick = () => openAddInside(it, () => openLeaf(it))
  const x = document.getElementById('lfX')
  if (x) x.onclick = () => openExtras(it)
  const e = document.getElementById('lfE')
  // in Play the day is running: a change to its plan goes through the review
  if (e) e.onclick = () => (isPlay() ? openChange({ sel: it.id }) : openDur(it))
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
    tx(isR && c.repsDone ? 'Stop {name} here?' : 'Skip {name}?', { name: esc(info(c).t) }) +
    '</h4>' +
    '<div class="chips" id="rs">' +
    REASONS.map(r => '<button data-r="' + esc(r) + '" aria-pressed="false">' + esc(tx(r)) + '</button>').join(
      '',
    ) +
    '</div><div class="opts">' +
    (isR && c.repsDone
      ? '<button class="p" id="fin2">' + tx('Finish at {n}/{m}', { n: c.repsDone, m: c.reps! }) + '</button>'
      : '') +
    (s && !(isR && c.repsDone)
      ? '<button class="p" id="sm">' +
        tx('Smaller: {name}', { name: esc(s[0]) }) +
        '<small>' +
        tx('{n} min', { n: s[1] }) +
        '</small></button>'
      : '') +
    '<button id="lt">' +
    tx('Later today') +
    '</button><button id="dr">' +
    tx('Drop for today') +
    '</button><button id="cx">' +
    tx('Cancel') +
    '</button></div>'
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
    save()
    S.pendingRender = true
    closeSheet()
  }
  $('dr').onclick = () => {
    c.status = 'dropped'
    c.droppedAt = Date.now()
    c.reason = reason || c.reason
    stopTimer()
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
    '<h2>' +
    tx('Restart clock?') +
    '</h2>' +
    '<p>' +
    tx('The timer stops and the day starts over. Your tasks and finished sets stay.') +
    '</p>' +
    '<div class="acts"><button type="button" class="p" id="rcOk">' +
    tx('Restart clock') +
    '</button><button type="button" id="rcNo">' +
    tx('Cancel') +
    '</button></div>'
  openSheet()
  $('rcOk').onclick = () => {
    restartClock()
    S.pendingRender = true
    closeSheet()
  }
  $('rcNo').onclick = closeSheet
  $('rcNo').focus()
}
