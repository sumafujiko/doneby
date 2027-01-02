// One short line above the tabs, when something first matters (core/tips.ts). One per visit at most, each only once,
// gone with a tap or when you go elsewhere. It waits while anything else asks or lies over the page.
import { goalMs } from '../now/alerts'
import { ASKS, TIPS, askFor, tipFor, type AskId, type TipId } from '../../core/tips'
import {
  D,
  LIVE_DATE,
  cur,
  dayGoesOn,
  elapsed,
  isPlay,
  isViewingToday,
  todo,
  doneByAt,
} from '../../core/plan'
import { S, planView } from '../../core/state'
import { listDays, saveSet } from '../../core/store'
import { esc } from '../../core/util'
import { openFeedback } from '../feedback/feedback'
import { addHome, wayHome } from '../home/home'
import { isPhone } from '../spine/dom'
import { tx } from '../settings/lang'
import { mountMascotDialogue, type MascotDialogueHandle } from './mascot'

let dock: HTMLElement | null = null,
  dialogue: MascotDialogueHandle | null = null,
  /** the tip on screen, where it belongs, and the task it is about */
  on: { id: TipId | AskId; screen: string; task?: string } | null = null,
  /** this visit has had its tip */
  had = false,
  tabs = 0,
  wait = 0

/** A new user from here on: the tips may come. */
export function tipsFromNow() {
  if (S.set.tips) return
  S.set.tips = {}
  saveSet()
}
/** Help → Show tips again. */
export function tipsAgain() {
  S.set.tips = {}
  had = false
  saveSet()
}
/** An app on the home screen is never loaded again: after a longer time away it is a new visit. */
let left = 0
document.addEventListener('visibilitychange', () => {
  if (document.hidden) left = Date.now()
  else if (left && Date.now() - left > 30 * 60_000) had = false
})
/** The page was changed with a tap. */
export const countTab = () => void tabs++

const BUSY =
  '#sheet:not([hidden]), #landing, .bub, .tpop, #snipToast, #endBar, #editBar:not([hidden]), .suOffer, .deepOn'
/** Counted once a day: this runs after every render. */
let days = { on: '', n: 0 }
const daysBefore = () => {
  if (days.on !== LIVE_DATE)
    days = {
      on: LIVE_DATE,
      n: listDays().filter(d => d.date < LIVE_DATE && d.items.some(i => i.status === 'done')).length,
    }
  return days.n
}
/** A whole day, not one thing tried out. */
const dayDone = () => {
  const items = isViewingToday() ? D().items.filter(i => !i.draft) : []
  return (
    items.filter(i => i.status === 'done').length > 1 && !items.some(i => i.status === 'todo') && !dayGoesOn()
  )
}
const pick = (): TipId | AskId | null => {
  const now = {
    screen: S.screen || 'play',
    tree: planView() === 'tree',
    open: isViewingToday() ? todo().length : 0,
    running: !!S.timer?.run,
    daysBefore: daysBefore(),
    tabs,
    dayDone: dayDone(),
    canHome: isPhone() && !!wayHome(),
  }
  return askFor(now, S.set.asked) || tipFor(now, S.set.tips)
}

/** Called after every render: takes a line away that no longer fits, and looks for the next one once it is calm. */
export function syncTips(): void {
  if (on) {
    // the time is up: the card says what to do now
    const late = on.id === 'run' && !!cur() && elapsed() >= (goalMs(cur()!) ?? Infinity)
    if (
      S.myDay ||
      on.screen !== (S.screen || 'play') ||
      (on.task && (!isPlay() || cur()?.id !== on.task || late))
    )
      closeTip()
    return
  }
  if (had || !S.set.onboarded || S.preview || S.onboardingReplay || S.myDay || wait) return
  if (pick()) wait = window.setTimeout(look, 1200)
}
function look() {
  wait = 0
  const id = pick()
  if (!id || had || on) return
  // something else is being said or done: a little later
  if (S.dragging || document.querySelector(BUSY)) wait = window.setTimeout(look, 1500)
  else show(id)
}

/** The first task is running: what comes next. */
export function tipFirst(task: string) {
  tipsFromNow()
  show('run', task)
}

function closeTip() {
  on = null
  dialogue?.dispose()
  dialogue = null
  dock?.remove()
  dock = null
  delete document.body.dataset.hint
}

const YES: Record<AskId, () => void> = { home: addHome, think: () => openFeedback() }

function show(id: TipId | AskId, task?: string) {
  closeTip()
  had = true
  on = { id, screen: S.screen || 'play', task }
  const ask = id in ASKS ? ASKS[id as AskId] : null
  // said or asked: never again, whatever the answer
  if (ask) S.set.asked = { ...S.set.asked, [id]: Date.now() }
  else S.set.tips = { ...S.set.tips, [id]: Date.now() }
  saveSet()
  dock = document.createElement('aside')
  dock.id = 'quest'
  dock.setAttribute('aria-live', 'polite')
  document.body.append(dock)
  document.body.dataset.hint = id
  dock.innerHTML =
    '<div class="q-mascot"></div><div class="q-b">' +
    (ask
      ? '<button type="button" class="q-no" aria-label="' + esc(tx('No, thanks')) + '">' + '✕' + '</button>'
      : '') +
    '<button type="button" class="q-go">' +
    esc(tx(ask ? ask.yes : 'Got it')) +
    '</button></div>'
  dialogue = mountMascotDialogue(dock.querySelector<HTMLElement>('.q-mascot')!, {
    mood: 'cheer',
    text: ask ? tx(ask.text) : tx(TIPS[id as TipId], { t: D().items.length ? doneByAt() : '' }),
    placement: 'corner',
  })
  dock.querySelector<HTMLButtonElement>('.q-go')!.onclick = () => {
    closeTip()
    if (ask) YES[id as AskId]()
  }
  const no = dock.querySelector<HTMLButtonElement>('.q-no')
  if (no) no.onclick = closeTip
}
