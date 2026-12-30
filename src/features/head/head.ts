// The big "done by" time at the top and the top bar.
import { blocksOf } from '../../core/kind'
import type { Block, Day } from '../../core/types'
import {
  D,
  LIVE_DATE,
  bedOf,
  cur,
  dur,
  finish,
  hasPlan,
  isPlay,
  isViewingPast,
  isViewingToday,
  project,
  rest,
  soloEnd,
  endOf,
  fillOf,
  fuzz,
  title,
  todo,
  viewDate,
} from '../../core/plan'
import { totalMinutes } from '../../core/reps'
import { shiftDate } from '../../core/history'
import { computeSections, type SectionGoal } from '../../core/sections'
import type { Item } from '../../core/types'
import { S } from '../../core/state'
import { hm, hmin, parseLocalDate, timeOn } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { flapIn, flipTo, scan, setText, type AnimEl } from '../../fx/text'
import { openLanding } from '../onboarding/landing'
import { openOnboarding } from '../onboarding/onboarding'
import { shortDay, t, tx } from '../settings/lang'
import { openReset } from '../settings/settings'
import { ADD_EARLIER, openAdd } from '../sheets/add'
import { closePopover, togglePopover } from '../sheets/popover'
import { openRestartClock } from '../sheets/sheet'
import { renderCaps } from '../spine/caps'
import { exitDraft } from '../spine/draft'
import { goToToday, navigateDay, prevDayOf } from '../spine/scale'
import { currentXP } from '../xp/xp'

const HAS_TIME = /^\d{2}:\d{2}$/
let lastFin = ''
let brandBound = false
let planMoreBound = false
let heroScrollBound = false
let lastXpKey = ''
let lastXpTotal = -1

/** Make the done/by logo (header and mobile hero) clickable to open an anchored thinking-box menu. */
export function bindBrandMenu() {
  if (brandBound) return
  const el = document.getElementById('brand')
  if (!el) return
  brandBound = true
  el.setAttribute('role', 'button')
  el.tabIndex = 0
  el.setAttribute('aria-haspopup', 'dialog')
  el.setAttribute('aria-expanded', 'false')
  el.setAttribute('aria-label', tx('done/by menu'))

  const openMenu = (anchor: HTMLElement = el) => {
    const body = togglePopover(anchor, {
      id: 'brand-menu',
      label: 'done/by',
      width: 272,
      className: 'brandMenu',
    })
    if (!body) return
    body.innerHTML =
      '<div class="bmList">' +
      '<button type="button" class="bmItem" data-act="welcome">' +
      '<span class="bmIco" aria-hidden="true">/</span>' +
      '<span class="bmTxt"><b>' +
      tx('Welcome page') +
      '</b><small>' +
      tx('what doneby is, in one page') +
      '</small></span>' +
      '</button>' +
      '<button type="button" class="bmItem" data-act="intro">' +
      '<span class="bmIco" aria-hidden="true">☀</span>' +
      '<span class="bmTxt"><b>' +
      tx('Replay the first setup') +
      '</b><small>' +
      tx('just to look: nothing is saved') +
      '</small></span>' +
      '</button>' +
      '<button type="button" class="bmItem" data-act="now">' +
      '<span class="bmIco" aria-hidden="true">▸</span>' +
      '<span class="bmTxt"><b>' +
      tx('Jump to NOW') +
      '</b><small>' +
      tx('back to the current time') +
      '</small></span>' +
      '</button>' +
      '</div>'

    body.querySelector<HTMLButtonElement>('[data-act="welcome"]')!.onclick = () => {
      closePopover(false)
      openLanding(() => {}, { revisit: true })
    }
    body.querySelector<HTMLButtonElement>('[data-act="intro"]')!.onclick = () => {
      closePopover(false)
      openOnboarding({ replay: true })
    }
    body.querySelector<HTMLButtonElement>('[data-act="now"]')!.onclick = () => {
      closePopover(true)
      if (!isViewingToday()) goToToday()
      const target = document.getElementById('nowRoot') || document.getElementById('list')
      if (!target) return
      const topH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--toph')) || 64
      const y = Math.max(0, target.getBoundingClientRect().top + window.scrollY - topH - 12)
      window.scrollTo({ top: y, behavior: S.RM ? 'auto' : 'smooth' })
    }
  }

  el.addEventListener('click', () => openMenu(el))
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      openMenu(el)
    }
  })

  const heroBrand = document.getElementById('heroBrand')
  if (heroBrand) {
    heroBrand.setAttribute('aria-haspopup', 'dialog')
    heroBrand.setAttribute('aria-expanded', 'false')
    heroBrand.setAttribute('aria-label', tx('done/by menu'))
    heroBrand.addEventListener('click', () => openMenu(heroBrand))
  }
}

/** Clean leading symbol characters ("↓ ", "▶ ", "+ ", "↺ ") from a button label for menu rows. */
const stripMark = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, '').trim()

/** Phone-only ⋯ menu collecting secondary plan actions without removing any of them. */
function bindPlanMoreMenu() {
  const btn = document.getElementById('planMoreBtn') as HTMLButtonElement | null
  if (!btn) return
  const play = isPlay()
  const has = hasPlan() || (isViewingToday() && !!D().startedAt)
  btn.hidden = play || (S.drafting && !has)
  if (planMoreBound) return
  planMoreBound = true

  btn.onclick = () => {
    const onToday = isViewingToday()
    const past = isViewingPast()
    const td = todo()
    const hasNow = hasPlan() || (onToday && !!D().startedAt)
    const actions: { id: string; ico: string; label: string; run: () => void }[] = []

    if (onToday && !S.drafting && !isPlay() && td.length > 0) {
      actions.push({
        id: 'fromNow',
        ico: '↓',
        label: stripMark($('fromNow').textContent || tx('start from now')),
        run: () => $('fromNow').click(),
      })
    }
    if (!isPlay() && !past && hasNow) {
      actions.push({
        id: 'pvBtn',
        ico: '▶',
        label: stripMark($('pvBtn').textContent || tx('preview')),
        run: () => $('pvBtn').click(),
      })
    }
    if (!isPlay() && onToday && !S.drafting) {
      actions.push({
        id: 'preWakeAdd',
        ico: '+',
        label: stripMark($('preWakeAdd').textContent || t('addEarlier')),
        run: () => openAdd(ADD_EARLIER, btn),
      })
    }
    if (!(S.drafting && !hasNow)) {
      actions.push({
        id: 'newT',
        ico: '+',
        label: stripMark($('newT').textContent || tx('plan without a date')),
        run: () => $('newT').click(),
      })
    }
    if (hasNow) {
      actions.push({
        id: 'expT',
        ico: '↓',
        label: stripMark($('expT').textContent || tx('export day')),
        run: () => $('expT').click(),
      })
    }
    if (!past && !S.drafting && hasNow) {
      actions.push({
        id: 'rstT',
        ico: '↺',
        label: stripMark($('rstT').textContent || t('resetToday')),
        run: () => openReset(btn),
      })
    }
    if (!actions.length) return

    const body = togglePopover(btn, {
      id: 'plan-more-menu',
      label: tx('More actions'),
      width: 300,
      className: 'brandMenu planMoreMenu',
    })
    if (!body) return
    body.innerHTML =
      '<div class="bmList">' +
      actions
        .map(
          a =>
            '<button type="button" class="bmItem" data-act="' +
            esc(a.id) +
            '"><span class="bmIco" aria-hidden="true">' +
            esc(a.ico) +
            '</span><span class="bmTxt"><b>' +
            esc(a.label) +
            '</b></span></button>',
        )
        .join('') +
      '</div>'
    body.querySelectorAll<HTMLButtonElement>('.bmItem').forEach(itemBtn => {
      itemBtn.onclick = () => {
        const hit = actions.find(a => a.id === itemBtn.dataset.act)
        closePopover(false)
        hit?.run()
      }
    })
  }
}

/**
 * Phones (< 720px): drive a single smooth scroll progress `--sp` (0 at top -> 1 compact header)
 * so logo, done-by time, level badge and header icons all animate together with zero sudden cuts.
 */
export function bindHeroScroll() {
  if (heroScrollBound || typeof window === 'undefined') return
  heroScrollBound = true
  const root = document.documentElement
  const top = document.querySelector<HTMLElement>('.top')
  const hero = document.getElementById('hero')
  if (!top || !hero) return

  let raf = 0
  const sync = () => {
    raf = 0
    if (window.innerWidth >= 720) {
      root.style.removeProperty('--sp')
      top.classList.remove('morphing')
      return
    }
    const span = Math.max(90, hero.offsetHeight - 16)
    let p = Math.max(0, Math.min(1, window.scrollY / span))
    if (S.RM) p = p >= 0.5 ? 1 : 0
    root.style.setProperty('--sp', p.toFixed(4))
    top.classList.toggle('morphing', p > 0.01 && p < 0.99)
    top.classList.toggle('stuck', p >= 0.65)
  }
  const onScroll = () => {
    if (!raf) raf = requestAnimationFrame(sync)
  }
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll, { passive: true })
  sync()
}

/** Keep the persistent top-right Level & XP bar synced with live XP progression. */
export function renderXpHud() {
  const hud = document.getElementById('xpHud')
  if (!hud) return
  const xp = currentXP()
  const key = `${xp.level}:${xp.xp}:${xp.pct}`
  if (key === lastXpKey) return
  const grew = lastXpTotal >= 0 && xp.xp > lastXpTotal
  lastXpKey = key
  lastXpTotal = xp.xp
  const inLevel = xp.xp - xp.curLevelXp
  const span = xp.nextLevelXp - xp.curLevelXp
  const toNext = Math.max(0, xp.nextLevelXp - xp.xp)
  const lvEl = document.getElementById('xpHudLv')
  const numEl = document.getElementById('xpHudNum')
  const fillEl = document.getElementById('xpHudFill')
  if (lvEl) lvEl.textContent = 'LV ' + xp.level
  if (numEl) numEl.textContent = inLevel + '/' + span
  if (fillEl) fillEl.style.width = xp.pct + '%'
  hud.title =
    'LV ' +
    xp.level +
    ' · ' +
    tx(xp.title) +
    ' — ' +
    xp.xp +
    ' XP · ' +
    tx('{n} XP to level {m}', { n: toNext, m: xp.level + 1 })
  hud.setAttribute(
    'aria-label',
    tx('Level {n}', { n: xp.level }) +
      ' ' +
      tx(xp.title) +
      ', ' +
      inLevel +
      '/' +
      span +
      ' XP (' +
      xp.pct +
      '%)',
  )
  if (grew && !S.RM) {
    hud.classList.remove('bump')
    void hud.offsetWidth
    hud.classList.add('bump')
  }
}

const shortDate = (date: string) => shortDay(parseLocalDate(date))

/** Keep the plan-bar date pill and `"↑ Back to today"` cue synced with `S.viewDate`. */
function renderDatePill() {
  const dateEl = document.getElementById('date')
  if (!dateEl) return
  const onToday = isViewingToday(),
    vd = viewDate(),
    short = shortDate(vd),
    past = isViewingPast(),
    isTomorrow = vd === shiftDate(LIVE_DATE, 1),
    lbl = S.drafting ? tx('open a day') : short
  if (dateEl.textContent !== lbl) dateEl.textContent = lbl
  dateEl.classList.toggle('future', !onToday && !past)
  dateEl.classList.toggle('past', past)
  dateEl.title = onToday
    ? tx('Open calendar & day history')
    : past
      ? tx('A past day · opens the calendar')
      : tx('{day} · opens the calendar', { day: isTomorrow ? t('tomorrow') : short })
  // a day back or on; past tomorrow too, once there
  const prev = S.drafting ? null : prevDayOf(),
    next = S.drafting ? null : shiftDate(vd, 1)
  for (const [id, to, word] of [
    ['dayPrev', prev, 'Day before: {day}'],
    ['dayNext', next, 'Next day: {day}'],
  ] as const) {
    const b = $(id) as HTMLButtonElement
    b.hidden = S.drafting
    b.disabled = !to
    b.setAttribute('aria-label', to ? tx(word, { day: shortDate(to) }) : tx('No earlier day saved'))
    b.onclick = () => to && navigateDay(to)
  }
  let back = document.getElementById('dayBackBtn') as HTMLButtonElement | null
  if (!back) {
    back = document.createElement('button')
    back.type = 'button'
    back.id = 'dayBackBtn'
    back.className = 'dayBackBtn'
    dateEl.after(back)
  }
  const backLbl = '↑ ' + t('backToToday')
  if (back.textContent !== backLbl) back.textContent = backLbl
  back.onclick = () => (S.drafting ? exitDraft() : goToToday())
  back.hidden = !S.drafting && onToday
}

/** The fixed items after the tasks: "then Dinner 20:00" (two at most, then how many more). */
export const thenText = (later: Item[]) =>
  tx('then {list}', {
    list:
      later
        .slice(0, 2)
        .map(i => title(i) + ' ' + hm(i.at))
        .join(', ') + (later.length > 2 ? ' +' + (later.length - 2) : ''),
  })

export function renderHead() {
  bindBrandMenu()
  bindPlanMoreMenu()
  bindHeroScroll()
  renderDatePill()
  renderXpHud()
  const d = D(),
    p = project(),
    c = cur(),
    td = todo(),
    onToday = isViewingToday(),
    ends = finish(p),
    parts = blocksOf(d),
    split = parts.some(b => b.role === 'must') && parts.some(b => b.role !== 'must'),
    doneBy = ends.over
      ? split
        ? tx('must-dos were done at')
        : tx('tasks were done at')
      : split
        ? tx('must-dos done by')
        : tx(ends.later.length ? 'tasks done by' : 'done by'),
    off = !isViewingPast() && !ends.over ? fuzz(p) : 0
  const brief = d.brief && d.brief.note
  $('brief').hidden = !brief
  $('brief').textContent = brief || ''
  const all = d.items.filter(i => i.status !== 'dropped' && !i.draft)
  const doneM = all.reduce(
      (a, i) =>
        a + (i.status === 'done' ? totalMinutes(i, rest(i)) : Math.max(0, totalMinutes(i, rest(i)) - dur(i))),
      0,
    ),
    leftM = td.reduce((a, i) => a + (i.kind === 'fill' ? 0 : dur(i)), 0)
  const itemPct = doneM + leftM ? (doneM / (doneM + leftM)) * 100 : 0
  const timePct =
    isPlay() && d.startedAt && c && p.end > d.startedAt
      ? Math.max(0, Math.min(100, ((Date.now() - d.startedAt) / (p.end - d.startedAt)) * 100))
      : 0
  $('barI').style.width = Math.round(Math.max(itemPct, timePct)) + '%'
  const nd = d.items.filter(i => i.status === 'done').length
  $('barA').textContent = t('doneCount', { n: nd, m: nd + td.length })
  $('barB').textContent = td.length ? t('leftTime', { t: hmin(leftM) }) : ''
  q('.capS small').textContent = S.drafting
    ? d.planStart
      ? hm(d.planStart)
      : tx('tap to set')
    : d.startedAt
      ? t('startedAt', { t: hm(d.startedAt) })
      : d.planStart
        ? t('planStartAt', { t: hm(d.planStart) })
        : ''
  q('.capS').classList.toggle('on', !!d.startedAt)
  $('planN').textContent =
    td.length && !isViewingPast()
      ? tx(td.length === 1 ? '{n} task' : '{n} tasks', { n: td.length }) + ' · ' + hmin(leftM)
      : ''
  let fin = '',
    chip = ''
  if (isViewingPast()) {
    // a day that is over: when it really finished (the last tick), and how much got done
    const dn = d.items.filter(i => i.status === 'done' && i.doneAt)
    const last = dn.reduce((a, i) => Math.max(a, i.doneAt!), 0)
    $('finLbl').textContent = t('finished')
    fin = last ? hm(last) : ''
    $('finSub').textContent = all.length
      ? t('doneCount', { n: nd, m: all.length })
      : tx('no record for this day')
  } else if (S.drafting) {
    // the plan creator: no date, just the plan's own clock
    $('finLbl').textContent = doneBy
    fin = td.length ? hm(ends.tasks) : '--:--'
    $('finSub').textContent = d.planStart
      ? tx('wake up {t}', { t: hm(d.planStart) })
      : tx('starts 09:00 · tap wake up to change it')
  } else if (!onToday) {
    $('finLbl').textContent =
      (viewDate() === shiftDate(LIVE_DATE, 1) ? tx('tomorrow') : shortDate(viewDate())) + ' · ' + doneBy
    fin = td.length ? hm(ends.tasks) : ''
    $('finSub').textContent = d.planStart
      ? t('planStartAt', { t: hm(d.planStart) })
      : td.length
        ? tx('starting 09:00')
        : tx('nothing planned yet')
  } else if (!d.startedAt) {
    $('finLbl').textContent = doneBy
    fin = td.length ? hm(ends.tasks) : ''
    $('finSub').textContent = d.planStart
      ? t('planStartAt', { t: hm(d.planStart) })
      : td.length
        ? t('ifStartNow')
        : t('emptyHeroHint')
  } else if (!c) {
    const last = Math.max(d.startedAt, ...d.items.filter(i => i.doneAt).map(i => i.doneAt!))
    $('finLbl').textContent = t('finished')
    fin = hm(last)
    $('finSub').textContent =
      t('startedAt', { t: hm(d.startedAt) }) +
      (typeof d.plannedEnd === 'number' && isFinite(d.plannedEnd)
        ? ' · ' + t('planAt', { t: hm(d.plannedEnd) })
        : '')
  } else {
    $('finLbl').textContent = doneBy
    fin = hm(ends.tasks)
    if (typeof d.plannedEnd === 'number' && isFinite(d.plannedEnd)) {
      const diff = Math.round((ends.end - d.plannedEnd) / 60000)
      if (diff >= 3) chip = '+' + tx('{n} min', { n: diff })
      $('chip').classList.toggle('bad', diff > 0)
    }
    $('finSub').textContent =
      t('startedAt', { t: hm(d.startedAt) }) +
      (typeof d.plannedEnd === 'number' && isFinite(d.plannedEnd)
        ? ' · ' + t('planAt', { t: hm(d.plannedEnd) })
        : '')
  }
  if (!isViewingPast() && td.length > 0) {
    const bed = bedOf(d)
    if (bed && ends.end > bed + 60_000) {
      const overMin = Math.round((ends.end - bed) / 60000)
      chip = '+' + tx('{t} past bed', { t: hmin(overMin) })
      $('chip').classList.add('bad')
    }
  }
  const rcBtn = document.getElementById('restartClk')
  if (rcBtn) {
    rcBtn.hidden = !(onToday && !!d.startedAt)
    if (!rcBtn.onclick) rcBtn.onclick = openRestartClock
  }
  // the next task on its own, on request
  const one = onToday && !S.drafting ? (c ?? td.find(i => typeof i.at !== 'number') ?? td[0]) : undefined,
    solo = $('solo'),
    showOne = !!one && td.length > 1
  if (!showOne) S.solo = false
  solo.hidden = !showOne
  solo.setAttribute('aria-pressed', String(S.solo))
  if (!solo.onclick)
    solo.onclick = () => {
      S.solo = !S.solo
      renderHead()
    }
  // fixed items after the tasks, apart from them: "then Dinner 20:00"
  let then = td.length && !isViewingPast() && ends.later.length ? thenText(ends.later) : ''
  const lines = td.length && !isViewingPast() ? blockLines(d, p, parts) : ''
  if (lines) then = then ? then + ' · ' + lines : lines
  if (S.solo && one) {
    then = tx(ends.later.length ? 'all tasks done by {t}' : 'everything done by {t}', { t: hm(ends.tasks) })
    if (ends.later.length) then += ' · ' + thenText(ends.later)
    $('finLbl').textContent = title(one) + ' · ' + tx('done by')
    fin = hm(soloEnd(one))
    chip = ''
  }
  $('finThen').textContent = then
  const fuzzy = off > 0 && td.length > 0 && !S.solo
  if (fuzzy) $('finSub').textContent += ' · ± ' + tx('{n} min', { n: off })
  softTime($('fin'), $('miniT'), fuzzy ? ends.tasks : 0, off)
  $('finThen').hidden = !then
  const hasFin = HAS_TIME.test(fin)
  $('chip').hidden = !chip
  if (chip && $('chip').textContent !== chip) $('chip').textContent = chip
  {
    const ce = q('.capE small')
    if (ce) {
      // the finish node is the end of everything, fixed items too
      ce.textContent = !hasFin ? '' : td.length && !isViewingPast() ? hm(p.end) : fin
      ce.hidden = !hasFin
    }
  }
  renderCaps(
    d.startedAt && !c ? Math.max(d.startedAt, ...d.items.filter(i => i.doneAt).map(i => i.doneAt!)) : p.end,
  )
  const mt = $('miniT')
  mt.hidden = !hasFin
  if (!hasFin) {
    if (mt.dataset.v || mt.textContent) {
      mt.dataset.v = ''
      flapIn.stop(mt)
      mt.textContent = ''
    }
  } else if (mt.dataset.v !== fin) {
    mt.dataset.v = fin
    flapIn.stop(mt)
    if (mt.textContent && $('brand').closest('.top')!.classList.contains('stuck')) flipTo(mt, fin)
    else
      mt.innerHTML = fin
        .split('')
        .map((ch, i) => '<span style="--i:' + i + '">' + esc(ch) + '</span>')
        .join('')
  }
  renderSectionGoals(computeSections(d.items, p.map, dur))
  const showPlaceholder = !hasFin && !isViewingPast()
  const f = $('fin')
  const finLbl = $('finLbl')
  const finrow = document.getElementById('finrow')
  f.hidden = !hasFin && !showPlaceholder
  f.classList.toggle('finEmpty', showPlaceholder)
  finLbl.hidden = !hasFin && !showPlaceholder
  if (finrow) finrow.hidden = !hasFin && !showPlaceholder && !chip
  if (!hasFin) {
    ;(f as AnimEl)._flips?.forEach(a => a.cancel())
    const nextTxt = showPlaceholder ? '--:--' : ''
    if (lastFin || f.textContent !== nextTxt) setText(f, nextTxt)
    lastFin = ''
  } else if (fin !== lastFin) {
    const mm = (x: string) => {
        const q = /^(\d\d):(\d\d)$/.exec(x)
        return q ? +q[1] * 60 + +q[2] : null
      },
      a = mm(lastFin),
      b = mm(fin),
      mag = a != null && b != null ? Math.min(Math.abs(b - a), 1440 - Math.abs(b - a)) : 20
    // a change from editing the plan flips over like the plan's own times (split-flap), digit by digit
    if (lastFin && S.scanNext && !S.RM && lastFin.length === fin.length) flipTo(f, fin)
    else if (lastFin && S.scanNext) scan(f, fin, 250, mag)
    else {
      ;(f as AnimEl)._flips?.forEach(a => a.cancel())
      setText(f, fin)
    }
    lastFin = fin
  }
}

/** The other parts of the day in one small line: "Work until 17:00 · Free time 1h 20m". */
function blockLines(d: Day, p: ReturnType<typeof project>, parts: Block[]): string {
  const musts = parts.filter(b => b.role === 'must').length
  return parts
    .map(b => {
      const open = d.items.filter(
        i => i.block === b.name && i.status === 'todo' && !i.draft && p.map[i.id] !== undefined,
      )
      if (!open.length) return b.role === 'must' && musts < 2 ? '' : b.name + ' ✓'
      if (b.role === 'free') {
        if (open.some(i => fillOf(i)?.end === 'open')) return b.name + ' ' + tx('open end')
        const bed = open.some(i => fillOf(i)?.end === 'bed'),
          m = open.reduce((s, i) => s + dur(i), 0)
        return b.name + ' ' + (bed && m > 0 ? tx('until bed') : m > 0 ? hmin(m) : tx('no room left'))
      }
      const end = Math.max(...open.map(i => endOf(i, p)))
      if (!b.by) return b.role === 'must' && musts < 2 ? '' : b.name + ' ' + tx('until {t}', { t: hm(end) })
      const late = Math.round((end - timeOn(b.by, d.date || viewDate())) / 60000)
      if (late < 1) return b.name + ' ' + tx('until {t}', { t: hm(timeOn(b.by, d.date || viewDate())) })
      return b.name + ' ' + tx('until {t}', { t: hm(end) }) + ' (+' + tx('{n} min', { n: late }) + ')'
    })
    .filter(Boolean)
    .join(' · ')
}

/**
 * While open tasks remain, the done-by time (both hero and compact header) is outlined and periodically
 * flickers to its ± uncertainty bounds, holding for ~4 seconds before reverting cleanly.
 */
let soft = { at: 0, off: 0 },
  softTimer = 0,
  softInitTimer = 0,
  softStepTimers: number[] = []
function clearSoftSteps(els: HTMLElement[]) {
  softStepTimers.forEach(id => clearTimeout(id))
  softStepTimers = []
  els.forEach(el => delete el.dataset.g)
}
function runSoftCycle(els: HTMLElement[]) {
  if (!soft.at || S.RM || document.hidden || S.dragging) return
  clearSoftSteps(els)
  const setG = (k: number) => {
    if (!soft.at || !k) {
      els.forEach(el => delete el.dataset.g)
    } else {
      const val = hm(soft.at + k * soft.off * 60000)
      els.forEach(el => {
        el.dataset.g = val
      })
    }
  }
  const atMs = (k: number, ms: number) => {
    softStepTimers.push(window.setTimeout(() => setG(k), ms))
  }
  // Quick terminal glitch-in, then hold +off for 2s and -off for 2s (~4s total) before reverting.
  atMs(1, 0)
  atMs(0, 85)
  atMs(1, 150)
  atMs(0, 2150)
  atMs(-1, 2230)
  atMs(0, 4230)
}
function softTime(f: HTMLElement, mt: HTMLElement, at: number, off: number) {
  const els = [f, mt]
  const changed = (soft.at ? hm(soft.at) : '') !== (at ? hm(at) : '') || soft.off !== off
  soft = { at, off }
  els.forEach(el => el.classList.toggle('fuzzy', !!at))
  if (at) {
    const aria = tx('{t}, give or take {n} min', { t: hm(at), n: off })
    f.setAttribute('aria-label', aria)
    mt.setAttribute('aria-label', aria)
    if (changed) clearSoftSteps(els)
  } else {
    f.removeAttribute('aria-label')
    mt.removeAttribute('aria-label')
    clearSoftSteps(els)
  }
  if (softTimer) return
  softInitTimer = window.setTimeout(() => runSoftCycle(els), 3500)
  softTimer = window.setInterval(() => runSoftCycle(els), 11500)
  void softInitTimer
}

/** Lazy horizontal strip of section done-by pills right below .barl inside .hero .wrap. */
function renderSectionGoals(secs: SectionGoal[]) {
  const existing = document.getElementById('secGoals')
  if (!secs.length) {
    existing?.remove()
    return
  }
  let box = existing
  if (!box) {
    const barl = q('.hero .barl')
    if (!barl) return
    box = document.createElement('div')
    box.id = 'secGoals'
    box.className = 'secGoals'
    box.setAttribute('role', 'navigation')
    box.setAttribute('aria-label', tx('Section finish times'))
    box.addEventListener('click', e => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('.sgPill')
      if (!btn || !btn.dataset.secEnd) return
      const id = CSS.escape(btn.dataset.secEnd)
      const target =
        document.querySelector<HTMLElement>('#list > .secEnd[data-sec-end="' + id + '"]') ||
        document.querySelector<HTMLElement>('#list > .row[data-id="' + id + '"]')
      target?.scrollIntoView({ behavior: S.RM ? 'auto' : 'smooth', block: 'center' })
    })
    barl.after(box)
  }
  const key = secs.map(s => `${s.lastId}:${s.name}:${s.allDone ? 1 : 0}:${s.doneByMs ?? ''}`).join('|')
  if (box.dataset.key === key) return
  box.dataset.key = key
  box.innerHTML = secs
    .map(s => {
      const time = s.doneByMs != null ? hm(s.doneByMs) : ''
      if (s.allDone) {
        return (
          '<button type="button" class="sgPill done" data-sec-end="' +
          esc(s.lastId) +
          '">' +
          '<span class="sgChk" aria-hidden="true">&#10003;</span>' +
          '<span class="sgNm">' +
          esc(s.name) +
          '</span></button>'
        )
      }
      return (
        '<button type="button" class="sgPill" data-sec-end="' +
        esc(s.lastId) +
        '">' +
        '<span class="sgNm">' +
        esc(s.name) +
        '</span>' +
        (time
          ? '<span class="sgSep" aria-hidden="true">&#183;</span>' +
            '<span class="sgTm">' +
            esc(t('doneBy')) +
            ' <b>' +
            esc(time) +
            '</b></span>'
          : '') +
        '</button>'
      )
    })
    .join('')
}
