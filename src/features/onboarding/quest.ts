// The guided first quest: a small coach box walks a new user through making their first real plan, one level at a
// time (Settings.quest is the step reached, 'done' when finished or ended). It starts with Begin, then: add an
// activity and pin it to a clock time; if that is later than now, plan the next 15 minutes with a suggestion that
// fits what they use doneby for; snip off a shaking "delete me" leaf; flick and drag leaves; preview; play.
// Steps finish by themselves when the user does them: the app sends questSignal(...), and some steps watch the
// plan. Each finished step levels up with a small pixel pop. Every step can be skipped.
import type { Item } from '../../core/types'
import { D, mkFrom, project } from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { atToday, hm } from '../../core/time'
import { $, esc } from '../../core/util'
import { pop } from '../../fx/sound'
import { render } from '../render'
import { box as sheetBox, closeSheet, openSheet } from '../sheets/sheet'

/** What doneby can be used for. Saved as Settings.purposes; full presets come later. */
export const PURPOSES = [
  ['gym', 'Gym'],
  ['running', 'Running'],
  ['reading', 'Reading'],
  ['work', 'Work'],
  ['study', 'Study'],
  ['morning', 'Morning routine'],
  ['hobbies', 'Hobbies'],
  ['chores', 'Chores'],
] as const

/** A 15-minute starter for each use: the suggestion for "plan your next 15 minutes". */
const STARTERS: Record<string, [string, string]> = {
  gym: ['Stretch and warm up', '🤸'],
  running: ['Lace up and warm up', '👟'],
  reading: ['Read a chapter', '📖'],
  work: ['Clear your inbox', '📥'],
  study: ['Review yesterday’s notes', '📝'],
  morning: ['Glass of water and make the bed', '💧'],
  hobbies: ['Set up for your hobby', '🎨'],
  chores: ['Quick tidy', '🧹'],
}

type Sig = 'turn' | 'move' | 'snip' | 'list' | 'listEdit' | 'preview' | 'play'

interface Step {
  title: string | (() => string)
  hint: string | (() => string)
  /** buttons in the coach box */
  act?: () => [string, () => void][]
  /** the element to point at, if it is on screen */
  aim?: string
  /** finished when this signal comes in */
  on?: Sig
  /** or when this is true */
  ok?: () => boolean
  /** run when the step begins */
  enter?: () => void
  /** pass over this step */
  skip?: () => boolean
}

const live = () => D().items.filter(i => i.status !== 'dropped')
const leaves = () => live().length
/** the first leaf the user made in the quest */
const firstLeaf = (): Item | undefined => live().find(i => i.k !== 'qx')
const Q15 = 9e5
const roundUp = (t: number) => Math.ceil(t / Q15) * Q15

/** How far the first task is from now: 'past', 'soon' (within 15 minutes) or 'later'. */
function when(): 'past' | 'soon' | 'later' {
  const it = firstLeaf()
  const at = it ? (it.at ?? project().map[it.id]) : Date.now()
  const now = Date.now()
  if (at < now - 6e4) return 'past'
  if (at <= now + Q15) return 'soon'
  return 'later'
}

function starter(): [string, string] {
  const id = (S.set.purposes || []).find(p => STARTERS[p])
  return id ? STARTERS[id] : ['Get a glass of water and tidy your desk', '💧']
}

/** One line of personality for each level reached. */
const CHEERS = [
  'Nice. Your tree is growing.',
  'Pinned to the clock. That’s real time now.',
  'Got it.',
  'Look at that, a plan.',
  'Two leaves. It’s a branch now.',
  'Snip! Clean cut.',
  'Flip! Leaves go either side.',
  'Order sorted.',
  'The same day, as a list.',
  'Quick edits, no pop-ups.',
  'That’s how your day plays out.',
  'Quest complete.',
]

const STEPS: Step[] = [
  {
    title: 'Ready to plan your day?',
    hint: 'I’ll walk you through it, one level at a time. It takes about two minutes, and you finish with a real plan.',
    act: () => [['Begin', () => next()]],
  },
  {
    title: 'Sketch your day',
    hint: () => {
      const mine = PURPOSES.filter(([id]) => S.set.purposes?.includes(id)).map(p => p[1])
      return (
        'Tap “What’s your first task?”. Say how many things you want to do, pick what they are' +
        (mine.length ? ' (' + mine.slice(0, 2).join(', ') + '…)' : '') +
        ' and when each starts. Then build your tree.'
      )
    },
    aim: '#emptyAdd',
    ok: () => leaves() >= 1,
  },
  {
    // the starter already pins every task to its time: only asked when the first one has none
    skip: () => typeof firstLeaf()?.at === 'number',
    title: () => 'When does ' + (firstLeaf()?.t || 'it') + ' start?',
    hint: 'Leaves sit on real clock time. Set when it starts and how long it takes.',
    enter: () => setTimeout(timePrompt, 350),
    act: () => [['Set the time', timePrompt]],
  },
  {
    title: () => {
      const w = when()
      return w === 'past' ? 'That’s already begun' : w === 'soon' ? 'Perfect timing' : 'That’s later on'
    },
    hint: () => {
      const it = firstLeaf(),
        at = it?.at ? hm(it.at) : ''
      const w = when()
      return w === 'past'
        ? 'It started at ' + at + '. That’s okay. We’ll carry on planning from here, ahead of time.'
        : w === 'soon'
          ? (it?.t || 'It') + ' starts at ' + at + ', right about now. Let’s keep going.'
          : (it?.t || 'It') +
            ' starts at ' +
            at +
            '. So what about the time until then? Let’s plan your next 15 minutes.'
    },
    act: () => [['Continue', () => next()]],
  },
  {
    skip: () => when() !== 'later',
    title: 'Your next 15 minutes',
    hint: () => {
      const [t, ic] = starter()
      return 'How about this, starting now: ' + ic + ' ' + t + ' · 15m?'
    },
    act: () => [
      ['Sounds good', addStarter],
      [
        'Pick my own',
        () =>
          (document.getElementById('emptyAdd') || document.querySelector<HTMLElement>('.row .ins'))?.click(),
      ],
    ],
    ok: () => leaves() >= 2,
  },
  {
    skip: () => leaves() >= 2,
    title: 'Add one more',
    hint: 'Tap a + under a leaf to add the next thing. Watch the done-by time at the top move.',
    ok: () => leaves() >= 2,
  },
  {
    title: 'Something’s not right…',
    hint: 'One leaf is shaking: “delete me”. Tap the scissors on it to snip it off the tree.',
    enter: addDeleteMe,
    aim: '.row.quake .lsnip',
    on: 'snip',
  },
  {
    title: 'Flick a leaf across',
    hint: 'Press on a leaf next to the spine and flick it to the other side.',
    on: 'turn',
  },
  {
    title: 'Drag a leaf up or down',
    hint: 'Hold the grip on a leaf’s outer edge and drag it to change the order.',
    on: 'move',
  },
  {
    title: 'Open the list',
    hint: 'Your day as a list too, same plan. Tap “list” at the top of the plan.',
    aim: '[aria-controls="plist"]',
    on: 'list',
  },
  {
    title: 'Edit from the list',
    hint: 'In the list, click a name or time to change it right there (scroll the wheel over a time). Then tap ⋯ on a task: its details open in the sidebar. The tree follows.',
    aim: '#plo li[data-id] .pld',
    on: 'listEdit',
  },
  {
    title: 'Preview your day',
    hint: 'Tap ▶ preview to watch your plan play out. Nothing is saved while it runs.',
    aim: '#pvBtn',
    on: 'preview',
  },
  {
    title: 'Now play it for real',
    hint: 'Press play mode to start your day. The NOW card takes it from there.',
    aim: '#modeSw [data-m="play"]',
    on: 'play',
  },
]

/** The levels the user sees: every step after Begin. */
const LEVELS = STEPS.length - 1

let box: HTMLElement | null = null,
  poll = 0

const step = () => (typeof S.set.quest === 'number' ? S.set.quest : -1)

function setStep(n: number | 'done') {
  S.set.quest = n
  saveSet()
  draw()
  if (typeof n === 'number') STEPS[n]?.enter?.()
}

function next() {
  const was = step()
  let n = was + 1
  while (n < STEPS.length && STEPS[n].skip?.()) n++
  if (n >= STEPS.length) return end(true)
  setStep(n)
  if (was >= 1) levelUp(was)
}

/** A level reached: a pixel "LV n" pops out of the coach box with one line. */
function levelUp(level: number) {
  if (!box) return
  const p = document.createElement('div')
  p.className = 'q-lv'
  p.setAttribute('role', 'status')
  p.innerHTML = '<b>LV ' + level + ' ↑</b><span>' + esc(CHEERS[(level - 1) % CHEERS.length]) + '</span>'
  box.appendChild(p)
  if (!S.RM) pop()
  setTimeout(() => p.remove(), 1800)
}

function end(won = false) {
  clearInterval(poll)
  document.querySelectorAll('.qaim').forEach(e => e.classList.remove('qaim'))
  S.set.quest = 'done'
  saveSet()
  if (!box) return
  if (won) {
    box.innerHTML =
      '<p class="q-tag">quest complete · LV ' +
      LEVELS +
      '</p><p class="q-t">You’re set.</p><p class="q-h">That’s the whole loop: add, pin, tidy, preview, play. See you tomorrow.</p>'
    const b = box
    setTimeout(() => b.remove(), 4200)
  } else box.remove()
  box = null
}

function draw() {
  const i = step()
  if (i < 0) return
  const s = STEPS[i]
  if (!box) {
    box = document.createElement('aside')
    box.id = 'quest'
    box.setAttribute('aria-live', 'polite')
    document.body.appendChild(box)
  }
  const txt = (x: string | (() => string)) => esc(typeof x === 'function' ? x() : x)
  const acts = s.act?.() || []
  box.innerHTML =
    '<p class="q-tag">' +
    (i === 0 ? 'first quest' : 'first quest · LV ' + i + '/' + LEVELS) +
    '</p>' +
    (i > 0
      ? '<div class="q-bar" aria-hidden="true">' +
        Array.from(
          { length: LEVELS },
          (_, k) => '<i class="' + (k < i - 1 ? 'dn' : k === i - 1 ? 'on' : '') + '"></i>',
        ).join('') +
        '</div>'
      : '') +
    '<p class="q-t">' +
    txt(s.title) +
    '</p><p class="q-h">' +
    txt(s.hint) +
    '</p><div class="q-b">' +
    acts
      .map(
        (a, k) =>
          '<button class="' + (k === 0 ? 'q-go' : '') + '" data-a="' + k + '">' + esc(a[0]) + '</button>',
      )
      .join('') +
    (i > 0 ? '<button id="qSkip">skip</button>' : '') +
    '<button id="qEnd">' +
    (i === 0 ? 'not now' : 'end quest') +
    '</button></div>'
  box
    .querySelectorAll<HTMLButtonElement>('[data-a]')
    .forEach(b => (b.onclick = () => acts[+b.dataset.a!][1]()))
  const sk = box.querySelector<HTMLButtonElement>('#qSkip')
  if (sk) sk.onclick = next
  box.querySelector<HTMLButtonElement>('#qEnd')!.onclick = () => end()
  aim()
}

/** Point at this step's element (a pulsing outline) whenever it is on screen. */
function aim() {
  const s = STEPS[step()]
  document.querySelectorAll('.qaim').forEach(e => e.classList.remove('qaim'))
  if (s?.aim) document.querySelector(s.aim)?.classList.add('qaim')
}

/** "When does it start, and how long?": pins the first leaf to a clock time. */
function timePrompt() {
  const it = firstLeaf()
  if (!it) return
  const start = it.at ?? roundUp(Date.now()),
    mins = [15, 30, 45, 60, 90, 120, 180, 240, 480]
  let m = it.m
  sheetBox.innerHTML =
    '<h4>' +
    esc(it.t) +
    '</h4><p class="hint">Starts at (24h clock)</p><input class="tin" id="qAt" type="time" value="' +
    hm(start) +
    '" aria-label="Start time"><p class="hint">How long will it take?</p><div class="chips" id="qM">' +
    mins
      .map(
        v =>
          '<button data-v="' +
          v +
          '" aria-pressed="' +
          (v === m) +
          '">' +
          (v < 60 ? v + 'm' : v / 60 + 'h') +
          '</button>',
      )
      .join('') +
    '</div><div class="opts"><button class="p" id="qOk">Pin it to the clock</button><button id="qCx">Later</button></div>'
  openSheet()
  sheetBox.querySelectorAll<HTMLButtonElement>('#qM button').forEach(
    b =>
      (b.onclick = () => {
        m = +b.dataset.v!
        sheetBox.querySelectorAll('#qM button').forEach(x => x.setAttribute('aria-pressed', String(x === b)))
      }),
  )
  $('qOk').onclick = () => {
    const v = ($('qAt') as HTMLInputElement).value
    if (v) it.at = atToday(v)
    it.m = m
    save()
    S.rowCache.clear()
    S.pendingRender = true
    closeSheet()
    if (STEPS[step()]?.act && step() === 2) next()
  }
  $('qCx').onclick = closeSheet
}

/** Accept the 15-minute suggestion: it goes first, starting now, and flows into the pinned task. */
function addStarter() {
  const d = D(),
    [t, ic] = starter(),
    it = mkFrom({ k: 'c', t, m: 15, w: 'minor', ic } as never, new Set(d.items.map(i => i.id)))
  it.extra = true
  const first = d.items.findIndex(i => i.status === 'todo')
  d.items.splice(first < 0 ? 0 : first, 0, it)
  d.planStart = roundUp(Date.now() - Q15 + 6e4)
  save()
  S.rowCache.clear()
  render()
  next()
}

/** The shaking "delete me" leaf, added for the snip lesson. */
function addDeleteMe() {
  const d = D()
  if (d.items.some(i => i.k === 'qx' && i.status !== 'dropped')) return
  const it = mkFrom(
    { k: 'qx', t: 'delete me', m: 5, w: 'minor', ic: '🗑' } as never,
    new Set(d.items.map(i => i.id)),
  )
  it.id = 'qx-' + it.id
  it.extra = true
  d.items.push(it)
  save()
  render()
  setTimeout(() => {
    document
      .querySelector('.row.quake')
      ?.scrollIntoView({ block: 'center', behavior: S.RM ? 'auto' : 'smooth' })
    aim()
  }, 120)
}

/** The app tells the quest something happened. */
export function questSignal(sig: Sig) {
  const s = STEPS[step()]
  if (s && s.on === sig) next()
}

function watch() {
  clearInterval(poll)
  poll = window.setInterval(() => {
    const s = STEPS[step()]
    if (!s) return clearInterval(poll)
    if (s.ok?.()) next()
    else aim()
  }, 500)
}

export function startQuest() {
  setStep(0)
  watch()
}

/** Carry on a quest that was underway when the page was closed. */
export function resumeQuest() {
  if (step() < 0) return
  draw()
  watch()
}
