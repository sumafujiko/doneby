// How long things on the tree take to move. The speeds and the easing are those of the whole app (fx/move.ts). Whether anything moves at all is the app's own motion setting (S.RM), checked where the animation starts.
import { SETTLE, SPEED } from '../../fx/move'
import { isPhone } from './dom'

/** The longest a movement on the tree takes on a phone, ms. */
export const QUICK = SPEED.move

/** A duration or a delay: never longer than `max`; a PC has a little more way to go. */
export const quick = (ms: number, max = QUICK) =>
  Math.min(ms, isPhone() || max < QUICK ? max : Math.max(max, SPEED.long))
/** The easing all movements share. */
export const ease = (_own: string) => SETTLE
