// Planning with an AI, one thing at a time: say what you want to do, send it to the AI, paste its plan. The same for
// changing a day that has a plan: then the day as it is goes along. One main button on each screen. What was typed is
// kept until a plan is in, also when the phone reloads doneby in the background.
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { tileArt } from '../../fx/tileArt'
import { tx } from '../settings/lang'
import { openSetup } from '../setup/setup'
import { box, closeSheet, openSheet, sheet } from '../sheets/sheet'
import { tile } from '../sheets/tile'
import { LIVE_DATE, isNight, liveDay, tomorrowDate, viewDate } from '../../core/plan'
import { S } from '../../core/state'
import { AIS, aiLink, answeredElsewhere, planSign, readTalk, type Talk } from '../../core/talk'
import { saveSet } from '../../core/store'
import { isNewHere } from '../now/beginDay'
import { openChange } from '../edit/change'
import { canChange, changeText, fillText, handover, pastePlan, promptText } from './io'

type Mode = Talk['mode']
/** On the device, not only in this tab: a phone closes doneby while the AI is open. */
const KEY = 'doneby.talk'
const load = () => {
  try {
    return readTalk(localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY))
  } catch {
    return readTalk(null)
  }
}
let talk = load()
const keep = () => {
  try {
    if (talk.text || talk.sent) localStorage.setItem(KEY, JSON.stringify(talk))
    else localStorage.removeItem(KEY)
    sessionStorage.removeItem(KEY)
  } catch {}
}
/** A plan is in: the next one starts from an empty box. */
export function forgetTalk() {
  talk = readTalk(null)
  keep()
}
/** The AI has the text, and its answer isn't in yet. */
export const waitsForPlan = () => !!talk.sent
/** No answer is coming after all. What was written stays. */
export function stopWaiting() {
  talk.sent = ''
  delete talk.away
  keep()
}

/** Around what sync brings: the plan may have been pasted on another device. True: the wait is over. */
export function watchPlan(): () => boolean {
  const was = planSign(liveDay())
  return () => {
    // a plan that is made in Edit or for another day has nothing to do with today's
    if (talk.day && talk.day !== LIVE_DATE) return false
    if (!answeredElsewhere(talk, was, planSign(liveDay()))) return false
    const open = onScreen()
    forgetTalk()
    if (open) closeSheet()
    return true
  }
}

/** Left with this on screen, by the button or by hand: the next thing to do here is to paste. */
const onScreen = () => !sheet.hidden && !!box.querySelector('.tk')
document.addEventListener('visibilitychange', () => {
  if (talk.sent !== 'yes' || !onScreen()) return
  if (document.hidden) {
    talk.away = true
    keep()
  } else if (talk.tapped) leave()
  else draw()
})
/** doneby was closed while the AI was open: the same step is there again. */
export function resumeTalk() {
  if (talk.sent && talk.away && !talk.tapped && !document.querySelector('#landing')) openTalk()
}
/** Closed on purpose: it doesn't come back by itself. What was written stays. */
function leave() {
  delete talk.away
  keep()
  closeSheet()
}

/** Was the text for the AI sent from Edit? Then its answer belongs there. */
export const askedInEdit = () => !!talk.edit && !!talk.sent

/** Did the person say which day the plan is for, when it was sent to the AI? */
export const askedFor = () => (talk.sent && talk.day) || ''

const touch = () => matchMedia('(pointer: coarse)').matches
const changing = () => talk.mode === 'change'
/** What was tapped goes to the AI, to be filled in. */
const filling = () => !!talk.tapped && liveDay().items.some(i => !i.draft)
const forAI = () =>
  (changing() ? changeText() : filling() ? fillText() : promptText(talk.day)) + talk.text.trim() + '\n'
const heading = () =>
  !changing()
    ? tx(
        filling()
          ? 'Tell an AI the rest'
          : talk.tapped
            ? 'Tell an AI about my day'
            : handover() === 'rest'
              ? 'Plan the rest with AI'
              : 'Tell an AI about my day',
      )
    : !S.drafting && viewDate() === LIVE_DATE && S.screen !== 'edit'
      ? tx('Update my day')
      : tx('Change with AI')

/**
 * One button for all of it: the day itself says what the AI has to know (core/handover.ts). From My day there is nothing
 * to type: people talk in their AI app.
 */
export function openTalk(_?: unknown) {
  const mode: Mode = canChange() ? 'change' : 'plan'
  // words for a new plan are not words for a change
  if (!talk.sent && talk.mode !== mode) talk = { ...readTalk(null), mode }
  if (!talk.sent) {
    talk.edit = S.screen === 'edit'
    talk.tapped = S.myDay
    delete talk.day
  }
  if (talk.tapped) talk.text = ''
  keep()
  box.classList.remove('obBox', 'iWide', 'iNew')
  // at night it has to be said which day is meant
  if (!talk.sent && talk.tapped && !which()) return void send().then(openSheet)
  draw()
  openSheet()
  if (!talk.sent && !talk.tapped && !touch()) $('tkT').focus()
}

function draw() {
  box.innerHTML =
    '<div class="tk"><h4>' +
    esc(heading()) +
    '</h4>' +
    (!talk.sent ? ask() : talk.away ? back() : sent()) +
    '</div>'
  // however this is closed, the page under it asks for the answer then (ways.ts)
  if (talk.sent) S.pendingRender = true
  $('cx').onclick = talk.sent ? leave : closeSheet
  const paste = document.getElementById('tkPaste')
  if (paste) paste.onclick = () => void pastePlan()
  if (talk.sent) {
    const again = document.getElementById('tkBack')
    if (again)
      again.onclick = () => {
        talk.sent = ''
        delete talk.away
        keep()
        draw()
      }
    box.querySelectorAll<HTMLElement>('[data-ai]').forEach(a => (a.onclick = () => opened(a.dataset.ai!)))
    const other = document.getElementById('tkOther')
    if (other)
      other.onclick = () => {
        delete S.set.ai
        draw()
      }
    const setup = document.getElementById('tkSetup')
    if (setup)
      setup.onclick = () => {
        closeSheet()
        openSetup()
      }
    return
  }
  const ta = document.getElementById('tkT') as HTMLTextAreaElement | null
  if (ta)
    ta.oninput = () => {
      talk.text = ta.value
      keep()
    }
  $('tkSend').onclick = () => void send(which() ? LIVE_DATE : undefined)
  const hand = document.getElementById('tkHand')
  if (hand) hand.onclick = () => openChange()
  if (which()) $('tkSend2').onclick = () => void send(tomorrowDate())
}

/** The text goes to the clipboard, and the next step is the AI. */
async function send(day?: string) {
  if (day) talk.day = day
  else delete talk.day
  const text = forAI(),
    // both in the tap itself: browsers allow neither later
    copied = navigator.clipboard?.writeText(text).then(
      () => true,
      () => false,
    )
  talk.sent = (await copied) ? 'yes' : 'failed'
  talk.at = Date.now()
  delete talk.away
  keep()
  draw()
}

/** After midnight "today" can be two days: the button that sends it says which. */
const which = () => !changing() && !filling() && !S.drafting && viewDate() === LIVE_DATE && isNight()

/** Without an AI: today's plan, right here. In Edit that is what the screen is for. */
const byHand = () => changing() && !S.drafting && S.screen !== 'edit' && viewDate() === LIVE_DATE

/** What they want, in their own words. Not from My day. */
const words = () =>
  '<label class="tkQ" for="tkT">' +
  esc(
    changing()
      ? tx('What do you want to change?')
      : tx(handover() === 'rest' ? 'What else do you want to do?' : 'What do you want to do?'),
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
  '</textarea>'
const ask = () =>
  (talk.tapped ? '' : words()) +
  '<div class="fg opts">' +
  tile(
    'tkSend',
    'send',
    which() ? tx('For tonight') : tx('Copy it for my AI'),
    which()
      ? tx('copy it for my AI: from now on')
      : changing()
        ? tx('done/by adds your day as it is now, with what is finished')
        : tx('done/by adds what the AI needs to know'),
    'p',
  ) +
  (which() ? tile('tkSend2', 'send', tx('For tomorrow'), tx('copy it for my AI: after sleeping'), 'p') : '') +
  (byHand()
    ? tile('tkHand', 'acts', tx('Change it by hand'), tx('move, shorten, add or remove tasks'))
    : '') +
  '<button type="button" id="cx">' +
  esc(tx('Cancel')) +
  '</button></div><button type="button" class="wayPaste" id="tkPaste">' +
  esc(tx(changing() ? 'I have the answer already' : 'I have a plan already')) +
  '</button>'

/** An AI was opened: it is the one to offer from now on. The link itself does the opening, so its app can take it. */
function opened(name: string) {
  S.set.ai = name
  saveSet()
  talk.away = true
  keep()
  // when it opens beside this page (a PC), the page goes on to the next step by itself
  setTimeout(() => onScreen() && talk.sent && (talk.tapped ? leave() : draw()), 600)
}
const aiTile = (name: string, url: string, main = false) =>
  '<a class="tlBtn' +
  (main ? ' p' : '') +
  '" data-ai="' +
  name +
  '" href="' +
  url +
  '" target="_blank" rel="noopener"><span class="tlArt" aria-hidden="true">' +
  tileArt('robot') +
  '</span><span class="tlTx"><b>' +
  esc(tx('Open {name}', { name })) +
  '</b></span><span class="tlGo" aria-hidden="true">›</span></a>'
const small = (id: string, text: string) => '<button type="button" id="' + id + '">' + esc(text) + '</button>'

/** Copied: now the other app. What to do there is said before leaving. */
const sent = () =>
  (talk.sent === 'yes'
    ? '<p class="tkOk" role="status">' + PX_CHECK + ' ' + esc(tx('Copied')) + '</p>'
    : '<p class="tkOk" role="status">' +
      esc(tx('Copying didn’t work here. Hold your finger on the text, choose Select all, then Copy.')) +
      '</p><textarea class="itx" readonly rows="4">' +
      esc(forAI()) +
      '</textarea>') +
  '<p class="tkNext">' +
  esc(
    tx(
      // nothing was asked here: what to say there
      talk.tapped
        ? 'Paste it into your AI and just talk.'
        : touch()
          ? 'Open your AI. Hold your finger in its text box, tap Paste, and send it.'
          : 'Open your AI, press Ctrl+V in its text box, and send it.',
    ),
  ) +
  '</p><div class="fg opts">' +
  (aiLink(S.set.ai)
    ? aiTile(S.set.ai!, aiLink(S.set.ai)!, true) + small('tkOther', tx('Another AI'))
    : AIS.map(([name, url]) => aiTile(name, url)).join('')) +
  (talk.tapped
    ? ''
    : small('tkPaste', tx('I have the answer already')) + small('tkBack', tx('Change what I wrote'))) +
  small('cx', tx('Close')) +
  '</div>' +
  // for someone who does this every day, not on the first one
  (talk.tapped || isNewHere()
    ? ''
    : '<button type="button" class="tkSetup" id="tkSetup">' +
      esc(tx('Do this often? Set up your AI once')) +
      ' →</button>')

/** Back from the AI: one thing to do. */
const back = () =>
  '<p class="tkNext">' +
  esc(tx('Tap Copy under the answer of your AI. Then come back and tap here:')) +
  '</p><div class="fg opts">' +
  tile('tkPaste', 'bring', tx('Paste my plan'), '', 'p tkBig') +
  AIS.filter(a => a[0] === S.set.ai)
    .map(a => aiTile(a[0], a[1]))
    .join('') +
  (talk.tapped ? '' : small('tkBack', tx('Change what I wrote'))) +
  small('cx', tx('Close')) +
  '</div>'
