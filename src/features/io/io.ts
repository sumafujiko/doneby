// Import and export in the doneby format: the import sheet (paste, open, drop), downloads, and copy-for-AI.
import type { DonebyFile } from '../../core/format'
import type { Day, Status } from '../../core/types'
import { checkFile, parseLoose } from '../../core/format'
import { allFile, dayFile, importFile, modulesFile, planTemplates, previewEnd } from '../../core/exchange'
import { planningPrompt, GUIDE_URL } from '../../core/prompt'
import { valueText } from '../../core/modules'
import { D, DATE, bedOf, dayAnchor, dur, gap, isRep, mkFrom, title } from '../../core/plan'
import { dayPlanExport } from '../../core/dayPlan'
import { S } from '../../core/state'
import { listDays, save, saveSet } from '../../core/store'
import { hm } from '../../core/time'
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { md } from '../settings/settings'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { tx } from '../settings/lang'

/** Save a text file: the Claude artifact's downloads, else a normal browser download. */
export async function downloadText(name: string, text: string, type = 'application/json') {
  if (S.dl) {
    try {
      await S.dl.save({ filename: name, data: text })
      return true
    } catch (e) {}
  }
  try {
    const u = URL.createObjectURL(new Blob([text], { type })),
      a = document.createElement('a')
    a.href = u
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(u), 2000)
    return true
  } catch (e) {
    return false
  }
}
const copy = async (text: string, btn: HTMLElement | null, label = tx('Copied') + ' ' + PX_CHECK) => {
  try {
    await navigator.clipboard.writeText(text)
    if (btn) btn.innerHTML = label
    return true
  } catch (e) {
    if (btn) btn.innerHTML = tx('Copy failed')
    return false
  }
}

// ---- export ----
export const exportToday = () =>
  downloadText('doneby ' + DATE + '.doneby.json', JSON.stringify(dayFile(), null, 2))
export async function exportAll() {
  let days = listDays()
  const d = D()
  if (S.db) {
    try {
      const q = await S.db.collection('days').get()
      const remote: Day[] = q.docs.map((x: any) => x.data())
      const by = new Map(days.map(x => [x.date, x]))
      remote.forEach(x => {
        if (x && x.date) by.set(x.date, x)
      })
      days = [...by.values()]
    } catch (e) {}
  }
  days = days
    .filter(x => x.date !== DATE)
    .concat([JSON.parse(JSON.stringify(d))])
    .sort((a, b) => (a.date < b.date ? -1 : 1))
  return downloadText('doneby export ' + DATE + '.doneby.json', JSON.stringify(allFile(days), null, 2))
}
/** Today for an AI: the readable summary plus the file. */
export const copyTodayForAI = (btn: HTMLElement) =>
  copy(
    md() +
      '\n\nThe same day as a doneby file (format: ' +
      GUIDE_URL +
      '):\n```json\n' +
      JSON.stringify(dayFile(), null, 1) +
      '\n```\n',
    btn,
  )
/** A prompt to plan a day with an AI, with my modules and the last week. */
export const copyPlanningPrompt = (btn: HTMLElement) =>
  copy(
    planningPrompt(modulesFile(), recentDays(7)),
    btn,
    tx('Copied') + ' ' + PX_CHECK + ' ' + tx('now paste it into your AI'),
  )

function recentDays(n: number) {
  return listDays()
    .filter(d => d.date < DATE)
    .slice(-n)
    .map(d => {
      const part = (s: Status) =>
        d.items
          .filter(i => i.status === s)
          .map(
            i =>
              title(i) +
              (isRep(i) ? ' ' + (i.repsDone || 0) + '/' + (i.reps || 0) + '×' + i.m + 'm' : ' ' + i.m + 'm') +
              (valueText(i) ? ' [' + valueText(i) + ']' : '') +
              (i.reason ? ' (' + i.reason + ')' : ''),
          )
          .join(', ')
      const dn = part('done'),
        dr = part('dropped'),
        nr = part('todo')
      return (
        '- ' +
        d.date +
        (d.startedAt ? ' started ' + hm(d.startedAt) : '') +
        ': done ' +
        (dn || 'nothing') +
        (dr ? '; dropped ' + dr : '') +
        (nr ? '; not reached ' + nr : '')
      )
    })
    .join('\n')
}

// ---- import ----
let parsed: DonebyFile | null = null
export function openImport(text?: string) {
  parsed = null
  box.innerHTML =
    '<h4>' +
    tx('Import a plan') +
    '</h4><p class="hint">' +
    tx('Paste a doneby file from an AI, or open one.') +
    ' <button class="lnk2" id="iHow">' +
    tx('How to ask an AI') +
    '</button></p>' +
    '<textarea class="itx" id="iT" rows="7" spellcheck="false" placeholder=\'{"doneby": 1, "plan": {"items": [...]}}\' aria-label="' +
    tx('doneby file') +
    '"></textarea>' +
    '<div class="iRow"><button id="iOpen">' +
    tx('Open a file…') +
    '</button><input type="file" id="iF" accept=".json,application/json" hidden></div>' +
    '<div id="iOut" class="iOut" aria-live="polite"></div>' +
    '<div class="opts"><button class="p" id="iRep" disabled>' +
    tx('Replace today') +
    '<small>' +
    tx('coffee and notes stay') +
    '</small></button><button id="iApp" disabled>' +
    tx('Add to the end of today') +
    '</button><button id="cx">' +
    tx('Cancel') +
    '</button></div>'
  openSheet()
  const ta = $('iT')
  let tm = 0
  ta.oninput = () => {
    clearTimeout(tm)
    tm = setTimeout(() => check(ta.value), 250)
  }
  $('iOpen').onclick = () => $('iF').click()
  $('iF').onchange = async () => {
    const f = $('iF').files![0]
    if (f) {
      ta.value = await f.text()
      check(ta.value)
    }
  }
  $('iHow').onclick = () => copyPlanningPrompt($('iHow'))
  let armed = false
  $('iRep').onclick = () => {
    const d = D()
    if (!armed && (d.startedAt || d.items.some(i => i.status !== 'todo'))) {
      armed = true
      $('iRep').innerHTML =
        tx('Tap again') + '<small>' + tx('today’s ticks and timer are replaced') + '</small>'
      return
    }
    apply('replace')
  }
  $('iApp').onclick = () => apply('append')
  $('cx').onclick = closeSheet
  if (text) {
    ta.value = text
    check(text)
  } else ta.focus()
}
function check(text: string) {
  const out = $('iOut'),
    rep = $('iRep'),
    app = $('iApp')
  parsed = null
  rep.disabled = app.disabled = true
  if (!text.trim()) {
    out.innerHTML = ''
    return
  }
  let x
  try {
    x = parseLoose(text)
  } catch (e) {
    out.innerHTML =
      '<p class="iErr">' +
      tx('This is not a readable file: {why}', { why: esc((e as Error).message) }) +
      '</p>'
    return
  }
  const r = checkFile(x)
  if (!r.ok) {
    out.innerHTML =
      '<p class="iErr">' +
      tx('This file needs fixing:') +
      '</p><ul class="iErrs">' +
      r.errors
        .slice(0, 12)
        .map(e => '<li>' + esc(e) + '</li>')
        .join('') +
      '</ul><p class="hint">' +
      tx('Tip: paste these lines back to the AI that wrote it.') +
      '</p>'
    return
  }
  parsed = r.file!
  const f = parsed,
    mods = f.modules || []
  let h = ''
  if (f.plan) {
    const used = new Set<string>(),
      items = planTemplates(f.plan, mods).map(t => mkFrom(t, used)),
      g = f.plan.gap ?? gap()
    h +=
      '<ol class="iList">' +
      items
        .map(
          it =>
            '<li><span>' +
            (it.ic ? esc(it.ic) + ' ' : '') +
            esc(it.t) +
            (valueText(it) ? '<i> · ' + esc(valueText(it)) + '</i>' : '') +
            '</span><b>' +
            (isRep(it) ? it.reps + '×' + it.m + 'm' : it.m + 'm') +
            '</b></li>',
        )
        .join('') +
      '</ol>' +
      '<p class="iSum">' +
      tx('{n} tasks · done by about {t} if you start now', {
        n: items.length,
        t: '<b>' + hm(previewEnd(items, g)) + '</b>',
      }) +
      (f.plan.bed ? ' · ' + tx('bed {t}', { t: esc(f.plan.bed) }) : '') +
      (f.plan.date && f.plan.date !== DATE
        ? ' · ' + tx('written for {day}, goes into today', { day: esc(f.plan.date) })
        : '') +
      '</p>'
    rep.disabled = app.disabled = false
  }
  if (mods.length)
    h +=
      '<p class="iSum">' +
      tx(f.plan ? 'Also saves {n} activities' : 'Saves {n} activities', { n: mods.length }) +
      ': ' +
      mods.map(m => esc(m.name)).join(', ') +
      '</p>'
  if (!f.plan && mods.length) {
    app.disabled = false
    app.textContent = tx('Save the activities')
  }
  if (!f.plan && !mods.length)
    h += '<p class="iErr">' + tx('There is no plan in this file to put into today.') + '</p>'
  out.innerHTML = h
}
function apply(mode: 'replace' | 'append') {
  if (!parsed) return
  importFile(parsed, mode)
  if (parsed.modules && parsed.modules.length) saveSet()
  if (parsed.plan) {
    if (mode === 'replace') $('list').innerHTML = ''
    save()
  }
  S.pendingRender = true
  closeSheet()
}

/** Drop a file anywhere, or paste a doneby file outside a text box, to import it. */
export function initImportDrop() {
  const isFile = (e: DragEvent) => [...(e.dataTransfer?.types || [])].includes('Files')
  document.addEventListener('dragover', e => {
    if (isFile(e)) {
      e.preventDefault()
      document.documentElement.classList.add('dropping')
    }
  })
  document.addEventListener('dragleave', e => {
    if (!e.relatedTarget) document.documentElement.classList.remove('dropping')
  })
  document.addEventListener('drop', async e => {
    document.documentElement.classList.remove('dropping')
    const f = e.dataTransfer?.files?.[0]
    if (!f) return
    e.preventDefault()
    if (!/json$/i.test(f.name) && f.type !== 'application/json') return
    openImport(await f.text())
  })
  document.addEventListener('paste', e => {
    const t = e.target as HTMLElement | null
    if (t && t.closest && t.closest('input,textarea,[contenteditable]')) return
    const text = e.clipboardData?.getData('text') || ''
    if (/"doneby"\s*:/.test(text)) {
      e.preventDefault()
      openImport(text)
    }
  })
}

/** The viewed day's plan as self-describing JSON (wake-up, ordered tasks, finish, bedtime, buffer). */
export function dayPlanJSON() {
  const d = D()
  const plan = dayPlanExport({
    date: S.drafting ? null : d.date || DATE,
    items: d.items,
    anchor: d.startedAt || dayAnchor(d),
    gap: gap(),
    bed: bedOf(d),
    title,
    minutes: it => (it.status === 'todo' ? dur(it) : it.m),
  })
  return JSON.stringify(plan, null, 2)
}

/** Edit mode's Export Day: download the plan as .json or copy it. */
export function openExportDay() {
  const d = D()
  box.innerHTML =
    '<h4>' +
    (S.drafting ? tx('Export plan') : tx('Export day')) +
    '</h4><p class="hint">' +
    tx('As a file: wake-up, tasks in order, finish and bedtime.') +
    '</p>' +
    '<div class="opts"><button class="p" id="xdDl">' +
    tx('Download .json') +
    '</button>' +
    '<button id="xdCp">' +
    tx('Copy JSON') +
    '</button><button id="cx">' +
    tx('Cancel') +
    '</button></div>'
  openSheet()
  $('xdDl').onclick = async () => {
    if (
      await downloadText(
        S.drafting ? 'doneby plan.json' : 'doneby day ' + (d.date || DATE) + '.json',
        dayPlanJSON(),
      )
    )
      closeSheet()
  }
  $('xdCp').onclick = async () => {
    try {
      await navigator.clipboard.writeText(dayPlanJSON())
      $('xdCp').textContent = tx('Copied')
    } catch (e) {
      $('xdCp').textContent = tx('Copy failed')
    }
  }
  $('cx').onclick = closeSheet
}
