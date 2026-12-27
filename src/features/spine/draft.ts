// The plan creator: a dateless draft plan (kept between visits) that is put on today on request. It opens when today is
// empty, or from "+ plan without a date" in Edit mode. It never touches a real day until "apply to today"; Edit mode on
// a day that has tasks changes that day itself.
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

function sheet(
  title: string,
  hint: string,
  buttons: [string, string, string?][],
  on: Record<string, () => void>,
) {
  box.innerHTML =
    '<h4>' +
    title +
    '</h4><p class="hint">' +
    hint +
    '</p><div class="opts">' +
    buttons
      .map(
        ([id, label, cls]) =>
          '<button id="' + id + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + label + '</button>',
      )
      .join('') +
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
  // saved plans first: that is what Play is for; then the one in Edit mode; carrying on with today comes last
  plans.forEach((p, i) => {
    btns.push([
      'ppS' + i,
      (p.icon ? p.icon + ' ' : '') + p.name + '<small>saved plan · ' + p.items.length + ' tasks</small>',
      i === 0 ? 'p' : undefined,
    ])
    on['ppS' + i] = () =>
      openApply({
        date: LIVE_DATE,
        brief: {},
        items: fromTpl(p.items),
        ...(p.gap != null ? { gap: p.gap } : {}),
      } as Day)
  })
  if (draft) {
    btns.push([
      'ppDraft',
      'The plan in Edit mode<small>not saved yet · put it on today and play</small>',
      plans.length ? undefined : 'p',
    ])
    on.ppDraft = () => openApply()
  }
  if (today) {
    btns.push([
      'ppToday',
      'Keep playing today as it is<small>' + realTasks(liveDay()).length + ' tasks already on today</small>',
    ])
    on.ppToday = () => {
      closeSheet()
      exitDraft()
    }
  }
  sheet('Play a plan', 'Pick a saved plan to run today. Your Edit mode plan stays as it is.', btns, on)
}

/** Start a blank plan (asks first when there is something in the draft). */
export function openNewPlan() {
  if (!S.drafting) return enterDraft()
  const go = () => {
    clearDraft()
    S.rowCache.clear()
    S.pendingRender = true
    closeSheet()
    render()
  }
  if (!realTasks(D()).length && D().planStart === undefined) return go()
  sheet(
    'Make a new plan?',
    'Starts a blank plan in Edit mode and clears the one there now. Today and your saved plans are not changed.',
    [['npGo', 'Make a new plan', 'p']],
    {
      npGo: go,
    },
  )
}
