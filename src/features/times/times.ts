// Choosing wake-up and bedtime: the sheet of a day (the nodes at both ends of the tree open it) and the usual day in
// Settings. Both are the same picture (dayStrip.ts).
import { wokeToday } from '../../core/today'
import {
  D,
  bedOf,
  dur,
  editing,
  hasPlan,
  isViewingPast,
  isViewingToday,
  project,
  title,
  viewDate,
} from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { atDate, hm, minOfDay, parseClock, today } from '../../core/time'
import { usualBed, usualWake } from '../../core/usual'
import { $, esc } from '../../core/util'
import { clockAttrs, touchClock } from '../clock'
import { render } from '../render'
import { leafRarity } from '../themes/rarity'
import { tx } from '../settings/lang'
import { openAdd } from '../sheets/add'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { showUndoToast } from '../spine/rowfx'
import { start } from '../spine/tree'
import { mountDayStrip, type Which } from './dayStrip'

const minutesOf = (v: string | undefined) => {
  const c = v && parseClock(v)
  return c ? +c.slice(0, 2) * 60 + +c.slice(3) : undefined
}

/** Set (or clear) the viewed day's bedtime from "HH:MM", rolling it past midnight when it falls before the day's start. */
function setBed(v: string) {
  const d = D(),
    vd = viewDate()
  let at = atDate(v, vd)
  const ref = isViewingToday()
    ? d.wokeAt || d.startedAt || d.planStart || Date.now()
    : d.wokeAt || d.planStart || atDate('09:00', vd)
  if (at < ref - 36e5) at += 864e5
  d.bed = at
}
/** Record when you woke up today. A time later than now is last night's: nobody wakes up in the future. */
function recordWake(v: string) {
  let at = atDate(v, viewDate())
  if (at > Date.now() + 60_000) at -= 864e5
  wakeUp(at)
}
/**
 * You woke up at `at` (this moment, without it). A day that hasn't been started follows from it; the caller saves and
 * draws. `back` also runs when it is undone.
 */
export function wakeUp(at = Date.now(), back?: () => void) {
  const d = D(),
    ready = !d.startedAt && d.items.some(i => i.status === 'todo' && !i.draft),
    { passed, undo } = wokeToday(d, at),
    names = passed.map(p => title(p.item)).join(', ')
  showUndoToast(
    names
      ? tx('Up at {t}. {names}: that time is over, so it comes when it is its turn.', { t: hm(at), names })
      : ready
        ? tx('Up at {t}. Your day starts from now.', { t: hm(at) })
        : tx('Woke up at {t}: recorded', { t: hm(at) }),
    () => {
      undo(D())
      save()
      S.rowCache.clear()
      render()
      back?.()
    },
    'wakeUndo',
    names ? 15000 : 8000,
  )
}
/** Today's tasks where they stand, for under the picture. */
function tasksOf(d = D()) {
  const p = project()
  return d.items
    .filter(i => i.status !== 'dropped' && !i.draft && !i.parent)
    .flatMap(i => {
      const at = i.status === 'done' ? (i.startAt ?? undefined) : p.map[i.id]
      if (typeof at !== 'number') return []
      const len = i.status === 'done' && i.doneAt ? (i.doneAt - at) / 60000 : dur(i),
        from = minOfDay(at)
      return [{ from, to: from + Math.max(5, len), color: 'var(--tier-' + leafRarity(i) + ')' }]
    })
}

/**
 * The day's wake-up and bedtime. The one that was tapped is saved as it is shown; the other only once it is touched.
 * Today the wake-up is recorded (`wokeAt`), and a day that hasn't been started follows from it. On a day to come, or a plan without a date, it is when
 * the plan starts (`planStart`).
 */
export function openTimes(which: Which) {
  if (isViewingPast()) return
  const d = D(),
    vd = viewDate(),
    live = isViewingToday() && !S.drafting,
    began = !!d.startedAt,
    uW = usualWake(vd),
    uB = usualBed(vd),
    given = live ? d.wokeAt : d.planStart,
    bed = bedOf(d),
    nowMin = minOfDay(Date.now()),
    // in the morning you have just woken up; later it was most likely at the usual time
    guess =
      live && nowMin < 720
        ? nowMin
        : (minutesOf(S.set.wakeTime) ??
          (uW?.enough ? uW.min : !live ? 540 : which === 'wake' ? nowMin : 420)),
    opt = (id: string, name: string, small = '', main = false) =>
      '<button type="button"' +
      (main ? ' class="p"' : '') +
      ' id="' +
      id +
      '">' +
      esc(tx(name)) +
      (small ? '<small>' + esc(small) + '</small>' : '') +
      '</button>'
  box.innerHTML =
    '<h4>' +
    esc(tx('Wake-up and bedtime')) +
    '</h4><p class="hint">' +
    esc(tx(live ? 'Drag the sun and the moon, or tap a time.' : 'The plan starts when you wake up.')) +
    '</p><div id="tmDay"></div>' +
    (live && !began
      ? '<details class="addMore"><summary>' +
        esc(tx('Plan start')) +
        '</summary><p class="hint">' +
        esc(tx('(empty = start now · set earlier to plan past hours)')) +
        '</p><input class="tin" id="ps" ' +
        clockAttrs() +
        ' value="' +
        (d.planStart ? hm(d.planStart) : '') +
        '" aria-label="' +
        esc(tx('Plan start time')) +
        '"></details>'
      : '') +
    '<div class="opts">' +
    opt('tmS', 'Save', '', true) +
    (live && !began
      ? hasPlan()
        ? editing()
          ? ''
          : opt('tmGo', 'Start now', tx('play mode begins at {t}', { t: hm(Date.now()) }))
        : opt('tmAdd', 'Add your first activity', tx('play starts once there is a plan'))
      : '') +
    (given ? opt('tmWx', live ? 'Clear wake-up' : 'Clear plan start') : '') +
    (d.bed ? opt('tmBx', S.set.bedtime || uB?.enough ? 'Back to my usual bedtime' : 'Clear bedtime') : '') +
    opt('cx', 'Cancel') +
    '</div>'
  openSheet()
  const strip = mountDayStrip($('tmDay'), {
    wake: {
      min: given ? minOfDay(given) : guess,
      known: !!given || which === 'wake',
      label: tx(live ? 'I woke up at' : 'Wake up'),
      usual: uW,
    },
    bed: {
      min: bed ? minOfDay(bed) : uB?.enough ? uB.min : 1380,
      known: !!d.bed || which === 'bed',
      label: tx('To bed at'),
      usual: uB,
    },
    tasks: tasksOf(),
    now: live ? nowMin : undefined,
  })
  const keep = () => {
    const g = strip.get(),
      began = d.planStart ? hm(d.planStart) : ''
    if (g.wake && g.wake !== (given ? hm(given) : ''))
      if (live) recordWake(g.wake)
      else d.planStart = atDate(g.wake, vd)
    if (g.bed && g.bed !== (d.bed ? hm(d.bed) : '')) setBed(g.bed)
    const ps = document.getElementById('ps') as HTMLInputElement | null
    // only a start that was typed: waking up may just have taken the old one away
    if (ps && ps.value !== began)
      if (ps.value) d.planStart = atDate(ps.value, vd)
      else delete d.planStart
  }
  /** What a button does, then the day is saved and drawn again. */
  const on = (id: string, fn: () => void, after?: () => void) => {
    const b = document.getElementById(id)
    if (b)
      b.onclick = () => {
        fn()
        save()
        S.rowCache.clear()
        S.pendingRender = true
        closeSheet()
        after?.()
      }
  }
  on('tmS', keep, () => {
    if (!live && which === 'wake' && !hasPlan()) openAdd()
  })
  on('tmGo', keep, () => void start())
  on('tmAdd', keep, () => openAdd())
  on('tmWx', () => {
    if (live) delete d.wokeAt
    else delete d.planStart
  })
  on('tmBx', () => delete d.bed)
  $('cx').onclick = closeSheet
  if (touchClock()) return
  // with a keyboard: type the time, Enter saves
  strip.focus(which)
  $('tmDay').onkeydown = e => {
    if (e.key !== 'Enter' || !(e.target instanceof HTMLInputElement)) return
    e.preventDefault()
    if (!parseClock(e.target.value)) return e.target.blur()
    e.target.blur()
    $('tmS').click()
  }
}
export const wakeTap = () => openTimes('wake')
export const bedTap = () => openTimes('bed')

/** The usual day in Settings: typed here it counts for every day; without it the days themselves say. */
export function mountUsualDay(host: HTMLElement) {
  const date = today(),
    uW = usualWake(date),
    uB = usualBed(date)
  host.innerHTML =
    '<div></div><p class="hint">' +
    esc(
      tx(
        S.set.wakeTime || S.set.bedtime
          ? 'What you set here counts for every day.'
          : 'Learned from your days. Set a time here to decide it yourself.',
      ),
    ) +
    '</p>' +
    (S.set.wakeTime || S.set.bedtime
      ? '<button type="button" class="tmAuto">' + esc(tx('Learn it from my days instead')) + '</button>'
      : '')
  mountDayStrip(host.firstElementChild as HTMLElement, {
    wake: {
      min: minutesOf(S.set.wakeTime) ?? (uW?.enough ? uW.min : 420),
      known: !!S.set.wakeTime,
      label: tx('usual wake-up'),
      usual: uW,
    },
    bed: {
      min: minutesOf(S.set.bedtime) ?? (uB?.enough ? uB.min : 1380),
      known: !!S.set.bedtime,
      label: tx('usual bedtime'),
      usual: uB,
    },
    onChange(w, v, moving) {
      if (moving) return
      const first = !S.set.wakeTime && !S.set.bedtime
      if (w === 'wake') S.set.wakeTime = v
      else S.set.bedtime = v
      saveSet()
      S.rowCache.clear()
      if (first) mountUsualDay(host)
    },
  })
  const auto = host.querySelector<HTMLButtonElement>('.tmAuto')
  if (auto)
    auto.onclick = () => {
      delete S.set.wakeTime
      delete S.set.bedtime
      saveSet()
      S.rowCache.clear()
      mountUsualDay(host)
    }
}
