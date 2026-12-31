// The ⋯ menu beside the date in Edit: how the tree looks, and everything else that can be done with the plan. The
// screen itself only keeps the Tree | List switch, the date and + add.
import { D, hasPlan, isPlay, isViewingPast, isViewingToday, todo, viewDate } from '../../core/plan'
import { S, isListTab } from '../../core/state'
import { $, esc } from '../../core/util'
import { canChange, handover } from '../io/io'
import { openChange } from '../edit/change'
import { openTalk } from '../io/talk'
import { t, tx } from '../settings/lang'
import { openReset } from '../settings/settings'
import { openRestartClock } from '../sheets/sheet'
import { renderHead } from './head'
import { ADD_EARLIER, openAdd } from '../sheets/add'
import { closePopover, togglePopover } from '../sheets/popover'
import { openState } from '../states/states'
import { bindSideSw, isPhone } from '../spine/dom'
import { bindZoomSw } from '../spine/zoom'

let planMoreBound = false

/** Clean leading symbol characters ("↓ ", "▶ ", "+ ", "↺ ") from a button label for menu rows. */
const stripMark = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, '').trim()

export function bindPlanMoreMenu() {
  const btn = document.getElementById('planMoreBtn') as HTMLButtonElement | null
  if (!btn) return
  const play = isPlay()
  const has = hasPlan() || (isViewingToday() && !!D().startedAt)
  // called every second: only touch the page when something changed
  const hide = (el: HTMLElement, h: boolean) => {
    if (el.hidden !== h) el.hidden = h
  }
  hide(btn, play || (S.drafting && !has))
  // the other way to change the plan, always in sight
  const ai = document.getElementById('aiEdit')
  if (ai) {
    const past = isViewingPast()
    hide(ai, play || !D().items.some(i => !i.draft && i.status !== 'dropped'))
    // a day that is over is put right by hand
    const label = past
      ? tx('Change this day')
      : tx(handover() === 'change' ? 'Change with AI' : 'Plan the rest with AI')
    if (ai.getAttribute('aria-label') !== label) {
      ai.setAttribute('aria-label', label)
      ai.innerHTML = past
        ? esc(label)
        : '✦ <span class="aiS">AI</span><span class="aiL">' + esc(label) + '</span>'
      ai.onclick = () => (past ? openChange({ target: viewDate() }) : openTalk())
    }
  }
  if (planMoreBound) return
  planMoreBound = true

  btn.onclick = () => {
    const onToday = isViewingToday()
    const past = isViewingPast()
    const td = todo()
    const hasNow = hasPlan() || (onToday && !!D().startedAt)
    const actions: { id: string; ico: string; label: string; run: () => void }[] = []

    if (onToday && !S.drafting && !isPlay() && td.length > 0) {
      actions.push({
        id: 'fromNow',
        ico: '↓',
        label: stripMark($('fromNow').textContent || tx('start from now')),
        run: () => $('fromNow').click(),
      })
    }
    if (onToday && !S.drafting && td.length > 1) {
      actions.push({
        id: 'solo',
        ico: S.solo ? '✓' : '1',
        label: tx('just this one') + (S.solo ? ' · ' + tx('On') : ''),
        run: () => {
          S.solo = !S.solo
          renderHead()
        },
      })
    }
    if (onToday && isPlay() && !!D().startedAt) {
      actions.push({
        id: 'restartClk',
        ico: '↺',
        label: tx('Restart clock'),
        run: () => openRestartClock(),
      })
    }
    if (!isPlay() && !past && canChange()) {
      actions.push({ id: 'aiT', ico: '✦', label: tx('Change with AI'), run: () => openTalk() })
    }
    if (!isPlay() && !past && hasNow) {
      actions.push({
        id: 'pvBtn',
        ico: '▶',
        label: stripMark($('pvBtn').textContent || tx('preview')),
        run: () => $('pvBtn').click(),
      })
    }
    if (!isPlay() && onToday && !S.drafting) {
      actions.push({
        id: 'preWakeAdd',
        ico: '+',
        label: stripMark($('preWakeAdd').textContent || t('addEarlier')),
        run: () => openAdd(ADD_EARLIER, btn),
      })
    }
    if (!S.drafting)
      actions.push({
        id: 'state',
        ico: '◌',
        label: tx('Note how the day is'),
        run: () => openState(),
      })
    if (!(S.drafting && !hasNow)) {
      actions.push({
        id: 'newT',
        ico: '+',
        label: stripMark($('newT').textContent || tx('plan without a date')),
        run: () => $('newT').click(),
      })
    }
    if (hasNow) {
      actions.push({
        id: 'expT',
        ico: '↓',
        label: stripMark($('expT').textContent || tx('export day')),
        run: () => $('expT').click(),
      })
    }
    if (!past && !S.drafting && hasNow) {
      actions.push({
        id: 'rstT',
        ico: '↺',
        label: stripMark($('rstT').textContent || t('resetToday')),
        run: () => openReset(btn),
      })
    }
    const body = togglePopover(btn, {
      id: 'plan-more-menu',
      label: tx('More'),
      width: 300,
      className: 'brandMenu planMoreMenu',
    })
    if (!body) return
    const press = (v: string, attr: string, label: string) =>
      '<button type="button" ' + attr + '="' + v + '" aria-pressed="false">' + esc(label) + '</button>'
    body.innerHTML =
      (isListTab()
        ? ''
        : '<div class="lab">' +
          esc(tx('How the tree looks')) +
          '</div>' +
          (isPhone()
            ? '<div class="chips" id="sideSw" role="group">' +
              press('tree', 'data-v', tx('Two sides')) +
              press('compact', 'data-v', tx('One side')) +
              '</div>'
            : '') +
          '<div class="chips"><button type="button" id="freeSw" aria-pressed="false">' +
          esc(tx('Show free time')) +
          '</button></div>') +
      '<div class="bmList">' +
      actions
        .map(
          a =>
            '<button type="button" class="bmItem" data-act="' +
            esc(a.id) +
            '"><span class="bmIco" aria-hidden="true">' +
            esc(a.ico) +
            '</span><span class="bmTxt"><b>' +
            esc(a.label) +
            '</b></span></button>',
        )
        .join('') +
      '</div>'
    bindZoomSw()
    bindSideSw()
    body.querySelectorAll<HTMLButtonElement>('.bmItem').forEach(itemBtn => {
      itemBtn.onclick = () => {
        const hit = actions.find(a => a.id === itemBtn.dataset.act)
        closePopover(false)
        hit?.run()
      }
    })
  }
}
