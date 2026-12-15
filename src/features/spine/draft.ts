// Edit mode as a plan creator: a dateless draft plan (kept between visits) that is applied to today on request.
// Today's live changes happen in Play mode; Edit mode never touches a real day until "apply to today".
import type { Day } from '../../core/types'
import { applyDraft, rebaseDay } from '../../core/draft'
import { D, LIVE_DATE, fromTpl, hasPlan, liveDay } from '../../core/plan'
import { S } from '../../core/state'
import { clearDraft, loadDraft, save } from '../../core/store'
import { hm } from '../../core/time'
import { $, uid } from '../../core/util'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { render } from '../render'

const realTasks = (d: Day) => d.items.filter(i => i.status !== 'dropped' && !i.draft)

/** Open the plan creator (loads the saved draft, or a blank one). */
export function enterDraft() {
  if (!S.draft) loadDraft()
  S.drafting = true
  S.rowCache.clear()
  render()
  window.scrollTo({ top: 0 })
}

/** Back to today's live day. */
export function exitDraft() {
  S.drafting = false
  S.viewDate = LIVE_DATE
  S.day = S.days.get(LIVE_DATE) || null
  S.rowCache.clear()
  render()
}

/** Does today have something to play? (Works while the draft is open.) */
export const todayHasPlan = () => (S.drafting ? realTasks(liveDay()).length > 0 : hasPlan())

function sheet(title: string, hint: string, buttons: [string, string, string?][], on: Record<string, () => void>) {
  box.innerHTML =
    '<h4>' +
    title +
    '</h4><p class="hint">' +
    hint +
    '</p><div class="opts">' +
    buttons.map(([id, label, cls]) => '<button id="' + id + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + label + '</button>').join('') +
    '<button id="cx">Cancel</button></div>'
  openSheet()
  for (const id in on) $(id).onclick = on[id]
  $('cx').onclick = closeSheet
}

/** Apply a plan to today (the draft by default, or a saved plan): asks how to merge with today's tasks, then
 * whether to keep the plan's times. Ends in Play mode on today. */
export function openApply(src?: Day) {
  const draft = src || D()
  if ((!src && !S.drafting) || !realTasks(draft).length) {
    sheet('Nothing to apply yet', 'Add something to the plan first.', [], {})
    return
  }
  const today = liveDay()
  const open = today.items.filter(i => i.status === 'todo' && !i.draft).length
  const startAt = rebaseDay(draft, LIVE_DATE).planStart
  const late = !today.startedAt && typeof startAt === 'number' && startAt < Date.now()
  const finish = (how: 'replace' | 'append', timing: 'keep' | 'now') => {
    const next = applyDraft(draft, today, { how, timing, now: Date.now(), newId: uid })
    S.drafting = false
    S.viewDate = LIVE_DATE
    S.day = next
    S.days.set(LIVE_DATE, next)
    S.rowCache.clear()
    save()
    S.pendingRender = true
    closeSheet()
    render()
  }
  const askTiming = (how: 'replace' | 'append') => {
    if (!late) return finish(how, 'keep')
    sheet(
      'Your plan starts at ' + hm(startAt) + '',
      'That time has already passed today. Keep the plan’s clock times, or start it now and let everything follow?',
      [
        ['apNow', 'Start now<small>first task begins at ' + hm(Date.now()) + '</small>', 'p'],
        ['apKeep', 'Keep plan times<small>starts at ' + hm(startAt) + '</small>'],
      ],
      { apNow: () => finish(how, 'now'), apKeep: () => finish(how, 'keep') },
    )
  }
  if (!open) return askTiming('replace')
  sheet(
    'Today already has ' + open + ' task' + (open > 1 ? 's' : ''),
    'Replace them with this plan, or add the plan after them? Finished tasks stay either way.',
    [
      ['apRep', 'Replace today’s tasks', 'p'],
      ['apAdd', 'Add after them'],
    ],
    { apRep: () => askTiming('replace'), apAdd: () => askTiming('append') },
  )
}

/** Play: pick what to play today. Today's own plan, the plan being edited, or a saved plan. Edit mode's draft is
 * never played live: it is applied to today first, like any saved plan. */
export function openPlayPick() {
  const plans = (S.set.plans || []).filter(p => p.items.length)
  const today = todayHasPlan(),
    draft = S.drafting && realTasks(D()).length > 0
  if (!plans.length && !draft) return today ? exitDraft() : undefined
  const btns: [string, string, string?][] = []
  const on: Record<string, () => void> = {}
  if (today) {
    btns.push(['ppToday', 'Today’s plan<small>carry on with what today already has</small>', 'p'])
    on.ppToday = () => {
      closeSheet()
      exitDraft()
    }
  }
  if (draft) {
    btns.push(['ppDraft', 'The plan you’re editing<small>apply it to today, then play</small>', today ? '' : 'p'])
    on.ppDraft = () => openApply()
  }
  plans.forEach((p, i) => {
    btns.push(['ppS' + i, (p.icon ? p.icon + ' ' : '') + p.name + '<small>saved plan · ' + p.items.length + ' tasks</small>'])
    on['ppS' + i] = () =>
      openApply({ date: LIVE_DATE, brief: {}, items: fromTpl(p.items), ...(p.gap != null ? { gap: p.gap } : {}) } as Day)
  })
  sheet('Play which plan?', 'Play runs a plan on today. Pick one; your Edit mode plan stays as it is.', btns, on)
}

/** Start a blank plan (asks first when there is something in the draft). */
export function openNewPlan() {
  const go = () => {
    clearDraft()
    S.rowCache.clear()
    S.pendingRender = true
    closeSheet()
    render()
  }
  if (!realTasks(D()).length && D().planStart === undefined) return go()
  sheet('Start a blank plan?', 'This clears the plan you are making. Today is not changed.', [['npGo', 'Clear the plan', 'p']], {
    npGo: go,
  })
}
