// The background of the whole app and the banner in the top bar, in the theme that is on (core/looks.ts). The original
// theme is a slow wave of dots, strongest behind the done-by time and quiet everywhere else. A click on the background
// itself (fx/ground.ts) sends a wave through them (fx/water.ts). The others move in their own way (fx/lookArt.ts). The banner never moves.
// Respects doneby's own reduced-motion setting (S.RM / html.calm) and stops while the page is hidden.
import type { LookId } from '../core/looks'
import { S } from '../core/state'
import { $ } from '../core/util'
import { watchGround } from './ground'
import { backOf, dotWave, paintBanner, pixel, type Ink, type Scene } from './lookArt'
import { water, type Water } from './water'

const G = 14
const R0 = 1.1
const REACH = 130
/** Dots away from the big time: there, but never in the way of words. */
const QUIET = 0.4
/** Redraw at most this often (ms): slow things need no more, and a phone's battery lasts longer. */
const FRAME: Record<LookId, number> = {
  doneby: 130,
  rain: 120,
  contour: 200,
  stitch: 160,
  draft: 160,
  dawn: 200,
}

let hushDots: ((ms: number) => void) | null = null
/** The background holds still for a moment: something else is moving and needs the phone for itself. */
export const calmDots = (ms: number) => hushDots?.(ms)

/** The theme whose colours count at `el` (previews carry their own). */
export const lookAt = (el: Element) =>
  (el.closest<HTMLElement>('[data-look]')?.dataset.look || 'doneby') as LookId

type Colours = { ink: Ink; dark: boolean }
/** Asking for colours makes the browser work out the whole page's style, so each answer is kept until they can change. */
const inks = new Map<string, Colours>()
/** Read the pattern colours as they are at `el`, light or dark. */
export function inkAt(el: HTMLElement): Colours {
  const own = el.closest<HTMLElement>('[data-look]'),
    key =
      (document.documentElement.dataset.back ?? '') +
      (own && own !== document.documentElement
        ? '|' + own.dataset.look + '|' + own.getAttribute('style')
        : '')
  const had = inks.get(key)
  if (had) return had
  const probe = document.createElement('i')
  probe.style.display = 'none'
  el.appendChild(probe)
  const res = (v: string) => {
    probe.style.color = v
    return getComputedStyle(probe).color
  }
  const ink = {
      p1: res('var(--p1)'),
      p2: res('var(--p2)'),
      p3: res('var(--p3)'),
      bg: res('var(--bg)'),
      ink: res('var(--ink)'),
      acc: res('var(--acc)'),
    },
    dark = res('light-dark(#fff, #000)').replace(/\s/g, '').startsWith('rgb(0,0,0')
  probe.remove()
  inks.set(key, { ink, dark })
  return { ink, dark }
}

/** How far the day is: 0 at 5:00, 1 at 23:00. */
const dayPart = (d = new Date()) => (d.getHours() + d.getMinutes() / 60 - 5) / 18

/** Make a canvas as sharp as the screen and return its scene. */
export function sceneOn(cv: HTMLCanvasElement, W: number, H: number, u: number): Scene | null {
  const ctx = cv.getContext('2d')
  if (!ctx || W <= 0 || H <= 0) return null
  const dpr = Math.min(2, devicePixelRatio || 1),
    w = Math.round(W * dpr),
    h = Math.round(H * dpr)
  if (cv.width !== w || cv.height !== h) {
    cv.width = w
    cv.height = h
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, W, H)
  ctx.globalAlpha = 1
  return { ctx, W, H, u, t: 0, day: dayPart(), ...inkAt(cv.parentElement || document.body) }
}

/* ----- the banner in the top bar ----- */
/** Full strength between the things in the bar, nearly gone under them. */
function clearOf(boxes: [number, number][], low: number) {
  const soft = 22
  return (x: number) => {
    let k = 1
    for (const [a, b] of boxes) {
      const d = x < a ? a - x : x > b ? x - b : 0
      k = Math.min(k, low + (1 - low) * Math.min(1, Math.max(0, (d - 6) / soft)))
    }
    return k
  }
}
export function paintTopBanner() {
  const cv = document.getElementById('banner') as HTMLCanvasElement | null,
    top = cv?.parentElement
  if (!cv || !top) return
  const W = top.clientWidth,
    phone = innerWidth < 720,
    r0 = top.getBoundingClientRect(),
    H = top.clientHeight,
    s = sceneOn(cv, W, H, pixel(W))
  cv.style.height = H + 'px'
  if (!s) return
  const box = (el: Element): [number, number] => {
      const r = el.getBoundingClientRect()
      return [r.left - r0.left, r.right - r0.left]
    },
    words = [box($('brand')), box(document.querySelector('.top .tr')!)]
  if (!phone) words.push(box($('scrTabs')))
  paintBanner(lookAt(top), s, clearOf(words, phone ? 0.16 : 0.1))
}

/* ----- the background ----- */
export function startDots() {
  const cv = $<HTMLCanvasElement>('dots'),
    hero = $('hero')
  let s: Scene | null = null,
    look: LookId = 'doneby',
    paint: (() => void) | null = null,
    px = -999,
    py = -999,
    act = 0,
    raf = 0,
    wait = 0,
    inside = false,
    phase = 2,
    lastFrame = 0,
    drawnDay = 0,
    quietTill = 0,
    quiet = 0
  let pool: Water | null = null

  const isCalm = () => S.RM || document.documentElement.classList.contains('calm')
  /** Moving only while it can be looked at: not in another tab, behind a sheet, or while the page itself moves. */
  const canRun = () =>
    !isCalm() &&
    !document.hidden &&
    !!s &&
    !document.documentElement.classList.contains('m-sheet') &&
    performance.now() > quietTill

  const stop = () => {
    clearTimeout(wait)
    cancelAnimationFrame(raf)
    raf = wait = 0
    lastFrame = 0
  }

  const drawDots = (animated: boolean) => {
    if (!s) return
    const { ctx, W, H, ink } = s
    ctx.clearRect(0, 0, W, H)
    const hr = hero.getBoundingClientRect(),
      // only behind the big time of Play; the small line of other screens gets no more than the rest
      big = hr.height > 120
    for (let y = G / 2; y < H; y += G) {
      const near = big ? Math.max(0, Math.min(1, (y - hr.top) / 40, (hr.bottom - y) / 60)) : 0,
        level = QUIET + (1 - QUIET) * near
      for (let x = G / 2; x < W; x += G) {
        const wave = animated ? dotWave(x, y, phase) : dotWave(x, y, 2)
        const d = Math.hypot(x - px, y - py),
          k = animated ? act * Math.max(0, 1 - d / REACH) : 0,
          e = k * k * (3 - 2 * k)
        let ox = d && e > 0 ? ((x - px) / d) * e * 4 : 0,
          oy = (wave - 0.5) * 3.2 + (d && e > 0 ? ((y - py) / d) * e * 4 : 0),
          // how high the water stands here
          up = 0,
          down = 0
        if (animated && pool) {
          const c = (x - G / 2) / G,
            n = (y - G / 2) / G,
            h = pool.at(c, n)
          if (h) {
            const [lx, ly] = pool.lean(c, n)
            up = Math.max(0, h)
            down = Math.max(0, -h)
            ox += lx * 6
            oy += ly * 3 - h * 7
          }
        }
        const r = (R0 + wave * 0.85) * (1 - down * 0.5) + e * 2.4 * level + up * 2.9,
          alpha = (e > 0.05 ? 0.4 + e * 0.58 : 0.22 + wave * 0.24) * (1 - down * 0.7) + up * 1.1,
          lit = e > 0.14 || wave > 0.88 ? 1 : Math.min(1, Math.max(0, (up - 0.12) * 3.4)),
          q = Math.max(down ? 1 : 2, Math.round(r * 2)),
          a = Math.min(1, level + up * 0.75) * Math.min(1, alpha),
          left = Math.round(x + ox - q / 2),
          top = Math.round(y + oy - q / 2)
        // the accent runs along the crest and fades with it
        if (lit < 1) {
          ctx.globalAlpha = a * (1 - lit)
          ctx.fillStyle = ink.p1
          ctx.fillRect(left, top, q, q)
        }
        if (lit > 0) {
          ctx.globalAlpha = a * lit
          ctx.fillStyle = ink.acc
          ctx.fillRect(left, top, q, q)
        }
      }
    }
    ctx.globalAlpha = 1
  }
  const draw = (animated: boolean) => {
    if (!s) return
    if (look === 'doneby') return drawDots(animated)
    s.ctx.clearRect(0, 0, s.W, s.H)
    s.t = phase
    s.day = drawnDay = dayPart()
    paint?.()
  }

  const loop = (t: number) => {
    if (!canRun()) {
      // under a sheet a wave is over
      if (performance.now() > quietTill) pool = null
      stop()
      return
    }
    // sleep until the next picture is due instead of waking for every frame of the screen
    raf = 0
    wait = window.setTimeout(
      () => {
        wait = 0
        raf = requestAnimationFrame(loop)
      },
      pool ? 0 : (act ? 33 : FRAME[look]) - 10,
    )
    const dt = lastFrame ? Math.min(0.15, Math.max(0, (t - lastFrame) / 1000)) : 0.016
    lastFrame = t
    phase += dt * (look === 'doneby' ? 1.15 : 1)
    act = inside ? Math.min(1, act + dt * 4.5) : act > 0.005 ? Math.max(0, act - dt * 2.8) : 0
    if (pool && !pool.run(dt)) pool = null
    draw(true)
  }
  const syncLoop = () => {
    if (canRun()) {
      if (!raf && !wait) {
        lastFrame = 0
        raf = requestAnimationFrame(loop)
      }
    } else stop()
  }

  const hush = (ms: number) => {
    quietTill = performance.now() + ms
    stop()
    clearTimeout(quiet)
    quiet = window.setTimeout(syncLoop, ms + 20)
  }
  hushDots = hush
  addEventListener('scroll', () => hush(200), { passive: true })
  new MutationObserver(syncLoop).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  })

  /** Everything again: another size, theme, light or dark. */
  const reset = () => {
    pool = null
    look = lookAt(cv)
    s = sceneOn(cv, cv.offsetWidth, cv.offsetHeight, pixel(cv.offsetWidth))
    paint = s && look !== 'doneby' ? backOf(look, s) : null
    stop()
    draw(false)
    syncLoop()
    paintTopBanner()
  }

  watchGround((x, y) => {
    if (look !== 'doneby' || !s || !canRun() || !cv.offsetWidth) return
    pool ||= water(Math.ceil(s.W / G), Math.ceil(s.H / G), G, Math.random() * 20)
    pool.drop((x - G / 2) / G, (y - G / 2) / G)
    // the first one doesn't wait for the next slow picture
    stop()
    syncLoop()
  })

  hero.addEventListener(
    'pointermove',
    e => {
      px = e.clientX
      py = e.clientY
      inside = true
    },
    { passive: true },
  )
  hero.addEventListener('pointerleave', () => {
    inside = false
  })
  hero.addEventListener('pointerup', e => {
    if (e.pointerType !== 'mouse') inside = false
  })

  document.addEventListener('visibilitychange', syncLoop)
  // the sun moves with the clock, also when the animations are reduced
  setInterval(() => {
    if (look === 'dawn' && !document.hidden && Math.abs(dayPart() - drawnDay) > 0.009) draw(false)
  }, 60_000)

  const recolour = () => {
    inks.clear()
    reset()
  }
  window.addEventListener('themechange', recolour)
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolour)
  new ResizeObserver(reset).observe(cv)
  const bar = new ResizeObserver(paintTopBanner)
  bar.observe($('banner').parentElement!)
  bar.observe($('brand'))
  bar.observe($('scrTabs'))
  reset()
}
