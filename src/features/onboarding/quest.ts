// The guided first quest: a small coach box at the bottom of the screen walks a new user through making their
// first plan, one step at a time (Settings.quest is the step reached, 'done' when finished or ended). Each step
// finishes by itself when the user does it: the app sends questSignal('turn' | 'move' | 'snip' | 'preview' |
// 'play'), and the add steps watch the number of leaves. Every step can be skipped.
import { D } from '../../core/plan'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { esc } from '../../core/util'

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

type Sig = 'turn' | 'move' | 'snip' | 'preview' | 'play'

interface Step {
  title: string
  hint: string | (() => string)
  /** the element to point at, if it is on screen */
  aim?: string
  /** finished when this signal comes in */
  on?: Sig
  /** or when this is true */
  ok?: () => boolean
}

const leaves = () => D().items.filter(i => i.status !== 'dropped').length

/** Two of the user's own uses as example tasks, e.g. "Gym" or "Reading". */
function ideas() {
  const mine = PURPOSES.filter(([id]) => S.set.purposes?.includes(id)).map(p => p[1])
  const list = (mine.length ? mine : ['Breakfast', 'Reading']).slice(0, 2)
  return list.join(' or ')
}

const STEPS: Step[] = [
  {
    title: 'Add your first task',
    hint: () => 'Tap the + and add something you want to do today, like ' + ideas() + '.',
    aim: '#emptyAdd',
    ok: () => leaves() >= 1,
  },
  {
    title: 'Add another one',
    hint: 'Tap a + on the spine to add a second task. Watch the done-by time at the top move.',
    ok: () => leaves() >= 2,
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
    title: 'Snip one off',
    hint: 'Tap the scissors on a leaf to remove it. You get a few seconds to undo.',
    on: 'snip',
  },
  {
    title: 'Preview your day',
    hint: 'Tap ▶ preview to watch the plan play out. Nothing is saved while it runs.',
    aim: '#pvBtn',
    on: 'preview',
  },
  {
    title: 'Now play it for real',
    hint: 'Press play mode to start your day. The NOW timer takes it from there.',
    aim: '#modeSw [data-m="play"]',
    on: 'play',
  },
]

let box: HTMLElement | null = null,
  poll = 0

const step = () => (typeof S.set.quest === 'number' ? S.set.quest : -1)

function setStep(n: number | 'done') {
  S.set.quest = n
  saveSet()
  draw()
}

function next() {
  const n = step() + 1
  if (n >= STEPS.length) return end(true)
  setStep(n)
}

function end(won = false) {
  clearInterval(poll)
  document.querySelectorAll('.qaim').forEach(e => e.classList.remove('qaim'))
  S.set.quest = 'done'
  saveSet()
  if (!box) return
  if (won) {
    box.innerHTML =
      '<p class="q-tag">quest complete</p><p class="q-t">You’re set.</p><p class="q-h">Build tomorrow the same way: edit, preview, play.</p>'
    const b = box
    setTimeout(() => b.remove(), 3600)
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
  box.innerHTML =
    '<p class="q-tag">first quest · ' +
    (i + 1) +
    '/' +
    STEPS.length +
    '</p><p class="q-t">' +
    esc(s.title) +
    '</p><p class="q-h">' +
    esc(typeof s.hint === 'function' ? s.hint() : s.hint) +
    '</p><div class="q-b"><button id="qSkip">skip step</button><button id="qEnd">end tour</button></div>'
  box.querySelector<HTMLButtonElement>('#qSkip')!.onclick = next
  box.querySelector<HTMLButtonElement>('#qEnd')!.onclick = () => end()
  aim()
}

/** Point at this step's element (a pulsing outline) whenever it is on screen. */
function aim() {
  const s = STEPS[step()]
  document.querySelectorAll('.qaim').forEach(e => e.classList.remove('qaim'))
  if (s?.aim) document.querySelector(s.aim)?.classList.add('qaim')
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
