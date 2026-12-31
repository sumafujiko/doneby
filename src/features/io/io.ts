// Import and export in the doneby format: the import sheet (paste, open, drop) with its preview, downloads, and the
// texts for an AI. What an import does is worked out in core/exchange.ts; this file shows it.
import type { Change } from '../../core/apply'
import type { DonebyFile, Module, Note, PlanItem } from '../../core/format'
import type { Day, Item, Status } from '../../core/types'
import { checkFile } from '../../core/format'
import {
  allDays,
  allFile,
  applyImport,
  compareWithDevice,
  dayFile,
  fileActivities,
  likelyTarget,
  outlook,
  planForAI,
  tagsForAI,
  planningModules,
  previewImport,
  readBackup,
  restoreBackup,
  targetDay,
  type Backup,
  type Target,
} from '../../core/exchange'
import { isBlankDay } from '../../core/backup'
import type { Preview } from '../../core/exchange'
import { UNREAD, UNSURE, looksLikeCard, readCard } from '../../core/card'
import { learned } from '../../core/learn'
import { GUIDE_URL, OWN_WORDS, STARTS, changePrompt, planningPrompt } from '../../core/prompt'
import { readText } from '../../core/repair'
import { sizeName, valueText, fieldsFor } from '../../core/modules'
import {
  D,
  DATE,
  LIVE_DATE,
  isNight,
  editOwnsToday,
  isRep,
  liveDay,
  title,
  tomorrowDate,
  viewDate,
} from '../../core/plan'
import { eventsReady, eventsSaved } from '../../core/events'
import { S } from '../../core/state'
import { typeOf } from '../../core/taskType'
import { listDays } from '../../core/store'
import { hm, hmin, parseLocalDate } from '../../core/time'
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { render } from '../render'
import { md } from '../settings/settings'
import { box, closeSheet, openSheet, sheet } from '../sheets/sheet'
import { buttonSays } from '../sheets/tile'
import { bedTimeFor } from '../../core/usual'
import { askedFor, askedInEdit, forgetTalk, openTalk } from './talk'
import { rarityDef } from '../../core/themes'
import { leafRarity } from '../themes/rarity'
import { growTree, treeHTML } from './treePreview'
import { showNote, showUndoToast } from '../spine/rowfx'
import { navigateDay } from '../spine/scale'
import { shortDay, tx } from '../settings/lang'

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
    if (btn) buttonSays(btn, label)
    return true
  } catch (e) {
    if (btn) buttonSays(btn, tx('Copy failed'))
    return false
  }
}

// ---- export ----
const dayName = (d: Day) =>
  S.drafting && d === S.draft ? 'doneby plan.doneby.json' : 'doneby ' + d.date + '.doneby.json'
const fileText = (d: Day) => JSON.stringify(dayFile(d), null, 2)

export const exportToday = () => {
  const d = liveDay()
  return downloadText('doneby ' + d.date + '.doneby.json', JSON.stringify(dayFile(d), null, 2))
}
export async function exportAll() {
  await eventsReady
  let days = allDays()
  if (S.db) {
    try {
      const q = await S.db.collection('days').get()
      const by = new Map<string, Day>()
      q.docs.forEach((x: any) => {
        const d = x.data() as Day
        if (d && d.date) by.set(d.date, d)
      })
      for (const d of days) if (!by.has(d.date) || S.days.has(d.date)) by.set(d.date, d)
      days = [...by.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
    } catch (e) {}
  }
  return downloadText('doneby export ' + DATE + '.doneby.json', JSON.stringify(allFile(days), null, 2))
}
/** Today for an AI: the readable summary plus the file. */
export const copyTodayForAI = (btn: HTMLElement) => {
  const d = liveDay()
  return copy(
    md(d) +
      '\n\nThe same day as a doneby file (format: ' +
      GUIDE_URL +
      '):\n```json\n' +
      JSON.stringify(dayFile(d), null, 1) +
      '\n```\n',
    btn,
  )
}

/** The day the prompt plans: the one on screen, or today when that is a past day. */
const promptTarget = (): Target => (S.drafting ? 'draft' : viewDate() > LIVE_DATE ? viewDate() : LIVE_DATE)
/** The day a plan is asked for now, given what was said at night ("tonight" or "tomorrow"). */
export function promptText(target: Target = promptTarget()) {
  const date = target === 'draft' ? '' : target
  return planningPrompt({
    day: date && parseLocalDate(date).toLocaleDateString('en-GB', { weekday: 'long' }) + ' ' + date,
    now: date === LIVE_DATE ? hm(Date.now()) : '',
    night: isNight(),
    wake: S.set.wakeTime,
    bed: bedTimeFor(date || LIVE_DATE),
    modules: planningModules(),
    plan: planForAI(target),
    usual: usualTimes(),
    tags: tagsForAI(),
    skipped: skippedLately(),
  })
}
/** Is there something on this day an AI could change? */
export const canChange = () => targetDay(promptTarget()).items.some(i => !i.draft && i.status === 'todo')
/** The day as it is now, as a card with its ticks and times, and how to change it. Ends where the person's words go. */
export function changeText() {
  const target = promptTarget(),
    date = target === 'draft' ? '' : target,
    plan = planForAI(target)
  if (!plan) return promptText()
  const day = targetDay(target),
    o = outlook(day, day.date),
    today = date === LIVE_DATE,
    doing = today && S.timer && day.items.find(i => i.id === S.timer!.id.split('#')[0])
  return changePrompt({
    day: date && parseLocalDate(date).toLocaleDateString('en-GB', { weekday: 'long' }) + ' ' + date,
    now: today ? hm(Date.now()) : '',
    night: isNight(),
    bed: bedTimeFor(date || LIVE_DATE),
    doing: doing ? title(doing) : '',
    done: Object.keys(o.starts).length ? hm(o.done) : '',
    modules: planningModules(),
    tags: tagsForAI(),
    plan,
  })
}
/** The prompt that turns a loose description of a day into a plan, with my activities, plan and last week. */
export const copyPlanningPrompt = (btn: HTMLElement) =>
  copy(promptText(), btn, tx('Copied') + ' ' + PX_CHECK + ' ' + tx('now paste it into your AI'))

/** How long my activities really take, from the times doneby trusts. */
function usualTimes() {
  const name = new Map(planningModules().map(m => [m.id, m.name]))
  return [...learned()].map(([k, l]) => {
    const [id, set] = k.split('|')
    return { name: (name.get(id) || id) + (set ? ' (one set)' : ''), minutes: l.usual }
  })
}
/** What was skipped in the last two weeks, most often first. */
function skippedLately() {
  const n = new Map<string, number>()
  for (const d of listDays()
    .filter(d => d.date < DATE)
    .slice(-14))
    for (const i of d.items)
      if (i.status === 'dropped' && !i.draft) n.set(title(i), (n.get(title(i)) || 0) + 1)
  return [...n]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([t]) => t)
}

// ---- import: the sheet ----
/** What is in the box. Kept when the sheet closes by accident, until it is imported. */
let typed = ''
/** The choices made in the preview. */
const pick = { target: null as Target | null, mods: false, days: false, settings: false }
let file: DonebyFile | null = null
let backup: Backup | null = null
let notes: Note[] = []

/** The welcome page, the first setup or a preview is in the way: importing would happen out of sight. */
const busy = () =>
  !!document.querySelector('#landing, #guide') ||
  (!sheet.hidden && box.classList.contains('obBox')) ||
  S.onboardingReplay ||
  S.preview
let waiting: string | null = null
function whenFree(text: string) {
  const first = waiting === null
  waiting = text
  showNote(tx('Your plan is kept. It opens after this.'))
  if (!first) return
  const timer = setInterval(() => {
    // also wait for a sheet that is still closing: it would take the new one with it
    if (busy() || !sheet.hidden || waiting === null) return
    clearInterval(timer)
    const t = waiting
    waiting = null
    openImport(t)
  }, 400)
}

/** What was copied, or null when the browser won't say. Call it right in the tap: browsers only allow it there. */
export const readClip = async (): Promise<string | null> => {
  try {
    return await navigator.clipboard.readText()
  } catch (e) {
    return null
  }
}
/** "Paste my plan": straight to the preview, or to a big box that says what to do. */
export async function pastePlan(clip = readClip()) {
  const text = await clip
  if (text === null) return openImport(undefined, 'refused')
  if (!text.trim()) return openImport(undefined, 'empty')
  openImport(text)
}

export function openImport(text?: string, why?: 'refused' | 'empty') {
  if (text && busy()) return whenFree(text)
  if (text) typed = text
  // it was asked for in Edit, and doneby was opened again since: back to where its answer goes
  if (text && askedInEdit() && S.screen !== 'edit') {
    S.screen = 'edit'
    S.rowCache.clear()
    render()
  }
  box.classList.remove('obBox', 'iWide')
  box.innerHTML =
    '<div class="iBox"><h4>' +
    tx('Paste my plan') +
    '</h4><p class="iHint' +
    (why ? ' why' : '') +
    '">' +
    (why === 'refused'
      ? matchMedia('(pointer: coarse)').matches
        ? tx('Your browser won’t let doneby paste by itself. Hold your finger in the box and choose Paste.')
        : tx('Your browser won’t let doneby paste by itself. Click in the box and press Ctrl+V.')
      : why === 'empty'
        ? tx(
            'Nothing is copied yet. Go back to your AI, tap Copy on the plan card, then tap Paste my plan again.',
          )
        : tx('Paste an AI’s answer, or open a doneby file.')) +
    '</p><textarea class="itx" id="iT" rows="5" spellcheck="false" placeholder="' +
    tx('Paste here') +
    '" aria-label="' +
    tx('An AI’s answer or a doneby file') +
    '"></textarea><div class="iRow"><button id="iOpen">' +
    tx('Open a file…') +
    '</button><button id="iClr" hidden>' +
    tx('Clear') +
    '</button><button id="iTalk">' +
    tx(canChange() ? 'Change with AI' : 'Plan with AI') +
    '</button><input type="file" id="iF" accept=".json,.txt,.md,application/json,text/plain" hidden></div>' +
    '<div id="iOut" class="iOut" aria-live="polite"></div><div class="iActs" id="iActs"></div></div>'
  openSheet()
  const ta = $('iT')
  let tm = 0
  ta.oninput = () => {
    typed = ta.value
    clearTimeout(tm)
    tm = window.setTimeout(() => check(typed), 250)
  }
  const set = (t: string) => {
    ta.value = typed = t
    check(t)
  }
  $('iOpen').onclick = () => $('iF').click()
  $('iF').onchange = async () => {
    const f = $('iF').files![0]
    if (f) set(await f.text())
  }
  $('iClr').onclick = () => {
    set('')
    ta.focus()
  }
  $('iTalk').onclick = () => openTalk(canChange() ? 'change' : 'plan')
  set(typed)
  if (!typed) ta.focus()
}

/** How the copied instructions begin: pasted back here by mistake. */
const lead = (s: string) => '<p class="iSum">' + s + '</p>'
const noteLine = (n: Note) => '<li>' + esc(tx(n.text, n.vars)) + '</li>'

function check(text: string) {
  file = backup = null
  notes = []
  Object.assign(pick, { target: null, mods: false, days: false, settings: false })
  $('iClr').hidden = !text
  $('iTalk').hidden = !!text
  $('iT').parentElement!.classList.toggle('ok', false)
  $('iOut').innerHTML = ''
  actions([])
  if (!text.trim()) return
  // a whole chat was copied: what comes after the instructions is the answer
  const own = Math.max(...OWN_WORDS.map(w => text.lastIndexOf(w))),
    mine = STARTS.some(s => text.includes(s))
  if (mine) text = own < 0 ? '' : text.slice(own)
  const read = readText(text)
  let cardNotes: Note[] = []
  let r = checkFile(read.value)
  if (!r.ok && !looksLikePlan(text)) {
    const known = planningModules().map(m => m.name.trim().toLowerCase()),
      card = readCard(text, { today: LIVE_DATE, known: n => known.includes(n.trim().toLowerCase()) })
    if (!card) {
      $('iOut').innerHTML = mine
        ? '<p class="iErr">' +
          tx(
            'That is the text for your AI, not your plan. Paste it into your AI first and tell it about your day.',
          ) +
          '</p>'
        : '<p class="iErr">' +
          tx('This isn’t a plan yet. In your AI, tap Copy on the plan card, then paste it here.') +
          '</p>' +
          lead(tx('No card yet? Tell your AI: “Give me the plan card.”'))
      return
    }
    cardNotes = card.notes || []
    r = checkFile({ doneby: 2, plan: card.plan, ...(card.note ? { note: card.note } : {}) })
    read.cut = read.repaired = false
    read.several = card.several
  }
  if (!r.ok) {
    $('iOut').innerHTML =
      '<p class="iErr">' +
      tx('This can’t be imported yet.') +
      '</p><ul class="iErrs">' +
      r.problems.slice(0, 12).map(noteLine).join('') +
      '</ul>' +
      (r.problems.length && read.value !== undefined
        ? lead(tx('Tell the AI what is missing and paste its new answer.'))
        : lead(tx('A plan starts with { and ends with }. Copy the AI’s whole answer.')))
    return
  }
  file = r.file!
  if (read.cut)
    notes.push({
      kind: 'warn',
      text: tx('The answer was cut off: check the last tasks, some may be missing.'),
    })
  if (read.several)
    notes.push({ kind: 'warn', text: tx('There were several plans in the text: this is the last one.') })
  if (read.repaired) notes.push({ kind: 'fix', text: tx('Small mistakes in the file were repaired.') })
  notes.push(...cardNotes, ...r.notes)
  $('iT').parentElement!.classList.toggle('ok', true)
  if (Array.isArray(file.days)) {
    backup = readBackup(file)
    // a device nobody has used yet takes everything as it is
    pick.settings = !allDays().some(d => !isBlankDay(d))
    return drawBackup()
  }
  if (file.plan) {
    if (nightAsks(file)) return askNight()
    pick.target = (!file.plan.change && askedFor()) || likelyTarget(file)
  }
  draw()
}

/** After midnight a plan without a date, or with the date of the calendar, may be for tonight or for after sleeping. */
const nightAsks = (f: DonebyFile) =>
  isNight() &&
  !S.drafting &&
  !f.plan!.change &&
  f.kind !== 'day' &&
  viewDate() === LIVE_DATE &&
  f.plan!.date !== LIVE_DATE &&
  (!f.plan!.date || f.plan!.date === tomorrowDate()) &&
  !askedFor()
/** One question, one tap; the days stay above the plan for changing it. */
function askNight() {
  $('iOut').innerHTML = '<p class="iSum">' + esc(tx('Is this plan for tonight or for tomorrow?')) + '</p>'
  const go = (t: Target) => () => {
    pick.target = t
    draw()
  }
  actions([
    { id: 'iTonight', main: true, label: tx('Tonight'), small: tx('from now on'), go: go(LIVE_DATE) },
    {
      id: 'iTomorrow',
      main: true,
      label: tx('Tomorrow'),
      small: tx('after sleeping'),
      go: go(tomorrowDate()),
    },
  ])
}

type Act = { id: string; label: string; small?: string; main?: boolean; off?: boolean; go: () => void }
function actions(list: Act[]) {
  $('iActs').innerHTML =
    list
      .map(
        a =>
          '<button id="' +
          a.id +
          '"' +
          (a.main ? ' class="p"' : '') +
          (a.off ? ' disabled' : '') +
          '>' +
          a.label +
          (a.small ? '<small>' + a.small + '</small>' : '') +
          '</button>',
      )
      .join('') +
    '<button id="cx">' +
    tx('Cancel') +
    '</button>'
  for (const a of list) $(a.id).onclick = a.go
  $('cx').onclick = closeSheet
}

// ---- import: a plan ----
/** From Edit a plan for today goes into its copy, to be reviewed and saved there. */
const draftTarget = (t: Target) => t === LIVE_DATE && editOwnsToday()
const dayLabel = (t: Target) =>
  t === 'draft'
    ? tx('plan without a date')
    : t === LIVE_DATE
      ? tx(isNight() ? 'tonight' : 'today')
      : t === tomorrowDate()
        ? tx('tomorrow')
        : shortDay(parseLocalDate(t))

const sizeWord = (it: Item) => tx(sizeName(it.w))
export const lenText = (it: Item, fill?: number) =>
  it.kind === 'fill'
    ? fill === undefined
      ? tx('fills the gap')
      : fill
        ? hmin(fill)
        : tx('no room left')
    : it.until && fill
      ? '~' + hmin(fill)
      : (it.kind === 'open' ? '~' : '') + plainLen(it)
const plainLen = (it: Item) =>
  (isRep(it) ? it.reps + '×' + it.m + 'm' : it.m + 'm') +
  (typeOf(it) === 'counter' ? ' · ' + it.goal + (it.unit ? ' ' + tx(it.unit) : '') : '')

/** The names of a guessed or changed field, in the app's language. */
const FIELD_NAMES: Record<string, () => string> = {
  minutes: () => tx('length'),
  start: () => tx('start time'),
  doneat: () => tx('when it was done'),
  reps: () => tx('sets'),
  bed: () => tx('bedtime'),
  gap: () => tx('breaks'),
  breakbefore: () => tx('breaks'),
  rest: () => tx('rest'),
  size: () => tx('size'),
  goal: () => tx('goal'),
  name: () => tx('name'),
  module: () => tx('activity'),
  wake: () => tx('wake up'),
  values: () => tx('details'),
  checks: () => tx('steps'),
  kind: () => tx('length'),
  tag: () => tx('tag'),
  around: () => tx('start time'),
  until: () => tx('until when'),
  during: () => tx('during what'),
  priority: () => tx('how important'),
  block: () => tx('part of the day'),
}
const guessText = (all: string[], it?: Item) => {
  const fields = it ? fieldsFor(it) : [],
    nameOf = (k: string) => {
      const key = k.replace(/^values\./, ''),
        label = fields.find(f => f.key === key)?.label || key
      return FIELD_NAMES[k.trim().toLowerCase()]?.() ?? tx(label)
    },
    say = (word: string, keys: string[]) => {
      const names = [...new Set(keys.filter(Boolean).map(nameOf))]
      return keys.length ? word + (names.length ? ': ' + names.join(', ') : '') : ''
    },
    unsure = all.filter(k => k.startsWith(UNSURE)),
    g = all.filter(k => k !== UNREAD && !unsure.includes(k))
  return (
    [
      say(tx('guess'), g),
      say(
        tx('not confirmed'),
        unsure.map(k => k.slice(UNSURE.length + 1)),
      ),
    ]
      .filter(Boolean)
      .join(' · ') || tx('please check')
  )
}

/** What is different about a changed task: "14:00 → 15:00, 45m → 60m". */
export function differences(was: Item, it: Item, moved = false): string[] {
  const out: string[] = [],
    from = (a: string, b: string) => a !== b && out.push(a + ' → ' + b)
  from(title(was), title(it))
  const when = (i: Item) => (i.at ? hm(i.at) : i.around ? '~' + hm(i.around) : tx('no fixed time'))
  from(when(was), when(it))
  if ((was.until || 0) !== (it.until || 0) && it.until) out.push(tx('until {t}', { t: '~' + hm(it.until) }))
  from(tx(rarityDef(leafRarity(was)).hint), tx(rarityDef(leafRarity(it)).hint))
  if (was.block !== it.block) from(was.block ? tx(was.block) : '–', it.block ? tx(it.block) : '–')
  from(lenText(was), lenText(it))
  from(sizeWord(was), sizeWord(it))
  const word = (on: boolean, s: string) => on && out.push(s)
  const diff = (k: keyof Item) => JSON.stringify(was[k]) !== JSON.stringify(it[k])
  word(diff('gb') || diff('gbt'), tx('breaks'))
  word(diff('rest'), tx('rest'))
  word(diff('values') || diff('tag') || diff('tagUrl'), tx('details'))
  word(diff('checks'), tx('steps'))
  word(diff('d'), tx('note'))
  word(diff('group'), tx('group'))
  if (was.status === 'done' && it.status === 'todo') out.push(tx('open again'))
  else if (it.status === 'done' || diff('repsDone') || diff('count')) out.push(tx('ticks'))
  if (moved && !out.length && !diff('parent')) out.push(tx('other place in the day'))
  return out
}

const KIND_WORD = { clock: 'fixed length', open: 'open', fill: 'fills the gap' } as const
const kindWord = (it: Item) => {
  const k = KIND_WORD[it.kind || 'clock']
  return tx(k)
}
/** What one tap can change on a task of the pasted plan. */
function tools(c: Change) {
  const it = c.item
  const gone = c.kind === 'removed'
  if (c.from === undefined || (it.status !== 'todo' && !gone)) return ''
  const b = (a: string, label: string, face: string, cls = '') =>
    '<button type="button"' +
    (cls && ' class="' + cls + '"') +
    ' data-a="' +
    a +
    '" data-i="' +
    c.from +
    '" aria-label="' +
    esc(label + ': ' + title(it)) +
    '">' +
    face +
    '</button>'
  // a change card takes it off the day: one tap leaves it on
  if (gone) return '<div class="iTools">' + b('drop', tx('Keep it'), esc(tx('Keep it')), 'keep') + '</div>'
  return (
    '<div class="iTools">' +
    (it.at || file?.plan?.change ? '' : b('up', tx('Earlier'), '↑') + b('down', tx('Later'), '↓')) +
    (it.kind === 'fill' ? '' : b('less', tx('Shorter'), '−') + b('more', tx('Longer'), '+')) +
    (isRep(it) ? '' : b('kind', tx('length'), esc(kindWord(it)))) +
    b('drop', tx('Leave it out'), '✕') +
    '</div>'
  )
}
/** The tasks still to do, in the order the preview shows them: numbers of the plan's tasks. */
let shown: number[] = []
let changes: Change[] = []
/** How the preview shows the plan: the real tree, or the list where it can be trimmed. */
let view: 'tree' | 'list' = 'tree'
/** A small change is shown as its lines first; the tree is one tap away. */
let changeView: 'tree' | 'list' = 'list'
const viewNow = () => (file?.plan?.change ? changeView : view)
/** What a change card says about the day itself: "bedtime 23:00". */
const dayLines = (f: DonebyFile) => {
  const p = f.plan!,
    say = (name: string, v: string) =>
      '<li class="i-changed"><b class="iAt"></b><span>' + esc(name) + '</span><b>' + esc(v) + '</b></li>'
  return (
    (p.wake ? say(tx('wake up'), p.wake) : '') +
    (p.start ? say(tx('start time'), p.start) : '') +
    (p.bed ? say(tx('bedtime'), p.bed) : '') +
    (p.gap != null ? say(tx('breaks'), hmin(p.gap)) : '')
  )
}
function trim(act: string, i: number, it: Item) {
  const items = file!.plan!.items,
    pi = items[i],
    set = (p: Partial<PlanItem>) => {
      items[i] = { ...pi, ...p, guessed: pi.guessed?.filter(g => !['minutes', 'kind', 'reps'].includes(g)) }
    }
  if (act === 'drop') items.splice(i, 1)
  else if (act === 'less' || act === 'more') {
    const m = act === 'more' ? Math.floor(it.m / 5) * 5 + 5 : Math.ceil(it.m / 5) * 5 - 5
    set({ minutes: Math.min(600, Math.max(5, m)), ...(isRep(it) ? { reps: it.reps } : {}) })
  } else if (act === 'kind') {
    const order = ['clock', 'open', 'fill'] as const
    set({ kind: order[(order.indexOf(it.kind || 'clock') + 1) % 3], minutes: it.m })
  } else {
    const to = shown[shown.indexOf(i) + (act === 'up' ? -1 : 1)]
    if (to === undefined) return i
    items.splice(i, 1)
    items.splice(to, 0, { ...pi, block: file!.plan!.blocks ? items[to - (to > i ? 1 : 0)]?.block : pi.block })
    return to
  }
  return i
}

/** The day as it would be, for the lines of the list. */
let preview: Preview | null = null

function row(c: Change, start?: number, fill?: number) {
  const it = c.item,
    diffs = c.was ? differences(c.was, it, c.kind === 'changed' && !!file?.plan?.change) : [],
    done = it.status === 'done',
    tag =
      c.kind === 'new'
        ? tx(done ? 'done' : 'new')
        : c.kind === 'changed' && diffs.length
          ? tx(done ? 'done' : 'changed')
          : c.kind === 'removed'
            ? tx('removed')
            : c.kind === 'kept'
              ? it.status === 'done'
                ? tx('done')
                : it.status === 'dropped'
                  ? tx('skipped')
                  : tx('kept')
              : ''
  const host = it.parent && preview?.day.items.find(i => i.id === it.parent)
  const more = [
    host ? tx('during {name}', { name: title(host) }) : '',
    valueText(it),
    c.guessed?.includes(UNREAD) ? it.d || '' : '',
    it.checks?.length ? it.checks.map(k => (k.ok ? '✓ ' : '') + k.t).join(', ') : '',
    it.tag || '',
    diffs.join(', '),
    preview?.late.includes(it.id) && c.kind !== 'removed' ? '! ' + tx('after bedtime') : '',
  ].filter(Boolean)
  return (
    '<li class="i-' +
    c.kind +
    '"><b class="iAt' +
    (it.at ? ' pin' : '') +
    '">' +
    (start
      ? (it.around && !it.at ? '~' : '') + hm(start)
      : c.kind === 'removed'
        ? '–'
        : done
          ? it.doneAt && !it.early
            ? hm(it.doneAt)
            : it.doneAbout
              ? esc(tx(it.doneAbout))
              : '✓'
          : '') +
    '</b><span>' +
    (it.ic ? esc(it.ic) + ' ' : '') +
    esc(title(it)) +
    (more.length ? '<i>' + esc(more.join(' · ')) + '</i>' : '') +
    (c.guessed?.length ? '<i class="iGuess">' + esc(guessText(c.guessed, it)) + '</i>' : '') +
    '</span><b>' +
    esc(lenText(it, fill)) +
    (tag ? '<small>' + tag + '</small>' : '') +
    '</b>' +
    tools(c) +
    '</li>'
  )
}

/** On/off line in the preview. */
const option = (id: string, on: boolean, label: string) =>
  '<label class="iOpt"><input type="checkbox" id="' +
  id +
  '"' +
  (on ? ' checked' : '') +
  '><span>' +
  label +
  '</span></label>'

function draw() {
  const f = file!,
    acts = fileActivities(f)
  let h = f.note ? '<p class="iNote">' + esc(f.note) + '</p>' : ''
  const buttons: Act[] = []
  if (f.plan) {
    const target = pick.target!,
      p = previewImport(f, { target, mode: 'update' }),
      small = !!f.plan.change,
      touched = p.changes.filter(c => c.kind === 'new' || c.kind === 'changed' || c.kind === 'removed'),
      idle = small && !touched.length && !dayLines(f),
      here = targetDay(target).items.some(i => !i.draft && i.status !== 'dropped')
    const targets = [
      ...new Set(
        [S.drafting ? 'draft' : viewDate(), LIVE_DATE, tomorrowDate(), f.plan.date || LIVE_DATE].filter(
          t => t === 'draft' || t >= LIVE_DATE || t === target || t === f.plan!.date,
        ),
      ),
    ].sort()
    h +=
      '<div class="chips iDays" role="group" aria-label="' +
      tx('Which day') +
      '">' +
      targets
        .map(
          t =>
            '<button data-v="' +
            t +
            '" aria-pressed="' +
            (t === target) +
            '">' +
            esc(dayLabel(t)) +
            '</button>',
        )
        .join('') +
      '</div>'
    if (f.plan.date && f.plan.date < LIVE_DATE && target !== f.plan.date)
      h += lead(tx('The file says {day}.', { day: esc(shortDay(parseLocalDate(f.plan.date))) }))
    const open = Object.keys(p.starts).length,
      n = (k: Change['kind']) => p.changes.filter(c => c.kind === k).length
    h += lead(
      open
        ? tx(open === 1 ? '1 task to do · done by {t}' : '{n} tasks to do · done by {t}', {
            n: open,
            t: '<b>' + hm(p.done) + '</b>',
          })
        : tx('Nothing left to do on this day'),
    )
    if (small) h += lead(tx(idle ? 'This changes nothing on this day.' : 'Everything else stays as it is.'))
    else if (here && n('removed'))
      h += lead(
        tx(n('removed') === 1 ? '1 task will be removed' : '{n} tasks will be removed', { n: n('removed') }),
      )
    if (f.plan.guessed?.length) h += '<p class="iSum iGuess">' + esc(guessText(f.plan.guessed)) + '</p>'
    if (p.warnings.length) h += '<ul class="iWarn">' + p.warnings.map(noteLine).join('') + '</ul>'
    // kept first, then in the order the day will run, then what goes
    const at = (c: Change): number => {
      // what is done during a task comes right under it
      const host = c.kind !== 'removed' && c.item.parent && p.changes.find(x => x.item.id === c.item.parent)
      if (host && !host.item.parent) return at(host) + 1e-4
      return c.kind === 'removed'
        ? Infinity
        : c.item.status !== 'todo'
          ? (c.item.doneAt || 0) / 1e6
          : (p.starts[c.item.id] ?? 1)
    }
    preview = p
    const sorted = (small ? touched : p.changes).slice().sort((a, b) => at(a) - at(b) || 0)
    changes = sorted
    shown = sorted.filter(c => c.item.status === 'todo' && c.from !== undefined).map(c => c.from!)
    let part: string | undefined
    const head = (c: Change) => {
      if (c.kind === 'removed' || (c.item.block || '') === (part || '')) return ''
      part = c.item.block
      const by = p.day.blocks?.find(b => b.name === part)?.by
      return part
        ? '<li class="iPart">' + esc(tx(part)) + (by ? ' · ' + esc(tx('until {t}', { t: by })) : '') + '</li>'
        : ''
    }
    const guesses = p.changes.some(c => c.guessed?.length)
    h +=
      '<div class="chips iView" role="group" aria-label="' +
      tx('Show the plan as') +
      '">' +
      (['tree', 'list'] as const)
        .map(
          v =>
            '<button data-view="' +
            v +
            '" aria-pressed="' +
            (v === viewNow()) +
            '">' +
            tx(v === 'tree' ? 'as a tree' : 'as a list') +
            '</button>',
        )
        .join('') +
      '</div>'
    if (viewNow() === 'tree')
      h +=
        lead(
          tx('To change a task, use the list.') +
            (guesses ? ' <span class="iGuess">' + tx('is guessed or not confirmed.') + '</span>' : ''),
        ) + treeHTML(p, target)
    else
      h +=
        '<ol class="iList">' +
        (small ? dayLines(f) : '') +
        sorted
          .map(
            c => head(c) + row(c, c.kind === 'removed' ? undefined : p.starts[c.item.id], p.fills[c.item.id]),
          )
          .join('') +
        '</ol>'
    const go = (mode: 'update' | 'append') => () => finish(target, mode)
    buttons.push({
      id: 'iRep',
      main: true,
      off: idle,
      label: small ? tx('Make this change') : here ? tx('Update the plan') : tx('Use this plan'),
      small: draftTarget(target)
        ? tx('today changes when you save')
        : here
          ? tx('what is done stays done')
          : undefined,
      go: go('update'),
    })
    if (here && !small) {
      const a = previewImport(f, { target, mode: 'append' })
      buttons.push({
        id: 'iApp',
        label: tx('Add to the end'),
        small: tx('done by {t}', { t: hm(a.done) }),
        go: go('append'),
      })
    }
  }
  if (acts.fresh.length)
    h += lead(tx('New activities: {names}', { names: esc(acts.fresh.map(m => m.name).join(', ')) }))
  if (acts.differ.length)
    h += option(
      'iMods',
      pick.mods,
      tx('Also change these activities of yours: {names}', {
        names: esc(acts.differ.map(m => m.name).join(', ')),
      }),
    )
  if (!f.plan) {
    const none = !acts.fresh.length && !(acts.differ.length && pick.mods)
    if (!acts.fresh.length && !acts.differ.length) h += lead(tx('You already have these activities.'))
    buttons.push({
      id: 'iRep',
      main: true,
      off: none,
      label: tx('Save the activities'),
      go: () => finish(null),
    })
  }
  h += noteList()
  $('iOut').innerHTML = h
  box.classList.toggle('iWide', !!f.plan && viewNow() === 'tree')
  growTree($('iOut'))
  actions(buttons)
  $('iOut')
    .querySelectorAll<HTMLElement>('.iView button')
    .forEach(b => {
      b.onclick = () => {
        if (f.plan?.change) changeView = b.dataset.view as typeof view
        else view = b.dataset.view as typeof view
        draw()
        $('iOut').querySelector<HTMLElement>('.iView [aria-pressed="true"]')?.focus()
      }
    })
  $('iOut')
    .querySelectorAll<HTMLElement>('.iDays button')
    .forEach(b => {
      b.onclick = () => {
        pick.target = b.dataset.v!
        draw()
        $('iOut').querySelector<HTMLElement>('.iDays [aria-pressed="true"]')?.focus()
      }
    })
  $('iOut')
    .querySelectorAll<HTMLElement>('.iTools button')
    .forEach(b => {
      b.onclick = () => {
        const act = b.dataset.a!,
          i = +b.dataset.i!,
          to = trim(act, i, changes.find(c => c.from === i)!.item)
        draw()
        $('iOut')
          .querySelector<HTMLElement>('[data-a="' + act + '"][data-i="' + to + '"]')
          ?.focus()
      }
    })
  bindOption('iMods', on => (pick.mods = on), draw)
}
function bindOption(id: string, set: (on: boolean) => void, redraw: () => void) {
  const el = document.getElementById(id) as HTMLInputElement | null
  if (el)
    el.onchange = () => {
      set(el.checked)
      redraw()
      document.getElementById(id)?.focus()
    }
}
/** What was repaired or left out: open when something is missing, folded when it was only tidied. */
function noteList() {
  if (!notes.length) return ''
  const lost = notes.some(n => n.kind !== 'fix')
  return (
    '<details class="iFix"' +
    (lost ? ' open' : '') +
    '><summary>' +
    tx(notes.length === 1 ? '1 note about the file' : '{n} notes about the file', { n: notes.length }) +
    '</summary><ul>' +
    notes.slice(0, 40).map(noteLine).join('') +
    '</ul></details>'
  )
}

function finish(target: Target | null, mode: 'update' | 'append' = 'update') {
  const f = file!,
    acts = fileActivities(f),
    mods: Module[] = acts.fresh.concat(pick.mods ? acts.differ : [])
  // worked out again: the clock has moved since the preview was drawn
  const p = target ? previewImport(f, { target, mode }) : null
  const undo = applyImport(target ?? LIVE_DATE, p, mods, navigateDay),
    draft = !!target && draftTarget(target)
  typed = ''
  forgetTalk()
  redraw()
  closeSheet()
  showUndoToast(
    p
      ? tx(
          draft
            ? 'It’s in your changes. Look it over, then save.'
            : f.plan!.change
              ? 'Plan changed'
              : 'Plan imported',
        )
      : tx('Activities saved'),
    () => {
      undo()
      redraw()
    },
    'iUndo',
    15000,
    // not right yet? The next step is to say so
    p && canChange()
      ? { id: 'iChange', label: tx('Change with AI'), go: () => openTalk('change') }
      : undefined,
  )
}
function redraw() {
  $('list').innerHTML = ''
  S.rowCache.clear()
  render()
}
/** Like the short Undo note after a swipe, but it stays long enough to look the plan over. */
// ---- import: a backup ----
function drawBackup() {
  const b = backup!,
    d = compareWithDevice(b),
    all = b.days.length
  let h =
    lead('<b>' + tx(all === 1 ? 'A backup with 1 day' : 'A backup with {n} days', { n: all }) + '</b>') +
    '<ul class="iWarn iPlain">' +
    [
      d.added.length && tx('New here: {n}', { n: d.added.length }),
      d.same && tx('The same here: {n}', { n: d.same }),
      d.differ.length &&
        tx('Different here: {n}', { n: d.differ.length }) +
          ' (' +
          esc(
            d.differ
              .slice(0, 5)
              .map(x => shortDay(parseLocalDate(x.date)))
              .join(', '),
          ) +
          (d.differ.length > 5 ? '…' : '') +
          ')',
    ]
      .filter(Boolean)
      .map(s => '<li>' + s + '</li>')
      .join('') +
    '</ul>'
  if (d.differ.length) h += option('iDays', pick.days, tx('Use the backup for days that are different here'))
  if (d.settingsDiffer) h += option('iSet', pick.settings, tx('Use the settings from the backup'))
  h += lead(tx('Your saved plans and activities stay. Missing ones are added.')) + noteList()
  $('iOut').innerHTML = h
  bindOption('iDays', on => (pick.days = on), drawBackup)
  bindOption('iSet', on => (pick.settings = on), drawBackup)
  let armed = false
  const go = async () => {
    // replacing days can't be undone, so it takes a second tap
    if (pick.days && d.differ.length && !armed) {
      armed = true
      $('iRep').innerHTML =
        tx('Tap again') +
        '<small>' +
        tx(d.differ.length === 1 ? '1 day here is replaced' : '{n} days here are replaced', {
          n: d.differ.length,
        }) +
        '</small>'
      return
    }
    const failed = restoreBackup(b, { replaceDays: pick.days, theirSettings: pick.settings })
    if (!(await eventsSaved())) failed.push('events')
    if (failed.length) {
      $('iOut').innerHTML =
        '<p class="iErr">' +
        tx('This device is out of space: {n} parts of the backup could not be saved. Keep the file.', {
          n: failed.length,
        }) +
        '</p>'
      return actions([{ id: 'iRep', main: true, label: tx('OK'), go: () => location.reload() }])
    }
    typed = ''
    location.reload()
  }
  actions([{ id: 'iRep', main: true, label: tx('Bring it back'), go }])
}

/** Does pasted text look like a plan? */
const looksLikePlan = (s: string) =>
  /[{[]/.test(s) && /["“”'„]?\b(doneby|plan|items|tasks|modules)["“”']?\s*:/.test(s)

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
    if (!/\.(json|txt|md)$/i.test(f.name) && !/json|^text\//i.test(f.type))
      return showNote(tx('doneby can only open .json and text files'))
    openImport(await f.text())
  })
  document.addEventListener('paste', e => {
    const t = e.target as HTMLElement | null
    if (t && t.closest && t.closest('input,textarea,[contenteditable]')) return
    const text = e.clipboardData?.getData('text') || ''
    if (looksLikePlan(text) || looksLikeCard(text)) {
      e.preventDefault()
      openImport(text)
    }
  })
}

/** Edit mode's Export Day: the day on screen, as a file or on the clipboard. */
export function openExportDay() {
  const d = D()
  box.innerHTML =
    '<h4>' +
    (S.drafting ? tx('Export plan') : tx('Export day')) +
    '</h4><p class="hint">' +
    (S.drafting ? '' : esc(shortDay(parseLocalDate(d.date))) + '. ') +
    tx('Everything on it. Import the file to get it back, here or on another device.') +
    '</p><div class="opts"><button class="p" id="xdDl">' +
    tx('Download the file') +
    '</button><button id="xdCp">' +
    tx('Copy it instead') +
    '</button><button id="cx">' +
    tx('Cancel') +
    '</button></div>'
  openSheet()
  $('xdDl').onclick = async () => {
    if (await downloadText(dayName(d), fileText(d))) closeSheet()
  }
  $('xdCp').onclick = () => copy(fileText(d), $('xdCp'))
  $('cx').onclick = closeSheet
}
