// Shared spine scale state, segment geometry, and active scale-level resolution.
// Kept small and DOM-free (aside from reading app state) so sky.ts, edges.ts, wall.ts, zoom.ts, and scale.ts stay acyclic.
import { D, isPlay, isViewingToday, viewDate } from '../../core/plan'
import { S } from '../../core/state'
import { resolveScaleLevel } from '../../core/timeline'

/** px per minute on the plan (96px an hour), inside a zoom lens (192px an hour), and in the quieter hours. */
export const PPM = 1.6,
  LENS_PPM = 3.2,
  EDGE_PPM = 0.4

/**
 * Three ways to see the day (Settings.zoom):
 * - day (24h): default in Edit mode and across past/future day navigation.
 * - hour (Day): proportional wake-up through bedtime.
 * - fit (Activity): default in Play mode and active plan preview/playback (manual switch always available).
 */
export const LEVELS = ['fit', 'hour', 'day'] as const
export type Level = (typeof LEVELS)[number]

/** One linear time-to-pixel stretch on the timeline spine. */
export interface Seg {
  t0: number
  t1: number
  y0: number
  y1: number
}

/** Shared mutable runtime state across the spine scale sub-modules. */
export const scaleState = {
  /** Every stretch drawn, in page coordinates, so a time can be mapped to a y and back. */
  page: [] as Seg[],
  /** A zoom transition is under way: 1 in, -1 out, 0 none (leaves slide to their new places). */
  flip: 0,
  /** Time and viewport Y pinned under the pointer during wheel/pinch zoom. */
  anchor: null as { t: number; cy: number } | null,
  /** True while a 2-finger pinch gesture is active over the spine. */
  pinching: false,
}

/** Manual scale override chosen via #zoomSw or zoom gesture for the current viewDate + mode context. */
let manualZoom: Level | null = null
let manualCtx = ''
/** True after crossing days via navigateDay so day navigation lands cleanly on the default 24h scale. */
let navigatedDay = false

const scaleCtxKey = () => viewDate() + ':' + (S.preview ? 'preview' : isPlay() ? 'play' : 'edit')

/** Record a manual scale selection for the current viewDate + mode context. */
export function setManualScale(l: Level): void {
  manualZoom = l
  manualCtx = scaleCtxKey()
  navigatedDay = false
}

/** Clear any manual scale override (used when navigating across days). */
export function resetManualScale(navigated: boolean): void {
  manualZoom = null
  manualCtx = ''
  navigatedDay = navigated
}

/** Active timeline scale for the current mode and viewed day. */
export const level = (): Level =>
  resolveScaleLevel({
    saved: S.set.zoom,
    manual: manualCtx === scaleCtxKey() ? manualZoom : null,
    isPlay: isPlay(),
    isPreview: S.preview,
    isToday: isViewingToday(),
    hasItems: D().items.some(i => i.status !== 'dropped'),
    navigated: navigatedDay,
  })

export const scaled = () => level() !== 'fit'

/** Map a timestamp (ms) to a Y coordinate inside `segs`, or null when outside. */
export const yIn = (segs: Seg[], t: number): number | null => {
  const s = segs.find(g => t >= g.t0 && t <= g.t1)
  return s ? s.y0 + ((t - s.t0) / Math.max(1, s.t1 - s.t0)) * (s.y1 - s.y0) : null
}

/** Map a Y coordinate to a timestamp (ms) inside `segs`, or null when outside. */
export const tIn = (segs: Seg[], y: number): number | null => {
  const s = segs.find(g => y >= g.y0 && y <= g.y1)
  return s ? s.t0 + ((y - s.y0) / Math.max(1, s.y1 - s.y0)) * (s.t1 - s.t0) : null
}

/** The clock time drawn at this page y (to scale), or null off the timeline. */
export const timeAt = (yPage: number): number | null => tIn(scaleState.page, yPage)
