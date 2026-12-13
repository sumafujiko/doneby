// The big "done by" time at the top and the top bar.
import { D, cur, dur, isPlay, isRep, left, project, todo } from '../../core/plan'
import { S } from '../../core/state'
import { hm, hmin } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { flapIn, flipTo, scan, setText, type AnimEl } from '../../fx/text'
import { t } from '../settings/lang'
import { renderCaps } from '../spine/caps'

export let lastFin = ''
export function renderHead() {
  const d = D(),
    p = project(),
    c = cur(),
    td = todo()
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
  q('.capS small').textContent = d.startedAt
    ? t('startedAt', { t: hm(d.startedAt) })
    : d.planStart
      ? t('planStartAt', { t: hm(d.planStart) })
      : t('tapWhenReady')
  q('.capS').classList.toggle('on', !!d.startedAt)
  $('planN').textContent = td.length ? td.length + ' · ' + hmin(td.reduce((a, i) => a + dur(i), 0)) : ''
  let fin,
    chip = ''
  if (!d.startedAt) {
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
