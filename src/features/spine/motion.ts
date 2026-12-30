// How long things on the tree take to move. On phones everything is short and has the same feel; on a PC each keeps its
// own time. Whether anything moves at all is the app's own motion setting (S.RM), checked where the animation starts.
import { isPhone } from './dom'

/** The longest a movement on the tree takes on a phone, ms. */
export const QUICK = 180
const EASE = 'cubic-bezier(.2,.8,.3,1)'

/** A duration or a delay: as given on a PC, never longer than `max` on a phone. */
export const quick = (ms: number, max = QUICK) => (isPhone() ? Math.min(ms, max) : ms)
/** An easing: as given on a PC, the one all movements share on a phone. */
export const ease = (own: string) => (isPhone() ? EASE : own)
