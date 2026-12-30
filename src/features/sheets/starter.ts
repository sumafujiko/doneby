// "When does your first activity start?", asked once after a saved plan or a group lands on an empty day.
import { clockAttrs } from '../clock'
import { D, isViewingToday, viewDate } from '../../core/plan'
import { save } from '../../core/store'
import { atDate, hm } from '../../core/time'
import { $ } from '../../core/util'
import { render } from '../render'
import { box, closeSheet, openSheet } from './sheet'
import { tx } from '../settings/lang'

/** The next quarter hour from now (today), or 09:00 (another day): the default first start. */
const defaultFirstStart = () =>
  isViewingToday() ? Math.ceil(Date.now() / 9e5) * 9e5 : atDate('09:00', viewDate())

/**
 * Ask once when the day's first activity starts (Day.planStart), e.g. right after a saved plan or a group lands on
 * an empty day. Does nothing if the day already has a first start.
 */
export function askFirstStart() {
  if (typeof D().planStart === 'number') return
  const def = defaultFirstStart()
  box.innerHTML =
    '<div class="stHead"><span class="stTag">' +
    tx('// start') +
    '</span><h4>' +
    tx('When does your first activity start?') +
    '</h4>' +
    '<p class="hint">' +
    tx('Asked once for this day. The rest follow on from each activity’s length and breaks.') +
    '</p></div>' +
    '<label class="stAt first big">' +
    tx('starts') +
    '<input class="stTime" id="fsT" ' +
    clockAttrs() +
    ' value="' +
    hm(def) +
    '" aria-label="' +
    tx('First activity start (24h)') +
    '"></label>' +
    '<div class="opts"><button class="p" id="fsGo">' +
    tx('Set start') +
    '</button><button id="fsX">' +
    tx('Later') +
    '</button></div>'
  openSheet()
  $('fsGo').onclick = () => {
    const v = ($('fsT') as HTMLInputElement).value
    D().planStart = v ? atDate(v, viewDate()) : def
    save()
    closeSheet()
    render()
  }
  $('fsX').onclick = closeSheet
}
