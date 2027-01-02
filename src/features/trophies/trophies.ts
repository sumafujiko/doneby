// Trophies on the profile, and the short moment when one is earned. How they are worked out is in core/trophies.ts.
import { onStorageChange, dayKey } from '../../core/backend'
import { DATE, liveDay } from '../../core/plan'
import { S } from '../../core/state'
import {
  TIERS,
  countTrophies,
  justEarned,
  standOf,
  trophies,
  type DayStand,
  type Tier,
} from '../../core/trophies'
import { esc } from '../../core/util'
import { trophySVG } from '../../fx/trophyArt'
import { infoIcon } from '../infoTip'
import { tx } from '../settings/lang'
import { onSyncChange } from '../sync/sync'
import { allDaysWithToday } from '../xp/xp'

const NAME: Record<Tier, string> = {
  bronze: 'Bronze',
  silver: 'Silver',
  gold: 'Gold',
  platinum: 'Platinum',
}
export const tierName = (t: Tier) => tx(NAME[t])

/** All trophies up to today, and how many of each. */
export const allTrophies = () => trophies(allDaysWithToday(), DATE)
export const trophyCounts = () => countTrophies(allTrophies())

/** Four icons with their numbers in one line, for a friend's card. */
export const trophyLine = (n: Record<Tier, number>) =>
  '<span class="trLine" role="img" aria-label="' +
  esc(TIERS.map(t => tierName(t) + ' ' + n[t]).join(', ')) +
  '">' +
  TIERS.map(t => '<span>' + trophySVG(t) + '<b>' + n[t] + '</b></span>').join('') +
  '</span>'

/** My totals, on the account page. */
export function trophiesHTML() {
  const n = trophyCounts()
  return (
    '<section class="trBox"><div class="lab">' +
    esc(tx('Trophies')) +
    infoIcon(
      tx(
        'A day counts when it has 3 or more tasks that aren’t optional, planned before they were done, and all are done. Days in a row: 1 to 3 bronze, 4 and 5 silver, 6 and 7 gold, and day 7 a platinum too. Then it starts again.',
      ),
    ) +
    '</div><ul class="trRow">' +
    TIERS.map(
      t =>
        '<li' +
        (n[t] ? '' : ' class="none"') +
        '>' +
        trophySVG(t) +
        '<b>' +
        n[t] +
        '</b><small>' +
        esc(tierName(t)) +
        '</small></li>',
    ).join('') +
    '</ul></section>'
  )
}

// ---- the moment ----
let had: DayStand = { counts: false, tasks: 0 }
let timer = 0
const look = () => {
  // while a day is tapped together it isn't lived yet: what was done counts when it is kept
  had = S.myDay ? { counts: false, tasks: 0 } : standOf(liveDay())
}
/**
 * Only a tap here can bring it: a day that arrives finished from another device, or was finished when the page opened,
 * is taken as known.
 */
export function initTrophies() {
  look()
  onSyncChange(look)
  addEventListener('storage', () => setTimeout(look, 0))
  onStorageChange(key => {
    if (key !== dayKey(DATE)) return
    const before = had
    look()
    clearTimeout(timer)
    // a moment later: unticked again right away, it was none
    if (justEarned(before, had)) timer = window.setTimeout(() => had.counts && moment(), 450)
  })
}
function moment() {
  const t = allTrophies().get(DATE)
  if (!t) return
  document.querySelector('.trPop')?.remove()
  const el = document.createElement('div')
  el.className = 'trPop' + (S.RM ? ' calm' : '')
  el.setAttribute('role', 'status')
  el.innerHTML =
    '<span class="trPopArt">' +
    t.tiers.map(trophySVG).join('') +
    '</span><b>' +
    esc(t.tiers.map(tierName).join(' + ')) +
    '</b><small>' +
    esc(t.place === 1 ? tx('Every must-do done') : tx('{n} days in a row', { n: t.place })) +
    '</small>'
  document.body.appendChild(el)
  setTimeout(() => el.remove(), 3200)
}
