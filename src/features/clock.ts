// Time fields. Fingers get the system clock picker; with a keyboard a plain field takes "745", "7:45" or "7:45pm", as
// the browser's own field drops a time typed without AM/PM on 12-hour systems.
import { parseClock } from '../core/time'
import { tx } from './settings/lang'
import { showNote } from './spine/rowfx'

export const touchClock = () => matchMedia('(pointer: coarse)').matches

/** Attributes for a time <input> in markup. */
export const clockAttrs = () =>
  touchClock()
    ? 'type="time"'
    : 'type="text" data-clock="1" placeholder="hh:mm" maxlength="8" autocomplete="off"'

/** The same for an input made in code. */
export function clockInput(inp: HTMLInputElement) {
  inp.type = touchClock() ? 'time' : 'text'
  if (touchClock()) return
  inp.dataset.clock = '1'
  inp.placeholder = 'hh:mm'
  inp.maxLength = 8
  inp.autocomplete = 'off'
}

/** The field's time as HH:MM, '' when emptied, or null when it holds something that is not a time. */
export const clockValue = (inp: HTMLInputElement): string | null =>
  inp.value.trim() ? parseClock(inp.value) : ''

// tidy a typed time before the field's own listeners read it; what is not a time goes back to what was there
document.addEventListener(
  'change',
  e => {
    const inp = e.target
    if (!(inp instanceof HTMLInputElement) || !inp.dataset.clock) return
    const v = clockValue(inp)
    if (v === null) {
      inp.value = inp.defaultValue
      e.stopImmediatePropagation()
      showNote(tx('Use a 24h time like 07:30'))
      return
    }
    inp.value = v
    inp.defaultValue = v
  },
  true,
)
