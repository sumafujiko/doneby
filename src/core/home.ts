// How doneby can be put on the home screen here. Pure, zero-DOM.

export interface HomeNow {
  /** opened from the home screen already */
  installed: boolean
  ua: string
  touch: boolean
  /** the browser offered its own prompt (Chrome and Edge, Samsung) */
  prompt: boolean
}
/** `prompt`: the browser asks itself. `iphone`, `menu`: pictures of what to tap. `null`: nothing to offer. */
export type HomeWay = 'prompt' | 'iphone' | 'menu' | null

/** An iPad says that it is a Mac; only an iPad has a touch screen. */
export const isApple = (ua: string, touch: boolean) =>
  /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch)

/** Is this an iPhone or an iPad? */
export const onApple = () => isApple(navigator.userAgent, navigator.maxTouchPoints > 1)

export function homeWay(now: HomeNow): HomeWay {
  if (now.installed) return null
  if (now.prompt) return 'prompt'
  if (isApple(now.ua, now.touch)) return 'iphone'
  return /Android/.test(now.ua) ? 'menu' : null
}
