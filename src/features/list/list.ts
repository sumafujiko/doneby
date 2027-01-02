// The List screen: the plan as large rows. Each row has one main action (tick it off); a tap on the rest opens
// everything else in a bottom sheet (editor.ts), and holding a row moves it.
import { show } from '../../fx/fold'
import { feel } from '../../fx/feel'
import { freshness } from '../../core/fresh'
import { startGuess, wokeGuess } from '../../core/honest'
import { bindOpen, openHTML } from '../appOpen'
import { bindInside, insideHTML } from '../spine/insideRows'
import { canGoIn, putInto } from '../../core/bundle'
import { saidUndo } from '../details/details'
import { dropWords, insideWords, restOn } from '../details/dropInto'
import { partName } from '../partOfDay'
import { topLevel } from '../../core/inside'
import { clockAttrs } from '../clock'
import { valueText } from '../../core/modules'
import { leafRarity } from '../themes/rarity'
import type { Item } from '../../core/types'
import {
  D,
  LIVE_DATE,
  editing,
  bedOf,
  clockAtForDay,
  cur,
  dayFree,
  finish,
  freeUntil,
  gap,
  isLeisure,
  isOpenTask,
  isPlay,
  isRep,
  isViewingPast,
  isViewingToday,
  pinIssues,
  project,
  restDef,
  title,
  unsureBy,
  dayGoesOn,
  rough,
} from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { lenText } from '../timing'
import { hm, hmDay, hmin, parseClock, toldFrom } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { checksDone, hasChecks } from '../../core/checklist'
import { isFreeTime } from '../../core/freetime'
import { repsDoneOf } from '../../core/reps'
import { countOf, isOpenCounter, typeOf } from '../../core/taskType'
import { effectiveBreakMinutes } from '../../core/breaks'
import { summaryOf } from '../now/summary'
import { showPlayDoneUndo, snapshotForUndo } from '../now/undoDone'
import { openGap, openLeaf } from '../sheets/sheet'
import { canReopen, markDone, repDone, takeOff, undo } from '../spine/actions'
import { lowEdge, suppressNextClick } from '../spine/dom'
import { openFree } from '../spine/freeTime'
import { showNote, showUndoToast } from '../spine/rowfx'
import { render } from '../render'
import { openListEditor, syncListEditor } from './editor'
import { breakText } from '../spine/row'
import { breakNow, breakRow, tickBreak } from '../now/breakNow'
import { commit } from '../spine/tree'
import { thenText } from '../head/head'
import { emptySlot, fillEmpty } from '../spine/tree'
import { issueText } from '../spine/fromNow'
import { t, tx } from '../settings/lang'
import { emptyHTML } from '../../fx/empty'
import { keepPlaces } from '../../fx/move'

let plHTML = '',
  dragging = false,
  playDoneOpen = false
/** Which row in Edit List currently has an inline touch tray open ('len' or 'time'). */
let inlineTray: { id: string; kind: 'len' | 'time' } | null = null
const QUICK_LENS = [10, 15, 25, 30, 45, 60]
/** a counter's or checklist's progress and the task's details, in short: "0/20 cards · Example Book" */
const extras = (it: Item) =>
  [
    typeOf(it) === 'counter' ? countOf(it) + '/' + it.goal + (it.unit ? ' ' + tx(it.unit) : '') : '',
    hasChecks(it) ? checksDone(it) + '/' + it.checks!.length : '',
    valueText(it),
  ]
    .filter(Boolean)
    .join(' · ')

/** Tick a row: the next set, or the whole task. A finished one opens again (only the last, as everywhere). */
export function tick(it: Item, li: HTMLElement) {
  if (it.status !== 'done') {
    const snap = snapshotForUndo(it)
    if (isRep(it)) repDone(it)
    else markDone(it)
    return showPlayDoneUndo(it, snap, true)
  }
  if (canReopen(it)) return undo(it)
  showNote(tx('Only the task you finished last can be undone here. Any other one: in Edit.'))
  if (!S.RM)
    li.animate([{ translate: '0' }, { translate: '-6px' }, { translate: '5px' }, { translate: '0' }], {
      duration: 300,
    })
}

export function renderPlist() {
  const pl = $('plist')
  if (pl.hidden) {
    if (plHTML) $('plo').innerHTML = ''
    plHTML = ''
    return
  }
  if (dragging) return
  // never redraw under the user's typing
  if (document.activeElement?.matches('#plo input')) return
  const pastDay = isViewingPast(),
    today = isViewingToday() && !S.drafting && !editing(),
    playList = isPlay() && today,
    editTouch = !isPlay() && !pastDay,
    d = D(),
    p = project(),
    c = cur(),
    vis = topLevel(d.items).filter(i => i.status !== 'dropped'),
    lbl = S.set.listLabel || 'both',
    dayGap = gap(),
    warn = pinIssues(p),
    free = pastDay ? [] : dayFree().windows,
    fin = finish(p),
    resting = breakNow()?.itemId
  if (inlineTray && !vis.some(i => i.id === inlineTray!.id && i.status !== 'done')) inlineTray = null
  paintLabelBtn(lbl)
  const row = (it: Item, ix: number, seq: readonly Item[] = vis, isNext = false, rest = false) => {
    const dn = it.status === 'done',
      isNow = today && !rest && !!d.startedAt && c?.id === it.id && resting !== it.id && !freeUntil(it),
      isFree = !dn && isFreeTime(it),
      name = title(it),
      at = dn ? it.doneAt : (it.at ?? p.map[it.id]),
      soft = !dn && !it.at && it.around ? rough() : '',
      prev = seq[ix - 1],
      b =
        !playList && it.block && it.block !== prev?.block
          ? d.blocks?.find(x => x.name === it.block)
          : undefined
    const part = b
      ? '<li class="lsPart" data-b="' +
        esc(b.name) +
        '"><b>' +
        esc(b.name) +
        '</b>' +
        (b.role === 'free'
          ? '<span>' + tx('never late') + '</span>'
          : pastDay
            ? b.by
              ? '<span>' + tx('done by') + ' ' + esc(b.by) + '</span>'
              : ''
            : '<label>' +
              tx('done by') +
              ' <input class="plBy" ' +
              clockAttrs() +
              ' value="' +
              esc(b.by || '') +
              '"></label>') +
        '</li>'
      : ''
    // free time before this one, or its break, as a quiet line of its own (omitted in Play's tick-off list)
    const fr = playList || dn ? undefined : free.find(w => Math.abs(w.t1 - p.map[it.id]) < 60_000),
      brk = !playList && !dn && ix > 0 && prev.status !== 'done' && effectiveBreakMinutes(it, dayGap) > 0
    const between =
      resting === it.id
        ? '<li class="lsBreak">' + breakRow() + '</li>'
        : fr
          ? '<li class="lsGap free">' +
            esc(tx('free time')) +
            ' <b>' +
            hmin(Math.round((fr.t1 - fr.t0) / 60_000)) +
            '</b> · ' +
            hm(fr.t0) +
            '–' +
            hm(fr.t1) +
            '</li>'
          : brk
            ? '<li class="lsGap"><button type="button" data-gap="' +
              esc(it.id) +
              '"' +
              (pastDay ? ' disabled' : '') +
              ' aria-label="' +
              esc(tx('Break') + ': ' + breakText(it, dayGap)) +
              '">' +
              esc(breakText(it, dayGap)) +
              '</button></li>'
            : ''
    // Edit: one tap takes a task off the day, a finished one too (with Undo)
    const cut = editTouch
      ? '<button type="button" class="lsX" aria-label="' + esc(tx('Remove {name}', { name })) + '">✕</button>'
      : ''
    const box = isRep(it) && !dn ? '<span>' + repsDoneOf(it) + '/' + it.reps + '</span>' : dn ? PX_CHECK : ''
    if (editTouch && !dn && !isFree) {
      const trayOpen = inlineTray && inlineTray.id === it.id ? inlineTray.kind : null
      const fixedClock = typeof it.at === 'number' ? hm(it.at) : ''
      const trayHTML =
        trayOpen === 'len'
          ? '<div class="lsTray" data-tray="' +
            esc(it.id) +
            '"><div class="lsTrayRow fg">' +
            '<button type="button" data-step="-5">−5</button>' +
            QUICK_LENS.map(
              m =>
                '<button type="button" data-setm="' +
                m +
                '" aria-pressed="' +
                (it.m === m) +
                '">' +
                m +
                'm</button>',
            ).join('') +
            '<button type="button" data-step="5">+5</button>' +
            '</div></div>'
          : trayOpen === 'time'
            ? '<div class="lsTray" data-tray="' +
              esc(it.id) +
              '"><div class="lsTrayRow fg">' +
              '<button type="button" data-tmode="auto" aria-pressed="' +
              (typeof it.at !== 'number') +
              '">' +
              esc(tx('follows on')) +
              '</button>' +
              '<input type="time" class="lsTrayTime" value="' +
              esc(fixedClock || (at ? hm(at) : '09:00')) +
              '" aria-label="' +
              esc(tx('Start time for {name}', { name })) +
              '">' +
              '</div></div>'
            : ''
      return (
        part +
        between +
        '<li data-id="' +
        esc(it.id) +
        '" data-tier="' +
        leafRarity(it) +
        '" class="ls lsEdit' +
        (typeof it.at === 'number' ? ' fx' : '') +
        (trayOpen ? ' trayOn' : '') +
        '">' +
        '<span class="lsGrip" aria-hidden="true">⋮⋮</span>' +
        '<button type="button" class="lsNameTap" aria-label="' +
        esc(tx('Edit {name}', { name })) +
        '">' +
        (lbl === 'name' ? '' : '<span class="lsI" aria-hidden="true">' + esc(it.ic || '•') + '</span>') +
        '<span class="lsN"><b' +
        (lbl === 'icon' ? ' class="sr"' : '') +
        '>' +
        esc(name) +
        '</b>' +
        (extras(it) ? '<small>' + esc(extras(it)) + '</small>' : '') +
        (warn[it.id] ? '<em>' + esc(issueText(warn[it.id])) + '</em>' : '') +
        '</span></button>' +
        '<div class="fg lsPills">' +
        '<button type="button" class="lsPill lsLenTap" data-tray-btn="len" aria-expanded="' +
        (trayOpen === 'len') +
        '" aria-label="' +
        esc(tx('Length for {name}', { name })) +
        '">' +
        esc(lenText(it)) +
        '</button>' +
        '<button type="button" class="lsPill lsTimeTap' +
        (typeof it.at === 'number' ? ' pinned' : '') +
        '" data-tray-btn="time" aria-expanded="' +
        (trayOpen === 'time') +
        '" aria-label="' +
        esc(tx('Start time for {name}', { name })) +
        '"><time>' +
        (at ? soft + hm(at) : '––:––') +
        '</time></button>' +
        '</div>' +
        cut +
        trayHTML +
        insideHTML(it) +
        '</li>'
      )
    }
    return (
      part +
      between +
      '<li data-id="' +
      esc(it.id) +
      '" data-tier="' +
      leafRarity(it) +
      '" class="ls' +
      (dn ? ' dn' : '') +
      (isNow ? ' cur' : '') +
      (isNext ? ' lsNext' : '') +
      (cut ? ' lsCut' : '') +
      (rest ? ' lsRest' : '') +
      (!dn && typeof it.at === 'number' ? ' fx' : '') +
      '">' +
      ((today || (editTouch && dn)) && !isFree
        ? '<button type="button" class="lsK" aria-pressed="' +
          dn +
          '" aria-label="' +
          esc(tx(dn ? 'Undo {name}' : 'Mark {name} done', { name })) +
          '">' +
          box +
          '</button>'
        : '<span class="lsK" aria-hidden="true">' + box + '</span>') +
      '<button type="button" class="lsB">' +
      (lbl === 'name' ? '' : '<span class="lsI" aria-hidden="true">' + esc(it.ic || '•') + '</span>') +
      '<span class="lsN">' +
      (isNext ? '<span class="lsNextTag">' + esc(isNow ? tx('now') : tx('next')) + '</span>' : '') +
      '<b' +
      (lbl === 'icon' ? ' class="sr"' : '') +
      '>' +
      esc(name) +
      '</b><small><span class="lsL">' +
      esc(lenText(it)) +
      '</span>' +
      (extras(it) ? '<span>' + esc(extras(it)) + '</span>' : '') +
      '</small>' +
      (warn[it.id] ? '<em>' + esc(issueText(warn[it.id])) + '</em>' : '') +
      '</span><time>' +
      (isNow && !isNext
        ? esc(tx('now'))
        : dn && it.doneAbout
          ? esc(partName(it.doneAbout))
          : at
            ? soft + hm(at)
            : '') +
      '</time></button>' +
      cut +
      (playList && today && !dn && !isFree ? openHTML(it) : '') +
      insideHTML(it) +
      '</li>'
    )
  }
  let h = '',
    quiet = false
  if (playList) {
    const openItems = vis.filter(i => i.status !== 'done'),
      doneItems = vis.filter(i => i.status === 'done'),
      // free time and its films and games are no must-do: with only those left, the day is done
      openReal = openItems.filter(i => !isLeisure(i) && !isOpenCounter(i)),
      openCounters = openItems.filter(isOpenCounter),
      allDone = doneItems.length > 0 && openReal.length === 0 && !dayGoesOn(d),
      leftOver = openItems.filter(i => !isOpenCounter(i) && !isFreeTime(i))
    quiet = allDone
    if (!doneItems.length) playDoneOpen = false
    const nextIt = !allDone ? (c && c.status !== 'done' && !isFreeTime(c) ? c : openReal[0]) : undefined
    const playOpen = nextIt ? [nextIt, ...openItems.filter(i => i.id !== nextIt.id)] : openItems
    const finishedCard = allDone
      ? (() => {
          const sum = summaryOf(d)
          const countLine = tx(
            sum.doneCount === 1 ? 'Your planned task is finished' : 'All {n} planned tasks finished',
            { n: sum.doneCount },
          )
          const deltaLine =
            sum.deltaMin != null && sum.statusLabel ? ' · ' + tx(sum.statusLabel, { t: sum.span }) : ''
          return (
            '<li class="lsAllDone" role="status">' +
            '<div class="lsDoneBadge"><span class="lsDoneIc" aria-hidden="true">' +
            PX_CHECK +
            '</span>' +
            esc(tx(sum.badge)) +
            '</div>' +
            '<h3 class="lsDoneH">' +
            esc(t('doneForToday')) +
            '</h3>' +
            '<div class="lsDoneTime">' +
            esc((sum.finishGuess ? '~' : '') + hm(sum.finishMs)) +
            '</div>' +
            '<p class="lsDoneSub">' +
            esc(countLine) +
            ' · ' +
            esc(sum.durationLabel) +
            esc(deltaLine) +
            '</p>' +
            '</li>'
          )
        })()
      : ''
    const openHTML = allDone
      ? openCounters.map((it, ix) => row(it, ix, openCounters, false)).join('') +
        (leftOver.length ? '<li class="lsRestH">' + esc(tx('Only if you feel like it')) + '</li>' : '') +
        leftOver.map((it, ix) => row(it, ix, leftOver, false, true)).join('')
      : playOpen.map((it, ix) => row(it, ix, playOpen, it.id === nextIt?.id)).join('')
    const doneFold = doneItems.length
      ? '<li class="lsDoneFold' +
        (playDoneOpen ? ' open' : '') +
        '"><button type="button" class="lsDoneToggle" id="plDoneFold" aria-expanded="' +
        playDoneOpen +
        '"><span class="lsDoneChk" aria-hidden="true">' +
        PX_CHECK +
        '</span><b>' +
        esc(tx('Done')) +
        '</b><span class="lsDoneCnt">' +
        doneItems.length +
        '</span><span class="lsDoneChev" aria-hidden="true">' +
        (playDoneOpen ? '▾' : '▸') +
        '</span></button></li>' +
        (playDoneOpen ? doneItems.map((it, ix) => row(it, ix, doneItems, false)).join('') : '')
      : ''
    h =
      finishedCard + openHTML + doneFold ||
      '<li class="lsNone">' + emptyHTML('tree', tx('Nothing planned')) + '</li>'
  } else {
    h =
      vis.map((it, ix) => row(it, ix, vis, false)).join('') ||
      (editTouch && emptySlot()) ||
      '<li class="lsNone">' + emptyHTML('tree', tx('Nothing planned')) + '</li>'
  }
  const endTxt = ($('capEt').textContent || '').trim()
  const hasEnd = /^\d{2}:\d{2}(?:\s*\(\+\d+d\))?$/.test(endTxt)
  const ft =
    (d.wokeAt
      ? '<span>' + tx('woke') + ' <b>' + (wokeGuess(d) ? rough() : '') + hm(d.wokeAt) + '</b></span>'
      : '') +
    (d.startedAt
      ? '<span>' + tx('start') + ' <b>' + (startGuess(d) ? rough() : '') + hm(d.startedAt) + '</b></span>'
      : '') +
    (hasEnd && fin.later.length
      ? '<span>' +
        tx('tasks done by') +
        ' <b>' +
        (unsureBy(p) ? '~' : '') +
        hmDay(fin.tasks, toldFrom(d.date, LIVE_DATE)) +
        '</b></span><span>' +
        esc(thenText(fin.later)) +
        '</span>'
      : hasEnd
        ? '<span>' +
          tx('done by') +
          ' <b>' +
          // the same number as the big one, which free time and filling tasks never move
          esc(
            !pastDay && vis.some(isOpenTask)
              ? (unsureBy(p) ? '~' : '') + hmDay(fin.tasks, toldFrom(d.date, LIVE_DATE))
              : endTxt,
          ) +
          '</b></span>'
        : '') +
    (bedOf(d) ? '<span>' + tx('bed') + ' <b>' + hm(bedOf(d)) + '</b></span>' : '')
  const plf = $('plf')
  plf.hidden = !ft
  plf.style.display = ft ? '' : 'none'
  $('plo').classList.toggle('allDone', quiet)
  const sig = h + ft + freshness()
  if (sig === plHTML) return syncListEditor()
  plHTML = sig
  const focus = document.activeElement?.closest<HTMLElement>('#plo li[data-id]')?.dataset.id,
    focusFold = document.activeElement?.id === 'plDoneFold',
    cls = document.activeElement?.classList[0]
  const settle = keepPlaces($('plo'), 'li[data-id]')
  $('plo').innerHTML = h
  settle()
  const none = q('#plo [data-empty]')
  if (none) fillEmpty(none)
  plf.innerHTML = ft
  tickBreak()
  if (focusFold) document.getElementById('plDoneFold')?.focus({ preventScroll: true })
  else if (focus) q('#plo li[data-id="' + CSS.escape(focus) + '"] .' + cls)?.focus({ preventScroll: true })
  syncListEditor()
  const foldBtn = document.getElementById('plDoneFold')
  if (foldBtn) {
    foldBtn.onclick = () => {
      playDoneOpen = !playDoneOpen
      plHTML = ''
      renderPlist()
    }
  }
  $('plo')
    .querySelectorAll<HTMLElement>('.lsPart')
    .forEach(li => {
      const b = D().blocks?.find(x => x.name === li.dataset.b),
        inp = li.querySelector<HTMLInputElement>('.plBy')
      if (!b || !inp) return
      inp.onchange = () => {
        const v = parseClock(inp.value)
        if (v) b.by = v
        else delete b.by
        save()
        render()
      }
    })
  bindInside($('plo'))
  $('plo')
    .querySelectorAll<HTMLElement>('[data-gap]')
    .forEach(b => {
      const it = D().items.find(i => i.id === b.dataset.gap)
      if (it) b.onclick = () => openGap(it)
    })
  bindOpen($('plo'))
  $('plo')
    .querySelectorAll<HTMLElement>('li[data-id]')
    .forEach(li => {
      const it = D().items.find(i => i.id === li.dataset.id)
      if (!it) return
      const x = li.querySelector<HTMLButtonElement>('.lsX')
      if (x) x.onclick = () => takeOff(it)
      const k = li.querySelector<HTMLButtonElement>('button.lsK'),
        b = li.querySelector<HTMLButtonElement>('.lsB, .lsNameTap')
      if (k) k.onclick = () => tick(it, li)
      if (b) b.onclick = () => openRow(it)

      // Inline touch length & time pills in Edit List (live-synced with Tree at once)
      li.querySelectorAll<HTMLButtonElement>('[data-tray-btn]').forEach(btn => {
        btn.onclick = () => {
          const kind = btn.dataset.trayBtn as 'len' | 'time'
          inlineTray = inlineTray?.id === it.id && inlineTray.kind === kind ? null : { id: it.id, kind }
          plHTML = ''
          renderPlist()
        }
      })
      const tray = li.querySelector<HTMLElement>('.lsTray')
      if (tray) {
        const applyChange = () => {
          S.rowCache.clear()
          save()
          render()
        }
        tray.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(btn => {
          btn.onclick = () => {
            it.m = Math.max(5, Math.min(480, it.m + Number(btn.dataset.step)))
            applyChange()
          }
        })
        tray.querySelectorAll<HTMLButtonElement>('[data-setm]').forEach(btn => {
          btn.onclick = () => {
            it.m = Number(btn.dataset.setm)
            inlineTray = null
            applyChange()
          }
        })
        const autoBtn = tray.querySelector<HTMLButtonElement>('[data-tmode="auto"]')
        if (autoBtn) {
          autoBtn.onclick = () => {
            delete it.at
            inlineTray = null
            applyChange()
          }
        }
        const timeInp = tray.querySelector<HTMLInputElement>('.lsTrayTime')
        if (timeInp) {
          timeInp.onchange = () => {
            const clk = parseClock(timeInp.value)
            delete it.around
            if (clk) it.at = clockAtForDay(clk, it.id)
            else delete it.at
            inlineTray = null
            applyChange()
          }
        }
      }

      if (pastDay || it.status === 'done') return
      if (isPlay() && today && !isFreeTime(it)) return
      if (b) {
        b.onkeydown = e => {
          if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
          e.preventDefault()
          moveRow(it, e.key === 'ArrowUp' ? -1 : 1)
        }
      }
      bindHold(li)
    })
}
function openRow(it: Item) {
  if (isViewingPast()) return openLeaf(it)
  if (it.status !== 'done' && isFreeTime(it) && D().date === LIVE_DATE) return openFree(it)
  // in Play an open task is looked at and done; changing the plan goes through the review
  if (isPlay() && it.status !== 'done') return openLeaf(it)
  openListEditor(it.id)
}
/** The tasks still to do, in order: what a row can be moved among. */
export const openRows = () => topLevel(D().items).filter(i => i.status === 'todo')
/** Move a task one place up or down among those still to do (finished ones stay on top). */
export function moveRow(it: Item, dir: number) {
  const open = openRows(),
    i = open.indexOf(it),
    j = i + dir
  if (i < 0 || j < 0 || j >= open.length) return
  ;[open[i], open[j]] = [open[j], open[i]]
  const rest = D().items.filter(x => x.status !== 'todo')
  commit(rest.concat(open).map(x => x.id))
}

/** Hold a row (or pull it with the mouse) to move it. A finger that moves first scrolls or changes screen. */
const HOLD_MS = 380
export function bindHold(li: HTMLElement, lift: (y: number, li: HTMLElement) => void = drag) {
  li.oncontextmenu = e => {
    if (dragging || S.dragging) e.preventDefault()
  }
  li.onpointerdown = e => {
    if (dragging || S.dragging || (e.pointerType === 'mouse' && e.button !== 0)) return
    const mouse = e.pointerType === 'mouse',
      far = (ev: PointerEvent) => Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 8
    const off = () => {
      clearTimeout(t)
      document.removeEventListener('pointermove', mv)
      document.removeEventListener('pointerup', off)
      document.removeEventListener('pointercancel', off)
    }
    const go = () => {
      off()
      feel('hold')
      lift(e.clientY, li)
    }
    const mv = (ev: PointerEvent) => {
      if (!far(ev)) return
      if (mouse) go()
      else off()
    }
    const t = mouse ? 0 : setTimeout(go, HOLD_MS)
    document.addEventListener('pointermove', mv)
    document.addEventListener('pointerup', off)
    document.addEventListener('pointercancel', off)
  }
}
/** Drag a row to a new place among the tasks still to do. Esc, a second finger or a call changes nothing. */
function drag(y0: number, li: HTMLElement) {
  if (!li.isConnected) return
  const ol = li.parentElement!,
    rb = li.getBoundingClientRect(),
    grab = y0 - rb.top,
    home = li.nextElementSibling,
    slot = document.createElement('li'),
    was = D().items.map(i => i.id)
  dragging = S.dragging = true
  slot.className = 'lsSlot'
  slot.style.height = rb.height + 'px'
  ol.insertBefore(slot, li)
  li.classList.add('lsLift')
  Object.assign(li.style, { left: rb.left + 'px', width: rb.width + 'px', top: rb.top + 'px' })
  let y = y0,
    raf = 0,
    moved = false
  const it = D().items.find(i => i.id === li.dataset.id)!,
    words = dropWords(),
    tell = () => {
      const into = rest.get(),
        b = li.getBoundingClientRect(),
        top = b.top - 34,
        mid = b.left + b.width / 2
      slot.classList.toggle('off', !!into)
      if (into) words.say(insideWords(into), top, true, mid)
      else words.say(tx(moved ? 'moves here' : 'stays where it is'), top, false, mid)
    },
    rest = restOn(
      'lsDropIn',
      id =>
        editing() &&
        canGoIn(
          it,
          D().items.find(i => i.id === id),
          D().items,
        ),
      tell,
    )
  const place = () => {
    li.style.top = y - grab + 'px'
    if (
      rest.update(
        y,
        [...ol.querySelectorAll<HTMLElement>('li[data-id]:not(.dn)')].filter(x => x !== li),
      )
    )
      return tell()
    const rows = [...ol.querySelectorAll<HTMLElement>('li[data-id]:not(.dn)')].filter(x => x !== li),
      before = rows.find(x => {
        const r = x.getBoundingClientRect()
        return y < r.top + r.height / 2
      })
    const next = [...ol.children]
      .slice([...ol.children].indexOf(slot) + 1)
      .find(x => rows.includes(x as never))
    if ((before ?? undefined) === next) return tell()
    const pos = new Map(rows.map(x => [x, x.getBoundingClientRect().top]))
    if (before) ol.insertBefore(slot, before)
    else ol.append(slot)
    moved = true
    tell()
    feel('step')
    if (!S.RM)
      rows.forEach(x => {
        const dy = pos.get(x)! - x.getBoundingClientRect().top
        if (Math.abs(dy) > 1)
          x.animate([{ translate: '0 ' + dy + 'px' }, { translate: '0 0' }], {
            duration: 150,
            easing: 'ease-out',
          })
      })
  }
  const edge = () => {
    const by = y < 190 ? -8 : y > lowEdge() - 60 ? 8 : 0
    if (by) {
      scrollBy(0, by)
      place()
    }
    raf = requestAnimationFrame(edge)
  }
  raf = requestAnimationFrame(edge)
  const mv = (ev: PointerEvent) => {
      y = ev.clientY
      place()
    },
    block = (ev: Event) => ev.preventDefault(),
    second = (ev: TouchEvent) => ev.touches.length > 1 && end(false),
    up = () => end(true),
    lost = () => end(false),
    key = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return
      ev.preventDefault()
      ev.stopImmediatePropagation()
      end(false)
    }
  const end = (keep: boolean) => {
    const into = keep ? rest.get() : undefined
    rest.clear()
    words.off()
    cancelAnimationFrame(raf)
    document.removeEventListener('pointermove', mv)
    document.removeEventListener('pointerup', up)
    document.removeEventListener('pointercancel', lost)
    document.removeEventListener('touchmove', block)
    document.removeEventListener('touchstart', second)
    document.removeEventListener('keydown', key, true)
    suppressNextClick()
    li.classList.remove('lsLift')
    li.removeAttribute('style')
    if (keep && moved) ol.insertBefore(li, slot)
    else ol.insertBefore(li, home?.parentNode === ol ? home : null)
    slot.remove()
    dragging = S.dragging = false
    if (into) {
      const host = D().items.find(i => i.id === into)!,
        undo = putInto(D(), it.id, into)
      if (!undo) return
      plHTML = ''
      S.rowCache.clear()
      save()
      render()
      saidUndo(tx('{what} is inside {name}', { what: title(it), name: title(host) }), undo)
      return
    }
    if (!keep || !moved) return
    const ids = [...ol.querySelectorAll<HTMLElement>('li[data-id]')].map(x => x.dataset.id!)
    plHTML = ''
    commit(ids)
    showUndoToast(tx('Moved {name}', { name: title(it) }), () => {
      const order = new Map(was.map((id, i) => [id, i]))
      D().items.sort((a, b) => (order.get(a.id) ?? 1e3) - (order.get(b.id) ?? 1e3))
      save()
      S.rowCache.clear()
      render()
    })
  }
  document.addEventListener('pointermove', mv)
  document.addEventListener('pointerup', up)
  document.addEventListener('pointercancel', lost)
  document.addEventListener('touchmove', block, { passive: false })
  document.addEventListener('touchstart', second, { passive: true })
  document.addEventListener('keydown', key, true)
}
const LABELS = ['both', 'name', 'icon'] as const
const LABEL_TXT = { both: 'icon + name', name: 'name', icon: 'icon' }
const COLS = [
  ['time', 'time'],
  ['len', 'length'],
  ['size', 'size'],
] as const
/**
 * The list header's "view" button and its small panel: how leaves are labelled (icon + name, name, icon) and which
 * columns show. Saved in Settings.listLabel and Settings.listHide.
 */
let lblKey = ''
function paintLabelBtn(lbl: (typeof LABELS)[number]) {
  const hide = S.set.listHide || []
  // drawn once a second with the list: the open panel must not be rebuilt under a finger
  const key = [lbl, ...hide, S.set.lang].join()
  if (key === lblKey && document.getElementById('plLbl')) return
  lblKey = key
  const ol = $('plo')
  COLS.forEach(([k]) => ol.classList.toggle('no-' + k, hide.includes(k)))
  let b = document.getElementById('plLbl')
  if (!b) {
    b = document.createElement('button')
    b.id = 'plLbl'
    b.className = 'plLbl'
    b.setAttribute('aria-expanded', 'false')
    b.setAttribute('aria-controls', 'plOpt')
    const panel = document.createElement('div')
    panel.id = 'plOpt'
    panel.className = 'plOpt'
    panel.hidden = true
    b.onclick = () => {
      const on = b!.getAttribute('aria-expanded') !== 'true'
      show(panel, on)
      b!.setAttribute('aria-expanded', String(on))
    }
    const head = q('.plh', $('plist'))
    head.append(b)
    head.after(panel)
  }
  b.textContent = tx('What the rows show')
  b.setAttribute('aria-label', tx('List shows: {what}', { what: tx(LABEL_TXT[lbl]) }))
  const panel = $('plOpt')
  panel.innerHTML =
    '<div class="fg chips" role="group" aria-label="' +
    tx('Labels') +
    '">' +
    LABELS.map(
      v => '<button data-l="' + v + '" aria-pressed="' + (v === lbl) + '">' + tx(LABEL_TXT[v]) + '</button>',
    ).join('') +
    '</div><div class="fg chips" role="group" aria-label="' +
    tx('Columns') +
    '">' +
    COLS.map(
      ([k, t]) =>
        '<button data-c="' + k + '" aria-pressed="' + !hide.includes(k) + '">' + tx(t) + '</button>',
    ).join('') +
    '</div>'
  const redraw = () => {
    saveSet()
    plHTML = ''
    renderPlist()
  }
  panel.querySelectorAll<HTMLButtonElement>('[data-l]').forEach(
    x =>
      (x.onclick = () => {
        S.set.listLabel = x.dataset.l as (typeof LABELS)[number]
        redraw()
      }),
  )
  panel.querySelectorAll<HTMLButtonElement>('[data-c]').forEach(
    x =>
      (x.onclick = () => {
        const k = x.dataset.c as (typeof COLS)[number][0],
          h = new Set(S.set.listHide || [])
        if (h.has(k)) h.delete(k)
        else h.add(k)
        S.set.listHide = [...h]
        redraw()
      }),
  )
}
