// Planning with an AI, one thing at a time: say what you want to do, send it to the AI, paste its plan. One main button
// on each screen. What was typed is kept until a plan is in, also when the phone reloads doneby in the background.
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { tx } from '../settings/lang'
import { openSetup } from '../setup/setup'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { pastePlan, promptText, readClip } from './io'

const AIS = [
  ['ChatGPT', 'https://chatgpt.com/'],
  ['Claude', 'https://claude.ai/new'],
  ['Gemini', 'https://gemini.google.com/app'],
] as const

interface Talk {
  text: string
  /** the text for the AI is on its way: copied, or copying was refused */
  sent: '' | 'yes' | 'failed'
}
const KEY = 'doneby.talk'
const load = (): Talk => {
  try {
    const t = JSON.parse(sessionStorage.getItem(KEY) || '{}')
    return { text: String(t.text || ''), sent: t.sent === 'yes' || t.sent === 'failed' ? t.sent : '' }
  } catch {
    return { text: '', sent: '' }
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
  talk = { text: '', sent: '' }
  keep()
}

const touch = () => matchMedia('(pointer: coarse)').matches
const canShare = () => touch() && typeof navigator.share === 'function'
const forAI = () => promptText() + talk.text.trim() + '\n'

export function openTalk() {
  box.classList.remove('obBox', 'iWide')
  draw()
  openSheet()
  if (!talk.sent && !touch()) $('tkT').focus()
}

function draw() {
  box.innerHTML =
    '<div class="tk"><h4>' + esc(tx('Plan with AI')) + '</h4>' + (talk.sent ? sent() : ask()) + '</div>'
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
  const ta = $<HTMLTextAreaElement>('tkT')
  ta.oninput = () => {
    talk.text = ta.value
    keep()
  }
  $('tkSend').onclick = async () => {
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
}

const ask = () =>
  '<label class="tkQ" for="tkT">' +
  esc(tx('What do you want to do?')) +
  '</label><textarea class="tkT" id="tkT" rows="5" placeholder="' +
  esc(tx('Type or speak, in any order. For example: tidy the kitchen, dentist at 3, then a film.')) +
  '">' +
  esc(talk.text) +
  '</textarea><div class="opts"><button type="button" class="p" id="tkSend">' +
  esc(canShare() ? tx('Send it to my AI') : tx('Copy it for my AI')) +
  '<small>' +
  esc(tx('doneby adds what the AI needs to know')) +
  '</small></button><button type="button" id="tkPaste">' +
  esc(tx('Paste my plan')) +
  '<small>' +
  esc(tx('when your AI has given you one')) +
  '</small></button><button type="button" id="cx">' +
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
      '<a href="' + url + '" target="_blank" rel="noopener">' + esc(tx('Open {name}', { name })) + '</a>',
  ).join('') +
  '</div><p class="tkNext">' +
  esc(tx('Your AI answers with a plan. Tap Copy on it, then come back here.')) +
  '</p><div class="opts"><button type="button" class="p" id="tkPaste">' +
  esc(tx('Paste my plan')) +
  '</button><button type="button" id="tkBack">' +
  esc(tx('Change what I wrote')) +
  '</button><button type="button" id="cx">' +
  esc(tx('Close')) +
  '</button></div><button type="button" class="tkSetup" id="tkSetup">' +
  esc(tx('Do this often? Set up your AI once')) +
  ' →</button>'
