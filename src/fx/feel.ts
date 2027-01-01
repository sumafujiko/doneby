// The answers doneby gives to a tap that can be felt (core/answers.ts), and the sign that something is working.
import { BUZZ, type Answer } from '../core/answers'
import { S } from '../core/state'
import { esc } from '../core/util'
import { tx } from '../features/settings/lang'

/** Does this device vibrate at all? iPhones and most PCs don't: nothing to switch off there. */
export const canBuzz = () =>
  typeof navigator !== 'undefined' &&
  typeof navigator.vibrate === 'function' &&
  matchMedia('(pointer: coarse)').matches

export function feel(a: Answer) {
  if (S.set.buzz === false) return
  try {
    navigator.vibrate?.([...BUZZ[a]])
  } catch {
    /* not allowed here */
  }
}

/** Longer than this without an answer, and it says that it is working. */
const SLOW = 400
/** Show on a button that its work goes on: nothing for quick ones, so nothing flickers. */
export async function working<T>(btn: HTMLElement | null, work: Promise<T>): Promise<T> {
  const t = window.setTimeout(() => btn?.classList.add('working'), SLOW)
  btn?.setAttribute('aria-busy', 'true')
  try {
    return await work
  } finally {
    clearTimeout(t)
    btn?.classList.remove('working')
    btn?.removeAttribute('aria-busy')
  }
}
/** The same for a place that is still empty. */
export const workingHTML = () =>
  '<p class="workingLine" role="status"><i aria-hidden="true"></i>' + esc(tx('Working…')) + '</p>'
