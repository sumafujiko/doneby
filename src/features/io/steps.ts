// Planning with an AI in three steps: copy the instructions, tell the AI about the day, paste the plan. Shown on the
// empty day, in the first setup and in the import sheet.
import { esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { tx } from '../settings/lang'
import { openSetup } from '../setup/setup'
import { copyInstructions, pastePlan, promptText } from './io'

const AIS = [
  ['ChatGPT', 'https://chatgpt.com/'],
  ['Claude', 'https://claude.ai/new'],
  ['Gemini', 'https://gemini.google.com/app'],
] as const

/** Stays "copied" when the page is drawn again, until the plan is pasted. */
let copied: 'yes' | 'failed' | null = null
export const forgetCopied = () => (copied = null)

const afterCopy = () =>
  copied === 'yes'
    ? '<p class="stOk" role="status">' +
      PX_CHECK +
      ' ' +
      esc(tx('Copied. Now paste it into your AI')) +
      '</p><div class="stAi">' +
      AIS.map(
        ([name, url]) =>
          '<a href="' + url + '" target="_blank" rel="noopener">' + esc(tx('Open {name}', { name })) + '</a>',
      ).join('') +
      '</div>'
    : copied === 'failed'
      ? '<p class="stOk" role="status">' +
        esc(tx('Copying didn’t work here. Hold your finger on the text, choose Select all, then Copy.')) +
        '</p><textarea class="itx" readonly rows="4">' +
        esc(promptText()) +
        '</textarea>'
      : ''

/** The three steps. `paste: false` where the box to paste into is right below. */
export const stepsHtml = (paste = true) =>
  '<ol class="steps3"><li><b>1</b><div><button type="button" class="stBtn" data-st="copy">' +
  esc(tx('Copy the instructions')) +
  '</button><small>' +
  esc(tx('They tell any AI how to plan with you.')) +
  '</small><div class="stAfter">' +
  afterCopy() +
  '</div></div></li><li><b>2</b><div><strong>' +
  esc(tx('Tell your AI about your day')) +
  '</strong><small>' +
  esc(tx('Just ramble. It asks a few short questions, then gives you a plan card with a Copy button.')) +
  '</small></div></li><li><b>3</b><div>' +
  (paste
    ? '<button type="button" class="stBtn" data-st="paste">' + esc(tx('Paste my plan')) + '</button>'
    : '<strong>' + esc(tx('Paste my plan')) + '</strong>') +
  '<small>' +
  esc(tx('Tap Copy on the card, then come back here.')) +
  '</small></div></li></ol>' +
  '<div class="stSetupRow"><button type="button" class="stSetupBtn" data-st="setup">' +
  esc(tx('Set up your AI once')) +
  ' →</button><small>' +
  esc(tx('so next time you just say “plan my day”')) +
  '</small></div>'

export function bindSteps(
  root: HTMLElement,
  paste: () => void = () => void pastePlan(),
  onSetup?: () => void,
) {
  root.querySelector<HTMLElement>('[data-st="copy"]')!.onclick = async () => {
    copied = (await copyInstructions()) ? 'yes' : 'failed'
    const after = root.querySelector<HTMLElement>('.stAfter')
    if (after) after.innerHTML = afterCopy()
  }
  const p = root.querySelector<HTMLElement>('[data-st="paste"]')
  if (p) p.onclick = paste
  const su = root.querySelector<HTMLElement>('[data-st="setup"]')
  if (su)
    su.onclick = () => {
      if (onSetup) onSetup()
      else openSetup()
    }
}
