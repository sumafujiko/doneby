// The wake-up node (with the 7-day average) and the awake/by bedtime node.
import { finishBaseSVG } from '../../core/branch'
import {
  D,
  LIVE_DATE,
  bedOf,
  cur,
  dayFree,
  hasPlan,
  isViewingPast,
  isViewingToday,
  viewDate,
} from '../../core/plan'
import { effectiveSpriteId, type SpriteSlot } from '../../core/sprites'
import { S } from '../../core/state'
import { loadDay, save } from '../../core/store'
import { treeStyleId } from '../../core/themes'
import { atDate, hm, minOfDay, mm2hm, pad } from '../../core/time'
import { $ } from '../../core/util'
import { isStyleUnlocked } from '../../core/xp'
import { mountSprite, playSprite } from '../../fx/sprite'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { currentXP, isUnlockAll } from '../xp/xp'
import { resolveDayCapState } from './dayNav'
import { getSpriteArt } from './sprites'
import { start } from './tree'
import { openAdd } from '../sheets/add'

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
    (isPast ? 'Past morning' : !onToday ? 'Tomorrow’s morning' : st ? 'Your morning' : 'Ready to begin?') +
    '</h4>' +
    '<p class="hint">' +
    (onToday ? 'I woke up at' : isPast ? 'Woke up at' : 'Expected wake-up') +
    ' <span style="opacity:.7">(optional)</span></p><input class="tin" id="wk" type="time" value="' +
    (d.wokeAt ? hm(d.wokeAt) : '') +
    '" aria-label="Wake time">' +
    '<p class="hint">' +
    (av
      ? 'average wake-up ' + mm2hm(av.m) + ' · last ' + av.n + ' day' + (av.n > 1 ? 's' : '')
      : 'your average wake-up shows here after a few days') +
    (st ? ' · started ' + hm(d.startedAt) : '') +
    '</p>' +
    (!st
      ? '<p class="hint">Plan start on 24h clock <span style="opacity:.7">' +
        (onToday ? '(empty = start at now · set earlier to plan past hours)' : '(empty = starts at 09:00)') +
        '</span></p><input class="tin" id="ps" type="time" value="' +
        (d.planStart ? hm(d.planStart) : '') +
        '" aria-label="Plan start time">'
      : '') +
    '<div class="opts">' +
    (st || !onToday
      ? '<button class="p" id="wkS">Save</button>'
      : !hasPlan()
        ? '<button class="p" id="wkAdd">Add your first activity<small>play starts once there is a plan</small></button>' +
          '<button id="wkS">Save start time<small>stay in edit mode</small></button>'
        : '<button class="p" id="wkGo">Start now<small>play mode begins live at ' +
          hm(Date.now()) +
          '</small></button>' +
          '<button id="wkS">Save 24h plan start<small>stay in edit mode</small></button>') +
    (!st && d.planStart
      ? '<button id="wkNow">' +
        (onToday ? 'Reset plan start to now' : 'Reset plan start to 09:00') +
        '</button>'
      : '') +
    '<button id="cx">' +
    (st || !onToday ? 'Cancel' : 'Not yet') +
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
export function openBed() {
  const d = D(),
    onToday = isViewingToday(),
    isPast = isViewingPast(),
    vd = viewDate()
  box.innerHTML =
    '<h4>Bedtime</h4><p class="hint">When do you expect to go to bed ' +
    (onToday ? 'tonight?' : isPast ? 'that night?' : 'tomorrow night?') +
    (S.set.bedtime ? ' Usually ' + S.set.bedtime + ' (Settings).' : '') +
    '</p><input class="tin" id="bd" type="time" value="' +
    (bedOf(d) ? hm(bedOf(d)) : '') +
    '" aria-label="Bedtime">' +
    '<div class="opts"><button class="p" id="bdS">Save</button>' +
    (d.bed ? '<button id="bdX">' + (S.set.bedtime ? 'Back to usual' : 'Clear bedtime') + '</button>' : '') +
    '<button id="cx">Cancel</button></div>'
  openSheet()
  $('bdS').onclick = () => {
    const v = $('bd').value
    if (v) {
      let t = atDate(v, vd)
      const ref = onToday
        ? d.wokeAt || d.startedAt || Date.now()
        : d.wokeAt || d.planStart || atDate('09:00', vd)
      if (t < ref - 36e5) t += 864e5
      d.bed = t
    } else delete d.bed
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
export function renderCaps(endT: number) {
  const d = D(),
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
  // the spine is left (before starting it stays, since it is where you start the day)
  const capS = $('capS')
  capS.classList.toggle(
    'gone',
    S.set.wake === false || (onToday && !!d.startedAt && new Date().getHours() >= MORNING_ENDS),
  )
  capS.classList.toggle('liveDay', cap.isToday)
  if (cap.wakeSubText) {
    const capSt = document.getElementById('capSt')
    if (capSt) capSt.textContent = cap.wakeSubText
  }
  $('capAvg').textContent = onToday
    ? [d.wokeAt ? 'woke ' + hm(d.wokeAt) : '', av ? 'avg ' + mm2hm(av.m) : ''].filter(Boolean).join(' · ')
    : isPast
      ? d.wokeAt && d.startedAt
        ? 'woke ' + hm(d.wokeAt)
        : ''
      : [d.wokeAt && d.planStart ? 'wake ' + hm(d.wokeAt) : '', av ? 'avg ' + mm2hm(av.m) : '']
          .filter(Boolean)
          .join(' · ')

  const capE = document.getElementById('capE')
  if (capE) capE.classList.toggle('liveDay', cap.isToday)
  const capEt = document.getElementById('capEt')
  if (capEt) capEt.textContent = cap.finishText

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
