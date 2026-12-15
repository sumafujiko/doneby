// The big "done by" time at the top and the top bar.
import {
  D,
  cur,
  dur,
  isPlay,
  isRep,
  isViewingPast,
  isViewingToday,
  left,
  project,
  todo,
  viewDate,
} from '../../core/plan'
import { computeSections, type SectionGoal } from '../../core/sections'
import { S } from '../../core/state'
import { hm, hmin, parseLocalDate } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { flapIn, flipTo, scan, setText, type AnimEl } from '../../fx/text'
import { openLanding } from '../onboarding/landing'
import { openOnboarding } from '../onboarding/onboarding'
import { t } from '../settings/lang'
import { closePopover, togglePopover } from '../sheets/popover'
import { renderCaps } from '../spine/caps'
import { goToToday } from '../spine/scale'

let lastFin = ''
let brandBound = false

/** Make the done/by logo clickable to open an anchored thinking-box menu. */
export function bindBrandMenu() {
  if (brandBound) return
  const el = document.getElementById('brand')
  if (!el) return
  brandBound = true
  el.setAttribute('role', 'button')
  el.tabIndex = 0
  el.setAttribute('aria-haspopup', 'dialog')
  el.setAttribute('aria-expanded', 'false')
  el.setAttribute('aria-label', 'done/by menu')

  const openMenu = () => {
    const body = togglePopover(el, {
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
      '<span class="bmTxt"><b>Welcome page</b><small>revisit the done/by overview</small></span>' +
      '</button>' +
      '<button type="button" class="bmItem" data-act="intro">' +
      '<span class="bmIco" aria-hidden="true">☀</span>' +
      '<span class="bmTxt"><b>Replay intro &amp; daylight setup</b><small>tour, sunrise/sunset city &amp; bedtime</small></span>' +
      '</button>' +
      '<button type="button" class="bmItem" data-act="now">' +
      '<span class="bmIco" aria-hidden="true">▸</span>' +
      '<span class="bmTxt"><b>Jump to NOW</b><small>scroll timeline to right now</small></span>' +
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

  el.addEventListener('click', openMenu)
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      openMenu()
    }
  })
}

/** Keep the top-bar date pill and `"↑ Back to today"` cue synced with `S.viewDate`. */
function renderDatePill() {
  const dateEl = document.getElementById('date')
  if (!dateEl) return
  const onToday = isViewingToday(),
    vd = viewDate(),
    short = parseLocalDate(vd).toLocaleDateString('en-IE', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }),
    past = isViewingPast(),
    lbl = S.drafting ? 'Plan · no date' : onToday ? short : past ? 'Past · ' + short : 'Tomorrow · ' + short
  if (dateEl.textContent !== lbl) dateEl.textContent = lbl
  dateEl.classList.toggle('future', !onToday)
  dateEl.classList.toggle('past', past)
  dateEl.title = onToday
    ? 'Open calendar & day history'
    : past
      ? 'Viewing a past day (view only; fix it in the list) · click to open the calendar'
      : 'Viewing tomorrow · click to open calendar & day history'
  let back = document.getElementById('backTodayTop') as HTMLButtonElement | null
  if (!back) {
    back = document.createElement('button')
    back.type = 'button'
    back.id = 'backTodayTop'
    back.className = 'dayBackBtn'
    back.textContent = '↑ Back to today'
    back.onclick = goToToday
    dateEl.after(back)
  }
  back.hidden = onToday || S.drafting
}

export function renderHead() {
  bindBrandMenu()
  renderDatePill()
  const d = D(),
    p = project(),
    c = cur(),
    td = todo(),
    onToday = isViewingToday()
  const brief = d.brief && d.brief.note
  $('brief').hidden = !brief
  $('brief').textContent = brief || ''
  const all = d.items.filter(i => i.status !== 'dropped')
  const doneM = all.reduce(
      (a, i) =>
        a + (i.status === 'done' ? (isRep(i) ? i.reps! : 1) * i.m : isRep(i) ? (i.repsDone || 0) * i.m : 0),
      0,
    ),
    leftM = td.reduce((a, i) => a + left(i) * i.m, 0)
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
      : 'tap to set'
    : d.startedAt
    ? t('startedAt', { t: hm(d.startedAt) })
    : d.planStart
      ? t('planStartAt', { t: hm(d.planStart) })
      : t('tapWhenReady')
  q('.capS').classList.toggle('on', !!d.startedAt)
  $('planN').textContent = td.length ? td.length + ' · ' + hmin(td.reduce((a, i) => a + dur(i), 0)) : ''
  let fin,
    chip = ''
  if (isViewingPast()) {
    // a day that is over: when it really finished (the last tick), and how much got done
    const dn = d.items.filter(i => i.status === 'done' && i.doneAt)
    const last = dn.reduce((a, i) => Math.max(a, i.doneAt!), 0)
    $('finLbl').textContent = 'finished'
    fin = last ? hm(last) : '--:--'
    $('finSub').textContent = all.length ? nd + ' of ' + all.length + ' done' : 'no record for this day'
  } else if (S.drafting) {
    // the plan creator: no date, just the plan's own clock
    $('finLbl').textContent = 'plan · ' + t('doneBy')
    fin = td.length ? hm(p.end) : '--:--'
    $('finSub').textContent = d.planStart ? 'wake-up ' + hm(d.planStart) : 'starts 09:00 · tap wake up to set it'
  } else if (!onToday) {
    $('finLbl').textContent = 'tomorrow · ' + t('doneBy')
    fin = td.length ? hm(p.end) : '--:--'
    $('finSub').textContent = d.planStart
      ? t('planStartAt', { t: hm(d.planStart) })
      : td.length
        ? 'starting 09:00 · planning tomorrow'
        : 'empty plan for tomorrow'
  } else if (!d.startedAt) {
    $('finLbl').textContent = t('doneBy')
    fin = td.length ? hm(p.end) : '--:--'
    $('finSub').textContent = d.planStart ? t('planStartAt', { t: hm(d.planStart) }) : t('ifStartNow')
  } else if (!c) {
    const last = Math.max(d.startedAt, ...d.items.filter(i => i.doneAt).map(i => i.doneAt!))
    $('finLbl').textContent = t('finished')
    fin = hm(last)
    $('finSub').textContent =
      t('startedAt', { t: hm(d.startedAt) }) + ' · ' + t('planAt', { t: hm(d.plannedEnd) })
  } else {
    $('finLbl').textContent = t('doneBy')
    fin = hm(p.end)
    const diff = Math.round((p.end - d.plannedEnd!) / 60000)
    if (diff >= 3) chip = '+' + diff + ' min'
    $('chip').classList.toggle('bad', diff > 0)
    $('finSub').textContent =
      t('startedAt', { t: hm(d.startedAt) }) + ' · ' + t('planAt', { t: hm(d.plannedEnd) })
  }
  $('chip').hidden = !chip
  if (chip && $('chip').textContent !== chip) $('chip').textContent = chip
  {
    const ce = q('.capE small')
    if (ce) ce.textContent = fin
  }
  renderCaps(
    d.startedAt && !c ? Math.max(d.startedAt, ...d.items.filter(i => i.doneAt).map(i => i.doneAt!)) : p.end,
  )
  if ($('miniT').dataset.v !== fin) {
    const mt = $('miniT')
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
  const f = $('fin')
  if (fin !== lastFin) {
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
    box.setAttribute('aria-label', 'Section finish times')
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
      const time = s.doneByMs != null ? hm(s.doneByMs) : '--:--'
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
        '<span class="sgSep" aria-hidden="true">&#183;</span>' +
        '<span class="sgTm">' +
        esc(t('doneBy')) +
        ' <b>' +
        esc(time) +
        '</b></span></button>'
      )
    })
    .join('')
}
