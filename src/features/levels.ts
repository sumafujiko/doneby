// A screen can have places inside it (Settings > Look, a day in Inventory, one chart in Stats). Going back from there,
// by a swipe, the phone's back button, Escape or a controller's B, goes up one level and never to the tab beside it.
import { S, type Screen } from '../core/state'

export interface Inside {
  /** how many levels down the screen is now; 0: at its top */
  depth(): number
  /** go up one level, with the screen's own animation */
  up(): void
  /** what is up there, for the name shown while a finger pulls */
  name(): string
}
const inside: Partial<Record<Screen, Inside>> = {}
export const addInside = (scr: Screen, i: Inside) => (inside[scr] = i)

/** How deep the screen on show is. */
export const depth = () => (S.screen && !S.preview && inside[S.screen]?.depth()) || 0
export const upName = () => (S.screen && inside[S.screen]?.name()) || ''
/** Up one level. False: already at the top of this screen. */
export function goUp(): boolean {
  if (!depth()) return false
  inside[S.screen!]!.up()
  scrollTo(0, 0)
  return true
}
