// The big "done by" time at the top and the top bar.
import { isFreeTime } from '../../core/freetime'
import { topLevel } from '../../core/inside'
import { bindPlanMoreMenu } from './planMenu'
import { bindUnsure, rangeText } from './unsure'
import { goalLine } from '../states/states'
import { blocksOf } from '../../core/kind'
import type { Block, Day } from '../../core/types'
import {
  D,
  LIVE_DATE,
  afterDone,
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
  title,
  todo,
  viewDate,
  unsureBy,
  doneByAt,
  dayGoesOn,
  waitsForStart,
  rough,
} from '../../core/plan'
import { lastEnd, startGuess } from '../../core/honest'
import { totalMinutes } from '../../core/reps'
import { shiftDate } from '../../core/history'
import { computeSections, type SectionGoal } from '../../core/sections'
import type { Item } from '../../core/types'
import { S } from '../../core/state'
import { dayOffset, hm, hmDay, hmin, parseLocalDate, timeOn, toldFrom } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { flapIn, flipTo, setText, type AnimEl } from '../../fx/text'
import { openLanding } from '../onboarding/landing'
import { shortDay, t, tx } from '../settings/lang'
import { closePopover, togglePopover } from '../sheets/popover'
import { openRestartClock } from '../sheets/sheet'
import { renderCaps } from '../spine/caps'
import { exitDraft } from '../spine/draft'
import { showNote } from '../spine/rowfx'
import { goToToday, navigateDay } from '../spine/scale'
import { currentXP } from '../xp/xp'

const HAS_TIME = /^\d{2}:\d{2}$/
let lastFin = ''
let brandBound = false
let lastXpKey = ''
let lastXpTotal = -1

/** In Play the big time is enough. How much is done and left is one tap on it away. */
function bindTold() {
  const f = $('fin'),
    flip = () => {
      if (!isPlay()) return false
      const on = $('hero').classList.toggle('told')
      f.setAttribute('aria-expanded', String(on))
      return true
    }
  f.addEventListener('click', flip)
  f.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && flip()) e.preventDefault()
  })
}

/** Make the done/by logo clickable to open an anchored thinking-box menu. */
export function bindBrandMenu() {
  if (brandBound) return
  const el = document.getElementById('brandB')
  if (!el) return
  brandBound = true
  bindUnsure($('fin'))
  bindUnsure($('miniT'))
  bindTold()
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
      '</b></span>' +
      '</button>' +
      '<button type="button" class="bmItem" data-act="now">' +
      '<span class="bmIco" aria-hidden="true">▸</span>' +
      '<span class="bmTxt"><b>' +
      tx('Jump to NOW') +
      '</b></span>' +
      '</button>' +
      '</div>'

    body.querySelector<HTMLButtonElement>('[data-act="welcome"]')!.onclick = () => {
      closePopover(false)
      openLanding(() => {}, { revisit: true })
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

  el.onclick = () => openMenu(el)
  $('brandC').onclick = () => openMenu(el)
}

/** The profile button in the top bar carries the level: a thin bar that fills up, the numbers in its tooltip. */
export function renderXpHud() {
  const hud = document.getElementById('menuBtn')
  if (!hud) return
  const xp = currentXP()
  const key = `${xp.level}:${xp.xp}:${xp.pct}`
  if (key === lastXpKey) return
  const grew = lastXpTotal >= 0 && xp.xp > lastXpTotal
  lastXpKey = key
  lastXpTotal = xp.xp
  const toNext = Math.max(0, xp.nextLevelXp - xp.xp)
  const fillEl = document.getElementById('xpHudFill')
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
  if (grew && !S.RM) {
    hud.classList.remove('bump')
    void hud.offsetWidth
    hud.classList.add('bump')
  }
}

const setTxt = (el: Element | null, v: string) => {
  if (el && el.textContent !== v) el.textContent = v
}
const setAttr = (el: Element | null, name: string, v: string) => {
  if (el && el.getAttribute(name) !== v) el.setAttribute(name, v)
}
const setHid = (el: HTMLElement | null, h: boolean) => {
  if (el && el.hidden !== h) el.hidden = h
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
    // on a phone there is room for one or the other: "Today" says more than its date
    lbl = S.drafting
      ? tx('open a day')
      : onToday
        ? tx('Today') + ', ' + short.replace(/^[^,\d]+,?\s*/, '')
        : short
  setTxt(dateEl, lbl)
  if (dateEl.classList.contains('future') !== (!onToday && !past))
    dateEl.classList.toggle('future', !onToday && !past)
  if (dateEl.classList.contains('past') !== past) dateEl.classList.toggle('past', past)
  const dTitle = S.drafting
    ? tx('Open calendar & day history')
    : tx('{day}: pick another day', { day: short })
  if (dateEl.title !== dTitle) dateEl.title = dTitle
  // Play is always today, so its date has no arrows beside it
  const pd = document.getElementById('playDate')
  if (pd) {
    const now = parseLocalDate(LIVE_DATE),
      name = shortDay(now)
    if (pd.dataset.d !== name) {
      pd.dataset.d = name
      pd.innerHTML = '<span>' + esc(name) + '</span><b>' + now.getDate() + '</b>'
      pd.setAttribute('aria-label', tx('{day}: pick another day', { day: name }))
    }
  }
  // Past days belong to History: Edit steps forward to plan upcoming days and back as far as today.
  const prev = S.drafting || vd <= LIVE_DATE ? null : shiftDate(vd, -1),
    next = S.drafting ? null : shiftDate(vd, 1)
  for (const [id, to, word] of [
    ['dayPrev', prev, 'Day before: {day}'],
    ['dayNext', next, 'Next day: {day}'],
  ] as const) {
    const b = $(id) as HTMLButtonElement
    setHid(b, S.drafting)
    // it stays tappable, so it can say why it goes nowhere
    setAttr(b, 'aria-disabled', String(!to))
    setAttr(b, 'aria-label', to ? tx(word, { day: shortDate(to) }) : tx('Past days are in History'))
    b.onclick = () => (to ? navigateDay(to) : showNote(tx('Past days are in History.')))
  }
  const back = $('dayBackBtn')
  setTxt(back, tx('Back to today'))
  back.onclick = () => (S.drafting ? exitDraft() : goToToday())
  setHid(back, !S.drafting && onToday)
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

/** When the day began; "~" when nobody said so. */
const startText = (d: Day) => (startGuess(d) ? rough() : '') + hm(d.startedAt)

export function renderHead() {
  bindBrandMenu()
  bindPlanMoreMenu()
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
    off = unsureBy(p)
  const brief = d.brief && d.brief.note
  setHid($('brief'), !brief)
  setTxt($('brief'), brief || '')
  // what comes after done by doesn't count
  const aft = onToday && isPlay() ? afterDone(p) : new Set<string>(),
    all = topLevel(d.items).filter(i => i.status !== 'dropped' && !i.draft && !aft.has(i.id))
  const doneM = all.reduce(
      (a, i) =>
        a + (i.status === 'done' ? totalMinutes(i, rest(i)) : Math.max(0, totalMinutes(i, rest(i)) - dur(i))),
      0,
    ),
    leftM = td.reduce((a, i) => a + (i.kind === 'fill' || aft.has(i.id) ? 0 : dur(i)), 0)
  const itemPct = doneM + leftM ? (doneM / (doneM + leftM)) * 100 : 0
  const timePct =
    isPlay() && d.startedAt && c && !waitsForStart(d) && p.end > d.startedAt
      ? Math.max(0, Math.min(100, ((Date.now() - d.startedAt) / (p.end - d.startedAt)) * 100))
      : 0
  const barW = Math.round(Math.max(itemPct, timePct)) + '%'
  if ($('barI').style.width !== barW) $('barI').style.width = barW
  // what is done during another task counts as one of its own
  const nd = d.items.filter(i => i.status === 'done' && !aft.has(i.id)).length,
    open = d.items.filter(i => i.status === 'todo' && !i.draft && !isFreeTime(i) && !aft.has(i.id)).length
  setTxt($('barA'), t('doneCount', { n: nd, m: nd + open }))
  setTxt($('barB'), td.length ? t('leftTime', { t: hmin(leftM) }) : '')
  setTxt(
    q('.capS small'),
    S.drafting
      ? d.planStart
        ? hm(d.planStart)
        : tx('tap to set')
      : d.startedAt
        ? t('startedAt', { t: startText(d) })
        : d.planStart
          ? t('planStartAt', { t: hm(d.planStart) })
          : '',
  )
  const capS = q('.capS')
  if (capS.classList.contains('on') !== !!d.startedAt) capS.classList.toggle('on', !!d.startedAt)
  setTxt(
    $('planN'),
    td.length && !isViewingPast()
      ? tx(td.length === 1 ? '{n} task' : '{n} tasks', { n: td.length }) + ' · ' + hmin(leftM)
      : '',
  )
  let fin = '',
    finMs: number | undefined,
    chip = '',
    finLblTxt = '',
    guess = false,
    finSubTxt = ''
  if (isViewingPast()) {
    // a day that is over: when it really finished (the last tick), and how much got done
    const last = lastEnd(d.items)
    finLblTxt = t('finished')
    fin = last ? hm(last.t) : ''
    finMs = last?.t
    guess = !!last?.guess
    finSubTxt = all.length ? t('doneCount', { n: nd, m: all.length }) : tx('no record for this day')
  } else if (S.drafting) {
    // the plan creator: no date, just the plan's own clock
    finLblTxt = doneBy
    fin = td.length ? hm(ends.tasks) : '--:--'
    finMs = td.length ? ends.tasks : undefined
    finSubTxt = d.planStart
      ? tx('wake up {t}', { t: hm(d.planStart) })
      : tx('starts 09:00 · tap wake up to change it')
  } else if (!onToday) {
    finLblTxt =
      (viewDate() === shiftDate(LIVE_DATE, 1) ? tx('tomorrow') : shortDate(viewDate())) + ' · ' + doneBy
    fin = td.length ? hm(ends.tasks) : ''
    finMs = td.length ? ends.tasks : undefined
    finSubTxt = d.planStart
      ? t('planStartAt', { t: hm(d.planStart) })
      : td.length
        ? tx('starting 09:00')
        : tx('nothing planned yet')
  } else if (!d.startedAt) {
    finLblTxt = doneBy
    fin = td.length ? hm(ends.tasks) : ''
    finMs = td.length ? ends.tasks : undefined
    finSubTxt = d.planStart
      ? t('planStartAt', { t: hm(d.planStart) })
      : td.length
        ? t('ifStartNow')
        : t('emptyHeroHint')
  } else if (!c) {
    const last = lastEnd(d.items)
    finLblTxt = dayGoesOn(d) ? tx('logged until') : t('finished')
    finMs = Math.max(d.startedAt, last?.t ?? 0)
    fin = hm(finMs)
    guess = !!last?.guess && last.t === finMs
    finSubTxt = t('startedAt', { t: startText(d) })
  } else {
    finLblTxt = doneBy
    fin = hm(ends.tasks)
    finMs = ends.tasks
    // nothing has run yet: there is no plan to be late for
    const plan = waitsForStart(d) ? undefined : d.plannedEnd
    if (typeof plan === 'number' && isFinite(plan)) {
      const diff = Math.round((ends.end - plan) / 60000)
      if (diff >= 3) chip = '+' + tx('{n} min', { n: diff })
      if ($('chip').classList.contains('bad') !== diff > 0) $('chip').classList.toggle('bad', diff > 0)
    }
    finSubTxt =
      t('startedAt', { t: startText(d) }) +
      (typeof plan === 'number' && isFinite(plan) ? ' · ' + t('planAt', { t: hm(plan) }) : '')
  }
  if (!isViewingPast() && td.length > 0) {
    const bed = bedOf(d)
    if (bed && ends.end > bed + 60_000) {
      const overMin = Math.round((ends.end - bed) / 60000)
      chip = '+' + tx('{t} past bed', { t: hmin(overMin) })
      if (!$('chip').classList.contains('bad')) $('chip').classList.add('bad')
    }
  }
  const rcBtn = document.getElementById('restartClk')
  if (rcBtn) {
    setHid(rcBtn, !(onToday && isPlay() && !!d.startedAt))
    if (!rcBtn.onclick) rcBtn.onclick = openRestartClock
  }
  // the next task on its own, on request
  const one = onToday && !S.drafting ? (c ?? td.find(i => typeof i.at !== 'number') ?? td[0]) : undefined,
    solo = $('solo'),
    showOne = !!one && td.length > 1
  if (!showOne) S.solo = false
  setHid(solo, !showOne)
  setAttr(solo, 'aria-pressed', String(S.solo))
  if (!solo.onclick)
    solo.onclick = () => {
      S.solo = !S.solo
      renderHead()
    }
  // fixed items after the tasks, apart from them: "then Dinner 20:00"
  let then = td.length && !isViewingPast() && ends.later.length ? thenText(ends.later) : ''
  const lines = td.length && !isViewingPast() ? blockLines(d, p, parts) : ''
  if (lines) then = then ? then + ' · ' + lines : lines
  const pastState = td.length && !isViewingPast() ? goalLine(ends.tasks) : ''
  if (pastState) then = then ? pastState + ' · ' + then : pastState
  if (S.solo && one) {
    const se = soloEnd(one)
    then = tx(ends.later.length ? 'all tasks done by {t}' : 'everything done by {t}', {
      t: hmDay(ends.tasks, toldFrom(d.date || viewDate(), LIVE_DATE)),
    })
    if (ends.later.length) then += ' · ' + thenText(ends.later)
    finLblTxt = title(one) + ' · ' + tx('ends')
    fin = hm(se)
    finMs = se
    chip = ''
  }
  const baseDate = d.date || viewDate()
  const finDays = finMs != null ? dayOffset(finMs, toldFrom(baseDate, LIVE_DATE)) : 0
  if (finDays > 0) {
    const dayCue = finDays === 1 && onToday && !S.drafting ? tx('tomorrow') : '+' + finDays + 'd'
    finLblTxt += ' · ' + dayCue
    if (!chip) {
      chip = '+' + finDays + 'd'
      if ($('chip').classList.contains('bad')) $('chip').classList.remove('bad')
    }
  }
  const fuzzy = off > 0 && td.length > 0 && !S.solo
  const range = fuzzy ? rangeText(ends.tasks, off) : ''
  if (range) finSubTxt += ' · ' + range
  setTxt($('finLbl'), finLblTxt)
  // above Focus only one short line, and only when there is something to know: what done-by runs past, or what comes then
  if (onToday && isPlay() && !!c && !S.solo) {
    finSubTxt = range
    then = chip ? '' : then.split(' · ')[0]
  }
  setTxt($('finSub'), finSubTxt)
  setTxt($('finThen'), then)
  softTime([$('fin'), $('miniT')], fuzzy ? ends.tasks : guess && finMs ? finMs : 0, fuzzy ? off : 0)
  setHid($('finThen'), !then)
  const hasFin = HAS_TIME.test(fin)
  setHid($('chip'), !chip)
  if (chip) setTxt($('chip'), chip)
  renderCaps(p)
  // the sign in the tree is drawn less often than the clock runs: it always says what the big number says
  setTxt(document.querySelector('.secEnd.doneAt .seTm b'), doneByAt(p))
  const mt = $('miniT')
  const miniVal = hasFin && finDays > 0 ? fin + ' +' + finDays + 'd' : fin
  // before today has begun there is no time beside the name
  const shown = hasFin && !(onToday && !S.drafting && !d.startedAt && !isViewingPast())
  setHid(mt, !shown)
  if (!shown) {
    if (mt.dataset.v || mt.textContent) {
      mt.dataset.v = ''
      flapIn.stop(mt)
      mt.textContent = ''
    }
  } else if (mt.dataset.v !== miniVal) {
    const prevMini = mt.dataset.v || ''
    mt.dataset.v = miniVal
    flapIn.stop(mt)
    if (
      mt.textContent &&
      prevMini.length === miniVal.length &&
      $('brand').closest('.top')!.classList.contains('stuck')
    )
      flipTo(mt, miniVal)
    else
      mt.innerHTML = miniVal
        .split('')
        .map(
          (ch, i) =>
            '<span' + (i > 4 ? ' class="plusD"' : '') + ' style="--i:' + i + '">' + esc(ch) + '</span>',
        )
        .join('')
  }
  renderSectionGoals(computeSections(d.items, p.map, dur))
  const showPlaceholder = !hasFin && !isViewingPast()
  if (onToday && td.length) paintDoneBy(ends.tasks, !!off)
  const f = $('fin')
  const finLbl = $('finLbl')
  const finrow = document.getElementById('finrow')
  setHid(f, !hasFin && !showPlaceholder)
  if (f.classList.contains('finEmpty') !== showPlaceholder) f.classList.toggle('finEmpty', showPlaceholder)
  setHid(finLbl, !hasFin && !showPlaceholder)
  setHid(finrow, !hasFin && !showPlaceholder && !chip)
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
    else {
      ;(f as AnimEl)._flips?.forEach(a => a.cancel())
      setText(f, fin)
    }
    lastFin = fin
  }
}

/** A done-by time anywhere else on the page. It is painted with the big one, every second, so the two never differ. */
const spanText = (ms: number, soft: boolean) => (soft ? '~' : '') + hmDay(ms, toldFrom(viewDate(), LIVE_DATE))
export const doneBySpan = (ms: number) => '<span data-doneby>' + spanText(ms, unsureBy() > 0) + '</span>'
function paintDoneBy(ms: number, soft: boolean) {
  const at = spanText(ms, soft)
  document.querySelectorAll<HTMLElement>('[data-doneby]').forEach(e => {
    if (e.textContent !== at) e.textContent = at
  })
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
 * While a length is uncertain the done-by time is outlined and has a "~" in front, in Focus and in the header. It stands
 * still: how far off it may be is one small line in Focus, and what a tap says (unsure.ts).
 */
function softTime(els: HTMLElement[], at: number, off: number) {
  // what is over and was only guessed says so too; there is nothing to open then
  const aria = !at
    ? ''
    : off
      ? tx('about {t}, {range}', { t: hm(at), range: rangeText(at, off) })
      : tx('about {t}', { t: hm(at) })
  for (const el of els) {
    el.classList.toggle('fuzzy', !!at)
    // in Play a tap on it shows how much is done
    if (!at && el.id === 'fin' && isPlay() && !S.myDay) {
      setAttr(el, 'role', 'button')
      setAttr(el, 'tabindex', '0')
      setAttr(el, 'aria-label', tx('Done by {t}. Show how much is done', { t: lastFin }))
      setAttr(el, 'aria-expanded', String($('hero').classList.contains('told')))
      continue
    }
    el.removeAttribute('aria-expanded')
    setAttr(el, 'tabindex', at && off ? '0' : '-1')
    if (at) {
      setAttr(el, 'role', off ? 'button' : 'text')
      setAttr(el, 'aria-label', aria)
    } else {
      el.removeAttribute('role')
      el.removeAttribute('aria-label')
    }
  }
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
