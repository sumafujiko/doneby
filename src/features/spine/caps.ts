// The wake-up node (with the 7-day average) and the awake/by bedtime node.
import { clockAttrs, clockInput, clockValue, touchClock } from '../clock'
import { finishBaseSVG } from '../../core/branch'
import {
  D,
  LIVE_DATE,
  bedOf,
  cur,
  dayFree,
  finish,
  hasPlan,
  isPlay,
  isViewingPast,
  isViewingToday,
  project,
  todo,
  viewDate,
} from '../../core/plan'
import { effectiveSpriteId, type SpriteSlot } from '../../core/sprites'
import { S } from '../../core/state'
import { loadDay, save } from '../../core/store'
import { treeStyleId } from '../../core/themes'
import { atDate, hm, minOfDay, mm2hm, pad } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { isStyleUnlocked } from '../../core/xp'
import { mountSprite, playSprite } from '../../fx/sprite'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { currentXP, isUnlockAll } from '../xp/xp'
import { resolveDayCapState } from './dayNav'
import { getSpriteArt } from './sprites'
import { showUndoToast } from './rowfx'
import { isStill } from './still'
import { start } from './tree'
import { openAdd } from '../sheets/add'
import { render } from '../render'
import { t, tx } from '../settings/lang'

// ---- Build B: wake node, 7-day wake average, awake/by bedtime ----
// average wake time over the last 7 days before today, from days saved on this device
export function wakeAvg() {
  const v: number[] = []
  for (let k = 1; k <= 7; k++) {
    const t = new Date()
    t.setDate(t.getDate() - k)
    const date = t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate())
    try {
      const x = loadDay(date)
      if (x && x.wokeAt) v.push(minOfDay(x.wokeAt))
    } catch {
      /* ignore unreadable historical day */
    }
  }
  return v.length ? { m: v.reduce((a, b) => a + b, 0) / v.length, n: v.length } : null
}
export function openWake() {
  const d = D(),
    av = wakeAvg(),
    st = !!d.startedAt,
    onToday = isViewingToday(),
    isPast = isViewingPast(),
    vd = viewDate()
  box.innerHTML =
    '<h4>' +
    tx(isPast ? 'That morning' : !onToday ? 'Tomorrow morning' : st ? 'Your morning' : 'Ready to begin?') +
    '</h4>' +
    '<p class="hint">' +
    tx(onToday ? 'I woke up at' : isPast ? 'Woke up at' : 'Expected wake-up') +
    ' <span style="opacity:.7">' +
    tx('(optional)') +
    '</span></p><input class="tin" id="wk" ' +
    clockAttrs() +
    ' value="' +
    (d.wokeAt ? hm(d.wokeAt) : '') +
    '" aria-label="' +
    tx('Wake time') +
    '">' +
    '<p class="hint">' +
    (av
      ? tx(av.n === 1 ? 'usually {t} · from 1 day' : 'usually {t} · from the last {n} days', {
          t: mm2hm(av.m),
          n: av.n,
        })
      : tx('your usual wake-up shows here after a few days')) +
    (st ? ' · ' + t('startedAt', { t: hm(d.startedAt) }) : '') +
    '</p>' +
    (!st
      ? '<p class="hint">' +
        tx('Plan start on 24h clock') +
        ' <span style="opacity:.7">' +
        tx(onToday ? '(empty = start now · set earlier to plan past hours)' : '(empty = starts at 09:00)') +
        '</span></p><input class="tin" id="ps" ' +
        clockAttrs() +
        ' value="' +
        (d.planStart ? hm(d.planStart) : '') +
        '" aria-label="' +
        tx('Plan start time') +
        '">'
      : '') +
    '<div class="opts">' +
    (st || !onToday
      ? '<button class="p" id="wkS">' + tx('Save') + '</button>'
      : !hasPlan()
        ? '<button class="p" id="wkAdd">' +
          tx('Add your first activity') +
          '<small>' +
          tx('play starts once there is a plan') +
          '</small></button>' +
          '<button id="wkS">' +
          tx('Save start time') +
          '<small>' +
          tx('stay in edit mode') +
          '</small></button>'
        : '<button class="p" id="wkGo">' +
          tx('Start now') +
          '<small>' +
          tx('play mode begins at {t}', { t: hm(Date.now()) }) +
          '</small></button>' +
          '<button id="wkS">' +
          tx('Save 24h plan start') +
          '<small>' +
          tx('stay in edit mode') +
          '</small></button>') +
    (!st && d.planStart
      ? '<button id="wkNow">' +
        tx(onToday ? 'Reset plan start to now' : 'Reset plan start to 09:00') +
        '</button>'
      : '') +
    '<button id="cx">' +
    tx(st || !onToday ? 'Cancel' : 'Not yet') +
    '</button></div>'
  openSheet()
  const keep = () => {
    const v = $('wk').value
    if (v) {
      let t = atDate(v, vd)
      if (onToday && t > Date.now()) t -= 864e5
      d.wokeAt = t
    } else delete d.wokeAt
    const ps = document.getElementById('ps') as HTMLInputElement | null
    if (ps) {
      if (ps.value) d.planStart = atDate(ps.value, vd)
      else delete d.planStart
    }
  }
  if ($('wkAdd'))
    $('wkAdd').onclick = () => {
      keep()
      save()
      closeSheet()
      openAdd()
    }
  if ($('wkGo'))
    $('wkGo').onclick = () => {
      keep()
      S.pendingRender = true
      closeSheet()
      start()
    }
  if ($('wkS'))
    $('wkS').onclick = () => {
      keep()
      save()
      S.rowCache.clear()
      S.pendingRender = true
      closeSheet()
    }
  if ($('wkNow'))
    $('wkNow').onclick = () => {
      delete d.planStart
      save()
      S.rowCache.clear()
      S.pendingRender = true
      closeSheet()
    }
  $('cx').onclick = closeSheet
}
/** Set (or clear) the viewed day's bedtime from "HH:MM", rolling it past midnight when it falls before the day's start. */
function setBed(v: string) {
  const d = D(),
    vd = viewDate()
  if (!v) return void delete d.bed
  let t = atDate(v, vd)
  const ref = isViewingToday()
    ? d.wokeAt || d.startedAt || d.planStart || Date.now()
    : d.wokeAt || d.planStart || atDate('09:00', vd)
  if (t < ref - 36e5) t += 864e5
  d.bed = t
}

// ---- Inline same-scale time entry on the wake-up and bedtime nodes (Edit mode) ----
/** Put a small time input inside a cap node: type 1130 or 11:30 (touch: the clock picker); Enter/blur saves, Esc cancels. */
function inlineTime(
  cap: HTMLElement,
  value: string,
  label: string,
  commit: (v: string) => void,
  next?: () => void,
  /** `value` is a suggestion (the time now), not saved yet: Enter or Save takes it as it is, leaving doesn't */
  suggested?: { more: () => void },
) {
  if (cap.querySelector('.capIn')) return (cap.querySelector('.capIn') as HTMLInputElement).focus()
  const inp = document.createElement('input')
  clockInput(inp)
  inp.className = 'capIn'
  inp.value = value
  inp.setAttribute('aria-label', label)
  let done = false
  const close = (keep: boolean, go: boolean) => {
    if (done) return
    done = true
    const v = clockValue(inp),
      changed = v !== null && (v !== value || (go && !!suggested))
    wrap.remove()
    cap.classList.remove('editing')
    if (keep && changed) {
      commit(v)
      save()
      S.rowCache.clear()
      render()
    }
    if (go && next) next()
  }
  for (const ev of ['click', 'pointerdown', 'pointerup'] as const)
    inp.addEventListener(ev, e => e.stopPropagation())
  inp.addEventListener('keydown', e => {
    e.stopPropagation()
    if (e.key === 'Enter') {
      e.preventDefault()
      if (clockValue(inp) === null) return void (hint.textContent = tx('a time like 7:45'))
      close(true, true)
    } else if (e.key === 'Escape') close(false, false)
  })
  if (!suggested) inp.addEventListener('blur', () => close(true, false))
  const wrap = document.createElement('span')
  wrap.className = 'capEd'
  const hint = document.createElement('span')
  hint.className = 'capHint'
  const touch = touchClock()
  hint.textContent = tx(
    suggested
      ? touch
        ? 'tap the time to change it'
        : 'type to change it · Enter saves'
      : touch
        ? 'pick a time'
        : 'type a time · enter saves',
  )
  wrap.append(inp, hint)
  if (suggested) {
    const row = document.createElement('span')
    row.className = 'capAct'
    const btn = (label: string, fn: () => void) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = label
      // the field keeps the focus until the tap lands, or leaving it would close this first
      b.addEventListener('pointerdown', e => e.preventDefault())
      b.addEventListener('keydown', e => e.stopPropagation())
      b.onclick = fn
      row.append(b)
    }
    btn(tx('Save'), () =>
      clockValue(inp) ? close(true, true) : void (hint.textContent = tx('a time like 7:45')),
    )
    btn(tx('more'), () => {
      close(false, false)
      suggested.more()
    })
    inp.after(row)
    // moving on to the buttons with the keyboard isn't leaving
    wrap.addEventListener('focusout', e => {
      if (!wrap.contains(e.relatedTarget as Node | null)) close(true, false)
    })
  }
  for (const ev of ['click', 'pointerdown', 'pointerup'] as const)
    wrap.addEventListener(ev, e => e.stopPropagation())
  cap.classList.add('editing')
  cap.querySelector('b')!.after(wrap)
  inp.focus()
  if (!touch) inp.select()
  // the clock dial is for fingers: with a keyboard it would open over the field
  try {
    if (touch && !suggested) inp.showPicker?.()
  } catch (e) {
    /* not allowed here: typing still works */
  }
}
/** Record when you woke up today. A time later than now is last night's: nobody wakes up in the future. */
function recordWake(v: string) {
  const d = D(),
    was = d.wokeAt
  let at = atDate(v, viewDate())
  if (at > Date.now() + 60_000) at -= 864e5
  d.wokeAt = at
  showUndoToast(tx('Woke up at {t}: recorded', { t: hm(at) }), () => {
    if (was) d.wokeAt = was
    else delete d.wokeAt
    save()
    render()
  })
}
/**
 * Wake-up node tap. Today: the time now (or the one recorded) is filled in; Enter or Save records it. It changes no
 * task: "start from now" does that. A day to come, or a plan without a date: when the plan starts.
 */
export function wakeTap() {
  if (isViewingPast()) return
  const d = D()
  if (isViewingToday() && !S.drafting)
    return inlineTime(
      $('capS'),
      hm(d.wokeAt ?? Date.now()),
      tx('When you woke up'),
      v => v && recordWake(v),
      undefined,
      { more: openWake },
    )
  inlineTime(
    $('capS'),
    d.planStart ? hm(d.planStart) : '',
    tx('Wake-up and plan start time'),
    v => {
      if (!v) return void delete d.planStart
      d.planStart = atDate(v, viewDate())
    },
    () => (!hasPlan() ? openAdd() : !bedOf(D()) ? bedTap() : undefined),
  )
}
/** Bedtime node tap: inline entry in Edit mode, else the bedtime sheet. */
export function bedTap() {
  if (isViewingPast()) return
  if (isPlay()) return openBed()
  const bed = bedOf(D())
  inlineTime($('capB'), bed ? hm(bed) : '', tx('Bedtime'), setBed)
}
export function openBed() {
  const d = D(),
    onToday = isViewingToday(),
    isPast = isViewingPast(),
    vd = viewDate()
  box.innerHTML =
    '<h4>' +
    tx('Bedtime') +
    '</h4><p class="hint">' +
    tx(
      onToday
        ? 'When do you expect to go to bed tonight?'
        : isPast
          ? 'When did you go to bed that night?'
          : 'When do you expect to go to bed tomorrow night?',
    ) +
    (S.set.bedtime ? ' ' + tx('Usually {t} (Settings).', { t: S.set.bedtime }) : '') +
    '</p><input class="tin" id="bd" ' +
    clockAttrs() +
    ' value="' +
    (bedOf(d) ? hm(bedOf(d)) : '') +
    '" aria-label="' +
    tx('Bedtime') +
    '">' +
    '<div class="opts"><button class="p" id="bdS">' +
    tx('Save') +
    '</button>' +
    (d.bed ? '<button id="bdX">' + tx(S.set.bedtime ? 'Back to usual' : 'Clear bedtime') + '</button>' : '') +
    '<button id="cx">' +
    tx('Cancel') +
    '</button></div>'
  openSheet()
  $('bdS').onclick = () => {
    setBed($('bd').value)
    save()
    S.pendingRender = true
    closeSheet()
  }
  if ($('bdX'))
    $('bdX').onclick = () => {
      delete d.bed
      save()
      S.pendingRender = true
      closeSheet()
    }
  $('cx').onclick = closeSheet
}
/** Mount or update `#sprS` and `#sprE` to the user's equipped (and unlocked) wake & finish sprites. */
export function syncCapSprites(): void {
  const xp = currentXP()
  const unlockAll = isUnlockAll()
  const wakeId = effectiveSpriteId('wake', S.set.wakeSprite, xp.level, unlockAll)
  const finishId = effectiveSpriteId('finish', S.set.finishSprite, xp.level, unlockAll)

  const sprS = document.getElementById('sprS')
  if (sprS && sprS.dataset.sprite !== wakeId) {
    sprS.dataset.sprite = wakeId
    mountSprite(sprS, getSpriteArt(wakeId, 'wake'))
  }

  const sprE = document.getElementById('sprE')
  if (sprE && sprE.dataset.sprite !== finishId) {
    sprE.dataset.sprite = finishId
    mountSprite(sprE, getSpriteArt(finishId, 'finish'))
  }
}

/** Play the animation of whichever sprite is currently equipped (and unlocked) for `slot`. */
export function playCapSprite(slot: SpriteSlot): void {
  const xp = currentXP()
  const unlockAll = isUnlockAll()
  const saved = slot === 'wake' ? S.set.wakeSprite : S.set.finishSprite
  const id = effectiveSpriteId(slot, saved, xp.level, unlockAll)
  const el = document.getElementById(slot === 'wake' ? 'sprS' : 'sprE')
  if (!el) return
  const art = getSpriteArt(id, slot)
  if (el.dataset.sprite !== id) {
    el.dataset.sprite = id
    mountSprite(el, art)
  }
  playSprite(el, art)
}

/** Hour (24h) after which the wake-up header hides once the day has started. */
export const MORNING_ENDS = 12
let doneY: number | null = null,
  doneT = ''
/** When done's time changes, glide the marker from where it was to its new place instead of snapping. */
function glideDone() {
  // another picture: it is simply there
  if (isStill()) {
    doneY = null
    return
  }
  const el = document.getElementById('capE')
  const tx = el?.querySelector('small')?.textContent || ''
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (!el) return
      const y = el.getBoundingClientRect().top + scrollY
      if (
        doneY !== null &&
        tx !== doneT &&
        Math.abs(y - doneY) > 2 &&
        !matchMedia('(prefers-reduced-motion: reduce)').matches
      )
        el.animate(
          [
            { transform: 'translateY(' + Math.round(doneY - y) + 'px)', opacity: 0.35 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' },
        )
      doneY = y
      doneT = tx
    }),
  )
}
export function renderCaps(p = project()) {
  glideDone()
  const d = D(),
    // when the whole plan is over, and the day's done-by, when there is one; optional tasks may come after it
    endT =
      d.startedAt && !cur()
        ? Math.max(d.startedAt, ...d.items.filter(i => i.doneAt).map(i => i.doneAt!))
        : p.end,
    doneBy = todo().length && !isViewingPast() ? finish(p).tasks : undefined,
    av = wakeAvg(),
    onToday = isViewingToday(),
    isPast = isViewingPast(),
    bed = bedOf(d),
    c = cur(),
    freeMin = isPast ? 0 : dayFree().totalMin
  const cap = resolveDayCapState({
    day: d,
    viewDate: viewDate(),
    liveDate: LIVE_DATE,
    projectedEndMs: endT,
    bedMs: bed,
    freeTotalMin: freeMin,
    hasCurrentTask: !!c,
  })
  syncCapSprites()
  // the wake-up header is for the morning: once the day has started and it is past noon, only the fade up
  // the spine is left (not before the time is recorded: this is where you do that)
  const capS = $('capS')
  capS.classList.toggle(
    'gone',
    S.set.wake === false || (onToday && !!d.startedAt && !!d.wokeAt && new Date().getHours() >= MORNING_ENDS),
  )
  capS.classList.toggle('liveDay', cap.isToday)
  if (cap.wakeSubText && !S.drafting) {
    const capSt = document.getElementById('capSt')
    if (capSt) capSt.textContent = cap.wakeSubText
  }
  // no 7-day average under the node any more: just when you woke, if logged
  $('capAvg').textContent = onToday
    ? d.wokeAt
      ? tx('woke {t}', { t: hm(d.wokeAt) })
      : S.drafting
        ? ''
        : tx('tap to record the time')
    : isPast
      ? d.wokeAt && d.startedAt
        ? tx('woke {t}', { t: hm(d.wokeAt) })
        : ''
      : d.wokeAt && d.planStart
        ? tx('wake up {t}', { t: hm(d.wokeAt) })
        : ''

  const capE = document.getElementById('capE')
  if (capE) capE.classList.toggle('liveDay', cap.isToday)
  const capEt = document.getElementById('capEt')
  // what is left after the done-by is optional: the end of the tree is then where the plan ends, not "done"
  const past = doneBy !== undefined && endT - doneBy >= 60_000
  if (capEt) capEt.textContent = doneBy !== undefined && !past ? hm(doneBy) : cap.finishText
  if (capE && capE.classList.contains('planEnd') !== past) {
    capE.classList.toggle('planEnd', past)
    q('b', capE).innerHTML = past ? esc(tx('plan ends')) : 'done<span class="sl">/</span>'
  }

  // the tree's roots grow under the bedtime node: the day's ground, below the finish and the free stretch
  const b = $('capB')
  if (b) {
    const xp = currentXP()
    const savedStyle = treeStyleId(S.set.treeStyle)
    const style = isStyleUnlocked(savedStyle, xp.level, isUnlockAll()) ? savedStyle : 'default'
    let rt = document.getElementById('capRoots')
    if (!rt) {
      rt = document.createElement('span')
      rt.id = 'capRoots'
      rt.className = 'capRoots'
      rt.setAttribute('aria-hidden', 'true')
      b.appendChild(rt)
    }
    // the root artwork sits at bedtime, the end of the day; finish is a slim marker on the spine
    const capB = document.getElementById('capB')
    if (capB && rt.parentElement !== capB) capB.appendChild(rt)
    if (rt.dataset.style !== style) {
      rt.dataset.style = style
      rt.innerHTML = finishBaseSVG(style)
    }
    b.classList.toggle('liveDay', cap.isToday)
    b.classList.toggle('charged', cap.charged)
    b.classList.toggle('has', cap.bedHas)
    b.classList.toggle('over', cap.bedOver)
  }
  $('capBt').textContent = cap.bedText
  $('capBf').textContent = cap.bedSubText
}
