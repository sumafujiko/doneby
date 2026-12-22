// Browser tab title sync for running rep and rest timers.
import { BASE_TAB_TITLE, formatTabTitle } from '../../core/alerts'
import { LIVE_DATE, elapsed, info, isPlay, liveDay, tid } from '../../core/plan'
import { isRestOver, restRemaining } from '../../core/play'
import { S } from '../../core/state'
import { pad } from '../../core/time'

const fmtClock = (ms: number) => {
  const neg = ms < 0,
    s = Math.ceil(Math.abs(ms) / 1000)
  return (neg ? '+' : '') + pad(Math.floor(s / 60)) + ':' + pad(s % 60)
}

/** Keep `document.title` showing `"MM:SS · Task · doneby"` while a rep or rest timer runs; restore otherwise. */
export function syncTabTitle() {
  if (typeof document === 'undefined') return
  const ld = liveDay()
  const lc = ld.startedAt ? ld.items.find(i => i.status === 'todo' && !i.draft) || null : null
  let next = BASE_TAB_TITLE
  if (lc && S.timer && S.timer.date === LIVE_DATE && S.timer.id === tid(lc) && S.timer.run != null) {
    next = formatTabTitle({
      kind: 'timer',
      remMs: lc.m * 60000 - elapsed(),
      taskTitle: info(lc).t,
      fmt: fmtClock,
    })
  } else if (
    isPlay() &&
    S.rest &&
    S.rest.date === LIVE_DATE &&
    lc &&
    S.rest.itemId === lc.id &&
    !isRestOver(S.rest)
  ) {
    next = formatTabTitle({
      kind: 'rest',
      remMs: restRemaining(S.rest),
      taskTitle: info(lc).t,
      fmt: fmtClock,
    })
  }
  if (document.title !== next) document.title = next
}
