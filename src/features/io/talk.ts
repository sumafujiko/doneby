// Planning with an AI, one thing at a time: say what you want to do, send it to the AI, paste its plan. The same for
// changing a day that has a plan: then the day as it is goes along. One main button on each screen. What was typed is
// kept until a plan is in, also when the phone reloads doneby in the background.
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { tileArt } from '../../fx/tileArt'
import { tx } from '../settings/lang'
import { openSetup } from '../setup/setup'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { tile } from '../sheets/tile'
import { D, LIVE_DATE, isNight, tomorrowDate, viewDate } from '../../core/plan'
import { S } from '../../core/state'
import { openChange } from '../edit/change'
import { canChange, changeText, handover, myFirsts, pastePlan, promptText, readClip } from './io'
import { bindFirsts, firstsHTML, wantsFirsts } from './firsts'

const AIS = [
  ['ChatGPT', 'https://chatgpt.com/'],
  ['Claude', 'https://claude.ai/new'],
  ['Gemini', 'https://gemini.google.com/app'],
] as const

type Mode = 'plan' | 'change'
interface Talk {
  mode: Mode
  text: string
  /** the text for the AI is on its way: copied, or copying was refused */
  sent: '' | 'yes' | 'failed'
  /** it was asked for in Edit: the answer goes into its copy of today, also after a reload */
  edit?: boolean
  /** at night: which day the plan was asked for */
  day?: string
}
const KEY = 'doneby.talk'
const load = (): Talk => {
  try {
    const t = JSON.parse(sessionStorage.getItem(KEY) || '{}')
    return {
      mode: t.mode === 'change' ? 'change' : 'plan',
      text: String(t.text || ''),
      sent: t.sent === 'yes' || t.sent === 'failed' ? t.sent : '',
      edit: t.edit === true,
      ...(typeof t.day === 'string' ? { day: t.day } : {}),
    }
  } catch {
    return { mode: 'plan', text: '', sent: '' }
  }
}
let talk = load()
const keep = () => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(talk))
  } catch {}
}
/** A plan is in: the next one starts from an empty box. */
export function forgetTalk() {
  talk = { mode: 'plan', text: '', sent: '' }
  keep()
}

/** Was the text for the AI sent from Edit? Then its answer belongs there. */
export const askedInEdit = () => !!talk.edit && !!talk.sent

/** Did the person say which day the plan is for, when it was sent to the AI? */
export const askedFor = () => (talk.sent && talk.day) || ''

/** Is how the day starts on it already? */
const begun = () => handover() === 'fresh' && D().items.some(i => i.status === 'todo' && !i.draft)
const touch = () => matchMedia('(pointer: coarse)').matches
const canShare = () => touch() && typeof navigator.share === 'function'
const changing = () => talk.mode === 'change'
const forAI = () => (changing() ? changeText() : promptText(talk.day)) + talk.text.trim() + '\n'
const heading = () =>
  !changing()
    ? tx(handover() === 'rest' || begun() ? 'Plan the rest with AI' : 'Plan with AI')
    : !S.drafting && viewDate() === LIVE_DATE && S.screen !== 'edit'
      ? tx('Update my day')
      : tx('Change with AI')

/** One button for all of it: the day itself says what the AI has to know (core/handover.ts). */
export function openTalk(_?: unknown) {
  const mode: Mode = canChange() ? 'change' : 'plan'
  // words for a new plan are not words for a change
  if (talk.mode !== mode) talk = { mode, text: '', sent: '' }
  if (!talk.sent) {
    talk.edit = S.screen === 'edit'
    delete talk.day
  }
  keep()
  box.classList.remove('obBox', 'iWide')
  draw()
  openSheet()
  if (!talk.sent && !touch()) $('tkT').focus()
}

function draw() {
  box.innerHTML = '<div class="tk"><h4>' + esc(heading()) + '</h4>' + (talk.sent ? sent() : ask()) + '</div>'
  $('tkPaste').onclick = () => void pastePlan(readClip())
  $('cx').onclick = closeSheet
  if (talk.sent) {
    $('tkBack').onclick = () => {
      talk.sent = ''
      keep()
      draw()
    }
    $('tkSetup').onclick = () => {
      closeSheet()
      openSetup()
    }
    return
  }
  if (picks()) bindFirsts($('tkFirst'), myFirsts(), draw)
  const ta = $<HTMLTextAreaElement>('tkT')
  ta.oninput = () => {
    talk.text = ta.value
    keep()
  }
  const send = async (day?: string) => {
    if (day) talk.day = day
    else delete talk.day
    const text = forAI(),
      // both in the tap itself: browsers allow neither later
      copied = navigator.clipboard?.writeText(text).then(
        () => true,
        () => false,
      )
    if (canShare()) navigator.share({ text }).catch(() => {})
    talk.sent = (await copied) ? 'yes' : 'failed'
    keep()
    draw()
  }
  $('tkSend').onclick = () => void send(which() ? LIVE_DATE : undefined)
  const hand = document.getElementById('tkHand')
  if (hand) hand.onclick = () => openChange()
  if (which()) $('tkSend2').onclick = () => void send(tomorrowDate())
}

/** After midnight "today" can be two days: the button that sends it says which. */
const which = () => !changing() && !S.drafting && viewDate() === LIVE_DATE && isNight()

/** Without an AI: today's plan, right here. In Edit that is what the screen is for. */
const byHand = () => changing() && !S.drafting && S.screen !== 'edit' && viewDate() === LIVE_DATE

const picks = () => !changing() && !which() && handover() === 'fresh' && wantsFirsts()

const ask = () =>
  (picks() ? '<div id="tkFirst">' + firstsHTML(myFirsts()) + '</div>' : '') +
  '<label class="tkQ" for="tkT">' +
  esc(
    changing()
      ? tx('What do you want to change?')
      : tx(begun() || handover() === 'rest' ? 'What else do you want to do?' : 'What do you want to do?'),
  ) +
  '</label><textarea class="tkT" id="tkT" rows="5" placeholder="' +
  esc(
    changing()
      ? tx(
          'Type or speak. For example: the dentist is at 5 now, no laundry today, and I still need to go to the shop.',
        )
      : tx('Type or speak, in any order. For example: tidy the kitchen, dentist at 3, then a film.'),
  ) +
  '">' +
  esc(talk.text) +
  '</textarea><div class="opts">' +
  tile(
    'tkSend',
    'send',
    which()
      ? tx('For tonight')
      : begun()
        ? tx('Plan the rest with AI')
        : canShare()
          ? tx('Send it to my AI')
          : tx('Copy it for my AI'),
    which()
      ? tx(canShare() ? 'send it to my AI: from now on' : 'copy it for my AI: from now on')
      : changing()
        ? tx('doneby adds your day as it is now, with what is finished')
        : begun()
          ? tx(
              canShare()
                ? 'send it to my AI: it knows how you start'
                : 'copy it for my AI: it knows how you start',
            )
          : tx('doneby adds what the AI needs to know'),
    'p',
  ) +
  (which()
    ? tile(
        'tkSend2',
        'send',
        tx('For tomorrow'),
        tx(canShare() ? 'send it to my AI: after sleeping' : 'copy it for my AI: after sleeping'),
        'p',
      )
    : '') +
  tile(
    'tkPaste',
    'bring',
    tx('Paste my plan'),
    changing() ? tx('when your AI has answered') : tx('when your AI has given you one'),
  ) +
  (byHand()
    ? tile('tkHand', 'acts', tx('Change it by hand'), tx('move, shorten, add or remove tasks'))
    : '') +
  '<button type="button" id="cx">' +
  esc(tx('Cancel')) +
  '</button></div>'

const sent = () =>
  (talk.sent === 'yes'
    ? '<p class="tkOk" role="status">' +
      PX_CHECK +
      ' ' +
      esc(tx('Copied. Now paste it into your AI:')) +
      '</p>'
    : '<p class="tkOk" role="status">' +
      esc(tx('Copying didn’t work here. Hold your finger on the text, choose Select all, then Copy.')) +
      '</p><textarea class="itx" readonly rows="4">' +
      esc(forAI()) +
      '</textarea>') +
  '<div class="stAi">' +
  AIS.map(
    ([name, url]) =>
      '<a href="' +
      url +
      '" target="_blank" rel="noopener"><span class="tlArt" aria-hidden="true">' +
      tileArt('robot') +
      '</span><b>' +
      esc(tx('Open {name}', { name })) +
      '</b></a>',
  ).join('') +
  '</div><p class="tkNext">' +
  esc(
    changing()
      ? tx('Your AI answers with what changes. Tap Copy on it, then come back here.')
      : tx('Your AI answers with a plan. Tap Copy on it, then come back here.'),
  ) +
  '</p><div class="opts">' +
  tile('tkPaste', 'bring', tx('Paste my plan'), '', 'p') +
  '<button type="button" id="tkBack">' +
  esc(tx('Change what I wrote')) +
  '</button><button type="button" id="cx">' +
  esc(tx('Close')) +
  '</button></div><button type="button" class="tkSetup" id="tkSetup">' +
  esc(tx('Do this often? Set up your AI once')) +
  ' →</button>'
