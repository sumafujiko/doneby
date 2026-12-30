// My data: a full-screen page to save a copy of everything or a part, to put tags in order, and to delete. Deleting is
// always asked right where it was tapped, reaches the cloud and every other device (core/erase.ts, core/sync.ts), and
// can be undone until the page is closed.
import { coffeeCsv, historyCsv } from '../../core/csv'
import {
  activityRows,
  dayRows,
  tagRows,
  type ActivityRow,
  type DayRow,
  type TagRow,
} from '../../core/dataView'
import { erase, putBack, wouldErase, type Erased } from '../../core/erase'
import { eventsNow, eventsReady } from '../../core/events'
import { allDays, partFile } from '../../core/exchange'
import { findModule } from '../../core/modules'
import { pickPart, type Part } from '../../core/pick'
import { DATE, LIVE_DATE } from '../../core/plan'
import { S } from '../../core/state'
import { allIds, tagIndex } from '../../core/tags'
import { mergeSaved, renameSaved } from '../../core/useTags'
import { hmin, parseLocalDate } from '../../core/time'
import { esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { downloadText, exportAll } from '../io/io'
import { render } from '../render'
import { curLang, tx } from '../settings/lang'
import { closePopover } from '../sheets/popover'
import { dataChanged, forgetAccount, hadAccount, inAccount } from '../sync/sync'
import { localeTag } from '../../core/i18n'
import { SETUP_DONE_KEY, SETUP_OFFERED_KEY, SKILL_SEEN_KEY } from '../setup/setup'
import { removeKey } from '../../core/backend'

type What = 'all' | 'dates' | 'activity' | 'coffee'
type Tab = 'days' | 'activities' | 'tags' | 'all'
const PAGE = 14

let el: HTMLElement | null = null,
  last: HTMLElement | null = null
const ui = {
  what: 'all' as What,
  from: '',
  to: '',
  activity: '',
  tab: 'days' as Tab,
  shown: PAGE,
  /** the day whose tasks are on screen */
  open: '',
  /** what is being asked: the keys to delete, or a tag being renamed or merged */
  ask: '',
  edit: '',
  /** typed confirmation text for "Erase everything and start over" */
  confirmWord: '',
  /** status banner shown after a full start-fresh erase */
  freshDone: '',
  undo: null as { text: string; back: Erased; all: boolean } | null,
}
let rows: DayRow[] = [],
  acts: ActivityRow[] = [],
  tags: TagRow[] = []

const longDay = (date: string) =>
  parseLocalDate(date).toLocaleDateString(localeTag(curLang()), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(date.slice(0, 4) === DATE.slice(0, 4) ? {} : { year: 'numeric' }),
  })
const nTasks = (n: number) => tx(n === 1 ? '1 task' : '{n} tasks', { n })
const nDays = (n: number) => tx(n === 1 ? '1 day' : '{n} days', { n })
const nCups = (n: number) => tx(n === 1 ? '1 coffee' : '{n} coffees', { n })
const join = (...p: (string | false | 0 | undefined)[]) => p.filter(Boolean).join(' · ')

export function openData(at: 'export' | 'look' = 'look') {
  closePopover(false)
  last = document.activeElement as HTMLElement | null
  if (!el) {
    el = document.createElement('section')
    el.id = 'mydata'
    el.className = 'stats mydata'
    el.setAttribute('role', 'dialog')
    el.setAttribute('aria-modal', 'true')
    document.body.appendChild(el)
    el.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return
      // one step back: a question first, then the page
      if (ui.ask || ui.edit) {
        ui.ask = ui.edit = ''
        draw()
        el!.querySelector<HTMLElement>('#mdX')!.focus()
      } else close()
    })
    el.addEventListener('click', onClick)
    el.addEventListener('change', onChange)
    el.addEventListener('input', onInput)
  }
  Object.assign(ui, { shown: PAGE, open: '', ask: '', edit: '', confirmWord: '', freshDone: '', undo: null })
  if (!ui.from) {
    ui.from = LIVE_DATE.slice(0, 8) + '01'
    ui.to = LIVE_DATE
  }
  el.setAttribute('aria-label', tx('My data'))
  el.hidden = false
  document.documentElement.classList.add('statsOn')
  load()
  void eventsReady.then(() => el && !el.hidden && load())
  el.scrollTop = 0
  el.querySelector<HTMLElement>('#mdX')!.focus()
  if (at === 'look') return
  el.querySelector<HTMLElement>('#mdSave')!.focus({ preventScroll: true })
}
function close() {
  if (!el) return
  el.hidden = true
  ui.undo = null
  document.documentElement.classList.remove('statsOn')
  render()
  last?.focus()
}

/** Read everything again and draw it. */
function load() {
  const days = allDays()
  rows = dayRows(days, eventsNow(), S.set.tags)
  acts = activityRows(rows)
  tags = tagRows(rows, days, S.set.tags)
  if (!acts.some(a => a.id === ui.activity)) ui.activity = acts[0]?.id || ''
  draw()
}

const chips = (name: string, on: string, list: [string, string][], label: string) =>
  '<div class="chips" role="group" aria-label="' +
  esc(label) +
  '">' +
  list
    .map(
      ([v, text]) =>
        '<button type="button" data-' +
        name +
        '="' +
        v +
        '" aria-pressed="' +
        (v === on) +
        '">' +
        esc(text) +
        '</button>',
    )
    .join('') +
  '</div>'

// ---- save a copy ----
const part = (): Part =>
  ui.what === 'dates'
    ? { from: ui.from, to: ui.to }
    : ui.what === 'activity'
      ? { activity: ui.activity }
      : ui.what === 'coffee'
        ? { coffee: true }
        : {}
function amount() {
  const p = pickPart(allDays(), eventsNow(), part()),
    list = dayRows(p.days, p.events, S.set.tags)
  return {
    days: list.length,
    tasks: list.reduce((a, d) => a + d.tasks.length, 0),
    cups: list.reduce((a, d) => a + d.cups, 0),
  }
}
function exportCard() {
  const n = amount(),
    any = n.tasks + n.cups > 0
  return (
    '<section class="scard" id="mdSave" tabindex="-1"><h3>' +
    esc(tx('save a copy')) +
    '</h3>' +
    chips(
      'what',
      ui.what,
      [
        ['all', tx('Everything')],
        ['dates', tx('Dates')],
        ['activity', tx('One activity')],
        ['coffee', tx('Coffee')],
      ],
      tx('What to save'),
    ) +
    (ui.what === 'dates'
      ? '<div class="mdDates"><label>' +
        esc(tx('from')) +
        '<input class="tin" type="date" id="mdFrom" value="' +
        ui.from +
        '"></label><label>' +
        esc(tx('to')) +
        '<input class="tin" type="date" id="mdTo" value="' +
        ui.to +
        '"></label></div>'
      : ui.what === 'activity' && acts.length
        ? '<select class="tin mdSel" id="mdAct" aria-label="' +
          esc(tx('One activity')) +
          '">' +
          acts
            .map(
              a =>
                '<option value="' +
                esc(a.id) +
                '"' +
                (a.id === ui.activity ? ' selected' : '') +
                '>' +
                esc(a.name) +
                '</option>',
            )
            .join('') +
          '</select>'
        : '') +
    '<p class="mdSum">' +
    esc(
      any
        ? join(nDays(n.days), n.tasks && nTasks(n.tasks), n.cups && nCups(n.cups))
        : tx('Nothing saved here yet.'),
    ) +
    '</p><div class="opts mdOut"><button type="button" class="p" data-act="file"' +
    (any || ui.what === 'all' ? '' : ' disabled') +
    '>' +
    esc(tx('Backup file')) +
    '<small>' +
    esc(tx('doneby can bring it back')) +
    '</small></button><button type="button" data-act="csv"' +
    (any ? '' : ' disabled') +
    '>' +
    esc(tx('Table for Excel (CSV)')) +
    '<small>' +
    esc(tx(ui.what === 'coffee' ? 'one line per coffee' : 'one line per task')) +
    '</small></button></div></section>'
  )
}
async function saveCopy(kind: 'file' | 'csv', btn: HTMLElement | null) {
  await eventsReady
  const p = part(),
    name = ui.what === 'dates' ? ui.from + ' to ' + ui.to : ui.what === 'activity' ? ui.activity : ui.what
  let ok: boolean
  if (kind === 'file')
    ok =
      ui.what === 'all'
        ? await exportAll()
        : await downloadText('doneby ' + name + '.doneby.json', JSON.stringify(partFile(p), null, 2))
  else {
    const events = eventsNow(),
      picked = pickPart(allDays(), events, p)
    ok = await downloadText(
      'doneby-' + (ui.what === 'all' ? 'history-' + DATE : name.replace(/ /g, '-')) + '.csv',
      ui.what === 'coffee'
        ? coffeeCsv(picked.days, picked.events)
        : historyCsv(
            allDays().filter(d => picked.days.some(x => x.date === d.date)),
            events,
            undefined,
            picked.has,
          ),
      'text/csv;charset=utf-8',
    )
  }
  if (ok && btn) btn.innerHTML = esc(tx('Saved')) + ' ' + PX_CHECK
}

// ---- look, tidy, delete ----
/** What a deletion is called, what it takes, and what it leaves. */
function question(key: string): { name: string; text: string; big?: boolean } {
  const [kind, rest] = [key.split(':')[0], key.slice(key.indexOf(':') + 1)]
  if (kind === 'item') {
    const [date, id] = rest.split('|'),
      t = rows.find(d => d.date === date)?.tasks.find(x => x.id === id)
    const name = t?.name || ''
    return {
      name: name + ' · ' + longDay(date),
      text: tx('Delete {name} on {day}? Its times, its tick and its details go too.', {
        name,
        day: longDay(date),
      }),
    }
  }
  if (kind === 'day') {
    const d = rows.find(x => x.date === rest)!
    return {
      name: longDay(rest),
      text: tx('Delete {day} with everything on it: {what}?', {
        day: longDay(rest),
        what: join(d.tasks.length && nTasks(d.tasks.length), d.cups && nCups(d.cups)),
      }),
    }
  }
  if (kind === 'act') {
    const a = acts.find(x => x.id === rest)!
    return {
      name: a.name,
      text:
        tx('Delete {name} from every day: {what}?', {
          name: a.name,
          what: join(nTasks(a.tasks), nDays(a.days), a.minutes && hmin(a.minutes)),
        }) +
        ' ' +
        tx('Planned ones go too. You can still pick the activity for new tasks.'),
      big: true,
    }
  }
  if (kind === 'tag') {
    const t = tags.find(x => x.id === rest)!
    return {
      name: t.name,
      text:
        tx('Delete the tag {name}?', { name: t.name }) +
        ' ' +
        (t.tasks
          ? tx('It is taken off {what}. The tasks and their times stay.', { what: nTasks(t.tasks) })
          : ''),
    }
  }
  const n = wouldErase([key])
  if (key === 'coffee')
    return {
      name: tx('Coffee'),
      text: tx('Delete every coffee: {what}?', { what: nCups(n.cups) }),
      big: true,
    }
  return {
    name: tx('Erase everything and start over'),
    text: tx('Erase all history, plans, XP and unlocks? Your Google sign-in, language and theme stay.'),
    big: true,
  }
}
/** Confirmation word required before erasing everything (accepts local word or ERASE). */
const confirmTarget = () => tx('ERASE')
const confirmMatches = (val: string) => {
  const v = val.trim().toLowerCase()
  return v === confirmTarget().toLowerCase() || v === 'erase'
}
/** Where it is deleted. */
const where = (key: string) =>
  inAccount()
    ? tx('It goes from this device, your Google account and your other devices.')
    : !hadAccount()
      ? tx('It goes from this device.')
      : key === 'all'
        ? tx('You are signed out: the copy in your Google account stays. Sign in first to delete that too.')
        : tx('It goes from this device now, and from your Google account when you sign in again.')
function askBox(key: string) {
  if (ui.ask !== key) return ''
  const q = question(key)
  if (key === 'all') {
    const word = confirmTarget()
    const ready = confirmMatches(ui.confirmWord)
    return (
      '<div class="mdAsk" role="alertdialog" aria-label="' +
      esc(tx('Erase everything and start over')) +
      '" tabindex="-1"><p>' +
      esc(q.text) +
      '</p><p class="mdWhere">' +
      esc(where(key)) +
      '</p><div class="mdBtns"><button type="button" data-act="backup">' +
      esc(tx('Download a backup first')) +
      '</button></div><label class="mdConf">' +
      esc(tx('Type {word} to confirm', { word })) +
      '<input class="tin" id="mdConfirmWord" autocomplete="off" spellcheck="false" placeholder="' +
      esc(word) +
      '" value="' +
      esc(ui.confirmWord) +
      '"></label><div class="mdBtns"><button type="button" class="mdDel" id="mdEraseAllGo" data-do="all"' +
      (ready ? '' : ' disabled') +
      '>' +
      esc(tx('Erase everything and start over')) +
      '</button><button type="button" data-no>' +
      esc(tx('Cancel')) +
      '</button></div></div>'
    )
  }
  return (
    '<div class="mdAsk" role="alertdialog" aria-label="' +
    esc(tx('Delete')) +
    '" tabindex="-1"><p>' +
    esc(q.text) +
    '</p><p class="mdWhere">' +
    esc(where(key)) +
    '</p><div class="mdBtns"><button type="button" class="mdDel" data-do="' +
    esc(key) +
    '">' +
    esc(tx('Delete')) +
    '</button><button type="button" data-no>' +
    esc(tx('Keep it')) +
    '</button></div></div>'
  )
}
const delBtn = (key: string, label: string) =>
  '<button type="button" class="mdX" data-ask="' +
  esc(key) +
  '" aria-label="' +
  esc(tx('Delete {name}', { name: label })) +
  '" aria-expanded="' +
  (ui.ask === key) +
  '">' +
  esc(tx('Delete')) +
  '</button>'
const STATUS = { done: 'done', dropped: 'skipped', todo: 'not done' } as const

function daysHTML() {
  const list = rows.slice(0, ui.shown)
  return (
    '<label class="mdGo">' +
    esc(tx('go to a day')) +
    '<input class="tin" type="date" id="mdDay" value="' +
    ui.open +
    '"></label><ul class="mdList">' +
    list.map(dayHTML).join('') +
    '</ul>' +
    (rows.length > list.length
      ? '<div class="opts"><button type="button" data-act="more">' +
        esc(tx('Show older days')) +
        '</button></div>'
      : '')
  )
}
function dayHTML(d: DayRow) {
  const open = ui.open === d.date,
    key = 'day:' + d.date,
    min = d.tasks.reduce((a, t) => a + (t.minutes || 0), 0)
  return (
    '<li' +
    (open ? ' class="on"' : '') +
    '><button type="button" class="mdRow" data-day="' +
    d.date +
    '" aria-expanded="' +
    open +
    '"><b>' +
    esc(longDay(d.date)) +
    '</b><small>' +
    esc(join(d.tasks.length && nTasks(d.tasks.length), min && hmin(min), d.cups && nCups(d.cups))) +
    '</small></button>' +
    (open
      ? '<ul class="mdTasks">' +
        d.tasks
          .map(t => {
            const k = 'item:' + d.date + '|' + t.id
            return (
              '<li><div class="mdLine"><span><b>' +
              esc(t.name) +
              '</b><small>' +
              esc(
                join(
                  t.offDay ? tx('taken off the day') : tx(STATUS[t.status]),
                  t.minutes === undefined
                    ? t.status === 'done' && tx('not timed')
                    : t.minutes
                      ? hmin(t.minutes)
                      : tx('under a minute'),
                  t.tag,
                ),
              ) +
              '</small></span>' +
              delBtn(k, t.name) +
              '</div>' +
              askBox(k) +
              '</li>'
            )
          })
          .join('') +
        '</ul>' +
        (ui.ask === key
          ? askBox(key)
          : '<button type="button" class="mdX mdWide" data-ask="' +
            key +
            '">' +
            esc(tx('Delete this whole day')) +
            '</button>')
      : '') +
    '</li>'
  )
}
function activitiesHTML() {
  const cups = rows.reduce((a, d) => a + d.cups, 0)
  return (
    '<ul class="mdList">' +
    acts
      .map(
        a =>
          '<li><div class="mdLine"><span><b>' +
          esc(a.name) +
          '</b><small>' +
          esc(join(nTasks(a.tasks), nDays(a.days), a.minutes && hmin(a.minutes))) +
          '</small></span>' +
          delBtn('act:' + a.id, a.name) +
          '</div>' +
          askBox('act:' + a.id) +
          '</li>',
      )
      .join('') +
    (cups
      ? '<li><div class="mdLine"><span><b>' +
        esc(tx('Coffee')) +
        '</b><small>' +
        esc(nCups(cups)) +
        '</small></span>' +
        delBtn('coffee', tx('Coffee')) +
        '</div>' +
        askBox('coffee') +
        '</li>'
      : '') +
    '</ul>'
  )
}
const keyName = (key: string) =>
  key.startsWith('t:')
    ? acts.find(a => a.name.toLowerCase() === key.slice(2))?.name || key.slice(2)
    : findModule(key)?.name || key
function tagsHTML() {
  if (!tags.length)
    return (
      '<p class="mdSum">' +
      esc(tx('No tags yet. Tap “+ tag” on a task, for example for the book you read.')) +
      '</p>'
    )
  return [...new Set(tags.map(t => t.key))]
    .map(key => {
      const list = tags.filter(t => t.key === key)
      return (
        '<h4 class="mdKey">' +
        esc(keyName(key)) +
        '</h4><ul class="mdList">' +
        list.map(t => tagHTML(t, list)).join('') +
        '</ul>'
      )
    })
    .join('')
}
function tagHTML(t: TagRow, list: TagRow[]) {
  const saved = tagIndex(S.set.tags).has(t.id),
    others = list.filter(x => x.id !== t.id && tagIndex(S.set.tags).has(x.id)),
    editing = ui.edit === t.id
  return (
    '<li><div class="mdLine"><span><b>' +
    esc(t.name) +
    (t.url ? ' ↗' : '') +
    '</b><small>' +
    esc(t.tasks ? join(nTasks(t.tasks), t.minutes && hmin(t.minutes)) : tx('not used yet')) +
    '</small></span>' +
    '<button type="button" class="mdX" data-edit="' +
    esc(t.id) +
    '" aria-expanded="' +
    editing +
    '" aria-label="' +
    esc(tx('Change {name}', { name: t.name })) +
    '">' +
    esc(tx('Change')) +
    '</button>' +
    delBtn('tag:' + t.id, t.name) +
    '</div>' +
    (editing
      ? '<form class="mdAsk mdEdit" data-tag="' +
        esc(t.id) +
        '"><label>' +
        esc(tx('new name, on old days too')) +
        '<input class="tin" id="mdName" maxlength="60" value="' +
        esc(t.name) +
        '"></label>' +
        (saved && others.length
          ? '<label>' +
            esc(tx('or make it part of')) +
            '<select class="tin" id="mdInto"><option value="">–</option>' +
            others.map(x => '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>').join('') +
            '</select></label>'
          : '') +
        '<div class="mdBtns"><button type="submit" class="p">' +
        esc(tx('Save')) +
        '</button><button type="button" data-no>' +
        esc(tx('Cancel')) +
        '</button></div></form>'
      : '') +
    askBox('tag:' + t.id) +
    '</li>'
  )
}
const allHTML = () =>
  '<p class="mdSum">' +
  esc(
    tx(
      'History, plans, XP and unlocks — on this device and in the cloud. Your Google sign-in, language and theme stay.',
    ),
  ) +
  '</p>' +
  (ui.freshDone ? '<p class="mdFreshDone" role="status">' + esc(ui.freshDone) + '</p>' : '') +
  (ui.ask === 'all'
    ? askBox('all')
    : '<button type="button" class="mdX mdWide" data-ask="all">' +
      esc(tx('Erase everything and start over')) +
      '</button>')

function draw() {
  if (!el) return
  const top = el.scrollTop,
    none = !rows.length && !tags.length
  el.innerHTML =
    '<div class="stw"><header class="sth"><h2><span class="acc">//</span> ' +
    esc(tx('My data')) +
    '</h2><button type="button" id="mdX" class="stx" aria-label="' +
    esc(tx('Close')) +
    '">×</button></header>' +
    exportCard() +
    '<section class="scard" id="mdLook"><h3>' +
    esc(tx('look, tidy and delete')) +
    '</h3>' +
    chips(
      'tab',
      ui.tab,
      [
        ['days', tx('Days')],
        ['activities', tx('Activities')],
        ['tags', tx('Tags')],
        ['all', tx('Everything')],
      ],
      tx('What to look at'),
    ) +
    (none && ui.tab !== 'all'
      ? '<p class="mdSum">' + esc(tx('Nothing saved here yet.')) + '</p>'
      : ui.tab === 'days'
        ? daysHTML()
        : ui.tab === 'activities'
          ? activitiesHTML()
          : ui.tab === 'tags'
            ? tagsHTML()
            : allHTML()) +
    '</section></div>' +
    (ui.undo
      ? '<div class="mdUndo" role="status" tabindex="-1"><span>' +
        esc(ui.undo.text) +
        '<small>' +
        esc(tx('You can undo this until you close this page.')) +
        '</small></span><button type="button" data-act="undo">' +
        esc(tx('Undo')) +
        '</button>' +
        (ui.undo.all
          ? '<button type="button" class="p" data-act="fresh">' + esc(tx('Start fresh')) + '</button>'
          : '') +
        '</div>'
      : '')
  el.scrollTop = top
  el.querySelector<HTMLFormElement>('.mdEdit')?.addEventListener('submit', saveTag)
}
/** Draw, then go on where the finger or the keyboard was. */
function drawTo(sel: string) {
  draw()
  const x = el!.querySelector<HTMLElement>(sel)
  x?.focus({ preventScroll: true })
  x?.scrollIntoView({ block: 'nearest' })
}

let busy = false
async function doDelete(key: string) {
  if (busy) return
  busy = true
  try {
    const name = question(key).name,
      // a tag goes with every tag that was merged into it
      saved = key.startsWith('tag:') ? tagIndex(S.set.tags).get(key.slice(4)) : undefined
    const keys = saved ? allIds(saved.key, saved.e).map(id => 'tag:' + id) : [key]
    if (key === 'all' && !confirmMatches(ui.confirmWord)) return
    const signedOut = key === 'all' && !inAccount()
    const back = await erase(keys)
    if (signedOut) forgetAccount()
    const synced = await dataChanged()
    ui.ask = ''
    ui.confirmWord = ''
    if (key === 'all') {
      ui.undo = null
      ui.freshDone = inAccount()
        ? synced
          ? tx('Erased on this device and in the cloud. Your Google sign-in, language and theme stayed.')
          : tx('Erased on this device. Cloud and other devices will clear once you are back online.')
        : tx('Erased on this device. Your language and theme stayed.')
      load()
      el!.querySelector<HTMLElement>('.mdFreshDone')?.focus({ preventScroll: true })
      return
    }
    ui.undo = { text: tx('Deleted: {name}', { name }), back, all: false }
    load()
    el!.querySelector<HTMLElement>('.mdUndo')?.focus({ preventScroll: true })
  } finally {
    busy = false
  }
}
function saveTag(e: SubmitEvent) {
  e.preventDefault()
  const t = tags.find(x => x.id === (e.target as HTMLElement).dataset.tag)!,
    name = el!.querySelector<HTMLInputElement>('#mdName')!.value.trim(),
    into = el!.querySelector<HTMLSelectElement>('#mdInto')?.value
  if (into) mergeSaved(t.key, t.id, into)
  else if (name && name !== t.name) renameSaved(t.key, t.id, name, t)
  ui.edit = ''
  S.rowCache.clear()
  load()
  el!.querySelector<HTMLElement>('[data-tab="tags"]')?.focus({ preventScroll: true })
}

function onClick(e: Event) {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button')
  if (!b) return
  const d = b.dataset
  if (b.id === 'mdX') return close()
  if (d.what) {
    ui.what = d.what as What
    return drawTo('[data-what="' + d.what + '"]')
  }
  if (d.tab) {
    Object.assign(ui, { tab: d.tab, ask: '', edit: '' })
    return drawTo('[data-tab="' + d.tab + '"]')
  }
  if (d.day) {
    ui.open = ui.open === d.day ? '' : d.day
    ui.ask = ''
    return drawTo('[data-day="' + d.day + '"]')
  }
  if (d.ask) {
    ui.ask = ui.ask === d.ask ? '' : d.ask
    ui.edit = ''
    ui.confirmWord = ''
    ui.freshDone = ''
    return drawTo(ui.ask === 'all' ? '#mdConfirmWord' : '.mdAsk')
  }
  if (d.edit) {
    ui.edit = ui.edit === d.edit ? '' : d.edit
    ui.ask = ''
    return drawTo('#mdName')
  }
  if ('no' in d) {
    ui.ask = ui.edit = ''
    return drawTo('[data-tab="' + ui.tab + '"]')
  }
  if (d.do) return void doDelete(d.do)
  if (d.act === 'file' || d.act === 'csv') return void saveCopy(d.act, b)
  if (d.act === 'backup')
    return void exportAll().then(ok => {
      if (ok) b.innerHTML = esc(tx('Saved')) + ' ' + PX_CHECK
    })
  if (d.act === 'more') {
    ui.shown += PAGE * 2
    return draw()
  }
  if (d.act === 'undo' && ui.undo) {
    putBack(ui.undo.back)
    ui.undo = null
    dataChanged()
    load()
    return el!.querySelector<HTMLElement>('[data-tab="' + ui.tab + '"]')?.focus({ preventScroll: true })
  }
  if (d.act === 'fresh') {
    for (const k of [SETUP_DONE_KEY, SETUP_OFFERED_KEY, SKILL_SEEN_KEY]) removeKey(k)
    location.reload()
  }
}
function onInput(e: Event) {
  const t = e.target as HTMLInputElement
  if (t.id !== 'mdConfirmWord') return
  ui.confirmWord = t.value
  const go = el?.querySelector<HTMLButtonElement>('#mdEraseAllGo')
  if (go) go.disabled = !confirmMatches(ui.confirmWord)
}
function onChange(e: Event) {
  const t = e.target as HTMLInputElement
  if (t.id === 'mdFrom' || t.id === 'mdTo') {
    if (!t.value) return
    if (t.id === 'mdFrom') ui.from = t.value
    else ui.to = t.value
    // the wrong way round: the other end follows
    if (ui.from > ui.to) {
      if (t.id === 'mdFrom') ui.to = ui.from
      else ui.from = ui.to
    }
    return drawTo('#' + t.id)
  }
  if (t.id === 'mdAct') {
    ui.activity = t.value
    return drawTo('#mdAct')
  }
  if (t.id === 'mdDay' && t.value) {
    const i = rows.findIndex(r => r.date === t.value)
    ui.open = t.value
    ui.shown = Math.max(ui.shown, i + 1)
    ui.ask = ''
    drawTo(i < 0 ? '#mdDay' : '[data-day="' + t.value + '"]')
    if (i < 0)
      el!
        .querySelector('.mdGo')!
        .insertAdjacentHTML(
          'afterend',
          '<p class="mdSum" role="status">' + esc(tx('Nothing saved on that day.')) + '</p>',
        )
  }
}
