// The big "done by" time at the top and the top bar.
import { D, cur, dur, isRep, left, project, todo } from '../core/plan'
import { S } from '../core/state'
import { hm, hmin } from '../core/time'
import { $, esc } from '../core/util'
import { flapIn, flipTo, scan } from '../fx/text'
import { renderCaps } from './caps'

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
        a + (i.status === 'done' ? (isRep(i) ? i.reps : 1) * i.m : isRep(i) ? (i.repsDone || 0) * i.m : 0),
      0,
    ),
    leftM = td.reduce((a, i) => a + left(i) * i.m, 0)
  $('barI').style.width = (doneM + leftM ? Math.round((doneM / (doneM + leftM)) * 100) : 0) + '%'
  const nd = d.items.filter(i => i.status === 'done').length
  $('barA').textContent = nd + '/' + (nd + td.length) + ' done'
  $('barB').textContent = td.length ? hmin(leftM) + ' left' : ''
  document.querySelector('.capS small').textContent = d.startedAt
    ? 'started ' + hm(d.startedAt)
    : 'tap when you’re ready'
  document.querySelector('.capS').classList.toggle('on', !!d.startedAt)
  $('planN').textContent = td.length ? td.length + ' · ' + hmin(td.reduce((a, i) => a + dur(i), 0)) : ''
  let fin,
    chip = ''
  if (!d.startedAt) {
    $('finLbl').textContent = 'done by'
    fin = td.length ? hm(p.end) : '--:--'
    $('finSub').textContent = 'if you start now'
  } else if (!c) {
    const last = Math.max(d.startedAt, ...d.items.filter(i => i.doneAt).map(i => i.doneAt))
    $('finLbl').textContent = 'finished'
    fin = hm(last)
    $('finSub').textContent = 'started ' + hm(d.startedAt) + ' · plan ' + hm(d.plannedEnd)
  } else {
    $('finLbl').textContent = 'done by'
    fin = hm(p.end)
    const diff = Math.round((p.end - d.plannedEnd) / 60000)
    if (diff >= 3) chip = '+' + diff + ' min'
    $('chip').classList.toggle('bad', diff > 0)
    $('finSub').textContent = 'started ' + hm(d.startedAt) + ' · plan ' + hm(d.plannedEnd)
  }
  $('chip').hidden = !chip
  if (chip && $('chip').textContent !== chip) $('chip').textContent = chip
  {
    const ce = document.querySelector('.capE small')
    if (ce) ce.textContent = fin
  }
  renderCaps(
    d.startedAt && !c ? Math.max(d.startedAt, ...d.items.filter(i => i.doneAt).map(i => i.doneAt)) : p.end,
  )
  if ($('miniT').dataset.v !== fin) {
    const mt = $('miniT')
    mt.dataset.v = fin
    flapIn.stop(mt)
    if (mt.textContent && $('brand').closest('.top').classList.contains('stuck')) flipTo(mt, fin)
    else
      mt.innerHTML = fin
        .split('')
        .map((ch, i) => '<span style="--i:' + i + '">' + esc(ch) + '</span>')
        .join('')
  }
  const f = $('fin')
  if (fin !== lastFin) {
    const mm = x => {
        const q = /^(\d\d):(\d\d)$/.exec(x)
        return q ? +q[1] * 60 + +q[2] : null
      },
      a = mm(lastFin),
      b = mm(fin),
      mag = a != null && b != null ? Math.min(Math.abs(b - a), 1440 - Math.abs(b - a)) : 20
    if (lastFin && S.scanNext) scan(f, fin, 250, mag)
    else f.textContent = fin
    lastFin = fin
  }
}
