// "Tell us what you think": good, confusing or broken, and a few words. It becomes a short text (core/feedback.ts) that is
// shown before it goes anywhere, and the person sends it with their own apps to whoever gave them doneby.
import { MOODS, browserName, feedbackText, type Mood } from '../../core/feedback'
import { S } from '../../core/state'
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { copyText } from '../io/io'
import { tx } from '../settings/lang'
import { releaseName } from '../settings/whatsNew'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { pickTiles } from '../sheets/tile'
import { showNote } from '../spine/rowfx'

/** What was typed, kept when the sheet is closed by accident. */
let words = '',
  mood: Mood = 'good'

const SCREENS = { edit: 'Edit', play: 'Play', inventory: 'History', stats: 'Stats', settings: 'Settings' }
const touch = () => matchMedia('(pointer: coarse)').matches
const text = () =>
  feedbackText(
    mood,
    words,
    {
      version: releaseName(),
      screen: tx(SCREENS[(S.screen || 'play') as keyof typeof SCREENS] || 'Play'),
      phone: touch(),
      browser: browserName(navigator.userAgent),
    },
    tx,
  )
const canShare = () => touch() && typeof navigator.share === 'function'

export function openFeedback(how?: Mood) {
  if (how) mood = how
  box.classList.remove('obBox', 'iWide', 'iNew')
  const draw = () => {
    box.innerHTML =
      '<div class="tk fb"><h4>' +
      esc(tx('Tell us what you think')) +
      '</h4>' +
      pickTiles(
        'fbMood',
        [
          [MOODS[0], tx('good'), 'tick'],
          [MOODS[1], tx('confusing'), 'help'],
          [MOODS[2], tx('broken'), 'bin'],
        ],
        mood,
        'v',
        tx('How is it?'),
      ) +
      '<textarea class="tkT" id="fbT" rows="3" maxlength="1000" aria-label="' +
      esc(tx('In your own words')) +
      '" placeholder="' +
      esc(
        tx(
          mood === 'good'
            ? 'What do you like?'
            : mood === 'broken'
              ? 'What did you do, and what happened?'
              : 'What did you look for?',
        ),
      ) +
      '">' +
      esc(words) +
      '</textarea><div class="fbSee"><span>' +
      esc(tx('This is all that is sent, and only by you:')) +
      '</span><pre id="fbText"></pre></div><div class="fg opts"><button type="button" class="p" id="fbGo">' +
      esc(tx(canShare() ? 'Send it to someone' : 'Copy')) +
      '</button>' +
      (canShare() ? '<button type="button" id="fbCopy">' + esc(tx('Copy')) + '</button>' : '') +
      '<button type="button" id="cx">' +
      esc(tx('Close')) +
      '</button></div></div>'
    const see = () => void ($('fbText').textContent = text())
    see()
    const ta = $<HTMLTextAreaElement>('fbT')
    ta.oninput = () => {
      words = ta.value
      see()
    }
    box.querySelectorAll<HTMLElement>('#fbMood [data-v]').forEach(
      b =>
        (b.onclick = () => {
          mood = b.dataset.v as Mood
          draw()
        }),
    )
    const copy = async (b: HTMLElement) => {
      const ok = await copyText(text())
      b.innerHTML = ok
        ? esc(tx('Copied')) + ' ' + PX_CHECK
        : esc(tx('Hold your finger on the text to copy it'))
    }
    $('fbGo').onclick = async () => {
      if (!canShare()) return copy($('fbGo'))
      try {
        await navigator.share({ text: text() })
      } catch (e) {
        // closed without sending: everything is still here. Anything else: copying is left
        if ((e as Error).name !== 'AbortError') await copy($('fbCopy'))
        return
      }
      words = ''
      closeSheet()
      showNote(tx('Thank you.'))
    }
    const c = document.getElementById('fbCopy')
    if (c) c.onclick = () => void copy(c)
    $('cx').onclick = closeSheet
  }
  draw()
  openSheet()
}
