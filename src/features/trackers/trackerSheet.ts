// One tracker: what it is, switched on or off, its values as a file, and for weight a list from another app. Saving a
// tracker never touches what was logged; deleting its values asks first and reaches every device (core/erase.ts).
import { show } from '../../fx/fold'
import { erase } from '../../core/erase'
import { eventsNow } from '../../core/events'
import { LIVE_DATE } from '../../core/plan'
import { shareTracker } from '../../core/share'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import {
  activityOfTracker,
  addWeights,
  cleanTracker,
  entriesOf,
  isBuiltIn,
  newTrackerId,
  readWeights,
  removeTracker,
  saveTracker,
  trackerOf,
  type Imported,
} from '../../core/trackers'
import type { Tracker } from '../../core/types'
import { $, esc } from '../../core/util'
import { openCounter } from '../counters/counters'
import { openShare } from '../library/library'
import { shortDay, tx } from '../settings/lang'
import { box, chipRow, openSheet } from '../sheets/sheet'
import { showNote } from '../spine/rowfx'
import { parseLocalDate } from '../../core/time'
import { downloadText } from '../io/io'
import { trackersCsv } from '../../core/csv'
import { trackerIdOf } from '../../core/trackers'

const TYPE_WORDS = { number: 'A number', count: 'A count', yes: 'Yes or no' } as const

export function openTracker(t: Tracker | undefined, back: () => void) {
  const mine = !t || !isBuiltIn(t.id),
    x: Tracker = t ? { ...t } : { id: '', name: '', type: 'number', per: 'day', on: true },
    n = t && !t.counter ? entriesOf({ id: t.id, per: 'many' }).length : 0
  // what it is stays once something was logged: a number can't become a yes afterwards
  const fixed = n > 0
  box.innerHTML =
    '<h4>' +
    (t
      ? (t.icon ? '<span aria-hidden="true">' + esc(t.icon) + '</span> ' : '') + esc(tx(t.name))
      : esc(tx('New tracker'))) +
    '</h4>' +
    (t?.counter
      ? '<p class="hint">' +
        esc(tx('Every coffee the app counts: from Log, from a task, or on a walk. Never twice.')) +
        '</p><div class="fg opts"><button type="button" id="trCo">' +
        esc(tx('Change what counts')) +
        '</button></div>'
      : '') +
    '<form id="trF" class="lbForm">' +
    (mine
      ? '<label>' +
        esc(tx('Name')) +
        '<input class="tin" id="trN" maxlength="40" required value="' +
        esc(x.name) +
        '" placeholder="' +
        esc(tx('Mood, sleep, no sugar…')) +
        '"></label><label>' +
        esc(tx('Icon (emoji)')) +
        '<input class="tin" id="trI" maxlength="8" value="' +
        esc(x.icon || '') +
        '"></label>' +
        (fixed
          ? ''
          : '<div class="lab">' +
            esc(tx('What you write down')) +
            '</div>' +
            chipRow('trK', ['number', 'count', 'yes'], x.type, v =>
              esc(tx(TYPE_WORDS[v as Tracker['type']])),
            )) +
        '<div class="lab">' +
        esc(tx('How often')) +
        '</div>' +
        chipRow('trP', ['day', 'many'], x.per, v =>
          esc(tx(v === 'day' ? 'once a day' : 'many times a day')),
        ) +
        '<label id="trUw"' +
        (x.type === 'yes' ? ' hidden' : '') +
        '>' +
        esc(tx('Unit, if it has one')) +
        '<input class="tin" id="trU" maxlength="12" value="' +
        esc(x.unit || '') +
        '" placeholder="' +
        esc(tx('hours, steps, of 10…')) +
        '"></label>'
      : t!.id === 'weight'
        ? '<div class="lab">' +
          esc(tx('Unit')) +
          '</div>' +
          chipRow('trW', ['kg', 'lb'], x.unit || 'kg', v => esc(String(v)))
        : '') +
    '<div class="lab">' +
    esc(tx('In the quick log')) +
    '</div>' +
    chipRow('trO', ['on', 'off'], x.on ? 'on' : 'off', v => esc(tx(v === 'on' ? 'On' : 'Off'))) +
    '<div class="fg opts"><button class="p" type="submit">' +
    esc(tx('Save')) +
    '</button>' +
    (t?.id === 'weight'
      ? '<button type="button" id="trIn">' +
        esc(tx('Bring weights from another app')) +
        '<small>' +
        esc(tx('a list with a date and a weight on each line (CSV)')) +
        '</small></button><input type="file" id="trFi" accept=".csv,.txt,.tsv,text/csv,text/plain" hidden>'
      : '') +
    (n
      ? '<button type="button" id="trCsv">' +
        esc(tx('Table for Excel (CSV)')) +
        '</button><button type="button" id="trX">' +
        esc(tx('Delete everything logged')) +
        '<small>' +
        esc(tx(n === 1 ? '1 logged value' : '{n} logged values', { n })) +
        '</small></button>'
      : '') +
    (t && mine
      ? '<button type="button" id="trS">' +
        esc(tx('Share')) +
        '</button><button type="button" id="trD">' +
        esc(tx('Delete this tracker')) +
        (n ? '<small>' + esc(tx('what was logged stays in your history')) + '</small>' : '') +
        '</button>'
      : '') +
    '<button type="button" id="cx">' +
    esc(tx('Back')) +
    '</button></div></form><div id="trOut" aria-live="polite"></div>'
  openSheet()
  if (!t) $('trN').focus()
  const pick = (id: string, fn: (v: string) => void) =>
    box.querySelectorAll<HTMLElement>('#' + id + ' button').forEach((b, _, all) => {
      b.onclick = () => {
        all.forEach(o => o.setAttribute('aria-pressed', String(o === b)))
        fn(b.dataset.v!)
      }
    })
  pick('trK', v => {
    x.type = v as Tracker['type']
    show($('trUw'), v !== 'yes')
  })
  pick('trP', v => (x.per = v as Tracker['per']))
  pick('trW', v => (x.unit = v))
  pick('trO', v => (x.on = v === 'on'))
  ;($('trF') as unknown as HTMLFormElement).onsubmit = e => {
    e.preventDefault()
    if (mine) {
      x.name = $('trN').value
      x.icon = $('trI').value
      x.unit = $('trU').value
      const ok = cleanTracker({ ...x, id: x.id || newTrackerId(x.name) })
      if (!ok) return $('trN').focus()
      saveTracker(ok)
    } else saveTracker(x)
    saveSet()
    S.pendingRender = true
    back()
  }
  const on = (id: string, fn: (b: HTMLElement) => void) => {
    const b = document.getElementById(id)
    if (b) b.onclick = () => fn(b)
  }
  /** Asked again on the button itself before anything goes. */
  const twice = (id: string, fn: () => void) => {
    let sure = false
    on(id, b => {
      if (sure) return fn()
      sure = true
      b.textContent = tx('Tap again to delete')
    })
  }
  on('trS', () => openShare(shareTracker(t!), () => openTracker(t, back)))
  on(
    'trCsv',
    () =>
      void downloadText(
        'doneby-' + t!.id + '.csv',
        trackersCsv(eventsNow().filter(e => trackerIdOf(e) === t!.id)),
        'text/csv;charset=utf-8',
      ),
  )
  twice('trD', () => {
    removeTracker(t!.id)
    saveSet()
    S.pendingRender = true
    back()
  })
  twice('trX', () => {
    void erase(['act:' + activityOfTracker(t!.id)]).then(() => {
      showNote(tx('Deleted.'))
      openTracker(trackerOf(t!.id), back)
    })
  })
  on('trIn', () => $('trFi').click())
  const file = document.getElementById('trFi') as HTMLInputElement | null
  if (file) bindWeightFile(file, $('trOut'), () => openTracker(trackerOf('weight'), back))
  on('trCo', () => openCounter('coffee', () => openTracker(t, back)))
}

/** A list of weights from another app: read on this device, shown first, and only then kept. */
export function bindWeightFile(file: HTMLInputElement, out: HTMLElement, done: () => void) {
  file.onchange = async () => {
    const f = file.files?.[0]
    file.value = ''
    if (!f || f.size > 5e6) return f && showNote(tx('This file is too big.'))
    const have = new Set(entriesOf(trackerOf('weight')!).map(e => e.date))
    showImport(readWeights(await f.text(), have, LIVE_DATE))
  }
  /** What is in the file, before anything is saved. */
  function showImport(r: Imported) {
    const say = (d: string) => shortDay(parseLocalDate(d)) + ' ' + d.slice(0, 4),
      a = r.rows[0],
      z = r.rows.at(-1)
    out.innerHTML =
      '<div class="trImp">' +
      (r.rows.length
        ? '<p><b>' +
          esc(tx(r.rows.length === 1 ? '1 day to add' : '{n} days to add', { n: r.rows.length })) +
          '</b><br>' +
          esc(say(a.date) + ': ' + a.value + ' ' + r.unit) +
          (z && z !== a ? '<br>' + esc(say(z.date) + ': ' + z.value + ' ' + r.unit) : '') +
          '</p>' +
          (r.unsure
            ? '<p class="hint">' + esc(tx('The dates are read as day first, then month.')) + '</p>'
            : '') +
          chipRow('imU', ['kg', 'lb'], r.unit, v => esc(String(v)))
        : '<p class="iErr">' + esc(tx('No new weights found in this file.')) + '</p>') +
      (r.had
        ? '<p class="hint">' +
          esc(tx('{n} days have a weight already; those stay as they are.', { n: r.had })) +
          '</p>'
        : '') +
      (r.bad ? '<p class="hint">' + esc(tx('{n} lines could not be read.', { n: r.bad })) + '</p>' : '') +
      (r.rows.length
        ? '<div class="fg opts"><button type="button" class="p" id="imOk">' +
          esc(tx('Add them')) +
          '</button></div>'
        : '') +
      '</div>'
    out.scrollIntoView({ block: 'nearest' })
    out.querySelectorAll<HTMLElement>('#imU button').forEach((b, _, all) => {
      b.onclick = () => {
        all.forEach(o => o.setAttribute('aria-pressed', String(o === b)))
        r.unit = b.dataset.v as 'kg' | 'lb'
      }
    })
    const ok = out.querySelector<HTMLElement>('#imOk')
    if (ok)
      ok.onclick = () => {
        addWeights(r)
        S.pendingRender = true
        showNote(tx('{n} weights added.', { n: r.rows.length }))
        done()
      }
  }
}
