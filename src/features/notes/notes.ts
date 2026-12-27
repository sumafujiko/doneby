// End-of-day notes, dictation and tidy-up (artifact only).
import { D } from '../../core/plan'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { $ } from '../../core/util'
import { render } from '../render'
import { tx } from '../settings/lang'

/* notes: raw text is the source; a tidy version is made automatically */
export let listening = false,
  tidyTimer = 0
let tidyFor = '',
  tidyBusy = false
export function saveNote() {
  const d = D(),
    raw = $('wrapNote').value
  d.wrap = Object.assign({}, d.wrap, { raw, note: raw })
  save()
  queueTidy()
}
function queueTidy() {
  clearTimeout(tidyTimer)
  tidyTimer = setTimeout(runTidy, 1500)
}
async function runTidy() {
  const raw = $('wrapNote').value.trim()
  if (!S.sample || tidyBusy || listening || !raw || raw === tidyFor) return
  if (raw.length < 60) {
    const d = D()
    d.wrap = Object.assign({}, d.wrap, { tidy: '' })
    tidyFor = raw
    save()
    render()
    return
  }
  tidyBusy = true
  $('tidy').hidden = false
  $('tidy').value = '…'
  try {
    const r = await S.sample(
      'Below is a spoken, stream-of-thought note someone dictated about their day. Rewrite it as 2–6 short plain bullet points ("- " each) in their own voice, first person, keeping every concrete fact, feeling and reason, and adding nothing. No heading, no intro.\n\nNOTE:\n' +
        raw,
      {
        modelTier: 'quick',
        onText: ({ text }: { text: string }) => {
          $('tidy').value = text
        },
      },
    )
    tidyFor = raw
    const d = D()
    d.wrap = Object.assign({}, d.wrap, { raw, tidy: r.text.trim() })
    save()
  } catch (e) {
    if ((e as { code?: string })?.code === 'not_granted') S.sample = null
    $('tidy').hidden = true
  }
  tidyBusy = false
  render()
  if ($('wrapNote').value.trim() !== tidyFor) queueTidy()
}
export function toggleMic() {
  if (!S.dict) return
  if (listening) {
    S.dict.stop().catch(() => {})
    return
  }
  S.dict.start().catch((err: unknown) => {
    if ((err as { code?: string })?.code === 'not_granted') $('mic').hidden = true
  })
}

export async function connectDictation() {
  try {
    S.dict = await claude.use('dictation')
    if (!S.dict) return
    $('mic').hidden = false
    let base = ''
    S.dict.onState(({ state }: { state: string }) => {
      listening = state === 'listening'
      $('mic').setAttribute('aria-pressed', String(listening))
      $('mic').textContent = listening ? tx('Stop') : tx('Speak')
      if (listening) {
        base = $('wrapNote').value
        if (base && !/\s$/.test(base)) base += ' '
      } else saveNote()
    })
    S.dict.onPartial(({ text }: { text: string }) => {
      $('wrapNote').value = base + text
    })
    S.dict.onFinal(({ text }: { text: string }) => {
      base += text + ' '
      $('wrapNote').value = base
    })
  } catch (e) {}
}
