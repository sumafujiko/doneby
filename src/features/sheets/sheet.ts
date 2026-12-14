// The bottom sheet and the sheets for editing a card, the break before it, and skipping.
import type { Item, Size } from '../../core/types'
import { BREAK_KINDS, setBreakNode, snipBreak, type BreakKind } from '../../core/breaks'
import { DEF, GAPS, MINS, REASONS, RESTS } from '../../core/content'
import { D, cur, gap, info, isRep, rest, restDef, tOf, title } from '../../core/plan'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { atToday, hm } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { advance, finishRead, stopTimer } from '../spine/actions'
import { repsDoneOf, resize, resizeBlock, setReps, sizeAllowsReps } from '../../core/reps'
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
import { saveSet } from '../../core/store'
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
  box.innerHTML =
    '<h4>Edit</h4><div class="fld" style="grid-template-columns:64px minmax(0,1fr)"><input id="eI" maxlength="4" value="' +
    esc(it.ic || '') +
    '" aria-label="Icon (emoji)" style="text-align:center;font-size:22px"><input id="eN" value="' +
    esc(title(it)) +
    '" aria-label="Name"></div>' +
    '<div class="lab">starts at <small>· pinned to the clock · empty = follows the one before</small></div>' +
    '<input class="tin pinT" id="eAt" type="time" value="' +
    (typeof it.at === 'number' ? hm(it.at) : '') +
    '" aria-label="Pinned start time">' +
    '<div class="lab">size</div>' +
    chipRow(
      'eW',
      ['small', 'medium', 'big', 'anchor'],
      it.w === 'minor' ? 'small' : it.w === 'mid' ? 'medium' : it.w === 'xl' ? 'anchor' : 'big',
    ) +
    '<div class="lab">look · rarity tiers: routine, steady, keystone, anchor (or toggle all in Theme)</div>' +
    chipRow('eS', ['plain', 'rarity'], it.skin === 'rarity' ? 'rarity' : 'plain') +
    '<div id="stp">' +
    st.h +
    '</div>' +
    '<div class="lab">sets / reps · 0 = off' +
    (it.status === 'done' ? ' · untick it to change' : repsDoneOf(it) ? ' · ticked reps stay' : '') +
    '</div>' +
    chipRow('dr', [0, 1, 2, 3, 4, 5, 6], it.reps || 0) +
    '<div id="rst"' +
    (isR ? '' : ' hidden') +
    '>' +
    rs.h +
    '<p class="hint">no rest after the last rep · default ' +
    restDef() +
    ' min (Settings)</p></div>' +
    '<div class="lab">details</div><div class="flds" id="flds">' +
    fieldsHTML(it) +
    '</div>' +
    '<div class="opts"><button class="p" id="cx">Done</button><button id="eEditMod">Edit module<small>links, details to track, default length &amp; size</small></button><button id="eMod">Save as a module<small>save this leaf’s size &amp; length as the template</small></button><button id="eDel">Remove from today</button></div>'
  openSheet()
  st.bind($('stp'))
  rs.bind($('rst'))
  // a refused change: shake the row of chips and say why under it
  const note = (sel: string, why: string) => {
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
  const sv = () => {
    it.t = $('eN').value.trim() || title(it)
    it.ic = $('eI').value.trim()
    save()
    render()
  }
  $('eN').onchange = sv
  $('eAt').onchange = () => {
    const v = ($('eAt') as HTMLInputElement).value
    if (v) it.at = atToday(v)
    else delete it.at
    save()
    render()
  }
  $('eI').onchange = sv
  box.querySelectorAll<HTMLElement>('#eS button').forEach(
    b =>
      (b.onclick = () => {
        if (b.dataset.v === 'rarity') it.skin = 'rarity'
        else delete it.skin
        box
          .querySelectorAll<HTMLElement>('#eS button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        save()
        render()
      }),
  )
  box.querySelectorAll<HTMLElement>('#eW button').forEach(
    b =>
      (b.onclick = () => {
        const w = ({ small: 'minor', medium: 'mid', big: 'major', anchor: 'xl' } as Record<string, Size>)[
            b.dataset.v!
          ],
          why = resizeBlock(it, w)
        if (why) return note('#eW', why)
        resize(it, w)
        box
          .querySelectorAll<HTMLElement>('#eW button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        save()
        render()
      }),
  )
  box.querySelectorAll<HTMLElement>('#dr button').forEach(
    b =>
      (b.onclick = () => {
        const r = setReps(it, +b.dataset.v!)
        if (r === 'locked')
          return note(
            '#dr',
            it.status === 'done'
              ? 'finished: untick it to change its reps'
              : !sizeAllowsReps(it.w)
                ? 'small cards have no reps: make it medium or big'
                : 'ticked reps stay',
          )
        if (r === 'completed') finishRead(it)
        $('rst').hidden = !isRep(it)
        box
          .querySelectorAll<HTMLElement>('#dr button')
          .forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.v! === (it.reps || 0))))
        save()
        render()
      }),
  )
  let armed = false
  $('eDel').onclick = () => {
    if (!armed) {
      armed = true
      $('eDel').textContent = 'Tap again to remove'
      $('eDel').classList.add('p')
      return
    }
    const d = D()
    d.items.splice(d.items.indexOf(it), 1)
    if (tOf(it)) stopTimer()
    save()
    S.pendingRender = true
    closeSheet()
  }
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
  $('cx').onclick = () => {
    sv()
    closeSheet()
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
  box.querySelectorAll<HTMLElement>('#bkGrid button').forEach(
    b =>
      (b.onclick = () => {
        kind = b.dataset.k as BreakKind
        if (mins === 0) mins = gap() || 5
        box
          .querySelectorAll<HTMLElement>('#bkGrid button')
          .forEach(x => x.setAttribute('aria-pressed', String(x === b)))
        apply()
      }),
  )
  if ($('bkSnip'))
    $('bkSnip').onclick = () => {
      snipBreak(it)
      save()
      S.pendingRender = true
      closeSheet()
    }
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
    (isR && c.repsDone ? 'Stop reading here?' : 'Skip ' + esc(info(c).t) + '?') +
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
      closeSheet()
      render()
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
      closeSheet()
      render()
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
    closeSheet()
    render()
  }
  $('dr').onclick = () => {
    c.status = 'dropped'
    c.droppedAt = Date.now()
    c.reason = reason || c.reason
    stopTimer()
    advance()
    save()
    closeSheet()
    render()
  }
  $('cx').onclick = closeSheet
  ;(fin || sm || $('lt')).focus()
}
