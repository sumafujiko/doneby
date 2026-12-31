// A finger that taps twice by accident. The first tap changes the page, and the second one lands on whatever has just
// come up under it: "Done" became "5 min break", a sheet closed and the task behind it opens. No DOM.
export interface Tap {
  /** ms */
  at: number
  x: number
  y: number
  /** what was tapped, by name: a list that is drawn again is still the same list */
  what: string
}
/** Slower than this is somebody who saw what came up. */
export const GHOST_MS = 380
/** Further apart than this is a second place, not a second tap. */
const NEAR = 24

/** Is this the second half of a double tap, on something other than the first half? Tapping "+5" twice is not. */
export const isGhost = (last: Tap | null, now: Tap): boolean =>
  !!last &&
  now.at - last.at < GHOST_MS &&
  Math.hypot(now.x - last.x, now.y - last.y) < NEAR &&
  now.what !== last.what
