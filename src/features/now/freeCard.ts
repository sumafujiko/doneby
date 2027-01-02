// Until the first fixed time Play asks for nothing: how long it is free, what comes then, and one button for somebody
// who would rather begin now. What follows moves up only when they say so.
import { earlyChoice, freeTill, keepPlace, type Early } from '../../core/early'
import { cur, dur, project, tid, title, todo } from '../../core/plan'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { hm, hmin } from '../../core/time'
import type { Item } from '../../core/types'
import { esc } from '../../core/util'
import { feel } from '../../fx/feel'
import { tx } from '../settings/lang'
import { beforeClock } from './rounds'
import { runClock } from '../spine/actions'

/** The task the question is about. */
let asking = ''
const choice = (c: Item): Early | null => (asking === c.id ? earlyChoice() : null)
const left = (t: number) => Math.max(1, Math.ceil((t - Date.now()) / 60_000))
/** "43 min", and hours as everywhere else. */
const long = (min: number) => (min < 60 ? tx('{n} min', { n: min }) : hmin(min))
const comes = () => todo().slice(0, 2)
/** Everything the card says, so that it is drawn again when a minute is over. */
export const freeKey = () => {
  const t = freeTill(),
    c = cur()
  if (!t || !c) return ''
  const p = project().map,
    e = choice(c)
  return ['free', t, left(t), ...comes().map(i => hm(p[i.id]) + title(i) + dur(i)), e?.up, e?.only].join('|')
}
const btn = (act: string, words: string, cls: string) =>
  '<button type="button" class="' + cls + '" data-early="' + act + '">' + esc(words) + '</button>'

export function renderFree(el: HTMLElement, c: Item, companion: string, redraw: () => void) {
  const t = freeTill()!,
    p = project().map,
    e = choice(c)
  el.innerHTML =
    '<div class="card nowc mini focusStage freeCard"><span class="crn"></span>' +
    companion +
    '<b class="mt">' +
    esc(tx('Free until {t}', { t: hm(t) })) +
    ' <span class="freeFor">· ' +
    esc(long(left(t))) +
    '</span></b><ol class="freeNext">' +
    comes()
      .map(
        i =>
          '<li><time>' +
          hm(p[i.id]) +
          '</time><b>' +
          (i.ic ? '<span aria-hidden="true">' + esc(i.ic) + '</span> ' : '') +
          esc(title(i)) +
          '</b><small>' +
          esc(hmin(dur(i))) +
          '</small></li>',
      )
      .join('') +
    '</ol><div class="freeActs">' +
    (e
      ? btn('up', tx('Move {name} up too · done by {t}', { name: title(e.next), t: hm(e.up) }), 'p') +
        btn(
          'only',
          tx('Only {name}, {next} stays {at} · done by {t}', {
            name: title(c),
            next: title(e.next),
            at: hm(e.stays),
            t: hm(e.only),
          }),
          '',
        )
      : btn('go', tx('Start {name} now', { name: title(c) }), 'p')) +
    '</div></div>'
  const begin = (only?: Early) =>
    beforeClock(c, () => {
      asking = ''
      if (cur()?.id !== c.id || S.timer?.id === tid(c)) return
      if (only) {
        keepPlace(only)
        save()
      }
      runClock(c)
    })
  el.querySelectorAll<HTMLElement>('[data-early]').forEach(b => {
    b.onclick = () => {
      const act = b.dataset.early
      if (act === 'go') {
        asking = c.id
        if (!earlyChoice()) return begin()
        feel('step')
        redraw()
        return el.querySelector<HTMLElement>('[data-early]')?.focus({ preventScroll: true })
      }
      begin(act === 'only' ? (earlyChoice() ?? undefined) : undefined)
    }
  })
}
