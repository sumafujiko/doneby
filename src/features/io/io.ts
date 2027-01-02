// Import and export in the doneby format: the import sheet (paste, open, drop) with its preview, downloads, and the
// texts for an AI. What an import does is worked out in core/exchange.ts; this file shows it.
import { applyStates, iconFor } from '../../core/states'
import { about, knownBy } from '../../core/honest'
import type { DonebyFile, Module, Note } from '../../core/format'
import type { Day, Item } from '../../core/types'
import { checkFile } from '../../core/format'
import {
  allDays,
  NO_FIT,
  NO_FITS,
  OVER,
  OVERS,
  allFile,
  compareWithDevice,
  dayFile,
  fileActivities,
  likelyTarget,
  outlook,
  planForAI,
  tagsForAI,
  planningModules,
  previewImport,
  stateChanges,
  readBackup,
  restoreBackup,
  targetDay,
  type Backup,
  type Target,
} from '../../core/exchange'
import { isBlankDay } from '../../core/backup'
import type { Preview } from '../../core/exchange'
import { insideText } from '../details/details'
import { known as words } from '../../core/useDetails'
import { UNREAD, UNSURE, looksLikeCard, readCard, type Logged } from '../../core/card'
import { isBuiltIn, trackers } from '../../core/trackers'
import { writeValues } from '../trackers/logIt'
import { learned } from '../../core/learn'
import { handoverFor, type Handover } from '../../core/handover'
import { titlesOn } from '../../core/titles'
import { GUIDE_URL, answerIn, changePrompt, fillPrompt, planningPrompt } from '../../core/prompt'
import { readText } from '../../core/repair'
import { sizeName, fieldsFor } from '../../core/modules'
import {
  D,
  DATE,
  LIVE_DATE,
  decides,
  finish as dayFinish,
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
import { isNewHere } from '../now/beginDay'
import { aiLink, firstWords, partOfCard } from '../../core/talk'
import { typeOf } from '../../core/taskType'
import { asLive, editDirty, listDays } from '../../core/store'
import { hm, hmin, parseLocalDate } from '../../core/time'
import { $, esc } from '../../core/util'
import { snip, step } from '../../core/planEdit'
import { feel } from '../../fx/feel'
import { PX_CHECK } from '../../fx/icons'
import { autoTimer, render } from '../render'
import { askState } from './quickAsk'
import { md } from '../settings/settings'
import { takeAnswer } from '../myday/answer'
import { box, closeSheet, openSheet, sheet } from '../sheets/sheet'
import { buttonSays } from '../sheets/tile'
import { bedTimeFor } from '../../core/usual'
import { askedFor, askedInEdit, forgetTalk, openTalk } from './talk'
import { insideNames, looksShared, withoutNames } from '../../core/share'
import { openPaste } from '../library/library'
import { rarityDef } from '../../core/themes'
import { leafRarity } from '../themes/rarity'
import { changeState, mountChange, putChange, resultOf, type ChangeState } from '../edit/change'
import { showNote, showUndoToast } from '../spine/rowfx'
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
/** Put a text on the clipboard; false when the browser doesn't allow it. */
export const copyText = (text: string) => copy(text, null)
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
      '\n\nThe same day as a done/by file (format: ' +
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
    bundles: bundlesForAI(),
    doing: date === LIVE_DATE ? doingNow() : '',
  })
}
/** What the clock is on, if anything. */
const doingNow = () => {
  const it = S.timer && liveDay().items.find(i => i.id === S.timer!.id.split('#')[0])
  return it ? title(it) : ''
}
/** Which of the texts the AI gets for the day on screen. Every "with AI" button asks here. */
export const handover = (): Handover => {
  const target = promptTarget()
  return handoverFor(targetDay(target), {
    running: target === LIVE_DATE && (!!S.timer || !!liveDay().startedAt),
    tapping: S.myDay,
  })
}
/** Days that are looked at for the titles I had lately. */
export const lately = () =>
  listDays()
    .filter(d => d.date < LIVE_DATE)
    .slice(-60)
/** The day that was tapped together, and my last titles for what is on it. Ends where the person's words go. */
export function fillText() {
  const plan = planForAI(LIVE_DATE, true)
  if (!plan) return promptText()
  return fillPrompt({
    day: parseLocalDate(LIVE_DATE).toLocaleDateString('en-GB', { weekday: 'long' }) + ' ' + LIVE_DATE,
    now: hm(Date.now()),
    night: isNight(),
    modules: planningModules(),
    titles: titlesOn(liveDay().items, lately(), S.set.tags),
    trackers: trackers()
      .filter(t => !t.counter && (t.on || isBuiltIn(t.id)))
      .map(t => ({ name: t.name, ...(t.unit ? { unit: t.unit } : {}) })),
    plan,
  })
}
/** Is there something on this day an AI could change? */
export const canChange = () => handover() === 'change'
/** The day as it is now, as a card with its ticks and times, and how to change it. Ends where the person's words go. */
export function changeText() {
  const target = promptTarget(),
    date = target === 'draft' ? '' : target,
    plan = planForAI(target)
  if (!plan) return promptText()
  const day = targetDay(target),
    o = outlook(day, day.date),
    today = date === LIVE_DATE
  return changePrompt({
    day: date && parseLocalDate(date).toLocaleDateString('en-GB', { weekday: 'long' }) + ' ' + date,
    now: today ? hm(Date.now()) : '',
    night: isNight(),
    bed: bedTimeFor(date || LIVE_DATE),
    doing: today ? doingNow() : '',
    done: Object.keys(o.starts).length ? hm(o.done) : '',
    modules: planningModules(),
    tags: tagsForAI(),
    bundles: bundlesForAI(),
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
/** My saved bundles, without who comes along or where: names of people are never sent by themselves. */
const bundlesForAI = () =>
  (S.set.groups || [])
    .filter(g => g.bundle && g.items.length)
    .slice(0, 15)
    .map(g => {
      const { with: _w, place: _p, ...t } = g.items[0]
      return {
        name: withoutNames(g.name) || t.t,
        outer: withoutNames(t.t),
        minutes: t.m,
        inside: insideNames(t).map(withoutNames).filter(Boolean),
      }
    })
    .filter(b => b.outer && b.inside.length)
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
const pick = {
  target: null as Target | null,
  mode: 'update' as 'update' | 'append',
  mods: false,
  days: false,
  settings: false,
}
let file: DonebyFile | null = null
let backup: Backup | null = null
let notes: Note[] = []
/** only a part of the plan was copied */
let cutOff = false

/** The welcome page, the first setup or a preview is in the way: importing would happen out of sight. */
const busy = () =>
  !!document.querySelector('#landing') ||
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
  openImport(text, undefined, true)
}

/** `clip`: it came with one tap from what was copied, so a wrong text is no one's typing: it isn't kept in the box. */
export function openImport(text?: string, why?: 'refused' | 'empty', clip = false) {
  if (text && busy()) return whenFree(text)
  // in My day a plan goes straight onto the calm list: that is where it is looked over
  if (text && intoMyDay(text)) return
  // something for the library was pasted where a plan goes
  if (text && looksShared(answerIn(text).text)) return void openPaste(text)
  if (text) typed = text
  // it was asked for in Edit, and doneby was opened again since: back to where its answer goes
  if (text && askedInEdit() && S.screen !== 'edit') {
    S.screen = 'edit'
    S.rowCache.clear()
    render()
  }
  box.classList.remove('obBox', 'iWide', 'iNew')
  box.innerHTML =
    '<div class="iBox"><h4>' +
    tx('Paste my plan') +
    '</h4><p class="iHint' +
    (why ? ' why' : '') +
    '">' +
    (why === 'refused'
      ? tx('Your browser doesn’t let done/by paste by itself.') + ' ' + byHand()
      : why === 'empty'
        ? tx('Nothing is copied yet. Go back to your AI and tap Copy under its answer.')
        : tx('Paste an AI’s answer, or open a done/by file.')) +
    '</p><textarea class="itx" id="iT" rows="5" spellcheck="false" placeholder="' +
    tx('Paste here') +
    '" aria-label="' +
    tx('An AI’s answer or a done/by file') +
    '"></textarea><div class="fg iRow"><button id="iOpen">' +
    tx('Open a file…') +
    '</button><button id="iClr" hidden>' +
    tx('Clear') +
    '</button><button id="iTalk">' +
    tx(
      canChange()
        ? 'Change with AI'
        : handover() === 'fill'
          ? 'Tell an AI the rest'
          : 'Tell an AI about my day',
    ) +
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
  $('iTalk').onclick = () => openTalk()
  check((ta.value = typed), clip)
  if (why) again(why === 'empty')
  // the keyboard would cover what to do; who can only paste by hand needs it
  if (!typed && (why === 'refused' || !matchMedia('(pointer: coarse)').matches)) ta.focus()
}

const byHand = () => {
  const finger = matchMedia('(pointer: coarse)').matches
  return tx(finger ? 'Hold your finger in the box and tap Paste.' : 'Click in the box and press Ctrl+V.')
}
/** It didn't work: the one thing to tap next, the AI to go back to, and the box for doing it by hand. */
function again(tap = true) {
  const url = aiLink(S.set.ai)
  box.querySelector('.iBox')!.classList.add('no')
  $<HTMLTextAreaElement>('iT').placeholder = tap ? tx('Or paste it here') : tx('Paste here')
  actions([
    ...(tap ? [{ id: 'iAgain', main: true, label: tx('Paste again'), go: () => void pastePlan() }] : []),
    ...(url
      ? [
          {
            id: 'iBack',
            label: tx('Open {name}', { name: S.set.ai! }),
            go: () => void window.open(url, '_blank', 'noopener'),
          },
        ]
      : []),
  ])
}

/** How the copied instructions begin: pasted back here by mistake. */
const lead = (s: string) => '<p class="iSum">' + s + '</p>'
const noteLine = (n: Note) => '<li>' + esc(tx(n.text, n.vars)) + '</li>'

/** What is in the text: a file, a card of an AI, or (`r` is missing) neither. */
function readIn(all: string) {
  // a whole chat was copied: what comes after the instructions is the answer
  const { text, prompt: mine } = answerIn(all),
    read = readText(text),
    said: Note[] = []
  let tracked: Logged[] = []
  let r: ReturnType<typeof checkFile> | undefined = checkFile(read.value)
  if (!r.ok && !looksLikePlan(text)) {
    const known = planningModules().map(m => m.name.trim().toLowerCase()),
      card = readCard(text, {
        today: LIVE_DATE,
        known: n => known.includes(n.trim().toLowerCase()),
        words: words(),
        trackers: trackers(),
      })
    tracked = card?.tracked ?? []
    r = card
      ? checkFile({ doneby: 2, plan: card.plan, ...(card.note ? { note: card.note } : {}) })
      : undefined
    read.cut = read.repaired = false
    if (card) {
      said.push(...(card.notes || []))
      read.several = card.several
    }
  }
  return {
    text,
    mine,
    r,
    tracked,
    /** nothing but values for trackers */
    onlyValues: !!tracked.length && !!r?.ok && !r.file?.plan?.items.length && !r.file?.plan?.states,
    empty: read.value === undefined,
    cut: !!read.cut || partOfCard(text) === 'cut',
    notes: [
      ...(read.several
        ? [{ kind: 'warn', text: tx('There were several plans in the text: this is the last one.') } as Note]
        : []),
      ...(read.repaired
        ? [{ kind: 'fix', text: tx('Small mistakes in the file were repaired.') } as Note]
        : []),
      ...said,
      ...(r?.ok ? r.notes : []),
    ],
  }
}
/** Is there nothing to ask about this plan? Then My day takes it, and shows what it did in its list. */
function calm() {
  const acts = fileActivities(file!)
  return (
    S.myDay &&
    pick.target === LIVE_DATE &&
    !file!.days &&
    !file!.plan!.app &&
    !cutOff &&
    !editDirty() &&
    !acts.fresh.length &&
    !acts.differ.length
  )
}
function intoMyDay(text: string): boolean {
  if (!S.myDay || looksShared(answerIn(text).text)) return false
  const x = readIn(text)
  if (x.onlyValues) {
    writeValues(x.tracked)
    if (!sheet.hidden) closeSheet()
    return true
  }
  if (!x.r?.ok || !x.r.file!.plan || nightAsks(x.r.file!)) return false
  file = x.r.file!
  cutOff = x.cut
  values = x.tracked
  pick.target = (!file.plan!.change && askedFor()) || likelyTarget(file)
  if (!calm()) return false
  toMyDay()
  return true
}
/** What the card says for trackers, written down when its plan is taken. */
let values: Logged[] = []
function toMyDay() {
  const plan = file!.plan!,
    p = previewImport(file!, { target: LIVE_DATE, mode: fills(LIVE_DATE) ? 'fill' : 'update' }),
    guessed = new Map(p.changes.flatMap(c => (c.guessed?.length ? [[c.item.id, c.guessed] as const] : [])))
  typed = ''
  forgetTalk()
  S.pendingRender = true
  if (!sheet.hidden) closeSheet()
  const states = applyStates(stateChanges(plan, LIVE_DATE).states, LIVE_DATE),
    logged = writeValues(values)
  takeAnswer(p.day, guessed, () => {
    states()
    logged()
  })
}

function check(text: string, clip = false) {
  file = backup = preview = st = null
  notes = []
  Object.assign(pick, { target: null, mode: 'update', mods: false, days: false, settings: false })
  $('iClr').hidden = !text
  $('iTalk').hidden = !!text
  $('iT').parentElement!.classList.remove('ok', 'no')
  $('iOut').innerHTML = ''
  actions([])
  if (!text.trim()) return
  if (looksShared(answerIn(text).text)) {
    typed = ''
    return void openPaste(text)
  }
  const x = readIn(text)
  values = x.tracked
  if (x.onlyValues) {
    typed = ''
    writeValues(values)
    return closeSheet()
  }
  if (!x.r) {
    const part = partOfCard(x.text)
    box.querySelector<HTMLElement>('.iHint')!.hidden = true
    if (clip) {
      $<HTMLTextAreaElement>('iT').value = typed = ''
      $('iClr').hidden = true
    }
    $('iOut').innerHTML =
      '<p class="iErr">' +
      esc(
        x.mine
          ? tx('This is the text for your AI, not its answer. Paste it there and send it first.')
          : part
            ? tx('Only the top of the plan was copied.')
            : clip
              ? tx('This is not your plan. You copied: “{text}”', { text: firstWords(x.text) })
              : tx('This is not a plan yet.'),
      ) +
      '</p>' +
      (x.mine
        ? ''
        : lead(
            tx('Go back to your AI and tap Copy under its answer.') +
              (part ? '' : ' ' + tx('No plan there yet? Tell it: “Give me the plan card.”')),
          ))
    again()
    return
  }
  if (!x.r.ok) {
    $('iOut').innerHTML =
      '<p class="iErr">' +
      tx('This can’t be imported yet.') +
      '</p><ul class="iErrs">' +
      x.r.problems.slice(0, 12).map(noteLine).join('') +
      '</ul>' +
      (x.r.problems.length && !x.empty
        ? lead(tx('Tell the AI what is missing and paste its new answer.'))
        : lead(tx('A plan starts with { and ends with }. Copy the AI’s whole answer.')))
    return
  }
  file = x.r.file!
  box.querySelector<HTMLElement>('.iHint')!.hidden = false
  cutOff = x.cut
  notes = x.notes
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
    if (calm()) return toMyDay()
    startPlan()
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
    startPlan()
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
  (isRep(it) ? it.reps + '×' + it.m + 'm' : (it.kind === 'open' ? '' : about(it, 'm')) + it.m + 'm') +
  (typeOf(it) === 'counter' ? ' · ' + it.goal + (it.unit ? ' ' + tx(it.unit) : '') : '')

/** The names of a guessed or changed field, in the app's language. */
const FIELD_NAMES: Record<string, () => string> = {
  minutes: () => tx('length'),
  start: () => tx('start time'),
  doneat: () => tx('when it was done'),
  reps: () => tx('rounds'),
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
export const guessText = (all: string[], it?: Item) => {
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
  // what is over: when it really was
  if (was.status === 'done' && it.status === 'done' && knownBy(it, 's') === 'told')
    from('~' + hm(was.startAt ?? 0), hm(it.startAt ?? 0))
  if ((was.until || 0) !== (it.until || 0) && it.until) out.push(tx('until {t}', { t: '~' + hm(it.until) }))
  from(tx(rarityDef(leafRarity(was)).name), tx(rarityDef(leafRarity(it)).name))
  if (was.block !== it.block) from(was.block ? tx(was.block) : '–', it.block ? tx(it.block) : '–')
  from(lenText(was), lenText(it))
  from(sizeWord(was), sizeWord(it))
  const word = (on: boolean, s: string) => on && out.push(s)
  const diff = (k: keyof Item) => JSON.stringify(was[k]) !== JSON.stringify(it[k])
  word(diff('gb') || diff('gbt'), tx('breaks'))
  word(diff('rest'), tx('rest'))
  // the book, the film, the dish by name; for everything else the word is enough
  const said = Object.entries(it.values || {}).flatMap(([k, v]) =>
    typeof v === 'string' && v && v !== was.values?.[k] ? ['+ ' + v] : [],
  )
  out.push(...said)
  word(!said.length && (diff('values') || diff('tag') || diff('tagUrl')), tx('details'))
  // who, where and what else, by name: "+ Sam", "− Coffee"
  const has = (i: Item) =>
      insideText({ t: '', m: 0, with: i.with, place: i.place, linked: i.linked }).split(' · '),
    [old, now] = [has(was), has(it)]
  out.push(
    ...now.filter(x => x && !old.includes(x)).map(x => '+ ' + x),
    ...old.filter(x => x && !now.includes(x)).map(x => '− ' + x),
  )
  word(diff('checks'), tx('steps'))
  word(diff('d'), tx('note'))
  word(diff('group'), tx('group'))
  if (was.status === 'done' && it.status === 'todo') out.push(tx('open again'))
  else if (diff('status') || diff('repsDone') || diff('count')) out.push(tx('ticks'))
  if (moved && !out.length && !diff('parent')) out.push(tx('other place in the day'))
  return out
}

// ---- the plan in the preview: what can be changed on it is in edit/change.ts ----
/** A day that hasn't begun is filled in: what is on it stays, also what the answer forgot (core/fillDay.ts). */
const fills = (t: Target) =>
  t === LIVE_DATE &&
  !S.drafting &&
  !file!.plan!.app &&
  !liveDay().startedAt &&
  targetDay(t).items.some(i => !i.draft && i.status !== 'dropped')
/** The plan as it was read, for the day that is picked, and the steps taken on it since. */
let preview: Preview | null = null
let st: ChangeState | null = null
function startPlan() {
  const f = file!,
    target = pick.target!,
    base = targetDay(target)
  preview = previewImport(f, { target, mode: fills(target) ? 'fill' : pick.mode })
  st = changeState(
    target,
    base,
    preview.day,
    new Map(preview.changes.flatMap(c => (c.guessed?.length ? [[c.item.id, c.guessed]] : []))),
  )
  st.joined = preview.joined
  st.left = preview.missing
  // the plan of a file the app wrote says everything already
  if (target !== 'draft' && !f.plan!.app && !fills(target))
    st.ask = askState(
      preview.changes.flatMap(c => (c.kind === 'new' || c.kind === 'changed' ? [c.item.id] : [])),
      st.guessed,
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
  if (cutOff)
    h +=
      '<p class="iErr">' +
      esc(tx('The end of the plan is missing. Copy all of it and paste again, or go on with what is here.')) +
      '</p>'
  if (f.plan) {
    const target = pick.target!,
      p = preview!,
      small = !!f.plan.change,
      here = !st!.fresh
    const targets = [
      ...new Set(
        [S.drafting ? 'draft' : viewDate(), LIVE_DATE, tomorrowDate(), f.plan.date || LIVE_DATE].filter(
          t => t === 'draft' || t >= LIVE_DATE || t === target || t === f.plan!.date,
        ),
      ),
    ].sort()
    const chips = (cls: string, label: string, list: [string, string][], on: string) =>
      '<div class="fg chips ' +
      cls +
      '" role="group" aria-label="' +
      tx(label) +
      '">' +
      list
        .map(
          ([v, name]) =>
            '<button data-v="' + v + '" aria-pressed="' + (v === on) + '">' + esc(name) + '</button>',
        )
        .join('') +
      '</div>'
    h += chips(
      'iDays',
      'Which day',
      targets.map(t => [t, dayLabel(t)]),
      target,
    )
    if (here && !small && !fills(target))
      h += chips(
        'iDays iMode',
        'What happens to the plan that is there',
        [
          ['update', tx('Replace what is left')],
          ['append', tx('Add to the end')],
        ],
        pick.mode,
      )
    if (f.plan.date && f.plan.date < LIVE_DATE && target !== f.plan.date)
      h += lead(tx('The file says {day}.', { day: esc(shortDay(parseLocalDate(f.plan.date))) }))
    if (small && !fills(target)) h += lead(tx('Everything else stays as it is.'))
    const states = target === 'draft' ? [] : stateChanges(f.plan, target).states || []
    if (states.length)
      h += lead(
        states
          .map(s =>
            esc(
              s.change
                ? tx('No longer: {what}', { what: tx(s.name) })
                : ((s.icon || iconFor(s.name) || '') + ' ' + tx(s.name)).trim() +
                    ' · ' +
                    (s.start ? tx('from {t}', { t: s.start }) + (s.end ? ' – ' + s.end : '') : tx('all day')),
            ),
          )
          .join('<br>'),
      )
    // when I got up is asked below, or was a guess before
    const unsure = f.plan.guessed?.filter(g => !((st!.ask || fills(target)) && g === 'wake'))
    if (unsure?.length) h += '<p class="iSum iGuess">' + esc(guessText(unsure)) + '</p>'
    // what no longer fits is worked out again with every step
    const warn = p.warnings.filter(w => w.text !== NO_FIT && w.text !== NO_FITS)
    const over = p.over.filter(id => st!.edit.day.items.some(i => i.id === id && i.status === 'todo')),
      lines = warn.filter(w => over.length || (w.text !== OVER && w.text !== OVERS))
    if (lines.length) h += '<ul class="iWarn">' + lines.map(noteLine).join('') + '</ul>'
    if (over.length)
      h +=
        '<button type="button" class="iLeave" id="iLeave">' +
        esc(tx(over.length === 1 ? 'Leave it out' : 'Leave them out')) +
        '</button>'
    h += '<div id="iAsk"></div><div id="iPlan"></div>'
    const today = target === LIVE_DATE,
      draft = draftTarget(target) && editDirty(),
      unstarted =
        today && !liveDay().startedAt && st!.edit.day.items.some(i => i.status === 'todo' && !i.draft)
    if (draft)
      buttons.push({
        id: 'iRep',
        main: true,
        label: tx('Add it to my changes'),
        small: tx('today changes when you save'),
        go: () => finish(target, 'draft'),
      })
    else {
      if (unstarted)
        buttons.push({ id: 'iGo', main: true, label: tx('Start now'), go: () => finish(target, 'start') })
      buttons.push({
        id: 'iRep',
        main: !unstarted,
        label: today ? tx('Put it on today') : here ? tx('Update the plan') : tx('Use this plan'),
        small: here && today && !fills(target) ? tx('what is done stays done') : undefined,
        go: () => finish(target),
      })
      if (draftTarget(target) && here)
        buttons.push({ id: 'iMore', label: tx('Change more in Edit'), go: () => finish(target, 'draft') })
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
  box.classList.toggle('iWide', !!f.plan)
  // the first plan ever, for today: no days or views to choose from
  box.classList.toggle('iNew', isNewHere() && pick.target === LIVE_DATE)
  if (f.plan) box.querySelector('h4')!.textContent = tx('Your plan')
  actions(buttons)
  const leave = document.getElementById('iLeave')
  if (leave)
    leave.onclick = () => {
      step(st!.edit, d => preview!.over.forEach(id => snip(d, id, Date.now())))
      feel('saved')
      draw()
    }
  if (st && f.plan) st.also = !!stateChanges(f.plan, pick.target!).states?.length
  if (st && f.plan)
    mountChange($('iPlan'), st, n => {
      // a change card that changes nothing here can't be put anywhere
      for (const id of ['iRep', 'iMore']) {
        const b = document.getElementById(id) as HTMLButtonElement | null
        if (b)
          b.disabled =
            !st!.fresh && !n && !f.plan!.states?.length && stateChanges(f.plan!, pick.target!) === f.plan
      }
    })
  $('iOut')
    .querySelectorAll<HTMLElement>('.iDays button')
    .forEach(b => {
      b.onclick = () => {
        const mode = b.parentElement!.classList.contains('iMode')
        if (mode) pick.mode = b.dataset.v as typeof pick.mode
        else Object.assign(pick, { target: b.dataset.v!, mode: 'update' })
        startPlan()
        draw()
        $('iOut')
          .querySelector<HTMLElement>((mode ? '.iMode' : '.iDays') + ' [aria-pressed="true"]')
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

/** Put it where it belongs. `draft`: into Edit's copy of today. `start`: on today, and off it goes. */
function finish(target: Target | null, how: '' | 'draft' | 'start' = '') {
  const f = file!,
    acts = fileActivities(f),
    mods: Module[] = acts.fresh.concat(pick.mods ? acts.differ : [])
  // untouched, it is worked out again: the clock has moved since the preview was drawn
  if (target && !st!.edit.undo.length) startPlan()
  const draft = how === 'draft',
    put = () =>
      putChange(target ?? LIVE_DATE, target ? preview && resultOf(st!) : null, {
        mods,
        start: how === 'start',
      }),
    undoPlan = draft ? put() : asLive(put),
    // states are no part of the plan: they are written down at once, also from Edit
    backStates =
      target && target !== 'draft' ? applyStates(stateChanges(f.plan!, target).states, target) : () => {},
    backValues = f.plan ? writeValues(values) : () => {},
    undoStates = () => {
      backStates()
      backValues()
    },
    undo = () => {
      undoStates()
      undoPlan()
    }
  typed = ''
  forgetTalk()
  // one Start is enough: the first task's time runs
  if (how === 'start') autoTimer()
  redraw()
  closeSheet()
  const say = () =>
    showUndoToast(
      target
        ? tx(
            draft
              ? 'It’s in your changes. Look it over, then save.'
              : f.plan!.change
                ? 'Plan changed'
                : 'Your plan is in',
          )
        : tx('Activities saved'),
      () => {
        undo()
        redraw()
      },
      'iUndo',
      15000,
      // not right yet? The next step is to say so
      target && canChange()
        ? { id: 'iChange', label: tx('Change with AI'), go: () => openTalk() }
        : undefined,
    )
  if (draft) say()
  else asLive(say)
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
      return showNote(tx('done/by can only open .json and text files'))
    openImport(await f.text())
  })
  document.addEventListener('paste', e => {
    const t = e.target as HTMLElement | null
    if (t && t.closest && t.closest('input,textarea,[contenteditable]')) return
    const text = e.clipboardData?.getData('text') || ''
    if (looksLikePlan(text) || looksLikeCard(text) || looksShared(answerIn(text).text)) {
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
    '</p><div class="fg opts"><button class="p" id="xdDl">' +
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
