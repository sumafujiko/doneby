// The plan creator: a dateless draft plan (kept between visits) that is put on today on request. It opens
// from "+ plan without a date" in Edit mode. It never touches a real day until "apply to today"; Edit mode on
// a day changes that day itself.
import { startsNow } from '../../core/today'
import { sayPassed } from '../now/passed'
import type { Day } from '../../core/types'
import { applyDraft, rebaseDay } from '../../core/draft'
import { D, LIVE_DATE, editCopy, editOwnsToday, fromTpl, hasPlan, liveDay, putDay } from '../../core/plan'
import { S } from '../../core/state'
import { clearDraft, loadDraft, save } from '../../core/store'
import { hm } from '../../core/time'
import { $, esc, uid } from '../../core/util'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { render } from '../render'
import { tx } from '../settings/lang'

const realTasks = (d: Day) => d.items.filter(i => i.status !== 'dropped' && !i.draft)

/** Open the plan creator (loads the saved draft, or a blank one). */
export function enterDraft() {
  if (!S.draft) loadDraft()
  S.drafting = true
  S.rowCache.clear()
  render()
  window.scrollTo({ top: 0 })
}

function exitDay() {
  S.drafting = false
  S.viewDate = LIVE_DATE
  S.day = S.days.get(LIVE_DATE) || null
}
/** Back to today's live day. */
export function exitDraft() {
  exitDay()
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
    '</p><div class="fg opts">' +
    buttons
      .map(
        ([id, label, cls]) =>
          '<button id="' + id + '"' + (cls ? ' class="' + cls + '"' : '') + '>' + label + '</button>',
      )
      .join('') +
    '<button id="cx">' +
    tx('Cancel') +
    '</button></div>'
  openSheet()
  for (const id in on) $(id).onclick = on[id]
  $('cx').onclick = closeSheet
}

/** Apply a plan to today (the draft by default, or a saved plan): asks how to merge with today's tasks. What
 * the plan had at a time that has gone by comes now (core/ahead.ts). From Edit it goes into the copy of today, from Play (`play`) on today itself. */
export function openApply(src?: Day, play = false) {
  const draft = src || D()
  if ((!src && !S.drafting) || !realTasks(draft).length) {
    sheet(tx('This plan is empty'), tx('Add a task to it first.'), [], {})
    return
  }
  const today = play || !editOwnsToday() ? liveDay() : editCopy()
  const open = today.items.filter(i => i.status === 'todo' && !i.draft).length
  const finish = (how: 'replace' | 'append') => {
    const next = applyDraft(draft, today, { how, timing: 'keep', now: Date.now(), newId: uid }),
      had = new Set(today.items.map(i => i.id)),
      passed = startsNow(next, new Set(next.items.filter(i => !had.has(i.id)).map(i => i.id)))
    exitDay()
    if (play) S.screen = 'play'
    putDay(next)
    S.rowCache.clear()
    save()
    S.pendingRender = true
    closeSheet()
    render()
    sayPassed(passed)
  }
  if (!open) return finish('replace')
  sheet(
    tx(open === 1 ? 'Today already has 1 task' : 'Today already has {n} tasks', { n: open }),
    tx('Replace them with this plan, or add the plan after them? Finished tasks stay either way.'),
    [
      ['apRep', tx('Replace today’s tasks'), 'p'],
      ['apAdd', tx('Add after them')],
    ],
    { apRep: () => finish('replace'), apAdd: () => finish('append') },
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
      (p.icon ? esc(p.icon) + ' ' : '') +
        esc(p.name) +
        '<small>' +
        tx('saved plan') +
        ' · ' +
        tx(p.items.length === 1 ? '{n} task' : '{n} tasks', { n: p.items.length }) +
        '</small>',
      i === 0 ? 'p' : undefined,
    ])
    on['ppS' + i] = () =>
      openApply(
        {
          date: LIVE_DATE,
          brief: {},
          items: fromTpl(p.items, LIVE_DATE),
          ...(p.gap != null ? { gap: p.gap } : {}),
          ...(p.blocks ? { blocks: p.blocks } : {}),
        } as Day,
        true,
      )
  })
  if (draft) {
    btns.push([
      'ppDraft',
      tx('The plan you are editing') +
        '<small>' +
        tx('not saved yet · put it on today and play') +
        '</small>',
      plans.length ? undefined : 'p',
    ])
    on.ppDraft = () => openApply(undefined, true)
  }
  if (today) {
    btns.push([
      'ppToday',
      tx('Play today as it is') +
        '<small>' +
        tx(realTasks(liveDay()).length === 1 ? '{n} task' : '{n} tasks', { n: realTasks(liveDay()).length }) +
        '</small>',
    ])
    on.ppToday = () => {
      closeSheet()
      exitDraft()
    }
  }
  sheet(tx('Play a plan'), tx('Pick a plan to use today. The plan you are editing stays as it is.'), btns, on)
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
    tx('Make a new plan?'),
    tx('This clears the plan you are editing. Today and your saved plans do not change.'),
    [['npGo', tx('Make a new plan'), 'p']],
    {
      npGo: go,
    },
  )
}
