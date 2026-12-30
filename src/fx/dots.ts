// The dot field behind the top of the page: a slow continuous wave, with a ripple on tap or swipe.
// Respects doneby's own reduced-motion setting (S.RM / html.calm) and pauses whenever the page or hero is hidden.
import { S } from '../core/state'
import { $ } from '../core/util'
import { RETRO } from '../features/settings/theme'

interface Ripple {
  x: number
  y: number
  born: number
  strength: number
}

const G = 14
const R0 = 1.1
const REACH = 130
const RIPPLE_MS = 1050
const MAX_RIPPLES = 8

let emitRipple: ((clientX?: number, clientY?: number, strength?: number) => void) | null = null

/** Trigger a wave ripple across the hero dot field (e.g. from a tap or swipe). */
export function pulseDots(clientX?: number, clientY?: number, strength = 1) {
  emitRipple?.(clientX, clientY, strength)
}

/* hero dot field: square pixels with a calm continuous wave and tap/swipe ripples */
export function startDots() {
  const cv = $<HTMLCanvasElement>('dots'),
    hero = $('hero'),
    ctx = cv.getContext('2d')!
  let W = 0,
    H = 0,
    dpr = 1,
    px = -999,
    py = -999,
    act = 0,
    raf = 0,
    inside = false,
    heroInView = true,
    phase = 0,
    lastFrame = 0,
    lastTrail = 0,
    cols = { dot: '', acc: '' }
  const ripples: Ripple[] = []

  const probe = document.createElement('i')
  probe.style.display = 'none'
  hero.appendChild(probe)
  const res = (v: string) => {
    probe.style.color = v
    return getComputedStyle(probe).color
  }
  const css = () => {
    cols = { dot: res('var(--mut)'), acc: res('var(--acc)') }
  }

  const isCalm = () => S.RM || document.documentElement.classList.contains('calm')
  const canRun = () => !isCalm() && !document.hidden && heroInView && W > 0 && H > 0

  const stop = () => {
    if (!raf) return
    cancelAnimationFrame(raf)
    raf = 0
    lastFrame = 0
  }

  const draw = (animated: boolean, now = performance.now()) => {
    if (W <= 0 || H <= 0) return
    ctx.clearRect(0, 0, W, H)

    // Prune expired ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      if (now - ripples[i].born >= RIPPLE_MS) ripples.splice(i, 1)
    }

    const maxR = Math.max(W, H) * 0.72 + 80
    const bandW = 46

    for (let y = G / 2; y < H; y += G) {
      const fade = Math.min(1, y / (H * 0.25), (H - y) / (H * 0.3))
      if (fade <= 0) continue

      for (let x = G / 2; x < W; x += G) {
        let wave = 0
        let wy = 0
        if (animated) {
          const w1 = Math.sin(x * 0.017 - phase * 0.9 + y * 0.011)
          const w2 = Math.cos(x * 0.011 + phase * 0.52 - y * 0.018)
          const raw = (w1 * 0.65 + w2 * 0.35 + 1) * 0.5
          wave = RETRO ? Math.round(raw * 4) / 4 : raw
          wy = (wave - 0.5) * 3.2
        }

        // Pointer proximity glow
        const d = Math.hypot(x - px, y - py)
        const k = animated ? act * Math.max(0, 1 - d / REACH) : 0
        const e0 = k * k * (3 - 2 * k)
        const e = RETRO ? Math.round(e0 * 4) / 4 : e0

        let ox = d && e > 0 ? ((x - px) / d) * e * 4 : 0
        let oy = wy + (d && e > 0 ? ((y - py) / d) * e * 4 : 0)

        // Ripples from taps and swipes
        let rip = 0
        if (animated && ripples.length) {
          for (let i = 0; i < ripples.length; i++) {
            const rp = ripples[i]
            const prog = (now - rp.born) / RIPPLE_MS
            if (prog <= 0 || prog >= 1) continue
            const rx = x - rp.x
            const ry = y - rp.y
            const dist = Math.hypot(rx, ry)
            const radius = prog * maxR
            const diff = Math.abs(dist - radius)
            if (diff >= bandW) continue
            const band = 1 - diff / bandW
            const strength = band * band * (1 - prog) * rp.strength
            if (strength > rip) rip = strength
            if (dist > 0.5) {
              ox += (rx / dist) * strength * 4.5
              oy += (ry / dist) * strength * 4.5
            }
          }
          if (RETRO) rip = Math.round(rip * 4) / 4
        }

        const energy = Math.min(1, Math.max(e, rip))
        const r = R0 + (animated ? wave * 0.85 : 0) + energy * 2.4
        const alpha = energy > 0.05 ? 0.4 + energy * 0.58 : animated ? 0.22 + wave * 0.24 : 0.3
        ctx.globalAlpha = fade * Math.min(1, alpha)
        ctx.fillStyle = energy > 0.14 || (animated && wave > 0.88) ? cols.acc : cols.dot
        const q = Math.max(2, Math.round(r * 2))
        ctx.fillRect(Math.round(x + ox - q / 2), Math.round(y + oy - q / 2), q, q)
      }
    }
    ctx.globalAlpha = 1
  }

  const loop = (t: number) => {
    if (!canRun()) {
      raf = 0
      lastFrame = 0
      return
    }
    if (RETRO && lastFrame && t - lastFrame < 80) {
      raf = requestAnimationFrame(loop)
      return
    }
    const dt = lastFrame ? Math.min(0.05, Math.max(0, (t - lastFrame) / 1000)) : 0.016
    lastFrame = t
    phase += dt * 1.15
    if (inside) {
      act = Math.min(1, act + dt * 4.5)
    } else if (act > 0.005) {
      act = Math.max(0, act - dt * 2.8)
    } else {
      act = 0
    }
    draw(true, t)
    raf = requestAnimationFrame(loop)
  }

  const syncLoop = () => {
    if (canRun()) {
      if (!raf) {
        lastFrame = 0
        raf = requestAnimationFrame(loop)
      }
    } else {
      stop()
      if (W > 0 && H > 0) draw(false)
    }
  }

  const addRipple = (x: number, y: number, strength = 1) => {
    if (!canRun()) return
    ripples.push({ x, y, born: performance.now(), strength })
    if (ripples.length > MAX_RIPPLES) ripples.shift()
    syncLoop()
  }

  emitRipple = (clientX?: number, clientY?: number, strength = 1) => {
    if (!canRun()) return
    const r = hero.getBoundingClientRect()
    if (r.width <= 0 || r.height <= 0) return
    const x = typeof clientX === 'number' ? Math.max(0, Math.min(r.width, clientX - r.left)) : r.width * 0.5
    const y =
      typeof clientY === 'number'
        ? clientY >= r.top && clientY <= r.bottom
          ? clientY - r.top
          : r.height * 0.8
        : r.height * 0.5
    addRipple(x, y, strength)
  }

  const size = () => {
    const r = hero.getBoundingClientRect()
    dpr = Math.min(2, devicePixelRatio || 1)
    W = r.width
    H = r.height
    cv.width = Math.round(W * dpr)
    cv.height = Math.round(H * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    css()
    if (canRun()) syncLoop()
    else {
      stop()
      draw(false)
    }
  }

  hero.addEventListener(
    'pointermove',
    e => {
      const r = hero.getBoundingClientRect()
      px = e.clientX - r.left
      py = e.clientY - r.top
      inside = true
      if ((e.buttons > 0 || e.pointerType === 'touch') && performance.now() - lastTrail > 120) {
        lastTrail = performance.now()
        addRipple(px, py, 0.55)
      }
    },
    { passive: true },
  )
  hero.addEventListener(
    'pointerdown',
    e => {
      const r = hero.getBoundingClientRect()
      px = e.clientX - r.left
      py = e.clientY - r.top
      inside = true
      addRipple(px, py, 1)
    },
    { passive: true },
  )
  hero.addEventListener('pointerleave', () => {
    inside = false
  })
  hero.addEventListener('pointerup', e => {
    if (e.pointerType !== 'mouse') inside = false
  })

  // Taps and swipes anywhere on the page gently ripple across the hero wave
  let swipeX = 0,
    swipeY = 0,
    swiped = false
  document.addEventListener(
    'pointerdown',
    e => {
      swipeX = e.clientX
      swipeY = e.clientY
      swiped = false
      if (!hero.contains(e.target as Node)) emitRipple?.(e.clientX, e.clientY, 0.65)
    },
    { passive: true },
  )
  document.addEventListener(
    'pointermove',
    e => {
      if (swiped || (e.pointerType === 'mouse' && e.buttons === 0)) return
      if (Math.hypot(e.clientX - swipeX, e.clientY - swipeY) > 32) {
        swiped = true
        emitRipple?.(e.clientX, e.clientY, 0.9)
      }
    },
    { passive: true },
  )

  document.addEventListener('visibilitychange', syncLoop)
  if (typeof IntersectionObserver !== 'undefined') {
    new IntersectionObserver(entries => {
      heroInView = !!entries[0]?.isIntersecting
      syncLoop()
    }).observe(hero)
  }

  window.addEventListener('themechange', () => {
    css()
    if (!canRun()) draw(false)
  })
  new ResizeObserver(size).observe(hero)
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    css()
    if (!canRun()) draw(false)
  })
  new MutationObserver(() => {
    css()
    syncLoop()
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] })
}
